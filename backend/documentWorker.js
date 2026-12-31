/**
 * Runs untrusted document parsing in a separate thread.
 *
 * Parsing is synchronous and can be slow or memory-hungry on hostile files. In a worker it cannot
 * block the API, can be stopped on timeout, and hits its own heap limit instead of the server's.
 */
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const fs = require('node:fs');
const { pipeline } = require('node:stream/promises');
const { HttpError } = require('./httpError');
const { createLimiter, currentJobSignal } = require('./jobs');

const fsPromises = fs.promises;

const TASK_TIMEOUT_MS = 30 * 1000;
const WORKER_HEAP_MB = 192;
const workerSlots = createLimiter(Math.max(1, parseInt(process.env.DOCUMENT_WORKERS, 10) || 1));

function startWorker(task, payload, signal) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(__filename, {
      workerData: { task, payload },
      resourceLimits: { maxOldGenerationSizeMb: WORKER_HEAP_MB },
    });

    const timer = setTimeout(() => {
      reject(new HttpError(504, 'This file took too long to process. Try a smaller or simpler file.'));
      worker.terminate();
    }, TASK_TIMEOUT_MS);
    const onAbort = () => worker.terminate();
    signal?.addEventListener('abort', onAbort, { once: true });

    worker.once('message', ({ error, status, result }) => {
      if (error) reject(status ? new HttpError(status, error) : new Error(error));
      else resolve(result);
    });
    worker.once('error', (err) => {
      if (err.code === 'ERR_WORKER_OUT_OF_MEMORY') {
        reject(new HttpError(413, 'This file is too large or complex to process. Try a smaller file.'));
      } else {
        reject(err);
      }
    });
    worker.once('exit', () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      // No effect if the task already settled
      reject(new Error('Document processing stopped unexpectedly.'));
    });
  });
}

async function runDocumentTask(task, payload) {
  const signal = currentJobSignal();
  await workerSlots.acquire(signal);
  try {
    return await startWorker(task, payload, signal);
  } finally {
    workerSlots.release();
  }
}

async function readUnpooledPdfUint8Array(inputPath) {
  const raw = await fsPromises.readFile(inputPath);
  // Copy into a dedicated ArrayBuffer so legacy pdf.js v1.10 never reads adjacent Node Buffer slab memory
  const copy = new Uint8Array(raw.byteLength);
  copy.set(raw);
  return copy;
}

function minifySvgContent(svgText) {
  const { optimize } = require('svgo');
  try {
    const result = optimize(svgText, {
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

// Modules are loaded per task so each short-lived worker only pays for what it uses
const tasks = {
  /** Resolves to false when the document has no readable text. */
  async convertToText({ inputPath, ext, outputPath, format }) {
    const { extractTextFromDocument } = require('./converters');
    const { writeTextAsFormat } = require('./documentWriters');
    const text = await extractTextFromDocument(inputPath, ext);
    if (!text || !text.trim()) return false;
    await writeTextAsFormat(text, outputPath, format);
    return true;
  },

  async writeText({ text, outputPath, format }) {
    const { writeTextAsFormat } = require('./documentWriters');
    await writeTextAsFormat(text, outputPath, format);
  },

  /** Resolves to the first page size in points. Rejects when the PDF cannot be loaded. */
  async inspectPdf({ inputPath }) {
    const { PDFDocument } = require('pdf-lib');
    const doc = await PDFDocument.load(await fsPromises.readFile(inputPath), { ignoreEncryption: true });
    return doc.getPageCount() > 0 ? doc.getPage(0).getSize() : { width: 0, height: 0 };
  },

  async parsePdfText({ inputPath }) {
    const pdfParse = require('pdf-parse');
    const data = await readUnpooledPdfUint8Array(inputPath);
    const parsed = await pdfParse(Buffer.from(data.buffer, data.byteOffset, data.byteLength));
    return parsed.text || '';
  },

  async repackPdf({ inputPath, outputPath }) {
    const { PDFDocument } = require('pdf-lib');
    const srcDoc = await PDFDocument.load(await readUnpooledPdfUint8Array(inputPath));
    const pdfDoc = await PDFDocument.create();
    const pages = await pdfDoc.copyPages(srcDoc, srcDoc.getPageIndices());
    pages.forEach((page) => pdfDoc.addPage(page));
    await fsPromises.writeFile(outputPath, await pdfDoc.save({ useObjectStreams: true }));
  },

  async imageToPdf({ inputPath, outputPath }) {
    const imageToPdfModule = require('image-to-pdf');
    const imageToPdf = imageToPdfModule.default || imageToPdfModule;
    await pipeline(imageToPdf([inputPath], 'A4'), fs.createWriteStream(outputPath));
  },

  /** Resolves to false when the file is not an SVG. */
  async minifySvg({ inputPath, outputPath }) {
    const raw = await fsPromises.readFile(inputPath, 'utf8');
    if (!/<svg[\s>]/i.test(raw)) return false;
    await fsPromises.writeFile(outputPath, minifySvgContent(raw), 'utf8');
    return true;
  },

  async decodeWbmp({ inputPath, outputPath }) {
    await require('./converters').decodeWbmpToPng(inputPath, outputPath);
  },

  async decodeEps({ inputPath, outputPath }) {
    await require('./converters').decodeEpsToPng(inputPath, outputPath);
  },
};

if (!isMainThread) {
  tasks[workerData.task](workerData.payload).then(
    (result) => parentPort.postMessage({ result }),
    (err) => parentPort.postMessage({ error: err.message || 'Document processing failed.', status: err.status })
  );
}

module.exports = { runDocumentTask };
