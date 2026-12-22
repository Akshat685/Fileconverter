require('dotenv').config();
const express = require('express');
const multer = require('multer');
const fs = require('fs');
const fsPromises = fs.promises;
const path = require('path');
const crypto = require('crypto');
const cors = require('cors');
const imgToPDFModule = require('image-to-pdf');
const { execFile } = require('child_process');
const util = require('util');
const { fileTypeFromBuffer } = require('file-type');
const ffmpeg = require('fluent-ffmpeg');
const ffmpegPath = require('ffmpeg-static');
const sharp = require('sharp');
const { fromPath } = require('pdf2pic');
const sevenZip = require('node-7z');
const sevenBin = require('7zip-bin');
const { ZipArchive } = require('archiver');
const rateLimit = require('express-rate-limit');
const { optimize: optimizeSvg } = require('svgo');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const { Document, Packer, Paragraph, TextRun } = require('docx');
const { decodeWbmpToPng, decodeEpsToPng, extractTextFromDocument } = require('./converters');

if (ffmpegPath) {
  ffmpeg.setFfmpegPath(ffmpegPath);
  if (process.platform !== 'win32') {
    try {
      fs.chmodSync(ffmpegPath, 0o755);
    } catch {
      // Ignore if binary is on a read-only filesystem
    }
  }
}

if (process.platform !== 'win32' && sevenBin.path7za) {
  try {
    fs.chmodSync(sevenBin.path7za, 0o755);
  } catch (err) {
    console.warn('Could not chmod 7za binary:', err.message);
  }
}

const execFilePromise = util.promisify(execFile);

let imgToPDF = imgToPDFModule;
if (typeof imgToPDFModule !== 'function' && imgToPDFModule.default && typeof imgToPDFModule.default === 'function') {
  imgToPDF = imgToPDFModule.default;
}

let pdfParse = null;
try {
  const loaded = require('pdf-parse');
  if (typeof loaded === 'function') {
    pdfParse = loaded;
  }
} catch (err) {
  console.warn('pdf-parse initialization failed:', err.message);
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const app = express();
app.disable('x-powered-by');

const port = Number(process.env.PORT) || 5000;
const conversionTimeout = Math.max(5000, parseInt(process.env.CONVERSION_TIMEOUT, 10) || 120000);
const CONVERTED_FILE_TTL_MS = 15 * 60 * 1000;
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;

const uploadsDir = path.resolve(__dirname, 'uploads');
const convertedDir = path.resolve(__dirname, 'converted');

const SUPPORTED_COMPRESS_FORMATS = ['jpg', 'jpeg', 'png', 'gif', 'svg', 'pdf'];
const IMAGE_INPUT_FORMATS = ['bmp', 'eps', 'gif', 'ico', 'png', 'svg', 'tga', 'tiff', 'wbmp', 'webp', 'jpg', 'jpeg'];
const FFMPEG_DECODE_IMAGE_FORMATS = new Set(['bmp', 'ico', 'tga']);
const SHARP_IMAGE_OUTPUTS = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'tiff', 'avif'];
const DIRECT_IMAGE_TO_PDF_FORMATS = ['jpg', 'jpeg', 'png'];
const NATIVE_EBOOK_FORMATS = ['epub', 'fb2'];
const DISABLED_EBOOK_FORMATS = ['mobi', 'azw3', 'lit', 'lrf', 'pdb', 'tcr'];

const allFormats = [
  ...IMAGE_INPUT_FORMATS,
  'pdf', 'docx', 'txt', 'rtf', 'odt', 'doc', 'html', 'ppt', 'pptx', 'xlsx',
  'mp3', 'wav', 'aac', 'flac', 'ogg', 'opus', 'wma', 'aiff', 'm4v', 'mmf', '3g2',
  'mp4', 'avi', 'mov', 'webm', 'mkv', 'flv', 'wmv', '3gp', 'mpg', 'ogv',
  'zip', '7z',
  ...NATIVE_EBOOK_FORMATS,
];

const supportedFormats = {
  image: [...SHARP_IMAGE_OUTPUTS, 'pdf'],
  compressor: [...SUPPORTED_COMPRESS_FORMATS],
  pdfs: ['jpg', 'png', 'gif', 'docx', 'txt', 'rtf', 'odt'],
  audio: ['mp3', 'wav', 'aac', 'flac', 'ogg', 'opus', 'wma', 'aiff', 'm4v', 'mmf', '3g2'],
  video: ['mp4', 'avi', 'mov', 'webm', 'mkv', 'flv', 'wmv', '3gp', 'mpg', 'ogv'],
  document: ['docx', 'pdf', 'txt', 'rtf', 'odt'],
  archive: ['zip', '7z'],
  ebook: ['pdf', 'txt', 'docx', 'rtf', 'odt'],
};

function sanitizeBaseName(name) {
  const raw = path.basename(String(name || 'file'), path.extname(String(name || '')));
  const cleaned = raw
    .normalize('NFKD')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 64);
  return cleaned || 'converted';
}

