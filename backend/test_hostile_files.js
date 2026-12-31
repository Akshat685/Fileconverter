/**
 * Uploads files built to crash, stall, or misuse the converters, and checks that the server survives.
 * Uses its own server so it does not share a rate-limit window with test_all_endpoints.js.
 */
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { path7za } = require('7zip-bin');
const sharp = require('sharp');
const { zipSync, strToU8 } = require('fflate');
const { runSuite } = require('./test_helpers');

/** Runs a conversion while polling /health. Reports the response and the slowest health check. */
async function convertWhilePolling({ api, convert }, ...args) {
  let pending = true;
  const conversion = convert(...args).finally(() => {
    pending = false;
  });
  let slowestMs = 0;
  while (pending) {
    const started = Date.now();
    const health = await fetch(`${api}/health`);
    assert.equal(health.status, 200);
    slowestMs = Math.max(slowestMs, Date.now() - started);
    await new Promise((r) => setTimeout(r, 25));
  }
  return { response: await conversion, slowestMs };
}

function createWav(seconds = 1, sampleRate = 8000) {
  const samples = seconds * sampleRate;
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + samples * 2, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) wav.writeInt16LE(Math.round(Math.sin(i / 3) * 8000), 44 + i * 2);
  return wav;
}

function createDocx(documentXml) {
  return Buffer.from(
    zipSync({
      '[Content_Types].xml': strToU8(
        '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
      ),
      '_rels/.rels': strToU8(
        '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
      ),
      'word/document.xml': strToU8(
        `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${documentXml}</w:body></w:document>`
      ),
    })
  );
}

// Small heap, similar to a 512 MB host, so memory bombs fail here rather than in production
const options = { port: 5056, nodeArgs: ['--max-old-space-size=400'] };

