require('dotenv').config();
const express = require('express');
const multer = require('multer');
const fs = require('fs');
const fsPromises = fs.promises;
const path = require('path');
const crypto = require('crypto');
const cors = require('cors');
const { execFile } = require('child_process');
const util = require('util');
const { pipeline } = require('stream/promises');
const { fileTypeFromBuffer } = require('file-type');
const ffmpeg = require('fluent-ffmpeg');
const ffmpegPath = require('ffmpeg-static');
const sharp = require('sharp');
const { fromPath } = require('pdf2pic');
const sevenBin = require('7zip-bin');
const { ZipArchive } = require('archiver');
const rateLimit = require('express-rate-limit');
const { convertArchive } = require('./archives');
const { HttpError } = require('./httpError');
const { runDocumentTask } = require('./documentWorker');
const { currentJobSignal, runConversion, throwIfJobStopped } = require('./jobs');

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

const execFileAsync = util.promisify(execFile);
// Programs started during a conversion are stopped together with it
const execFilePromise = (bin, args, options = {}) => execFileAsync(bin, args, { ...options, signal: currentJobSignal() });

const app = express();
app.disable('x-powered-by');
// Number of proxies in front of this server. Rate limits need it to tell visitors apart, but too high a
// number lets a visitor fake their address, so it stays 0 unless the host is known to use proxies.
const trustedProxyHops = Math.max(0, parseInt(process.env.TRUST_PROXY_HOPS, 10) || 0);
app.set('trust proxy', trustedProxyHops);

const port = Number(process.env.PORT) || 5000;
const conversionTimeout = Math.max(5000, parseInt(process.env.CONVERSION_TIMEOUT, 10) || 120000);
// Uploads being received, waiting, or converting. Each can hold up to 500 MB on disk.
const MAX_PENDING_REQUESTS = Math.max(1, parseInt(process.env.MAX_PENDING_REQUESTS, 10) || 10);
const CONVERTED_FILE_TTL_MS = 15 * 60 * 1000;
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;

const uploadsDir = path.resolve(__dirname, 'uploads');
const convertedDir = path.resolve(__dirname, 'converted');

const SUPPORTED_COMPRESS_FORMATS = ['jpg', 'jpeg', 'png', 'gif', 'svg', 'pdf'];
const IMAGE_INPUT_FORMATS = ['bmp', 'eps', 'gif', 'ico', 'png', 'svg', 'tga', 'tiff', 'wbmp', 'webp', 'jpg', 'jpeg'];
const FFMPEG_DECODE_IMAGE_FORMATS = new Set(['bmp', 'ico', 'tga']);
const SHARP_IMAGE_OUTPUTS = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'tiff', 'avif'];

// Decoding cost grows with pixels, not file size: a 777 KB PNG can hold 256 megapixels.
const MAX_IMAGE_PIXELS = 50_000_000;
// These encoders hold the whole image in memory instead of streaming it
const MAX_BUFFERED_IMAGE_PIXELS = 16_000_000;
const BUFFERED_IMAGE_OUTPUTS = new Set(['gif', 'webp', 'avif']);
// Animations are processed frame by frame, so this total limits time rather than memory
const MAX_ANIMATION_PIXELS = 100_000_000;
const ANIMATED_IMAGE_FORMATS = new Set(['gif', 'webp']);
const MAX_PDF_PNG_BYTES = 8 * 1024 * 1024;
const PDF_RENDER_DPI = 150;
const MAX_PDF_IMAGE_PAGES = 50;
// Results are held in browser memory, so this keeps large ZIPs manageable
const MAX_PDF_IMAGES_BYTES = 200 * 1024 * 1024;

// FFmpeg picks a demuxer from file contents. Without these lists, a playlist (such as DASH) renamed
// to .mp3 makes the server open whatever URLs or local files it names.
const FFMPEG_MEDIA_INPUTS =
  'mov,mp4,m4a,3gp,3g2,mj2,mp3,wav,w64,aac,flac,ogg,asf,aiff,avi,matroska,webm,flv,mpeg,mpegts,mmf,m4v,mpegvideo';
const FFMPEG_IMAGE_INPUTS = 'bmp_pipe,ico,image2,png_pipe,jpeg_pipe';
const ffmpegInputGuards = (formats) => ['-protocol_whitelist', 'file', '-format_whitelist', formats];