function isPathInsideDir(candidatePath, baseDir) {
  const resolvedBase = path.resolve(baseDir);
  const resolvedCandidate = path.resolve(candidatePath);
  return resolvedCandidate.startsWith(resolvedBase + path.sep);
}

function resolveSafeConvertedPath(filename) {
  if (typeof filename !== 'string' || !filename.trim()) {
    throw new HttpError(400, 'Invalid filename.');
  }
  if (filename.includes('/') || filename.includes('\\') || filename.includes('\0') || filename.includes('..')) {
    throw new HttpError(400, 'Invalid filename.');
  }
  const baseName = path.basename(filename);
  if (baseName !== filename || baseName === '.' || baseName === '..') {
    throw new HttpError(400, 'Invalid filename.');
  }
  const resolved = path.resolve(convertedDir, baseName);
  if (!isPathInsideDir(resolved, convertedDir)) {
    throw new HttpError(400, 'Invalid filename.');
  }
  return resolved;
}

async function readUnpooledPdfUint8Array(inputPath) {
  const raw = await fsPromises.readFile(inputPath);
  // Copy into a dedicated ArrayBuffer so legacy pdf.js v1.10 never reads adjacent Node Buffer slab memory
  const copy = new Uint8Array(raw.byteLength);
  copy.set(raw);
  return copy;
}

function escapeXmlText(text) {
  return String(text || '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeRtfText(text) {
  let out = '';
  for (const ch of String(text || '')) {
    const code = ch.codePointAt(0);
    if (ch === '\\') out += '\\\\';
    else if (ch === '{') out += '\\{';
    else if (ch === '}') out += '\\}';
    else if (ch === '\n') out += '\\par\n';
    else if (ch === '\r') continue;
    else if (code > 127) {
      if (code <= 32767) {
        out += `\\u${code}?`;
      } else {
        const signed = code <= 65535 ? code - 65536 : 63;
        out += `\\u${signed}?`;
      }
    } else {
      out += ch;
    }
  }
  return out;
}

function withTimeout(promise, ms, onTimeout) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      if (typeof onTimeout === 'function') {
        try {
          onTimeout();
        } catch {
          // Ignore cleanup errors during abort
        }
      }
      reject(new HttpError(504, `Conversion timed out after ${Math.round(ms / 1000)} seconds.`));
    }, ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

async function checkDependencies() {
  const checks = [
    { name: 'poppler-utils', bin: 'pdftoppm', args: ['-v'] },
    { name: 'libvips', bin: 'vips', args: ['--version'] },
    { name: 'ghostscript', bin: 'gs', args: ['--version'] },
    { name: 'libreoffice', bin: 'soffice', args: ['--version'] },
  ];
  const results = {};

  for (const { name, bin, args } of checks) {
    try {
      await execFilePromise(bin, args, { timeout: 5000 });
      console.log(`${name} is available`);
      results[name] = true;
    } catch {
      console.warn(`${name} not found on PATH`);
      results[name] = false;
    }
  }

  for (const mod of ['file-type', 'image-to-pdf', 'fluent-ffmpeg', 'sharp', 'pdf2pic', 'node-7z', 'pdf-lib', 'docx']) {
    try {
      require(mod);
      results[mod] = true;
    } catch {
      console.warn(`${mod} module not found`);
      results[mod] = false;
    }
  }

  return results;
}

async function ensureDirectories() {
  await fsPromises.mkdir(uploadsDir, { recursive: true });
  await fsPromises.mkdir(convertedDir, { recursive: true });
}

const defaultOrigins =
  process.env.NODE_ENV === 'production'
    ? ['https://fileconverter-6uso.vercel.app']
    : [
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'http://localhost:4173',
        'http://127.0.0.1:4173',
        'https://fileconverter-6uso.vercel.app',
      ];

const envOrigins = process.env.FRONTEND_URL
  ? process.env.FRONTEND_URL.split(',').map((u) => u.trim()).filter(Boolean)
  : [];

const uniqueAllowedOrigins = [...new Set([...envOrigins, ...defaultOrigins])];

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin || uniqueAllowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new HttpError(403, 'Origin is not allowed by CORS policy.'));
    }
  },
  methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type'],
  credentials: true,
  optionsSuccessStatus: 204,
};

app.use(cors(corsOptions));

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

app.get('/', (req, res) => {
  res.status(200).json({
    message: 'File Converter Backend is running',
    version: '1.1.0',
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/test', (req, res) => {
  res.status(200).json({
    message: 'Server is running',
    timestamp: new Date().toISOString(),
  });
});

app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'OK',
    timestamp: new Date().toISOString(),
  });
});

const convertLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many conversion requests. Please wait a minute and try again.' },
});

const fileActionLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many file requests. Please wait a moment and try again.' },
});

const trackedStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (req, _file, cb) => {
    const storedName = crypto.randomBytes(16).toString('hex');
    if (!Array.isArray(req._trackedUploads)) req._trackedUploads = [];
    req._trackedUploads.push(path.resolve(uploadsDir, storedName));
    cb(null, storedName);
  },
});