runSuite('HOSTILE FILE', { ...options, env: { ...options.env, TRUST_PROXY_HOPS: '1' } }, async (server) => {
  const { api, convert, check } = server;
  const tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'fc-hostile-'));

  try {
    await check('Corrupt transparent PNG -> PDF returns 400 and server survives', async () => {
      const png = await sharp({ create: { width: 300, height: 300, channels: 4, background: { r: 9, g: 9, b: 9, alpha: 0.5 } } })
        .png({ compressionLevel: 0 })
        .toBuffer();
      const idat = png.indexOf('IDAT');
      png.fill(0xff, idat + 4, idat + 60);
      const { response } = await convertWhilePolling(server, 'corrupt.png', png, 'image', 'pdf');
      assert.equal(response.status, 400);
      assert.equal((await fetch(`${api}/health`)).status, 200);
    });

    await check('Transparent PNG -> PDF still converts', async () => {
      const png = await sharp({ create: { width: 60, height: 40, channels: 4, background: { r: 200, g: 9, b: 9, alpha: 0.5 } } })
        .png()
        .toBuffer();
      const r = await convert('ok.png', png, 'image', 'pdf');
      assert.equal(r.status, 200, await r.clone().text());
    });

    await check('Large detailed image -> PDF stays within memory', async () => {
      const size = 6000;
      const tiff = await sharp({
        create: { width: size, height: size, channels: 3, noise: { type: 'gaussian', mean: 128, sigma: 20 } },
      })
        .tiff({ compression: 'jpeg' })
        .toBuffer();
      const { response } = await convertWhilePolling(server, 'large.tiff', tiff, 'image', 'pdf');
      assert.equal(response.status, 200, await response.clone().text());
    });

    await check('256-megapixel PNG rejected with 413', async () => {
      const huge = await sharp({ create: { width: 16000, height: 16000, channels: 3, background: 'white' }, limitInputPixels: false })
        .png()
        .toBuffer();
      const targets = [
        ['image', 'gif'],
        ['image', 'tiff'],
        ['image', 'pdf'],
        ['compressor', 'png'],
      ];
      for (const [type, target] of targets) {
        const r = await convert('huge.png', huge, type, target);
        assert.equal(r.status, 413, `${type} -> ${target}`);
      }
    });

    await check('DOCX -> TXT keeps text, DOCX bombs rejected and server survives', async () => {
      const paragraph = '<w:p><w:r><w:t>Hello docx</w:t></w:r></w:p>';
      const ok = await convert('ok.docx', createDocx(paragraph), 'document', 'txt');
      assert.equal(ok.status, 200, await ok.clone().text());
      const text = await (await fetch(`${api}${(await ok.json()).files[0].path}`)).text();
      assert.equal(text.trim(), 'Hello docx');

      // Over the unzip limit, then under it but too heavy to parse in the worker's heap
      const oversized = await convertWhilePolling(server, 'big.docx', createDocx(paragraph.repeat(1_500_000)), 'document', 'txt');
      assert.equal(oversized.response.status, 400);
      const heavy = await convertWhilePolling(server, 'heavy.docx', createDocx('<w:p/>'.repeat(7_000_000)), 'document', 'txt');
      assert.equal(heavy.response.status, 413, await heavy.response.clone().text());
      assert.equal((await fetch(`${api}/health`)).status, 200);
    });

    await check('Hostile HTML, SVG and TXT do not block other requests', async () => {
      const cases = [
        ['tags.html', '<svg>'.repeat(200_000), 'document', 'txt'],
        ['comments.html', '<!--'.repeat(250_000), 'document', 'txt'],
        ['paths.svg', `<svg xmlns="http://www.w3.org/2000/svg">${'<g><path d="M0 0L1 1"/></g>'.repeat(5_000)}</svg>`, 'compressor', 'svg'],
        ['long.txt', 'lorem ipsum dolor sit amet\n'.repeat(60_000), 'document', 'pdf'],
      ];
      for (const [name, data, type, target] of cases) {
        const { slowestMs } = await convertWhilePolling(server, name, data, type, target, { quality: 60 });
        assert.ok(slowestMs < 1000, `${name} blocked /health for ${slowestMs} ms`);
      }
    });

    await check('HTML -> TXT keeps visible text only', async () => {
      const html =
        '<html><head><title>x</title></head><body><!-- note --><H1>Title</H1><script>bad()</script><p>a &lt; b &amp; 1 < 2</p>one<br/>two</body></html>';
      const r = await convert('page.html', html, 'document', 'txt');
      assert.equal(r.status, 200, await r.clone().text());
      const text = await (await fetch(`${api}${(await r.json()).files[0].path}`)).text();
      assert.equal(text, 'Title\na < b & 1 < 2\none\ntwo');
    });

    await check('Playlists disguised as media cannot make the server open other URLs or files', async () => {
      const wavPath = path.join(tempDir, 'local.wav');
      fs.writeFileSync(wavPath, createWav());
      let hits = 0;
      const trap = http.createServer((_req, res) => {
        hits += 1;
        res.end();
      });
      await new Promise((resolve) => trap.listen(0, '127.0.0.1', resolve));
      try {
        const trapUrl = `http://127.0.0.1:${trap.address().port}/a.mp4`;
        for (const url of [trapUrl, `file:${wavPath.replace(/\\/g, '/')}`]) {
          const mpd = `<?xml version="1.0"?><MPD xmlns="urn:mpeg:dash:schema:mpd:2011" type="static" mediaPresentationDuration="PT1S" profiles="urn:mpeg:dash:profile:isoff-on-demand:2011"><Period><AdaptationSet mimeType="audio/mp4"><Representation id="1" bandwidth="1"><BaseURL>${url}</BaseURL></Representation></AdaptationSet></Period></MPD>`;
          assert.equal((await convert('song.mp3', mpd, 'audio', 'wav')).status, 400);
          assert.equal((await convert('icon.ico', mpd, 'image', 'png')).status, 400);
        }
        assert.equal(hits, 0, 'Server requested a URL named inside an uploaded file');
      } finally {
        trap.close();
      }
    });

    await check('Hostile archives are refused, clean up, and cannot reach server files', async () => {
      const text = strToU8('x');
      const make7z = (name, args) => {
        fs.writeFileSync(path.join(tempDir, 'secret.txt'), 'secret');
        execFileSync(path7za, ['a', '-bso0', '-bsp0', ...args, name, 'secret.txt'], { cwd: tempDir });
        return fs.readFileSync(path.join(tempDir, name));
      };
      // Kept small: if building these blocks this process for 5 s, the server closes the idle connection
      const zeros = zipSync({ 'a.bin': new Uint8Array(5 * 1024 * 1024) });
      const claimSize = (bytes) => {
        const zip = Buffer.from(zeros);
        zip.writeUInt32LE(bytes, 22);
        zip.writeUInt32LE(bytes, zip.indexOf('PK\x01\x02', 0, 'latin1') + 24);
        return zip;
      };

      const cases = [
        ['link.zip', zipSync({ passwd: [strToU8('/etc/passwd'), { os: 3, attrs: 0o120777 << 16 }] }), 400, /links/],
        ['bomb.zip', claimSize(600 * 1024 * 1024), 413, /500 MB/],
        ['liar.zip', claimSize(10), 400, /damaged/],
        ['many.zip', zipSync(Object.fromEntries(Array.from({ length: 10_001 }, (_, i) => [`${i}`, text]))), 413, /10,000/],
        ['locked.zip', make7z('locked.zip', ['-tzip', '-pabc']), 400, /password/],
        ['locked.7z', make7z('locked.7z', ['-pabc', '-mhe=on']), 400, /password/],
        ['empty.zip', zipSync({}), 400, /no files/],
        ['cut.7z', make7z('cut.7z', []).subarray(0, 60), 400, /damaged/],
        ['fake.zip', Buffer.from('not an archive'), 400, /not a valid/],
      ];
      for (const [name, data, status, message] of cases) {
        const r = await convert(name, data, 'archive', name.endsWith('.zip') ? '7z' : 'zip');
        const body = await r.text();
        assert.equal(r.status, status, `${name}: ${body}`);
        assert.match(body, message, name);
      }

      // Entries that try to leave the folder end up inside it
      const escape = await convert('escape.zip', zipSync({ '../../escaped.txt': text }), 'archive', '7z');
      assert.equal(escape.status, 200, await escape.clone().text());
      assert.ok(!fs.existsSync(path.join(__dirname, 'escaped.txt')) && !fs.existsSync(path.join(__dirname, '..', 'escaped.txt')));
      assert.deepEqual(fs.readdirSync(path.join(__dirname, 'uploads')).filter((name) => name.startsWith('archive_')), []);
    });

    await check('WAV -> FLAC and BMP/TGA -> PNG still work with input restrictions', async () => {
      const flac = await convert('tone.wav', createWav(), 'audio', 'flac');
      assert.equal(flac.status, 200, await flac.clone().text());

      // 2x2 uncompressed 24-bit images
      const bmp = Buffer.alloc(70);
      bmp.write('BM', 0);
      bmp.writeUInt32LE(70, 2);
      bmp.writeUInt32LE(54, 10);
      bmp.writeUInt32LE(40, 14);
      bmp.writeInt32LE(2, 18);
      bmp.writeInt32LE(2, 22);
      bmp.writeUInt16LE(1, 26);
      bmp.writeUInt16LE(24, 28);
      const tga = Buffer.alloc(18 + 12);
      tga[2] = 2;
      tga.writeUInt16LE(2, 12);
      tga.writeUInt16LE(2, 14);
      tga[16] = 24;
      for (const [name, data] of [['a.bmp', bmp], ['a.tga', tga]]) {
        const r = await convert(name, data, 'image', 'png');
        assert.equal(r.status, 200, `${name}: ${await r.clone().text()}`);
      }
    });
  } finally {
    await fs.promises.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
});