// FFmpeg names for formats whose muxer is not called the same as the file extension
const MEDIA_MUXERS = { aac: 'adts', wma: 'asf', wmv: 'asf', mkv: 'matroska', mpg: 'mpeg' };
const AUDIO_ONLY_OUTPUTS = new Set(['mp3', 'wav', 'aac', 'flac', 'ogg', 'opus', 'wma', 'aiff']);
const COVER_ART_OUTPUTS = new Set(['mp3', 'flac', 'aiff']);
// These containers can usually share the same video data, so it is copied without re-encoding
const COPYABLE_CONTAINERS = new Set(['mp4', 'mov', 'mkv']);
// Every extra thread buffers more frames. One thread takes a 1080p MP4 from 984 MB to about 195 MB.
const FFMPEG_THREADS = String(Math.max(1, parseInt(process.env.FFMPEG_THREADS, 10) || 1));
// Fits inside 1920 x 1920 without enlarging, and keeps both sides even as these encoders require
const LIMIT_TO_1080P =
  "scale='trunc(iw*min(1,1920/max(iw,ih))/2)*2':'trunc(ih*min(1,1920/max(iw,ih))/2)*2'";
const H264_OPTIONS = ['-c:v', 'libx264', '-preset', 'veryfast', '-x264-params', 'rc-lookahead=10', '-pix_fmt', 'yuv420p'];
const VP8_OPTIONS = ['-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', '8', '-crf', '20', '-b:v', '6M', '-pix_fmt', 'yuv420p'];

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