const upload = multer({
  storage: trackedStorage,
  limits: {
    fileSize: 100 * 1024 * 1024,
    files: 5,
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().slice(1);
    if (allFormats.includes(ext)) {
      cb(null, true);
    } else if (DISABLED_EBOOK_FORMATS.includes(ext)) {
      cb(new HttpError(400, `Converting .${ext} requires desktop Calibre. EPUB and FB2 are supported natively.`), false);
    } else {
      cb(new HttpError(400, `Unsupported file type: .${ext || 'unknown'}.`), false);
    }
  },
});

async function validatePDF(inputPath) {
  let raw;
  try {
    raw = await fsPromises.readFile(inputPath);
  } catch {
    return { isValid: false, text: '' };
  }

  let isValid = false;
  try {
    await PDFDocument.load(raw, { ignoreEncryption: true });
    isValid = true;
  } catch (err) {
    console.error(`pdf-lib validation failed: ${err.message}`);
    return { isValid: false, text: '' };
  }

  // Prefer Poppler pdftotext (handles PDF 1.5-2.0 object streams natively)
  try {
    const { stdout } = await execFilePromise('pdftotext', [inputPath, '-'], {
      timeout: 15000,
      maxBuffer: 25 * 1024 * 1024,
    });
    return { isValid, text: stdout || '' };
  } catch {
    // Fall back to pdf-parse if pdftotext is unavailable
  }

  if (pdfParse) {
    try {
      const dataBuffer = await readUnpooledPdfUint8Array(inputPath);
      const data = await pdfParse(Buffer.from(dataBuffer.buffer, dataBuffer.byteOffset, dataBuffer.byteLength));
      return { isValid, text: data.text || '' };
    } catch (err) {
      console.warn(`pdf-parse fallback failed: ${err.message}`);
    }
  }

  return { isValid, text: '' };
}

async function createDocxFromText(text, outputPath) {
  const paragraphs = String(text || '')
    .split(/\r?\n+/)
    .filter((line) => line.trim())
    .map(
      (line) =>
        new Paragraph({
          children: [new TextRun({ text: line.trim(), size: 24 })],
          spacing: { after: 120 },
        })
    );

  const doc = new Document({
    sections: [
      {
        properties: {},
        children:
          paragraphs.length > 0
            ? paragraphs
            : [new Paragraph({ children: [new TextRun('(No text content found)')] })],
      },
    ],
  });
  const buffer = await Packer.toBuffer(doc);
  await fsPromises.writeFile(outputPath, buffer);
}

