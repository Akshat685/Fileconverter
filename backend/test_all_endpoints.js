const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const { ZipArchive } = require('archiver');
const sevenZip = require('node-7z');
const sevenBin = require('7zip-bin');

if (process.platform !== 'win32' && sevenBin.path7za) {
  try {
    fs.chmodSync(sevenBin.path7za, 0o755);
  } catch {
    // Ignore if filesystem is read-only
  }
}

const BACKEND_DIR = path.resolve(__dirname);
const UPLOADS_DIR = path.join(BACKEND_DIR, 'uploads');
const PORT = 5055;
const API = `http://127.0.0.1:${PORT}`;

async function waitForHealth(timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${API}/health`);
      if (r.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Backend server failed to start within timeout');
}

async function createFixtures() {
  const dir = await fs.promises.mkdtemp(path.join(require('node:os').tmpdir(), 'fc-qa-'));
  const pngPath = path.join(dir, 'sample.png');
  const jpgPath = path.join(dir, 'sample.jpg');
  const gifPath = path.join(dir, 'sample.gif');
  const svgPath = path.join(dir, 'sample.svg');
  const pdfPath = path.join(dir, 'sample.pdf');
  const txtPath = path.join(dir, 'sample.txt');
  const zipPath = path.join(dir, 'sample.zip');
  const z7Path = path.join(dir, 'sample.7z');
  const disguisedPath = path.join(dir, 'fake.png');
  const exePath = path.join(dir, 'blocked.exe');

  await sharp({ create: { width: 48, height: 48, channels: 4, background: { r: 200, g: 50, b: 34, alpha: 1 } } })
    .png()
    .toFile(pngPath);
  await sharp({ create: { width: 48, height: 48, channels: 3, background: { r: 30, g: 80, b: 160 } } })
    .jpeg({ quality: 90 })
    .toFile(jpgPath);
  await sharp({ create: { width: 48, height: 48, channels: 4, background: { r: 25, g: 150, b: 85, alpha: 1 } } })
    .gif()
    .toFile(gifPath);
  fs.writeFileSync(
    svgPath,
    `<!-- remove me -->\n<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80">\n  <script>alert(1)</script>\n  <rect   x="0" y="0" width="80" height="80" fill="#c83222"/>\n</svg>`
  );
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const page = pdfDoc.addPage([400, 240]);
  page.drawText('QA Test <A> & "B" {C}', { x: 24, y: 180, size: 14, font, color: rgb(0, 0, 0) });
  fs.writeFileSync(pdfPath, await pdfDoc.save());
  fs.writeFileSync(txtPath, 'Hello from automated test.');
  fs.writeFileSync(disguisedPath, Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]));
  fs.writeFileSync(exePath, 'MZfake');

  await new Promise((resolve, reject) => {
    const out = fs.createWriteStream(zipPath);
    const z = new ZipArchive({ zlib: { level: 9 } });
    out.on('close', resolve);
    out.on('error', reject);
    z.on('error', reject);
    z.pipe(out);
    z.append('zip payload', { name: 'hello.txt' });
    z.finalize();
  });

  await new Promise((resolve, reject) => {
    sevenZip
      .add(z7Path, txtPath, { $bin: sevenBin.path7za })
      .on('end', resolve)
      .on('error', reject);
  });

  return { dir, pngPath, jpgPath, gifPath, svgPath, pdfPath, txtPath, zipPath, z7Path, disguisedPath, exePath };
}

async function postConvert(files, formats, headers = {}) {
  const fd = new FormData();
  for (const f of files) {
    fd.append('files', new Blob([fs.readFileSync(f.path)]), f.name || path.basename(f.path));
  }
  fd.append('formats', JSON.stringify(formats));
  return fetch(`${API}/api/convert`, { method: 'POST', body: fd, headers });
}

