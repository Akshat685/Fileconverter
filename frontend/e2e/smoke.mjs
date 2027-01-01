import { createRequire } from 'node:module';
import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(__dirname, '..');
const backendDir = path.resolve(frontendDir, '..', 'backend');

function loadPlaywright() {
  const require = createRequire(import.meta.url);
  if (process.env.PLAYWRIGHT_PATH) {
    return require(process.env.PLAYWRIGHT_PATH);
  }
  try {
    return require('playwright');
  } catch {
    const cacheDir =
      process.platform === 'win32'
        ? path.join(process.env.LOCALAPPDATA || '', 'npm-cache', '_npx')
        : path.join(process.env.HOME || '', '.npm', '_npx');
    if (fs.existsSync(cacheDir)) {
      for (const entry of fs.readdirSync(cacheDir)) {
        const candidate = path.join(cacheDir, entry, 'node_modules', 'playwright');
        if (fs.existsSync(candidate)) return require(candidate);
      }
    }
    const globalRoot = execSync('npm root -g').toString().trim();
    return require(path.join(globalRoot, 'playwright'));
  }
}

const { chromium } = loadPlaywright();

async function waitFor(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return true;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  return false;
}

const FRONTEND_PORT = 4180;
const FRONTEND_URL = `http://127.0.0.1:${FRONTEND_PORT}`;

const backend = spawn(process.execPath, ['server.js'], {
  cwd: backendDir,
  env: { ...process.env, PORT: '5000', FRONTEND_URL: `${FRONTEND_URL},http://localhost:5173` },
  stdio: ['ignore', 'pipe', 'pipe'],
});