async function createOdtFromText(text, outputPath) {
  await new Promise((resolve, reject) => {
    const output = fs.createWriteStream(outputPath);
    const archive = new ZipArchive({ zlib: { level: 9 } });

    output.on('close', resolve);
    output.on('error', reject);
    archive.on('error', reject);

    archive.pipe(output);
    archive.append('application/vnd.oasis.opendocument.text', { name: 'mimetype', store: true });

    const lines = String(text || '')
      .split(/\r?\n/)
      .map((line) => `<text:p>${escapeXmlText(line)}</text:p>`)
      .join('');

    const contentXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0">
  <office:body>
    <office:text>${lines}</office:text>
  </office:body>
</office:document-content>`;

    const manifestXml = `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0">
  <manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
</manifest:manifest>`;

    archive.append(contentXml, { name: 'content.xml' });
    archive.append(manifestXml, { name: 'META-INF/manifest.xml' });
    archive.finalize();
  });
}

async function createPdfFromText(text, outputPath) {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontSize = 11;
  const margin = 48;
  const lineHeight = 16;

  let page = pdfDoc.addPage([612, 792]);
  const { width, height } = page.getSize();
  const maxWidth = width - margin * 2;
  let y = height - margin;

  const sanitizeForWinAnsi = (line) => line.replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');
  const paragraphs = String(text || '').split(/\r?\n/);

  for (const rawParagraph of paragraphs) {
    const words = sanitizeForWinAnsi(rawParagraph).split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      y -= lineHeight;
      if (y < margin) {
        page = pdfDoc.addPage([612, 792]);
        y = height - margin;
      }
      continue;
    }

    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        if (current) {
          page.drawText(current, { x: margin, y, size: fontSize, font, color: rgb(0.08, 0.08, 0.08) });
          y -= lineHeight;
          if (y < margin) {
            page = pdfDoc.addPage([612, 792]);
            y = height - margin;
          }
        }
        current = word;
      }
    }
    if (current) {
      page.drawText(current, { x: margin, y, size: fontSize, font, color: rgb(0.08, 0.08, 0.08) });
      y -= lineHeight;
      if (y < margin) {
        page = pdfDoc.addPage([612, 792]);
        y = height - margin;
      }
    }
  }

  const pdfBytes = await pdfDoc.save();
  await fsPromises.writeFile(outputPath, pdfBytes);
}

async function writeTextAsFormat(text, outputPath, format) {
  if (format === 'txt') {
    await fsPromises.writeFile(outputPath, text, 'utf8');
  } else if (format === 'docx') {
    await createDocxFromText(text, outputPath);
  } else if (format === 'rtf') {
    const rtf = `{\\rtf1\\ansi\\ansicpg1252\\deff0\\nouicompat{\\fonttbl{\\f0\\fnil\\fcharset0 Calibri;}}\n\\f0\\fs22 ${escapeRtfText(text)}\n}`;
    await fsPromises.writeFile(outputPath, rtf, 'utf8');
  } else if (format === 'odt') {
    await createOdtFromText(text, outputPath);
  } else if (format === 'pdf') {
    await createPdfFromText(text, outputPath);
  } else {
    throw new HttpError(400, `Unsupported document output format: ${format}.`);
  }
}

async function compressPDF(inputPath, outputPath, quality = 80, displayName = 'file.pdf') {
  const { isValid } = await validatePDF(inputPath);
  if (!isValid) {
    throw new HttpError(400, `Invalid or corrupted PDF file: ${displayName}.`);
  }

  try {
    const pdfSetting = quality >= 80 ? 'prepress' : quality >= 60 ? 'printer' : 'screen';
    await execFilePromise('gs', [
      '-sDEVICE=pdfwrite',
      '-dCompatibilityLevel=1.4',
      `-dPDFSETTINGS=/${pdfSetting}`,
      '-dNOPAUSE',
      '-dQUIET',
      '-dBATCH',
      `-sOutputFile=${outputPath}`,
      inputPath,
    ]);
    await fsPromises.access(outputPath);
    return;
  } catch (gsErr) {
    console.warn(`Ghostscript unavailable, using pdf-lib fallback: ${gsErr.message}`);
  }

  const inputData = await readUnpooledPdfUint8Array(inputPath);
  const srcDoc = await PDFDocument.load(inputData);
  const pdfDoc = await PDFDocument.create();
  const pages = await pdfDoc.copyPages(srcDoc, srcDoc.getPageIndices());
  pages.forEach((page) => pdfDoc.addPage(page));
  const compressedBytes = await pdfDoc.save({ useObjectStreams: true });
  await fsPromises.writeFile(outputPath, compressedBytes);
}

async function decodeSpecialImageToPng(inputPath, inputExt, displayName) {
  const cleanExt = inputExt.toLowerCase();
  const tempPng = path.join(uploadsDir, `decode_${crypto.randomUUID()}.png`);

  if (FFMPEG_DECODE_IMAGE_FORMATS.has(cleanExt)) {
    if (!ffmpegPath) {
      throw new HttpError(500, `Image decoder unavailable for .${cleanExt}.`);
    }
    try {
      // TGA has no magic signature, so explicitly pass the input demuxer for extensionless Multer temp files
      const ffArgs =
        cleanExt === 'tga'
          ? ['-y', '-loglevel', 'error', '-f', 'image2', '-vcodec', 'targa', '-i', inputPath, tempPng]
          : ['-y', '-loglevel', 'error', '-i', inputPath, tempPng];
      await execFilePromise(ffmpegPath, ffArgs, {
        timeout: 20000,
      });
      return tempPng;
    } catch {
      await cleanupFiles([tempPng]);
      throw new HttpError(400, `Unable to decode "${displayName}". Ensure it is a valid .${cleanExt.toUpperCase()} image.`);
    }
  }

  if (cleanExt === 'wbmp') {
    try {
      await decodeWbmpToPng(inputPath, tempPng);
      return tempPng;
    } catch (err) {
      await cleanupFiles([tempPng]);
      throw new HttpError(400, `Unable to decode WBMP "${displayName}": ${err.message}`);
    }
  }

  if (cleanExt === 'eps') {
    try {
      await execFilePromise(
        'gs',
        ['-dSAFER', '-dBATCH', '-dNOPAUSE', '-dEPSCrop', '-sDEVICE=png16m', '-r150', `-sOutputFile=${tempPng}`, inputPath],
        { timeout: 25000 }
      );
      await fsPromises.access(tempPng);
      return tempPng;
    } catch {
      await cleanupFiles([tempPng]);
    }
    try {
      await decodeEpsToPng(inputPath, tempPng);
      return tempPng;
    } catch (err) {
      await cleanupFiles([tempPng]);
      throw new HttpError(400, `Unable to convert EPS "${displayName}": ${err.message}`);
    }
  }

  return null;
}

async function convertImageToPDF(inputPath, outputPath, displayName = 'image') {
  let imagePathForPdf = inputPath;
  let tempRasterPath = null;
  let tempDecodedPath = null;
  const inputExt = path.extname(displayName).toLowerCase().slice(1);

  try {
    if (FFMPEG_DECODE_IMAGE_FORMATS.has(inputExt) || inputExt === 'wbmp' || inputExt === 'eps') {
      tempDecodedPath = await decodeSpecialImageToPng(inputPath, inputExt, displayName);
      if (tempDecodedPath) imagePathForPdf = tempDecodedPath;
    } else {
      const buffer = await fsPromises.readFile(inputPath);
      const detected = await fileTypeFromBuffer(buffer);
      const isSvgText = !detected && /^\s*(<\?xml[\s\S]*?)?<svg[\s>]/i.test(buffer.toString('utf8', 0, 512));

      if (!detected && !isSvgText) {
        throw new HttpError(400, `Invalid or unsupported image file: ${displayName}.`);
      }

      if (!detected || !DIRECT_IMAGE_TO_PDF_FORMATS.includes(detected.ext.toLowerCase())) {
        tempRasterPath = path.join(uploadsDir, `raster_${crypto.randomUUID()}.png`);
        await sharp(inputPath).png().toFile(tempRasterPath);
        imagePathForPdf = tempRasterPath;
      }
    }

    await new Promise((resolve, reject) => {
      const pdfStream = fs.createWriteStream(outputPath);
      pdfStream.on('finish', resolve);
      pdfStream.on('error', (err) => reject(new Error(`Failed to write PDF: ${err.message}`)));
      try {
        imgToPDF([imagePathForPdf], 'A4').pipe(pdfStream);
      } catch (err) {
        reject(err);
      }
    });
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(400, `Failed to convert "${displayName}" to PDF: ${err.message}`);
  } finally {
    await cleanupFiles([tempRasterPath, tempDecodedPath]);
  }
}

async function convertImage(inputPath, outputPath, format, displayName) {
  const inputExt = path.extname(displayName).toLowerCase().slice(1);
  if (SHARP_IMAGE_OUTPUTS.includes(format)) {
    let sourcePath = inputPath;
    let tempDecoded = null;
    try {
      if (FFMPEG_DECODE_IMAGE_FORMATS.has(inputExt) || inputExt === 'wbmp' || inputExt === 'eps') {
        tempDecoded = await decodeSpecialImageToPng(inputPath, inputExt, displayName);
        if (tempDecoded) sourcePath = tempDecoded;
      }
      await sharp(sourcePath).toFormat(format).toFile(outputPath);
    } catch (err) {
      if (err instanceof HttpError) throw err;
      throw new HttpError(400, `Unable to convert "${displayName}" to ${format.toUpperCase()}. Ensure the file is a valid image.`);
    } finally {
      await cleanupFiles([tempDecoded]);
    }
  } else if (format === 'pdf') {
    await convertImageToPDF(inputPath, outputPath, displayName);
  } else {
    throw new HttpError(400, `Unsupported image output format: ${format}.`);
  }
}

async function convertPdfToImage(inputPath, outputPath, format, displayName) {
  const { isValid } = await validatePDF(inputPath);
  if (!isValid) {
    throw new HttpError(400, `Invalid or corrupted PDF file: ${displayName}.`);
  }

  const tempBase = path.join(convertedDir, `poppler_${crypto.randomUUID()}`);
  try {
    if (format === 'gif') {
      const tempPngPath = `${tempBase}.png`;
      await execFilePromise('pdftoppm', ['-png', '-singlefile', inputPath, tempBase]);
      await sharp(tempPngPath).gif().toFile(outputPath);
      await cleanupFiles([tempPngPath]);
      return;
    }

    const formatOption = format === 'jpg' ? '-jpeg' : `-${format}`;
    await execFilePromise('pdftoppm', [formatOption, '-singlefile', inputPath, tempBase]);
    const generatedExt = format === 'jpg' ? 'jpg' : format;
    const generatedPath = `${tempBase}.${generatedExt}`;
    await fsPromises.rename(generatedPath, outputPath);
    return;
  } catch (popplerErr) {
    console.warn(`Poppler failed, trying pdf2pic fallback: ${popplerErr.message}`);
    await cleanupFiles([`${tempBase}.png`, `${tempBase}.jpg`, `${tempBase}.jpeg`]);
  }

  try {
    const tempFilename = `pdf2pic_${crypto.randomUUID()}`;
    const converter = fromPath(inputPath, {
      density: 150,
      saveFilename: tempFilename,
      savePath: convertedDir,
      format: format === 'gif' ? 'png' : format,
      width: 1200,
      height: 1600,
    });
    const result = await converter(1);
    if (!result || !result.path) {
      throw new Error('pdf2pic returned no output.');
    }
    if (format === 'gif') {
      await sharp(result.path).gif().toFile(outputPath);
      await cleanupFiles([result.path]);
    } else {
      await fsPromises.rename(result.path, outputPath);
    }
  } catch (pdf2picErr) {
    console.error(`pdf2pic fallback failed: ${pdf2picErr.message}`);
    throw new HttpError(500, 'PDF to image conversion failed on the server.');
  }
}

async function convertPdf(inputPath, outputPath, format, displayName) {
  const inputExt = path.extname(displayName).toLowerCase().slice(1);
  if (inputExt !== 'pdf') {
    throw new HttpError(400, `Expected a PDF file for this conversion, received .${inputExt || 'unknown'}.`);
  }

  if (['jpg', 'png', 'gif'].includes(format)) {
    await convertPdfToImage(inputPath, outputPath, format, displayName);
    return;
  }

  const { isValid, text } = await validatePDF(inputPath);
  if (!isValid) {
    throw new HttpError(400, `Invalid or corrupted PDF file: ${displayName}.`);
  }
  if (!text.trim()) {
    throw new HttpError(400, `No extractable text found in "${displayName}". Scanned/image-only PDFs can be converted to PNG/JPG/GIF.`);
  }
  await writeTextAsFormat(text, outputPath, format);
}

async function convertDocument(inputPath, outputPath, format, displayName) {
  const inputExt = path.extname(displayName).toLowerCase().slice(1);

  if (IMAGE_INPUT_FORMATS.includes(inputExt)) {
    if (format !== 'pdf') {
      throw new HttpError(400, `Image to ${format.toUpperCase()} is not supported under document conversion.`);
    }
    await convertImageToPDF(inputPath, outputPath, displayName);
    return;
  }

  if (inputExt === format) {
    throw new HttpError(400, `Source and target format are both ${format.toUpperCase()}. Choose a different output format.`);
  }

  if (inputExt === 'pdf') {
    await convertPdf(inputPath, outputPath, format, displayName);
    return;
  }

  if (inputExt === 'txt') {
    const content = await fsPromises.readFile(inputPath, 'utf8');
    if (!content.trim()) {
      throw new HttpError(400, `"${displayName}" is empty.`);
    }
    await writeTextAsFormat(content, outputPath, format);
    return;
  }

  // Try LibreOffice headless first when installed (highest layout fidelity)
  if (!NATIVE_EBOOK_FORMATS.includes(inputExt)) {
    try {
      const loOutDir = path.join(convertedDir, `lo_${crypto.randomUUID()}`);
      await fsPromises.mkdir(loOutDir, { recursive: true });
      try {
        await execFilePromise('soffice', ['--headless', '--convert-to', format, '--outdir', loOutDir, inputPath], {
          timeout: 60000,
        });
        const loFiles = await fsPromises.readdir(loOutDir);
        const match = loFiles.find((name) => name.toLowerCase().endsWith(`.${format}`));
        if (!match) throw new Error('LibreOffice did not produce an output file.');
        await fsPromises.rename(path.join(loOutDir, match), outputPath);
        return;
      } finally {
        await fsPromises.rm(loOutDir, { recursive: true, force: true }).catch(() => {});
      }
    } catch (loErr) {
      if (loErr && loErr.code !== 'ENOENT') {
        console.warn(`LibreOffice conversion attempt failed: ${loErr.message}`);
      }
    }
  }

  // Pure-JS text extraction fallback (supports TXT, DOCX, DOC, RTF, ODT, HTML, PPTX, PPT, XLSX, EPUB, FB2)
  try {
    const extracted = await extractTextFromDocument(inputPath, inputExt);
    if (!extracted || !extracted.trim()) {
      throw new HttpError(400, `No readable text found in "${displayName}".`);
    }
    await writeTextAsFormat(extracted, outputPath, format);
    return;
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(400, `Failed to convert "${displayName}" to ${format.toUpperCase()}: ${err.message}`);
  }
}

async function convertMedia(inputPath, outputPath, format) {
  let command;
  const job = new Promise((resolve, reject) => {
    command = ffmpeg(inputPath).toFormat(format);
    if (format === 'flv') {
      // FLV only supports 11025, 22050, or 44100 Hz audio (fixes 8 kHz 3GP/AMR inputs)
      command = command.audioFrequency(44100);
    }
    command
      .on('end', () => resolve())
      .on('error', (err) => reject(new HttpError(400, `Media conversion failed: ${err.message}`)))
      .save(outputPath);
  });
  return withTimeout(job, conversionTimeout, () => {
    if (command && typeof command.kill === 'function') {
      command.kill('SIGKILL');
    }
  });
}

async function convertArchive(inputPath, outputPath, format, displayName) {
  if (format === 'zip') {
    const entryName = path.basename(displayName || 'file');
    return new Promise((resolve, reject) => {
      const output = fs.createWriteStream(outputPath);
      const archive = new ZipArchive({ zlib: { level: 9 } });
      output.on('close', resolve);
      output.on('error', reject);
      archive.on('error', (err) => reject(new Error(`Archive conversion failed: ${err.message}`)));
      archive.pipe(output);
      archive.file(inputPath, { name: entryName });
      archive.finalize();
    });
  }

  if (format === '7z') {
    return new Promise((resolve, reject) => {
      const stream = sevenZip.add(outputPath, inputPath, { $bin: sevenBin.path7za, $raw: ['-t7z'] });
      stream.on('end', resolve);
      stream.on('error', (err) => reject(new Error(`Archive conversion failed: ${err.message}`)));
    });
  }

  throw new HttpError(400, `Unsupported archive format: ${format}.`);
}

function minifySvgContent(svgText) {
  try {
    const result = optimizeSvg(svgText, {
      multipass: true,
      plugins: ['preset-default', 'removeScriptElement'],
    });
    if (result && typeof result.data === 'string' && result.data.trim()) {
      return result.data;
    }
  } catch (err) {
    console.warn(`SVGO optimization fallback: ${err.message}`);
  }
  const minified = svgText
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/>\s+</g, '><')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return minified.length < svgText.length ? minified : svgText;
}

async function verifyNoDisguisedExecutable(inputPath, ext) {
  const checked = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'tiff', 'avif', 'pdf', 'zip', '7z']);
  if (!checked.has(ext)) return;
  const buf = await fsPromises.readFile(inputPath).catch(() => null);
  if (!buf || buf.byteLength === 0) return;
  const detected = await fileTypeFromBuffer(buf).catch(() => null);
  if (!detected) return;
  if (['exe', 'dll', 'msi', 'elf', 'macho', 'deb', 'rpm'].includes(detected.ext.toLowerCase())) {
    throw new HttpError(400, `Uploaded file contents do not match .${ext} format.`);
  }
}

async function convertCompressor(inputPath, outputPath, format, quality = 80, displayName = 'file') {
  const normalized = format.toLowerCase();
  const clampedQuality = Math.min(100, Math.max(10, Number(quality) || 80));

  if (!SUPPORTED_COMPRESS_FORMATS.includes(normalized)) {
    throw new HttpError(400, 'Compression is only supported for JPG, JPEG, PNG, GIF, SVG, or PDF files.');
  }

  if (normalized === 'pdf') {
    await compressPDF(inputPath, outputPath, clampedQuality, displayName);
    return;
  }

  if (normalized === 'svg') {
    const raw = await fsPromises.readFile(inputPath, 'utf8');
    if (!/<svg[\s>]/i.test(raw)) {
      throw new HttpError(400, `Invalid SVG file: ${displayName}.`);
    }
    const output = minifySvgContent(raw);
    await fsPromises.writeFile(outputPath, output, 'utf8');
    return;
  }

  try {
    const image = sharp(inputPath);
    if (normalized === 'jpg' || normalized === 'jpeg') {
      await image.jpeg({ quality: clampedQuality }).toFile(outputPath);
    } else if (normalized === 'png') {
      await image.png({ quality: clampedQuality, compressionLevel: 9 }).toFile(outputPath);
    } else if (normalized === 'gif') {
      await image.gif({ colours: clampedQuality >= 80 ? 256 : clampedQuality >= 60 ? 128 : 64 }).toFile(outputPath);
    }
  } catch {
    throw new HttpError(400, `Failed to compress "${displayName}". Ensure it is a valid ${normalized.toUpperCase()} file.`);
  }
}

async function cleanupFiles(filePaths) {
  for (const filePath of filePaths) {
    if (!filePath) continue;
    try {
      await fsPromises.unlink(filePath);
    } catch (err) {
      if (err.code !== 'ENOENT') {
        console.warn(`Failed to clean up temp file: ${err.message}`);
      }
    }
  }
}

app.post('/api/convert', convertLimiter, upload.array('files', 5), async (req, res, next) => {
  const files = req.files || [];
  const uploadedPaths = [
    ...new Set([
      ...(Array.isArray(req._trackedUploads) ? req._trackedUploads : []),
      ...files.map((f) => path.resolve(f.path)),
    ]),
  ].filter((p) => isPathInsideDir(p, uploadsDir));
  const createdOutputs = [];

  try {
    await ensureDirectories();

    let formats;
    try {
      formats = JSON.parse(req.body.formats || '[]');
      if (!Array.isArray(formats)) throw new Error('formats must be an array');
    } catch {
      throw new HttpError(400, 'Invalid formats data. Please provide valid JSON array.');
    }

    if (files.length === 0) {
      throw new HttpError(400, 'No files uploaded.');
    }
    if (files.length > 5) {
      throw new HttpError(400, 'Maximum 5 files allowed.');
    }
    if (files.length !== formats.length) {
      throw new HttpError(400, `Mismatch between files (${files.length}) and formats (${formats.length}).`);
    }

    const outputFiles = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const formatInfo = formats[i] || {};
      const inputExt = path.extname(file.originalname).toLowerCase().slice(1);
      const outputExt = String(formatInfo.target || '').toLowerCase().split(' ')[0];
      const conversionType = String(formatInfo.type || '').toLowerCase();

      if (!conversionType || !outputExt) {
        throw new HttpError(400, 'Invalid format information: type and target are required.');
      }
      if (!Object.prototype.hasOwnProperty.call(supportedFormats, conversionType)) {
        throw new HttpError(400, `Unsupported conversion type: ${conversionType}.`);
      }
      if (!supportedFormats[conversionType].includes(outputExt)) {
        throw new HttpError(
          400,
          `Unsupported output format: ${outputExt} for type ${conversionType}. Supported formats: ${supportedFormats[conversionType].join(', ')}`
        );
      }
      if (!allFormats.includes(inputExt)) {
        throw new HttpError(400, `Unsupported input format: ${inputExt}.`);
      }

      const inputPath = path.resolve(file.path);
      await verifyNoDisguisedExecutable(inputPath, inputExt);
      const safeDisplayBase = sanitizeBaseName(file.originalname);
      const internalFilename = `${safeDisplayBase}_${crypto.randomUUID().slice(0, 8)}.${outputExt}`;
      const outputPath = path.resolve(convertedDir, internalFilename);
      if (!isPathInsideDir(outputPath, convertedDir)) {
        throw new HttpError(400, 'Invalid output path.');
      }

      const displayOutputName = `${safeDisplayBase}.${outputExt}`;

      try {
        await withTimeout(
          (async () => {
            switch (conversionType) {
              case 'image':
                await convertImage(inputPath, outputPath, outputExt, file.originalname);
                break;
              case 'compressor': {
                const quality = typeof formatInfo.quality === 'number' ? formatInfo.quality : 80;
                await convertCompressor(inputPath, outputPath, outputExt, quality, file.originalname);
                break;
              }
              case 'pdfs':
                await convertPdf(inputPath, outputPath, outputExt, file.originalname);
                break;
              case 'audio':
              case 'video':
                await convertMedia(inputPath, outputPath, outputExt);
                break;
              case 'document':
                await convertDocument(inputPath, outputPath, outputExt, file.originalname);
                break;
              case 'ebook':
                await convertDocument(inputPath, outputPath, outputExt, file.originalname);
                break;
              case 'archive':
                await convertArchive(inputPath, outputPath, outputExt, file.originalname);
                break;
              default:
                throw new HttpError(400, `Unsupported conversion type: ${conversionType}.`);
            }
          })(),
          conversionTimeout
        );
      } catch (err) {
        await cleanupFiles([outputPath]);
        throw err;
      }

      createdOutputs.push(outputPath);
      outputFiles.push({
        name: displayOutputName,
        path: `/converted/${internalFilename}`,
        originalName: path.basename(file.originalname),
      });
    }

    res.json({ files: outputFiles });
  } catch (error) {
    if (createdOutputs.length > 0) {
      await cleanupFiles(createdOutputs);
    }
    next(error);
  } finally {
    await cleanupFiles(uploadedPaths);
  }
});

app.get('/converted/:filename', fileActionLimiter, async (req, res, next) => {
  try {
    const filePath = resolveSafeConvertedPath(req.params.filename);
    try {
      await fsPromises.access(filePath);
    } catch {
      throw new HttpError(404, 'Converted file not found.');
    }

    res.download(filePath, path.basename(filePath), (err) => {
      if (err) {
        console.error('Error sending converted file:', err.message);
        if (!res.headersSent) {
          res.status(500).json({ error: 'Failed to send converted file.' });
        }
      }
    });
  } catch (err) {
    next(err);
  }
});

app.delete('/api/delete/:filename', fileActionLimiter, async (req, res, next) => {
  try {
    const filePath = resolveSafeConvertedPath(req.params.filename);
    try {
      await fsPromises.access(filePath);
    } catch {
      throw new HttpError(404, 'Converted file not found.');
    }
    await cleanupFiles([filePath]);
    res.status(200).json({ message: 'Converted file deleted successfully.' });
  } catch (err) {
    next(err);
  }
});

setInterval(async () => {
  try {
    const now = Date.now();
    for (const dir of [convertedDir, uploadsDir]) {
      const files = await fsPromises.readdir(dir).catch(() => []);
      for (const file of files) {
        const filePath = path.join(dir, file);
        const stats = await fsPromises.stat(filePath).catch(() => null);
        if (stats && stats.isFile() && now - stats.mtimeMs > CONVERTED_FILE_TTL_MS) {
          await cleanupFiles([filePath]);
        }
      }
    }
  } catch (err) {
    console.error('Periodic cleanup error:', err.message);
  }
}, CLEANUP_INTERVAL_MS).unref();

app.use((err, req, res, _next) => {
  const orphanSet = new Set();
  if (Array.isArray(req._trackedUploads)) {
    req._trackedUploads.forEach((p) => orphanSet.add(path.resolve(p)));
  }
  if (Array.isArray(req.files)) {
    req.files.forEach((f) => orphanSet.add(path.resolve(f.path)));
  }
  if (orphanSet.size > 0) {
    const safeOrphans = [...orphanSet].filter((p) => isPathInsideDir(p, uploadsDir));
    cleanupFiles(safeOrphans).catch(() => {});
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'File exceeds the 100 MB per-file limit.' });
    }
    if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({ error: 'Maximum 5 files allowed per request.' });
    }
    return res.status(400).json({ error: err.message });
  }

  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message });
  }

  console.error('Unhandled server error:', err.message);
  return res.status(500).json({ error: 'Internal server error.' });
});

async function startServer() {
  await ensureDirectories();
  const deps = await checkDependencies();
  if (!deps['poppler-utils']) {
    console.warn('Note: poppler-utils not installed; PDF-to-image uses pdf2pic fallback.');
  }
  if (!deps.ghostscript) {
    console.warn('Note: ghostscript not installed; PDF compression uses pdf-lib fallback.');
  }
  app.listen(port, () => {
    console.log(`Server running on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
