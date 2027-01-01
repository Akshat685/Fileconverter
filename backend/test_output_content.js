/** Opens converted files and checks what is inside them, not only that a file came back. */
const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { path7za } = require('7zip-bin');
const ffmpegPath = require('ffmpeg-static');
const sharp = require('sharp');
const { zipSync, unzipSync, strToU8 } = require('fflate');
const { PDFDocument } = require('pdf-lib');
const { runSuite } = require('./test_helpers');

function solid(width, height, background) {
  return sharp({ create: { width, height, channels: 3, background } });
}

async function createAnimation() {
  const frames = await Promise.all(['red', 'lime', 'blue'].map((color) => solid(40, 30, color).png().toBuffer()));
  return sharp(frames, { join: { animated: true } }).gif({ delay: [100, 200, 300] }).toBuffer();
}

function createXlsx(rows, sharedStrings) {
  return Buffer.from(
    zipSync({
      'xl/sharedStrings.xml': strToU8(`<sst>${sharedStrings}</sst>`),
      'xl/worksheets/sheet1.xml': strToU8(`<worksheet><cols><col min="1"/></cols><sheetData>${rows}</sheetData></worksheet>`),
    })
  );
}

const mediaDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-media-'));
process.on('exit', () => fs.rmSync(mediaDir, { recursive: true, force: true }));

/** Creates a media file from FFmpeg arguments and returns its bytes. */
function createMedia(name, args) {
  const file = path.join(mediaDir, name);
  execFileSync(ffmpegPath, ['-y', '-loglevel', 'error', ...args, file]);
  return fs.readFileSync(file);
}

/** Decodes a media file completely and returns FFmpeg's description of it. */
function describeMedia(name, data) {
  const file = path.join(mediaDir, name);
  fs.writeFileSync(file, data);
  const { status, stderr } = spawnSync(ffmpegPath, ['-hide_banner', '-xerror', '-i', file, '-f', 'null', '-'], { encoding: 'utf8' });
  assert.equal(status, 0, `${name} cannot be played: ${stderr.slice(-300)}`);
  return stderr.slice(0, stderr.indexOf('Stream mapping'));
}

async function createPdf(pageSizes) {
  const doc = await PDFDocument.create();
  pageSizes.forEach((size, i) => doc.addPage(size).drawText(`Page ${i + 1}`, { x: 20, y: 100 }));
  return doc.save();
}

const testVideo = (size) => ['-f', 'lavfi', '-i', `testsrc2=size=${size}:rate=10:duration=1`];
const testTone = ['-f', 'lavfi', '-i', 'sine=440:duration=1'];