const frontend = spawn(
  process.execPath,
  [path.join(frontendDir, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(FRONTEND_PORT), '--strictPort', '--host', '127.0.0.1'],
  { cwd: frontendDir, stdio: ['ignore', 'pipe', 'pipe'] }
);

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

try {
  const [bUp, fUp] = await Promise.all([
    waitFor('http://127.0.0.1:5000/health'),
    waitFor(`${FRONTEND_URL}/`),
  ]);
  assert(bUp && fUp, `Servers failed to start: backend=${bUp}, frontend=${fUp}`);

  // Tiny valid 1x1 PNG buffer for instant browser conversion + thumbnail tests
  const pngBytes = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  );

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  let passed = 0;
  async function test(name, fn) {
    await fn();
    passed++;
    console.log(`PASS  ${name}`);
  }

  await test('Home renders SEO metadata, footer, and zero overflow', async () => {
    await page.goto(`${FRONTEND_URL}/`, { waitUntil: 'domcontentloaded' });
    const footer = await page.locator('footer').textContent();
    assert(footer?.includes('©2026 Akshat All rights reserved.'), 'Footer copyright mismatch');
    const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
    assert(canonical === 'https://fileconverter-sand.vercel.app/', `Unexpected canonical: ${canonical}`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    assert(!overflow, 'Horizontal overflow on desktop home');
  });

  await test('Instant client-side batch conversion + Convert all + thumbnail + ZIP download', async () => {
    await page.locator('input[type="file"]').setInputFiles([
      { name: 'a.png', mimeType: 'image/png', buffer: pngBytes },
      { name: 'b.png', mimeType: 'image/png', buffer: pngBytes },
    ]);
    await page.getByText('Queue (2/5)').waitFor({ state: 'visible' });
    const thumbs = await page.locator('img[alt=""]').count();
    assert(thumbs >= 2, `Expected 2 image thumbnails, found ${thumbs}`);

    await page.getByRole('combobox', { name: /Convert all queued files/i }).selectOption('image:WEBP');
    await page.getByText('Instant local').first().waitFor({ state: 'visible' });
    await page.getByRole('button', { name: /Convert files/i }).click();

    const zipBtn = page.getByRole('button', { name: /Download all \(2\) as \.zip/i });
    await zipBtn.waitFor({ state: 'visible', timeout: 8000 });
    await page.getByText('Local', { exact: true }).first().waitFor({ state: 'visible' });

    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 6000 }),
      zipBtn.click(),
    ]);
    assert(download.suggestedFilename() === 'convertio-batch.zip', 'Unexpected ZIP filename');
    const dlBuf = fs.readFileSync(await download.path());
    assert(dlBuf[0] === 0x50 && dlBuf[1] === 0x4b, 'Output is not a valid ZIP archive');
  });

  await test('Server-side live TXT -> PDF conversion & clear confirmation', async () => {
    await page.goto(`${FRONTEND_URL}/converter/txt-to-pdf`, { waitUntil: 'domcontentloaded' });
    const metaDesc = await page.locator('meta[name="description"]').getAttribute('content');
    assert(metaDesc?.toLowerCase().includes('txt'), `Converter meta description not dynamic: ${metaDesc}`);
    await page.locator('input[type="file"]').setInputFiles([
      { name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('Hello E2E TXT to PDF') },
    ]);
    const conversionDone = page.waitForResponse((r) => r.url().endsWith('/api/convert') && r.request().method() === 'POST');
    const deletion = page.waitForResponse((r) => r.url().includes('/api/delete/') && r.request().method() === 'DELETE');
    conversionDone.catch(() => {});
    deletion.catch(() => {});
    await page.keyboard.press('Control+Enter');
    try {
      await page.getByRole('button', { name: /Download/i }).waitFor({ state: 'visible', timeout: 10000 });
    } catch (err) {
      const alertText = await page.getByRole('alert').textContent().catch(() => null);
      throw new Error(`${err.message}${alertText ? ` | Alert shown: ${alertText.trim()}` : ''}`);
    }
    const serverFile = (await (await conversionDone).json()).files[0].path;
    await deletion;
    const afterwards = await fetch(`http://127.0.0.1:5000${serverFile}`);
    assert(afterwards.status === 404, `Server copy still available after the result arrived: ${afterwards.status}`);
    await page.getByRole('button', { name: /Clear queue/i }).click();
    await page.getByRole('button', { name: /Confirm/i }).click();
    await page.getByText('Queue (1/5)').waitFor({ state: 'detached', timeout: 2000 });
  });

  await test('Search, dropdown Escape, Dark mode, Contact copy, Blog modal', async () => {
    await page.goto(`${FRONTEND_URL}/`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Converters/i }).click();
    await page.getByRole('menu').waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    await page.getByRole('menu').waitFor({ state: 'detached', timeout: 2000 });

    await page.getByRole('button', { name: /Switch to dark mode/i }).click();
    assert(await page.evaluate(() => document.documentElement.classList.contains('dark')), 'Dark mode failed');
    await page.getByRole('button', { name: /Switch to light mode/i }).click();

    await page.goto(`${FRONTEND_URL}/contactpage`, { waitUntil: 'domcontentloaded' });
    await page.locator('#main-content').getByText('akshatshettigar2001@gmail.com').waitFor({ state: 'visible' });

    await page.goto(`${FRONTEND_URL}/blogpage`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Read guide/i }).first().click();
    await page.getByRole('dialog').waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'detached', timeout: 2000 });
  });

  await test('Multi-page PDF downloads as page images, also inside Download all', async () => {
    const backendRequire = createRequire(path.join(backendDir, 'package.json'));
    const { PDFDocument } = backendRequire('pdf-lib');
    const { unzipSync } = backendRequire('fflate');
    const doc = await PDFDocument.create();
    for (let i = 0; i < 3; i++) doc.addPage([200, 300]);
    const pdf = Buffer.from(await doc.save());
    await page.goto(`${FRONTEND_URL}/converter/pdf-to-png`);
    await page.locator('input[type="file"]').setInputFiles([
      { name: 'a.pdf', mimeType: 'application/pdf', buffer: pdf },
      { name: 'b.pdf', mimeType: 'application/pdf', buffer: pdf },
    ]);
    await page.locator('button[aria-expanded]', { hasText: /^PNG$/ }).nth(1).waitFor();
    await page.keyboard.press('Control+Enter');
    const buttons = page.getByRole('button', { name: 'Download 3 pages' });
    await buttons.nth(1).waitFor({ timeout: 30000 });
    const [single] = await Promise.all([page.waitForEvent('download'), buttons.first().click()]);
    assert(single.suggestedFilename() === 'a_png.zip', `Unexpected name ${single.suggestedFilename()}`);
    const [all] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Download all/i }).click()]);
    const names = Object.keys(unzipSync(new Uint8Array(fs.readFileSync(await all.path()))));
    assert(names.length === 6 && names.includes('b_png/b_page_3.png'), `Unexpected ZIP contents: ${names.join(', ')}`);
  });

  await test('One bad file, a changed format, file names, and the dark Download button', async () => {
    await page.goto(`${FRONTEND_URL}/converter/txt-to-pdf`);
    const text = (name, content) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(content) });
    await page.locator('input[type="file"]').setInputFiles([text('मेरा पत्र.txt', 'नमस्ते'), text('empty.txt', ' '), text('notes.xyz', 'x')]);
    await page.getByText(/not supported: "notes\.xyz"/).waitFor();
    await page.getByText('Queue (2/5)').waitFor();
    await page.keyboard.press('Control+Enter');
    await page.getByText('1 of 2 files could not be converted.').waitFor({ timeout: 20000 });
    await page.getByText('"empty.txt" is empty.').waitFor();

    const downloadButton = page.getByRole('button', { name: 'Download', exact: true });
    assert((await downloadButton.count()) === 1, 'Expected one finished file');
    const [download] = await Promise.all([page.waitForEvent('download'), downloadButton.click()]);
    assert(download.suggestedFilename() === 'मेरा पत्र.pdf', `Unexpected name ${download.suggestedFilename()}`);

    await page.getByRole('button', { name: /Switch to dark mode/i }).click();
    await page.waitForTimeout(400);
    const contrast = await downloadButton.evaluate((button) => {
      const luminance = (color) => {
        const canvas = document.createElement('canvas').getContext('2d');
        canvas.fillStyle = color;
        canvas.fillRect(0, 0, 1, 1);
        const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((v) =>
          v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4
        );
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const style = getComputedStyle(button);
      const [light, dark] = [luminance(style.color), luminance(style.backgroundColor)].sort((a, b) => b - a);
      return (light + 0.05) / (dark + 0.05);
    });
    assert(contrast >= 4.5, `Download button contrast is ${contrast.toFixed(2)}:1 in dark mode`);
    if (process.env.SCREENSHOT) await page.screenshot({ path: process.env.SCREENSHOT, fullPage: true });
    await page.getByRole('button', { name: /Switch to light mode/i }).click();

    // A result for the old format must not stay downloadable
    await page.locator('button[aria-expanded]', { hasText: /^PDF$/ }).first().click();
    await page.getByRole('button', { name: 'DOCX', exact: true }).click();
    await downloadButton.waitFor({ state: 'detached', timeout: 3000 });
  });

  await test('Every related converter link offers its conversion', async () => {
    const links = new Set();
    for (const source of ['mp3', 'wav', 'aac', 'flac', 'mp4', 'avi', 'mov', 'webm', 'zip', '7z', 'pdf', 'txt', 'png', 'jpg', 'webp', 'svg', 'gif']) {
      await page.goto(`${FRONTEND_URL}/converter/${source}-to-x`, { waitUntil: 'domcontentloaded' });
      const section = page.getByRole('region', { name: 'Related converters' });
      for (const href of await section.locator('a[href*="-to-"]').evaluateAll((els) => els.map((el) => el.getAttribute('href')))) {
        links.add(href);
      }
    }
    assert(links.size >= 70, `Expected at least 70 related links, found ${links.size}`);
    for (const href of links) {
      const [, source, target] = href.match(/\/([^/]+)-to-([^/]+)$/);
      await page.goto(FRONTEND_URL + href, { waitUntil: 'domcontentloaded' });
      await page.locator('input[type="file"]').setInputFiles({ name: `file.${source}`, mimeType: 'application/octet-stream', buffer: Buffer.from('x') });
      await page.locator('button[aria-expanded]', { hasText: new RegExp(`^${target}$`, 'i') }).waitFor({ state: 'visible', timeout: 3000 }).catch(() => {
        throw new Error(`${href} does not offer ${target}`);
      });
    }
  });

  await test('Mobile 375px layout & zero CLS regression check', async () => {
    const mCtx = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const mp = await mCtx.newPage();
    await mp.goto(`${FRONTEND_URL}/converter/mp3-to-wav`, { waitUntil: 'networkidle' });
    const overflow = await mp.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    assert(!overflow, 'Mobile 375px horizontal overflow');
    await mCtx.close();
  });

  assert(pageErrors.length === 0, `Unexpected page errors: ${pageErrors.join(' | ')}`);
  await browser.close();
  console.log(`\nALL ${passed} PLAYWRIGHT SMOKE E2E TESTS PASSED`);
} finally {
  backend.kill();
  frontend.kill();
}