async function main() {
  const fixtures = await createFixtures();
  const server = spawn(process.execPath, ['server.js'], {
    cwd: BACKEND_DIR,
    env: { ...process.env, PORT: String(PORT), NODE_ENV: 'test' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    await waitForHealth();
    let passed = 0;

    async function check(name, fn) {
      await fn();
      passed++;
      console.log(`PASS  ${name}`);
    }

    await check('GET /health returns 200 OK', async () => {
      const r = await fetch(`${API}/health`);
      assert.equal(r.status, 200);
      const j = await r.json();
      assert.equal(j.status, 'OK');
      assert.equal(j.allowedOrigins, undefined);
      assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    });

    await check('CORS rejects untrusted origin with 403', async () => {
      const r = await fetch(`${API}/health`, { headers: { Origin: 'https://evil.example' } });
      assert.equal(r.status, 403);
    });

    const cases = [
      ['PNG -> WEBP', fixtures.pngPath, 'image', 'webp', 0x52],
      ['GIF -> PDF', fixtures.gifPath, 'image', 'pdf', 0x25],
      ['GIF -> Compress 60', fixtures.gifPath, 'compressor', 'gif', 0x47],
      ['TXT -> PDF', fixtures.txtPath, 'document', 'pdf', 0x25],
      ['PDF -> DOCX', fixtures.pdfPath, 'pdfs', 'docx', 0x50],
      ['PDF -> TXT', fixtures.pdfPath, 'pdfs', 'txt', null],
      ['PDF -> ODT', fixtures.pdfPath, 'pdfs', 'odt', 0x50],
      ['PDF -> RTF', fixtures.pdfPath, 'pdfs', 'rtf', 0x7b],
      ['PDF -> Compress 60', fixtures.pdfPath, 'compressor', 'pdf', 0x25],
      ['ZIP -> 7Z', fixtures.zipPath, 'archive', '7z', 0x37],
      ['7Z -> ZIP', fixtures.z7Path, 'archive', 'zip', 0x50],
    ];

    for (const [label, filePath, type, target, firstByte] of cases) {
      await check(label, async () => {
        const r = await postConvert(
          [{ path: filePath }],
          [{ name: path.basename(filePath), type, target, quality: type === 'compressor' ? 60 : undefined }]
        );
        assert.equal(r.status, 200, `${label} returned ${r.status}: ${await r.clone().text()}`);
        const data = await r.json();
        const dlUrl = `${API}${data.files[0].path}`;
        const dl1 = await fetch(dlUrl);
        assert.equal(dl1.status, 200);
        const bytes = Buffer.from(await dl1.arrayBuffer());
        assert.ok(bytes.length > 0);
        if (firstByte !== null) assert.equal(bytes[0], firstByte);
        const dl2 = await fetch(dlUrl);
        assert.equal(dl2.status, 200, 'File must remain downloadable within TTL');
        const del = await fetch(`${API}/api/delete/${path.basename(data.files[0].path)}`, { method: 'DELETE' });
        assert.equal(del.status, 200);
      });
    }

    await check('SVG compression strips comments and <script>', async () => {
      const r = await postConvert([{ path: fixtures.svgPath }], [{ name: 'sample.svg', type: 'compressor', target: 'svg', quality: 60 }]);
      assert.equal(r.status, 200);
      const data = await r.json();
      const dl = await fetch(`${API}${data.files[0].path}`);
      const txt = await dl.text();
      assert.ok(!txt.includes('remove me'), 'Comment should be stripped');
      assert.ok(!txt.includes('<script'), '<script> should be stripped by SVGO');
      await fetch(`${API}/api/delete/${path.basename(data.files[0].path)}`, { method: 'DELETE' });
    });

    await check('Disguised EXE-as-PNG rejected with 400', async () => {
      const r = await postConvert([{ path: fixtures.disguisedPath }], [{ name: 'fake.png', type: 'image', target: 'jpg' }]);
      assert.equal(r.status, 400);
    });

    await check('Blocked .exe upload rejected with 400', async () => {
      const r = await postConvert([{ path: fixtures.exePath }], [{ name: 'blocked.exe', type: 'image', target: 'jpg' }]);
      assert.equal(r.status, 400);
    });

    await check('6-file batch rejected with 400 and leaves ZERO uploads', async () => {
      const before = fs.existsSync(UPLOADS_DIR) ? fs.readdirSync(UPLOADS_DIR).length : 0;
      const six = Array.from({ length: 6 }, (_, i) => ({ path: fixtures.pngPath, name: `f${i}.png` }));
      const fmts = six.map((f) => ({ name: f.name, type: 'image', target: 'jpg' }));
      const r = await postConvert(six, fmts);
      assert.equal(r.status, 400);
      await new Promise((res) => setTimeout(res, 200));
      const after = fs.existsSync(UPLOADS_DIR) ? fs.readdirSync(UPLOADS_DIR).length : 0;
      assert.equal(after, before, `Expected 0 orphan uploads, got ${after - before}`);
    });

    await check('Path traversal GET & DELETE blocked with 400', async () => {
      const probe = path.join(BACKEND_DIR, 'qa_probe_temp.txt');
      fs.writeFileSync(probe, 'SAFE');
      try {
        const g = await fetch(`${API}/converted/..%2Fqa_probe_temp.txt`);
        assert.equal(g.status, 400);
        assert.ok(fs.existsSync(probe));
        const d = await fetch(`${API}/api/delete/..%2Fqa_probe_temp.txt`, { method: 'DELETE' });
        assert.equal(d.status, 400);
        assert.ok(fs.existsSync(probe));
      } finally {
        if (fs.existsSync(probe)) fs.unlinkSync(probe);
      }
    });

    console.log(`\nALL ${passed} BACKEND QA TESTS PASSED`);
  } finally {
    server.kill();
    await fs.promises.rm(fixtures.dir, { recursive: true, force: true }).catch(() => {});
  }
}

main().catch((err) => {
  console.error('BACKEND QA FAILED:', err);
  process.exit(1);
});