runSuite('OUTPUT CONTENT', { port: 5057, env: { TRUST_PROXY_HOPS: '1' } }, async ({ api, convertToBuffer, convert, check }) => {
  await check('XLSX -> TXT keeps text next to blank cells', async () => {
    const rows =
      '<row r="1"><c r="A1" s="1"/><c r="B1" t="s"><v>2</v></c><c r="C1"><v>42</v></c></row>' +
      '<row r="2" s="1"/>' +
      '<row r="3"><c r="A3" t="s"><v>0</v></c><c r="D3" t="inlineStr"><is><t>far</t></is></c></row>' +
      '<row r="4"><c r="XFD4"><v>7</v></c></row>';
    const strings = '<si><t>Name</t></si><si/><si><r><t>Al</t></r><r><t>ice</t></r></si>';
    const text = (await convertToBuffer('sheet.xlsx', createXlsx(rows, strings), 'document', 'txt')).toString();
    assert.equal(text, 'Sheet 1\n | Alice | 42\nName |  |  | far\n7');
  });

  await check('Animated GIF keeps every frame and its timing', async () => {
    const gif = await createAnimation();
    const conversions = [
      ['compressor', 'gif'],
      ['image', 'webp'],
      ['image', 'gif'],
    ];
    for (const [type, target] of conversions) {
      const output = await convertToBuffer('spin.gif', gif, type, target, { quality: 60 });
      const { pages, width, pageHeight, delay } = await sharp(output, { animated: true }).metadata();
      assert.deepEqual({ pages, width, pageHeight, delay }, { pages: 3, width: 40, pageHeight: 30, delay: [100, 200, 300] });
    }
    // Formats without animation still get the first frame
    const { width, height } = await sharp(await convertToBuffer('spin.gif', gif, 'image', 'png')).metadata();
    assert.deepEqual([width, height], [40, 30]);
  });

  await check('Oversized animation rejected with 413', async () => {
    const frame = await solid(4000, 3000, 'red').png().toBuffer();
    const other = await solid(4000, 3000, 'blue').png().toBuffer();
    const frames = Array.from({ length: 9 }, (_, i) => (i % 2 ? other : frame));
    const gif = await sharp(frames, { join: { animated: true }, limitInputPixels: false }).gif({ effort: 1 }).toBuffer();
    assert.equal((await convert('huge.gif', gif, 'compressor', 'gif')).status, 413);
  });

  await check('Transparent images get a white background as JPG', async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><circle cx="50" cy="50" r="20" fill="red"/></svg>';
    const png = await sharp(Buffer.from(svg)).png().toBuffer();
    const gif = await sharp(Buffer.from(svg)).gif().toBuffer();
    for (const [name, data] of [['logo.svg', svg], ['logo.png', png], ['logo.gif', gif]]) {
      const pixels = await sharp(await convertToBuffer(name, data, 'image', 'jpg')).raw().toBuffer();
      assert.deepEqual([...pixels.subarray(0, 3)], [255, 255, 255], name);
    }
  });

  await check('Rotated phone photos come out upright', async () => {
    const photo = await solid(80, 40, 'red').jpeg().withMetadata({ orientation: 6 }).toBuffer();
    for (const target of ['gif', 'tiff', 'png', 'jpg']) {
      const { width, height, orientation = 1 } = await sharp(await convertToBuffer('photo.jpg', photo, 'image', target)).metadata();
      assert.deepEqual([width, height, orientation], [40, 80, 1], target);
    }
  });

  await check('Every audio format offered on the site is playable', async () => {
    const mp3 = createMedia('tone.mp3', testTone);
    const codecs = { mp3: 'mp3', wav: 'pcm_s16le', flac: 'flac', aac: 'aac', ogg: 'vorbis', opus: 'opus', aiff: 'pcm_s16be', wma: 'wmav2' };
    for (const [target, codec] of Object.entries(codecs)) {
      const info = describeMedia(`out.${target}`, await convertToBuffer('tone.mp3', mp3, 'audio', target));
      assert.match(info, new RegExp(`Audio: ${codec}`), target);
    }
  });

  await check('Audio outputs contain no video track', async () => {
    const clip = createMedia('clip.m4v', [...testVideo('320x240'), ...testTone, '-c:v', 'libx264', '-c:a', 'aac', '-f', 'mp4']);
    for (const target of ['mp3', 'flac', 'ogg', 'wma']) {
      assert.doesNotMatch(describeMedia(`track.${target}`, await convertToBuffer('clip.m4v', clip, 'audio', target)), /Video:/, target);
    }
  });

  await check('MP4, MOV and MKV swap containers without re-encoding', async () => {
    const mp4 = createMedia('clip.mp4', [...testVideo('2560x1440'), ...testTone, '-pix_fmt', 'yuv420p']);
    for (const target of ['mov', 'mkv']) {
      const info = describeMedia(`copy.${target}`, await convertToBuffer('clip.mp4', mp4, 'video', target));
      assert.match(info, /Video: h264.*2560x1440/, target);
      assert.match(info, /Audio: aac/, target);
    }
  });

  await check('Every video format offered on the site is playable', async () => {
    // Odd sizes are valid in AVI but not in H.264
    const avi = createMedia('odd.avi', [...testVideo('321x241'), ...testTone, '-c:v', 'mpeg4']);
    const codecs = { mp4: 'h264', mov: 'h264', mkv: 'h264', webm: 'vp8', flv: 'flv1', avi: 'mpeg4' };
    for (const [target, codec] of Object.entries(codecs)) {
      const info = describeMedia(`video.${target}`, await convertToBuffer('odd.avi', avi, 'video', target));
      assert.match(info, new RegExp(`Video: ${codec}`), target);
      assert.match(info, /Audio:/, target);
    }
  });

  await check('Videos above 1080p are scaled down when re-encoded', async () => {
    const tall = createMedia('tall.avi', [...testVideo('1440x2560'), '-c:v', 'mpeg4']);
    const info = describeMedia('tall.mp4', await convertToBuffer('tall.avi', tall, 'video', 'mp4'));
    assert.match(info, /1080x1920/);
  });

  await check('PDF -> image exports every page in order, as a ZIP', async () => {
    const pdf = await createPdf(Array.from({ length: 11 }, (_, i) => [200 + i * 10, 300]));
    for (const target of ['png', 'jpg', 'gif']) {
      const response = await convert('My report.pdf', pdf, 'pdfs', target);
      assert.equal(response.status, 200, await response.clone().text());
      const [file] = (await response.json()).files;
      assert.equal(file.pages, 11);
      assert.equal(file.name, `My report_${target}.zip`);
      const images = unzipSync(new Uint8Array(await (await fetch(api + file.path)).arrayBuffer()));
      const names = Object.keys(images);
      assert.equal(names[0], `My report_page_01.${target}`);
      assert.equal(names[10], `My report_page_11.${target}`);
      // Each page has its own width, so this also proves the order
      const metadata = await Promise.all(names.map((name) => sharp(images[name]).metadata()));
      metadata.forEach(({ width, format }, i) => {
        assert.ok(Math.abs(width - ((200 + i * 10) * 150) / 72) <= 1, `page ${i + 1} is ${width} px wide`);
        assert.equal(format, target === 'jpg' ? 'jpeg' : target);
      });
    }
    const leftovers = fs.readdirSync(path.join(__dirname, 'uploads')).filter((name) => /^(page|image)_/.test(name));
    assert.deepEqual(leftovers, []);
  });

  await check('One-page PDF -> PNG stays a single image, 51 pages are refused', async () => {
    const single = await convertToBuffer('one.pdf', await createPdf([[200, 300]]), 'pdfs', 'png');
    assert.equal((await sharp(single).metadata()).format, 'png');
    const long = await convert('long.pdf', await createPdf(Array(51).fill([200, 300])), 'pdfs', 'png');
    assert.equal(long.status, 413);
    assert.match((await long.json()).error, /51 pages.*up to 50/);
  });

  await check('Hindi text survives TXT -> PDF -> TXT, across wrapped lines and pages', async () => {
    const lines = [
      'नमस्ते दुनिया! यह एक हिंदी परीक्षण है।',
      'क्षत्रिय, ज्ञान, विद्यार्थी, प्रार्थना, राष्ट्रीय शिक्षा नीति – “कौशल” के लिए ₹५००',
      'Mixed हिन्दी and English, café, €10, Привет',
    ];
    const source = Array.from({ length: 60 }, () => [...lines, lines[0].repeat(4)]).flat().join('\n');
    const pdf = await convertToBuffer('hindi.txt', `\uFEFF${source}`, 'document', 'pdf');
    assert.ok((await PDFDocument.load(pdf)).getPageCount() > 1);
    const file = path.join(mediaDir, 'hindi.pdf');
    fs.writeFileSync(file, pdf);
    const { stdout, error } = spawnSync('pdftotext', ['-enc', 'UTF-8', file, '-'], { encoding: 'utf8' });
    if (error) {
      console.log('SKIP  Hindi text comparison needs pdftotext');
      return;
    }
    const words = (value) => value.normalize('NFC').split(/\s+/).filter(Boolean).join(' ');
    assert.equal(words(stdout), words(source));
  });

  await check('Text the PDF font cannot draw is refused instead of left blank', async () => {
    const response = await convert('chinese.txt', '你好，世界。这是一个测试。', 'document', 'pdf');
    assert.equal(response.status, 400);
    assert.match((await response.json()).error, /does not support the language/);
  });

  await check('ZIP -> 7Z -> ZIP keeps every file, folder and name', async () => {
    const source = {
      'readme.txt': strToU8('hello'),
      '-dash.txt': strToU8('dash'),
      '@list.txt': strToU8('list'),
      '.hidden': strToU8('hidden'),
      'photos/2026/नमस्ते é.txt': strToU8('unicode name'),
      'photos/empty.txt': new Uint8Array(0),
      'inner.zip': zipSync({ 'a.txt': strToU8('nested') }),
      'random.bin': new Uint8Array(require('node:crypto').randomBytes(200_000)),
    };
    const sevenZ = await convertToBuffer('files.zip', zipSync({ ...source, 'empty folder/': new Uint8Array(0) }), 'archive', '7z');
    const file = path.join(mediaDir, 'files.7z');
    fs.writeFileSync(file, sevenZ);
    const listing = execFileSync(path7za, ['l', '-slt', '-ba', '-sccUTF-8', file], { encoding: 'utf8' });
    assert.match(listing, /Path = readme\.txt/);

    const result = unzipSync(await convertToBuffer('files.7z', sevenZ, 'archive', 'zip'));
    const names = Object.keys(result).filter((name) => !name.endsWith('/'));
    assert.deepEqual(names.sort(), Object.keys(source).sort());
    for (const name of names) assert.ok(Buffer.from(result[name]).equals(Buffer.from(source[name])), name);
    assert.ok('empty folder/' in result, 'Empty folder was lost');
  });

  /** Sends several TXT files in one request, to be converted to DOCX. */
  async function convertBatch(files) {
    const form = new FormData();
    for (const [name, text] of files) form.append('files', new Blob([text]), name);
    form.append('formats', JSON.stringify(files.map(([name]) => ({ name, type: 'document', target: 'docx' }))));
    const response = await fetch(`${api}/api/convert`, { method: 'POST', body: form });
    return { status: response.status, body: await response.json() };
  }

  await check('One bad file does not stop the rest of its batch', async () => {
    const mixed = await convertBatch([['a.txt', 'first'], ['empty.txt', ' '], ['c.txt', 'third']]);
    assert.equal(mixed.status, 200);
    assert.deepEqual(mixed.body.files.map((file) => file.name), ['a.docx', 'empty.txt', 'c.docx']);
    assert.match(mixed.body.files[1].error, /is empty/);
    assert.equal(mixed.body.files[1].path, undefined);
    for (const [index, text] of [[0, 'first'], [2, 'third']]) {
      const docx = new Uint8Array(await (await fetch(api + mixed.body.files[index].path)).arrayBuffer());
      assert.match(Buffer.from(unzipSync(docx)['word/document.xml']).toString(), new RegExp(text));
      assert.equal((await fetch(`${api}/api/delete/${path.basename(mixed.body.files[index].path)}`, { method: 'DELETE' })).status, 200);
    }

    const allBad = await convertBatch([['x.txt', ''], ['y.txt', '']]);
    assert.equal(allBad.status, 400);
    assert.match(allBad.body.error, /x\.txt/);
    assert.match(allBad.body.files[1].error, /y\.txt/);
  });

  await check('File names keep every language, but nothing unsafe', async () => {
    const names = [
      ['résumé 2026 (final).txt', 'résumé 2026 (final).docx'],
      ['मेरा पत्र.txt', 'मेरा पत्र.docx'],
      ['履歴書.txt', '履歴書.docx'],
      ['a\u202Etxt:b.txt', 'a_txt_b.docx'],
      ['...txt', 'converted.docx'],
    ];
    const { status, body } = await convertBatch(names.map(([input]) => [input, 'text']));
    assert.equal(status, 200, JSON.stringify(body));
    assert.deepEqual(body.files.map((file) => file.name), names.map(([, output]) => output));
    for (const file of body.files) {
      assert.match(file.path, /^\/converted\/[0-9a-f-]{36}\.docx$/);
      await fetch(`${api}/api/delete/${path.basename(file.path)}`, { method: 'DELETE' });
    }
  });

  await check('FB2 -> TXT leaves out embedded cover data', async () => {
    const cover = Buffer.alloc(3000, 7).toString('base64');
    const book = `<?xml version="1.0"?><FictionBook><body><p>Hello</p></body><binary id="cover.jpg" content-type="image/jpeg">${cover}</binary></FictionBook>`;
    assert.equal((await convertToBuffer('book.fb2', book, 'ebook', 'txt')).toString(), 'Hello');
  });
});