/** Keeps letters of every language, and replaces only what is unsafe or not allowed in a file name. */
function sanitizeBaseName(name) {
  const raw = path.basename(String(name || 'file'), path.extname(String(name || '')));
  const cleaned = raw
    .normalize('NFC')
    // Invisible characters can disguise a name, but Hindi and other scripts need the two joiners
    .replace(/(?![\u200c\u200d])[\p{C}<>:"/\\|?*]+/gu, '_')
    .replace(/^[.\s]+|[.\s]+$/g, '');
  return [...cleaned].slice(0, 64).join('').trim() || 'converted';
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

const imageTimeout = { seconds: Math.ceil(conversionTimeout / 1000) };

/** Opens a still image, turned upright if the camera stored a rotation. */
function openImage(inputPath, maxPixels = MAX_IMAGE_PIXELS) {
  return sharp(inputPath, { limitInputPixels: maxPixels }).timeout(imageTimeout).autoOrient();
}

/** Opens every frame of an animation. Returns null for still images. */
async function openAnimation(inputPath, displayName) {
  const { pages = 1, width, height } = await sharp(inputPath, { limitInputPixels: false }).metadata();
  if (pages < 2) return null;
  if (width * height > MAX_BUFFERED_IMAGE_PIXELS || width * height * pages > MAX_ANIMATION_PIXELS) {
    throw new HttpError(413, `The animation in "${displayName}" is too large. Try fewer frames or a smaller size.`);
  }
  return sharp(inputPath, { animated: true, limitInputPixels: MAX_ANIMATION_PIXELS }).timeout(imageTimeout);
}

/** Huffman optimisation makes JPEGs smaller but buffers the whole image, so large ones go without it. */
async function toJpeg(image, options = {}) {
  const { width, height } = await image.metadata();
  // JPEG has no transparency, and see-through areas would turn black
  return image.flatten({ background: '#ffffff' }).jpeg({ ...options, optimiseCoding: width * height <= MAX_BUFFERED_IMAGE_PIXELS });
}

function toImageError(err, displayName, maxPixels, fallbackMessage) {
  if (err instanceof HttpError) return err;
  if (/pixel limit/i.test(err.message)) {
    return new HttpError(
      413,
      `"${displayName}" is too large for this conversion. The limit is ${maxPixels / 1_000_000} megapixels.`
    );
  }
  return new HttpError(400, fallbackMessage);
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

  for (const mod of ['file-type', 'image-to-pdf', 'fluent-ffmpeg', 'sharp', 'pdf2pic', 'pdf-lib', 'docx']) {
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
    ? ['https://fileconverter-sand.vercel.app']
    : [
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'http://localhost:4173',
        'http://127.0.0.1:4173',
        'https://fileconverter-sand.vercel.app',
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
  // Converted file names come from users' own file names, so they stay out of the logs
  const loggedUrl = req.url.replace(/^(\/converted\/|\/api\/delete\/).+/, '$1[file]');
  console.log(`[${new Date().toISOString()}] ${req.method} ${loggedUrl}`);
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

// Each proxy adds one address to X-Forwarded-For, so a normal browser request shows the right number
let checkedProxyHops = false;
function checkProxyHops(req, _res, next) {
  const hops = (req.headers['x-forwarded-for'] || '').split(',').filter((entry) => entry.trim()).length;
  if (!checkedProxyHops && hops !== trustedProxyHops) {
    console.warn(`This request passed ${hops} proxies but TRUST_PROXY_HOPS is ${trustedProxyHops}, so rate limits may be shared.`);
  }
  checkedProxyHops = true;
  next();
}

const convertLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many conversion requests. Please wait a minute and try again.' },
});

/** Turns requests away before their upload is stored once too many are already in progress. */
let pendingRequests = 0;
function limitPendingRequests(req, res, next) {
  if (pendingRequests >= MAX_PENDING_REQUESTS) {
    res.setHeader('Retry-After', '30');
    next(new HttpError(503, 'The converter is busy right now. Please try again in a minute.'));
    return;
  }
  pendingRequests += 1;
  res.once('close', () => {
    pendingRequests -= 1;
  });
  next();
}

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
  // Browsers send file names as UTF-8
  defParamCharset: 'utf8',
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

/** Returns the size of every page in points, or throws when the PDF is unreadable. */
async function inspectPDF(inputPath, displayName) {
  try {
    return await runDocumentTask('inspectPdf', { inputPath });
  } catch (err) {
    if (err instanceof HttpError) throw err;
    console.error(`PDF validation failed: ${err.message}`);
    throw new HttpError(400, `Invalid or corrupted PDF file: ${displayName}.`);
  }
}

async function extractPDFText(inputPath) {
  // Prefer Poppler pdftotext (handles PDF 1.5-2.0 object streams natively)
  try {
    const { stdout } = await execFilePromise('pdftotext', [inputPath, '-'], {
      timeout: 15000,
      maxBuffer: 25 * 1024 * 1024,
    });
    return stdout || '';
  } catch {
    // Fall back to pdf-parse if pdftotext is unavailable
  }

  try {
    return await runDocumentTask('parsePdfText', { inputPath });
  } catch (err) {
    if (err instanceof HttpError) throw err;
    console.warn(`pdf-parse fallback failed: ${err.message}`);
    return '';
  }
}

async function compressPDF(inputPath, outputPath, quality = 80, displayName = 'file.pdf') {
  await inspectPDF(inputPath, displayName);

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

  await runDocumentTask('repackPdf', { inputPath, outputPath });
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
      const ffArgs = [
        ...['-y', '-loglevel', 'error', '-max_pixels', String(MAX_IMAGE_PIXELS)],
        ...ffmpegInputGuards(FFMPEG_IMAGE_INPUTS),
        ...(cleanExt === 'tga' ? ['-f', 'image2', '-vcodec', 'targa'] : []),
        ...['-i', inputPath, tempPng],
      ];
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
      await runDocumentTask('decodeWbmp', { inputPath, outputPath: tempPng });
      return tempPng;
    } catch (err) {
      await cleanupFiles([tempPng]);
      if (err instanceof HttpError) throw err;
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
      await runDocumentTask('decodeEps', { inputPath, outputPath: tempPng });
      return tempPng;
    } catch (err) {
      await cleanupFiles([tempPng]);
      if (err instanceof HttpError) throw err;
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
    let isJpeg = false;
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

      isJpeg = detected?.ext === 'jpg';
    }

    // pdfkit embeds JPEG data as-is, but parses PNGs itself. It fails badly on corrupt transparent ones
    // and needs many times the file size in memory, so give it a clean opaque PNG, or a JPEG if that is big.
    if (!isJpeg) {
      tempRasterPath = path.join(uploadsDir, `raster_${crypto.randomUUID()}`);
      const opaque = () =>
        openImage(imagePathForPdf).flatten({ background: '#ffffff' }).toColourspace('srgb');
      const { size } = await opaque().png().toFile(tempRasterPath);
      if (size > MAX_PDF_PNG_BYTES) {
        const jpeg = await toJpeg(opaque(), { quality: 92, chromaSubsampling: '4:4:4' });
        await jpeg.toFile(tempRasterPath);
      }
      imagePathForPdf = tempRasterPath;
    }

    await runDocumentTask('imageToPdf', { inputPath: imagePathForPdf, outputPath });
  } catch (err) {
    throw toImageError(err, displayName, MAX_IMAGE_PIXELS, `Failed to convert "${displayName}" to PDF: ${err.message}`);
  } finally {
    await cleanupFiles([tempRasterPath, tempDecodedPath]);
  }
}

async function convertImage(inputPath, outputPath, format, displayName) {
  const inputExt = path.extname(displayName).toLowerCase().slice(1);
  if (SHARP_IMAGE_OUTPUTS.includes(format)) {
    let sourcePath = inputPath;
    let tempDecoded = null;
    const maxPixels = BUFFERED_IMAGE_OUTPUTS.has(format) ? MAX_BUFFERED_IMAGE_PIXELS : MAX_IMAGE_PIXELS;
    try {
      if (FFMPEG_DECODE_IMAGE_FORMATS.has(inputExt) || inputExt === 'wbmp' || inputExt === 'eps') {
        tempDecoded = await decodeSpecialImageToPng(inputPath, inputExt, displayName);
        if (tempDecoded) sourcePath = tempDecoded;
      }
      const keepsAnimation = ANIMATED_IMAGE_FORMATS.has(inputExt) && ANIMATED_IMAGE_FORMATS.has(format);
      const animation = keepsAnimation ? await openAnimation(sourcePath, displayName) : null;
      const image = animation || openImage(sourcePath, maxPixels);
      const encoded = format === 'jpg' || format === 'jpeg' ? await toJpeg(image) : image.toFormat(format);
      await encoded.toFile(outputPath);
    } catch (err) {
      throw toImageError(
        err,
        displayName,
        maxPixels,
        `Unable to convert "${displayName}" to ${format.toUpperCase()}. Ensure the file is a valid image.`
      );
    } finally {
      await cleanupFiles([tempDecoded]);
    }
  } else if (format === 'pdf') {
    await convertImageToPDF(inputPath, outputPath, displayName);
  } else {
    throw new HttpError(400, `Unsupported image output format: ${format}.`);
  }
}

/** Renders one PDF page and returns the path of a temporary image that Sharp can read. */
async function renderPdfPage(inputPath, page, { width, height }, format) {
  // A tiny PDF can declare an enormous page, so cap the rendered size (square root of the pixel limit)
  const maxSide = Math.floor(Math.sqrt(format === 'gif' ? MAX_BUFFERED_IMAGE_PIXELS : MAX_IMAGE_PIXELS));
  const renderedSide = (Math.max(width, height) / 72) * PDF_RENDER_DPI;
  const sizeArgs = renderedSide > maxSide ? ['-scale-to', String(maxSide)] : ['-r', String(PDF_RENDER_DPI)];

  const tempBase = path.join(uploadsDir, `page_${crypto.randomUUID()}`);
  try {
    // Poppler compresses PNG slowly, so it writes TIFF and Sharp does the final encoding
    const pageArgs = ['-f', String(page), '-l', String(page)];
    await execFilePromise('pdftoppm', ['-tiff', '-singlefile', ...pageArgs, ...sizeArgs, inputPath, tempBase], {
      timeout: 60000,
    });
    return `${tempBase}.tif`;
  } catch (popplerErr) {
    console.warn(`Poppler failed, trying pdf2pic fallback: ${popplerErr.message}`);
    await cleanupFiles([`${tempBase}.tif`]);
  }

  throwIfJobStopped();
  try {
    const converter = fromPath(inputPath, {
      density: PDF_RENDER_DPI,
      saveFilename: path.basename(tempBase),
      savePath: uploadsDir,
      format: 'png',
      width: 1200,
      height: 1600,
    });
    const result = await converter(page);
    if (!result?.path) throw new Error('pdf2pic returned no output.');
    return result.path;
  } catch (pdf2picErr) {
    console.error(`pdf2pic fallback failed: ${pdf2picErr.message}`);
    throw new HttpError(500, 'PDF to image conversion failed on the server.');
  }
}

async function writeZip(outputPath, entries, level) {
  // One file at a time keeps the entries in the given order
  const archive = new ZipArchive({ zlib: { level }, statConcurrency: 1 });
  for (const { filePath, name } of entries) archive.file(filePath, { name });
  await Promise.all([pipeline(archive, fs.createWriteStream(outputPath)), archive.finalize()]);
}

/** Writes one image, or a ZIP of images when there are several pages. Returns the number of pages. */
async function convertPdfToImage(inputPath, outputPath, format, displayName) {
  const pageSizes = await inspectPDF(inputPath, displayName);
  const pageCount = pageSizes.length;
  if (pageCount === 0) throw new HttpError(400, `"${displayName}" has no pages.`);
  if (pageCount > MAX_PDF_IMAGE_PAGES) {
    throw new HttpError(
      413,
      `"${displayName}" has ${pageCount} pages. PDF to image supports up to ${MAX_PDF_IMAGE_PAGES}, so split the PDF first.`
    );
  }

  const baseName = sanitizeBaseName(displayName);
  const digits = String(pageCount).length;
  const images = [];
  let totalBytes = 0;
  try {
    for (const [index, pageSize] of pageSizes.entries()) {
      throwIfJobStopped();
      const page = index + 1;
      const filePath = pageCount === 1 ? outputPath : path.join(uploadsDir, `image_${crypto.randomUUID()}`);
      images.push({ filePath, name: `${baseName}_page_${String(page).padStart(digits, '0')}.${format}` });

      const rendered = await renderPdfPage(inputPath, page, pageSize, format);
      try {
        const image = openImage(rendered);
        const encoded = format === 'jpg' ? await toJpeg(image) : image.toFormat(format);
        totalBytes += (await encoded.toFile(filePath)).size;
      } finally {
        await cleanupFiles([rendered]);
      }
      if (totalBytes > MAX_PDF_IMAGES_BYTES) {
        throw new HttpError(413, `The images from "${displayName}" are too large together. Try JPG, or split the PDF first.`);
      }
    }
    // Images are already compressed, so they are stored as they are
    if (pageCount > 1) await writeZip(outputPath, images, 0);
    return pageCount;
  } finally {
    if (pageCount > 1) await cleanupFiles(images.map((image) => image.filePath));
  }
}

/** Returns the number of images when converting to an image format. */
async function convertPdf(inputPath, outputPath, format, displayName) {
  const inputExt = path.extname(displayName).toLowerCase().slice(1);
  if (inputExt !== 'pdf') {
    throw new HttpError(400, `Expected a PDF file for this conversion, received .${inputExt || 'unknown'}.`);
  }

  if (['jpg', 'png', 'gif'].includes(format)) {
    return convertPdfToImage(inputPath, outputPath, format, displayName);
  }

  await inspectPDF(inputPath, displayName);
  const text = await extractPDFText(inputPath);
  if (!text.trim()) {
    throw new HttpError(400, `No extractable text found in "${displayName}". Scanned/image-only PDFs can be converted to PNG/JPG/GIF.`);
  }
  await runDocumentTask('writeText', { text, outputPath, format });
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
    const hasText = await runDocumentTask('convertToText', { inputPath, ext: inputExt, outputPath, format });
    if (!hasText) {
      throw new HttpError(400, `"${displayName}" is empty.`);
    }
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
    const hasText = await runDocumentTask('convertToText', { inputPath, ext: inputExt, outputPath, format });
    if (!hasText) {
      throw new HttpError(400, `No readable text found in "${displayName}".`);
    }
    return;
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(400, `Failed to convert "${displayName}" to ${format.toUpperCase()}: ${err.message}`);
  }
}

/** Reads the container and codecs. Fields are undefined when FFmpeg does not report them. */
async function probeMedia(inputPath) {
  let report = '';
  try {
    // FFmpeg always exits with an error here because no output file is given
    await execFilePromise(ffmpegPath, ['-hide_banner', ...ffmpegInputGuards(FFMPEG_MEDIA_INPUTS), '-i', inputPath], {
      timeout: 20000,
    });
  } catch (err) {
    report = err.stderr || '';
  }
  throwIfJobStopped();
  const video = report.match(/^\s*Stream #0:\d+.*?: Video: (\w+).*$/m);
  return {
    container: report.match(/^Input #0, ([\w,]+), from/m)?.[1],
    videoCodec: video?.[1],
    hasCoverArt: Boolean(video?.[0].includes('(attached pic)')),
    audioCodec: report.match(/^\s*Stream #0:\d+.*?: Audio: (\w+)/m)?.[1],
  };
}

function canCopyVideo({ container = '', videoCodec }, format) {
  return COPYABLE_CONTAINERS.has(format) && /mp4|matroska/.test(container) && ['h264', 'hevc'].includes(videoCodec);
}

function getCopyOptions({ videoCodec, audioCodec }, format) {
  // Apple players only recognise HEVC under this tag
  const tag = videoCodec === 'hevc' && format !== 'mkv' ? ['-tag:v', 'hvc1'] : [];
  return ['-c:v', 'copy', ...tag, '-c:a', audioCodec === 'aac' ? 'copy' : 'aac'];
}

function getEncodeOptions({ hasCoverArt }, format) {
  if (AUDIO_ONLY_OUTPUTS.has(format)) return hasCoverArt && COVER_ART_OUTPUTS.has(format) ? [] : ['-vn'];
  if (COPYABLE_CONTAINERS.has(format)) return [...H264_OPTIONS, '-c:a', 'aac', '-vf', LIMIT_TO_1080P];
  if (format === 'webm') return [...VP8_OPTIONS, '-vf', LIMIT_TO_1080P];
  // FLV only supports 11025, 22050, or 44100 Hz audio (fixes 8 kHz 3GP/AMR inputs)
  if (format === 'flv') return ['-ar', '44100'];
  return [];
}

async function runFfmpeg(inputPath, outputPath, format, outputOptions) {
  const signal = currentJobSignal();
  const command = ffmpeg(inputPath)
    .inputOptions([...ffmpegInputGuards(FFMPEG_MEDIA_INPUTS), '-threads', FFMPEG_THREADS])
    .outputOptions([...outputOptions, '-threads', FFMPEG_THREADS])
    .toFormat(MEDIA_MUXERS[format] || format);
  if (format === 'mp4' || format === 'mov') {
    // Lets the video start playing before it has fully loaded
    command.outputOptions(['-movflags', '+faststart']);
  }

  const kill = () => command.kill('SIGKILL');
  try {
    await new Promise((resolve, reject) => {
      command
        .on('start', () => {
          // The process starts a moment after save(), so an earlier abort is handled here
          if (signal.aborted) kill();
          else signal.addEventListener('abort', kill, { once: true });
        })
        .on('end', () => resolve())
        .on('error', (err) => reject(new HttpError(400, `Media conversion failed: ${err.message}`)))
        .save(outputPath);
    });
  } finally {
    signal.removeEventListener('abort', kill);
  }
}

async function convertMedia(inputPath, outputPath, format) {
  const media = await probeMedia(inputPath);
  if (canCopyVideo(media, format)) {
    try {
      await runFfmpeg(inputPath, outputPath, format, getCopyOptions(media, format));
      return;
    } catch (err) {
      throwIfJobStopped();
      console.warn(`Copying video failed, re-encoding instead: ${err.message}`);
    }
  }
  await runFfmpeg(inputPath, outputPath, format, getEncodeOptions(media, format));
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
    const isSvg = await runDocumentTask('minifySvg', { inputPath, outputPath });
    if (!isSvg) {
      throw new HttpError(400, `Invalid SVG file: ${displayName}.`);
    }
    return;
  }

  // Palette encoding (GIF and quality-reduced PNG) needs the whole image in memory
  const isJpeg = normalized === 'jpg' || normalized === 'jpeg';
  const maxPixels = isJpeg ? MAX_IMAGE_PIXELS : MAX_BUFFERED_IMAGE_PIXELS;

  try {
    const animation = normalized === 'gif' ? await openAnimation(inputPath, displayName) : null;
    const image = animation || openImage(inputPath, maxPixels);
    if (isJpeg) {
      await (await toJpeg(image, { quality: clampedQuality })).toFile(outputPath);
    } else if (normalized === 'png') {
      await image.png({ quality: clampedQuality, compressionLevel: 9 }).toFile(outputPath);
    } else if (normalized === 'gif') {
      await image.gif({ colours: clampedQuality >= 80 ? 256 : clampedQuality >= 60 ? 128 : 64 }).toFile(outputPath);
    }
  } catch (err) {
    throw toImageError(
      err,
      displayName,
      maxPixels,
      `Failed to compress "${displayName}". Ensure it is a valid ${normalized.toUpperCase()} file.`
    );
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

/** Checks and converts one uploaded file. */
async function convertUpload(file, formatInfo, clientSignal) {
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
  // Never built from the user's file name, which can hold any characters
  let internalFilename = `${crypto.randomUUID()}.${outputExt}`;
  let outputPath = path.resolve(convertedDir, internalFilename);
  if (!isPathInsideDir(outputPath, convertedDir)) {
    throw new HttpError(400, 'Invalid output path.');
  }

  let displayOutputName = `${safeDisplayBase}.${outputExt}`;
  let pages = 1;

  try {
    await runConversion(
      async () => {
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
            pages = (await convertPdf(inputPath, outputPath, outputExt, file.originalname)) || 1;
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
            await convertArchive(inputPath, outputPath, outputExt, file.originalname, uploadsDir);
            break;
          default:
            throw new HttpError(400, `Unsupported conversion type: ${conversionType}.`);
        }
      },
      { clientSignal, timeoutMs: conversionTimeout }
    );
    if (pages > 1) {
      internalFilename = `${path.parse(internalFilename).name}.zip`;
      displayOutputName = `${safeDisplayBase}_${outputExt}.zip`;
      const zipPath = path.join(convertedDir, internalFilename);
      await fsPromises.rename(outputPath, zipPath);
      outputPath = zipPath;
    }
  } catch (err) {
    await cleanupFiles([outputPath]);
    throw err;
  }

  return {
    outputPath,
    result: {
      name: displayOutputName,
      path: `/converted/${internalFilename}`,
      originalName: path.basename(file.originalname),
      // More than 1 means the result is a ZIP with one image per page
      pages,
    },
  };
}

app.post('/api/convert', checkProxyHops, convertLimiter, limitPendingRequests, upload.array('files', 5), async (req, res, next) => {
  const files = req.files || [];
  const uploadedPaths = [
    ...new Set([
      ...(Array.isArray(req._trackedUploads) ? req._trackedUploads : []),
      ...files.map((f) => path.resolve(f.path)),
    ]),
  ].filter((p) => isPathInsideDir(p, uploadsDir));
  const createdOutputs = [];
  const client = new AbortController();
  res.once('close', () => {
    if (!res.writableFinished) client.abort();
  });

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

    let firstError;
    for (let i = 0; i < files.length; i++) {
      try {
        const { outputPath, result } = await convertUpload(files[i], formats[i] || {}, client.signal);
        createdOutputs.push(outputPath);
        outputFiles.push(result);
      } catch (err) {
        if (client.signal.aborted) throw err;
        if (!(err instanceof HttpError)) console.error('Conversion failed:', err.message);
        firstError ??= err;
        // Results stay in the order of the uploads, so a failed file keeps its place
        const originalName = path.basename(files[i].originalname);
        outputFiles.push({
          name: originalName,
          originalName,
          error: err instanceof HttpError ? err.message : 'This file could not be converted.',
        });
      }
    }

    if (createdOutputs.length === 0) {
      if (files.length === 1 || !(firstError instanceof HttpError)) throw firstError;
      res.status(firstError.status).json({ error: firstError.message, files: outputFiles });
      return;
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
        if (!stats || now - stats.mtimeMs <= CONVERTED_FILE_TTL_MS) continue;
        if (stats.isFile()) await cleanupFiles([filePath]);
        // Temporary folders are only left behind when the server stops in the middle of a conversion
        else await fsPromises.rm(filePath, { recursive: true, force: true });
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
