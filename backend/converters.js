const fsPromises = require('node:fs').promises;
const path = require('node:path');
const { unzipSync, zipSync } = require('fflate');
const mammoth = require('mammoth');
const WordExtractor = require('word-extractor');
const sharp = require('sharp');

const MAX_ZIP_ENTRIES = 500;
const MAX_ZIP_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;
const MAX_RASTER_DIM = 8192;

function safeUnzip(buffer, accept = () => true) {
  let totalBytes = 0;
  let count = 0;
  return unzipSync(new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength), {
    filter(file) {
      count += 1;
      if (count > MAX_ZIP_ENTRIES) {
        throw new Error('Archive exceeds maximum allowed file count.');
      }
      if (!accept(file.name)) return false;
      totalBytes += file.originalSize || 0;
      if (totalBytes > MAX_ZIP_UNCOMPRESSED_BYTES) {
        throw new Error('Archive exceeds maximum uncompressed safety limit (50 MB).');
      }
      return true;
    },
  });
}

function decodeHtmlEntities(input) {
  return String(input || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    });
}

// "binary" holds base64 images in FB2 books
const HTML_SKIPPED_ELEMENTS = new Set(['script', 'style', 'head', 'noscript', 'svg', 'binary']);
const HTML_LINE_BREAK_TAG = /^<(?:br|hr)\b/i;
const HTML_BLOCK_END_TAG = /^<\/(?:p|div|li|tr|h[1-6]|section|article|blockquote|title|p:p|text:p|text:h)\s*>/i;

/**
 * Replaces markup with text in one forward pass. Searches that find nothing are remembered, so
 * unclosed tags or comments cannot cause the file to be rescanned for each one.
 */
function stripMarkup(src) {
  const notFound = new Set();
  const findEnd = (pattern, from) => {
    if (notFound.has(pattern)) return -1;
    const re = new RegExp(pattern, 'gi');
    re.lastIndex = from;
    if (re.exec(src)) return re.lastIndex;
    notFound.add(pattern);
    return -1;
  };

  const out = [];
  let pos = 0;
  while (pos < src.length) {
    const open = src.indexOf('<', pos);
    if (open === -1) break;
    out.push(src.slice(pos, open));

    if (src.startsWith('<!--', open)) {
      const end = findEnd('-->', open + 4);
      if (end !== -1) {
        pos = end;
        continue;
      }
    }

    // A bare "<", as in "a < b", is text
    const tagEnd = /[a-z/!?]/i.test(src[open + 1] || '') ? findEnd('>', open + 1) : -1;
    if (tagEnd === -1) {
      out.push('<');
      pos = open + 1;
      continue;
    }

    const tag = src.slice(open, tagEnd);
    pos = tagEnd;
    const name = (/^<([a-z][a-z0-9:]*)/i.exec(tag)?.[1] || '').toLowerCase();
    if (HTML_SKIPPED_ELEMENTS.has(name) && !tag.endsWith('/>')) {
      const end = findEnd(`</${name}\\s*>`, tagEnd);
      if (end !== -1) pos = end;
    } else {
      out.push(HTML_LINE_BREAK_TAG.test(tag) || HTML_BLOCK_END_TAG.test(tag) ? '\n' : ' ');
    }
  }
  out.push(src.slice(pos));
  return out.join('');
}

function extractTextFromHtml(html) {
  return decodeHtmlEntities(stripMarkup(String(html || '')))
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

function extractTextFromRtf(rtf) {
  const src = String(rtf || '');
  let out = '';
  let depth = 0;
  let skipDepth = null;
  let i = 0;

  while (i < src.length) {
    const ch = src[i];
    if (ch === '{') {
      depth += 1;
      // Check for destination groups to skip (\fonttbl, \colortbl, \stylesheet, \info, \*)
      const peek = src.slice(i + 1, i + 24);
      if (skipDepth === null && /^\\(\*|fonttbl|colortbl|stylesheet|info|pict|object|header|footer)\b/.test(peek)) {
        skipDepth = depth;
      }
      i += 1;
      continue;
    }
    if (ch === '}') {
      if (skipDepth === depth) skipDepth = null;
      depth = Math.max(0, depth - 1);
      i += 1;
      continue;
    }
    if (skipDepth !== null) {
      i += 1;
      continue;
    }
    if (ch === '\\') {
      const next = src[i + 1];
      if (next === '\\' || next === '{' || next === '}') {
        out += next;
        i += 2;
        continue;
      }
      if (next === "'") {
        const hex = src.slice(i + 2, i + 4);
        if (/^[0-9a-fA-F]{2}$/.test(hex)) {
          out += String.fromCharCode(parseInt(hex, 16));
          i += 4;
          continue;
        }
      }
      const ctrlMatch = src.slice(i + 1).match(/^([a-zA-Z]+)(-?\d+)? ?/);
      if (ctrlMatch) {
        const word = ctrlMatch[1].toLowerCase();
        const num = ctrlMatch[2];
        if (word === 'par' || word === 'line') out += '\n';
        else if (word === 'tab') out += '\t';
        else if (word === 'u' && num !== undefined) {
          let code = parseInt(num, 10);
          if (code < 0) code += 65536;
          if (code > 0 && code <= 0xffff) out += String.fromCharCode(code);
          i += 1 + ctrlMatch[0].length;
          // Skip fallback ANSI replacement char (usually '?')
          if (src[i] === '?') i += 1;
          continue;
        }
        i += 1 + ctrlMatch[0].length;
        continue;
      }
      i += 2;
      continue;
    }
    if (ch !== '\r' && ch !== '\n') {
      out += ch;
    }
    i += 1;
  }

  return out
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

function readUIntVar(buf, state) {
  let value = 0;
  let bytes = 0;
  while (state.offset < buf.length && bytes < 5) {
    const b = buf[state.offset++];
    value = (value << 7) | (b & 0x7f);
    bytes += 1;
    if ((b & 0x80) === 0) return value;
  }
  throw new Error('Malformed WBMP header dimension.');
}

async function decodeWbmpToPng(inputPath, outputPath) {
  const buf = await fsPromises.readFile(inputPath);
  if (buf.length < 5 || buf[0] !== 0 || buf[1] !== 0) {
    throw new Error('Invalid WBMP file header.');
  }
  const state = { offset: 2 };
  const width = readUIntVar(buf, state);
  const height = readUIntVar(buf, state);
  if (width < 1 || height < 1 || width > MAX_RASTER_DIM || height > MAX_RASTER_DIM) {
    throw new Error('Unsupported WBMP dimensions.');
  }
  const rowBytes = Math.ceil(width / 8);
  const expected = state.offset + rowBytes * height;
  if (buf.length < expected) {
    throw new Error('Truncated WBMP pixel data.');
  }
  const gray = Buffer.alloc(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const byte = buf[state.offset + y * rowBytes + (x >> 3)];
      const isWhite = (byte >> (7 - (x & 7))) & 1;
      gray[y * width + x] = isWhite ? 255 : 0;
    }
  }
  await sharp(gray, { raw: { width, height, channels: 1 } }).png().toFile(outputPath);
}

function tryConvertSimpleEpsToSvg(epsText) {
  const bboxMatch = epsText.match(/%%BoundingBox:\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/);
  if (!bboxMatch) return null;

  // Reject complex PostScript operators outside the safe subset
  if (/\b(findfont|scalefont|setfont|show|image|colorimage|def|bind|dict|exec|run|file|curveto|arc|arcn)\b/.test(epsText)) {
    return null;
  }

  const llx = parseFloat(bboxMatch[1]);
  const lly = parseFloat(bboxMatch[2]);
  const urx = parseFloat(bboxMatch[3]);
  const ury = parseFloat(bboxMatch[4]);
  const w = Math.max(1, Math.min(4096, Math.round(urx - llx)));
  const h = Math.max(1, Math.min(4096, Math.round(ury - lly)));

  const lines = epsText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('%'));

  let strokeColor = '#000000';
  let fillColor = '#000000';
  let lineWidth = 1;
  let curPath = [];
  const shapes = [];

  const toRgbHex = (r, g, b) => {
    const c = (v) => Math.max(0, Math.min(255, Math.round(Number(v) * 255))).toString(16).padStart(2, '0');
    return `#${c(r)}${c(g)}${c(b)}`;
  };
  const mapY = (y) => ury - y;
  const mapX = (x) => x - llx;

  for (const line of lines) {
    let m;
    if ((m = line.match(/^([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+setrgbcolor$/))) {
      strokeColor = toRgbHex(m[1], m[2], m[3]);
      fillColor = strokeColor;
    } else if ((m = line.match(/^([\d.]+)\s+setgray$/))) {
      strokeColor = toRgbHex(m[1], m[1], m[1]);
      fillColor = strokeColor;
    } else if ((m = line.match(/^([\d.]+)\s+setlinewidth$/))) {
      lineWidth = Math.max(0.5, parseFloat(m[1]));
    } else if ((m = line.match(/^(-?[\d.]+)\s+(-?[\d.]+)\s+moveto\s+(-?[\d.]+)\s+(-?[\d.]+)\s+lineto\s+stroke$/))) {
      shapes.push(
        `<line x1="${mapX(parseFloat(m[1]))}" y1="${mapY(parseFloat(m[2]))}" x2="${mapX(parseFloat(m[3]))}" y2="${mapY(parseFloat(m[4]))}" stroke="${strokeColor}" stroke-width="${lineWidth}" stroke-linecap="round"/>`
      );
    } else if ((m = line.match(/^(-?[\d.]+)\s+(-?[\d.]+)\s+moveto$/))) {
      curPath.push(`M ${mapX(parseFloat(m[1]))} ${mapY(parseFloat(m[2]))}`);
    } else if ((m = line.match(/^(-?[\d.]+)\s+(-?[\d.]+)\s+lineto$/))) {
      curPath.push(`L ${mapX(parseFloat(m[1]))} ${mapY(parseFloat(m[2]))}`);
    } else if (line === 'stroke') {
      if (curPath.length > 0) {
        shapes.push(`<path d="${curPath.join(' ')}" fill="none" stroke="${strokeColor}" stroke-width="${lineWidth}" stroke-linecap="round"/>`);
        curPath = [];
      }
    } else if (line === 'fill') {
      if (curPath.length > 0) {
        shapes.push(`<path d="${curPath.join(' ')} Z" fill="${fillColor}" stroke="none"/>`);
        curPath = [];
      }
    } else if ((m = line.match(/^(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+rectfill$/))) {
      const rx = parseFloat(m[1]);
      const ry = parseFloat(m[2]);
      const rw = parseFloat(m[3]);
      const rh = parseFloat(m[4]);
      shapes.push(`<rect x="${mapX(rx)}" y="${mapY(ry + rh)}" width="${rw}" height="${rh}" fill="${fillColor}"/>`);
    } else if ((m = line.match(/^(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+rectstroke$/))) {
      const rx = parseFloat(m[1]);
      const ry = parseFloat(m[2]);
      const rw = parseFloat(m[3]);
      const rh = parseFloat(m[4]);
      shapes.push(`<rect x="${mapX(rx)}" y="${mapY(ry + rh)}" width="${rw}" height="${rh}" fill="none" stroke="${strokeColor}" stroke-width="${lineWidth}"/>`);
    } else if (line === 'newpath' || line === 'closepath' || line === 'showpage' || line === 'gsave' || line === 'grestore') {
      if (line === 'closepath' && curPath.length > 0) curPath.push('Z');
    } else {
      return null;
    }
  }

  if (shapes.length === 0) return null;
  // Render crisp minimum 256px canvas when bounding box is tiny
  const scale = w < 64 && h < 64 ? 4 : 1;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w * scale}" height="${h * scale}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#ffffff"/>${shapes.join('')}</svg>`;
}

async function decodeEpsToPng(inputPath, outputPath) {
  const buf = await fsPromises.readFile(inputPath);
  // Check for DOS EPS binary header with embedded TIFF preview (C5 D0 D3 C6)
  if (buf.length >= 30 && buf[0] === 0xc5 && buf[1] === 0xd0 && buf[2] === 0xd3 && buf[3] === 0xc6) {
    const tiffOffset = buf.readUInt32LE(20);
    const tiffLen = buf.readUInt32LE(24);
    if (tiffOffset > 0 && tiffLen > 0 && tiffOffset + tiffLen <= buf.length) {
      await sharp(buf.subarray(tiffOffset, tiffOffset + tiffLen), { limitInputPixels: MAX_RASTER_DIM * MAX_RASTER_DIM }).png().toFile(outputPath);
      return;
    }
  }
  const text = buf.toString('utf8');
  const svg = tryConvertSimpleEpsToSvg(text);
  if (!svg) {
    throw new Error('Complex EPS requires Ghostscript on the server.');
  }
  await sharp(Buffer.from(svg, 'utf8')).png().toFile(outputPath);
}

function getZipEntryText(entries, entryPath) {
  const normalized = entryPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const foundKey = Object.keys(entries).find((k) => k.toLowerCase() === normalized.toLowerCase());
  if (!foundKey) return null;
  return Buffer.from(entries[foundKey]).toString('utf8');
}

function extractTextFromOdtBuffer(buf) {
  const entries = safeUnzip(buf);
  const xml = getZipEntryText(entries, 'content.xml');
  if (!xml) throw new Error('ODT content.xml not found.');
  const paras = [];
  const regex = /<text:(?:p|h)(?:\s[^>]*)?>([\s\S]*?)<\/text:(?:p|h)>/gi;
  let m;
  while ((m = regex.exec(xml)) !== null) {
    const t = decodeHtmlEntities(m[1].replace(/<[^>]+>/g, '')).trim();
    if (t) paras.push(t);
  }
  return paras.join('\n') || extractTextFromHtml(xml);
}

function extractTextFromPptxBuffer(buf) {
  const entries = safeUnzip(buf);
  const slideKeys = Object.keys(entries)
    .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)\.xml/i)[1], 10);
      const nb = parseInt(b.match(/slide(\d+)\.xml/i)[1], 10);
      return na - nb;
    });
  if (slideKeys.length === 0) throw new Error('No slides found in PPTX file.');
  const sections = [];
  for (const key of slideKeys) {
    const num = key.match(/slide(\d+)\.xml/i)[1];
    const xml = Buffer.from(entries[key]).toString('utf8');
    const runs = [];
    const re = /<a:t>([\s\S]*?)<\/a:t>/gi;
    let m;
    while ((m = re.exec(xml)) !== null) {
      const txt = decodeHtmlEntities(m[1]).trim();
      if (txt) runs.push(txt);
    }
    if (runs.length > 0) {
      sections.push(`Slide ${num}\n${runs.join('\n')}`);
    }
  }
  return sections.join('\n\n');
}

// Past this, a stray far-right cell would add long runs of separators to its row
const MAX_ALIGNED_COLUMNS = 256;

/** Zero-based column from a reference such as "C5", or null when the cell has none. */
function getColumnIndex(cellAttrs) {
  const letters = cellAttrs.match(/\br="([A-Z]{1,3})\d+"/i)?.[1];
  if (!letters) return null;
  return [...letters.toUpperCase()].reduce((sum, ch) => sum * 26 + ch.charCodeAt(0) - 64, 0) - 1;
}

function readCellValue(cellAttrs, inner, sharedStrings) {
  const cellType = cellAttrs.match(/\bt="([^"]+)"/)?.[1];
  if (cellType === 'inlineStr') {
    return decodeHtmlEntities(inner.match(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/i)?.[1]);
  }
  const value = inner.match(/<v>([\s\S]*?)<\/v>/i)?.[1];
  if (value === undefined) return '';
  return cellType === 's' ? (sharedStrings[parseInt(value, 10)] ?? '') : decodeHtmlEntities(value);
}

function extractTextFromXlsxBuffer(buf) {
  const entries = safeUnzip(buf);
  const sharedStrings = [];
  const ssXml = getZipEntryText(entries, 'xl/sharedStrings.xml');
  if (ssXml) {
    // Empty entries can be self-closing. They still count, because cells refer to strings by position.
    const siRe = /<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/gi;
    let m;
    while ((m = siRe.exec(ssXml)) !== null) {
      const parts = [];
      const tRe = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/gi;
      let tm;
      while ((tm = tRe.exec(m[1] || '')) !== null) parts.push(decodeHtmlEntities(tm[1]));
      sharedStrings.push(parts.join(''));
    }
  }

  const sheetKeys = Object.keys(entries)
    .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
    .sort();
  if (sheetKeys.length === 0) throw new Error('No worksheets found in XLSX file.');

  const out = [];
  for (const key of sheetKeys) {
    const label = key.match(/sheet(\d+)\.xml/i)[1];
    const xml = Buffer.from(entries[key]).toString('utf8');
    const rows = [];
    const rowRe = /<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/gi;
    let rm;
    while ((rm = rowRe.exec(xml)) !== null) {
      const cells = [];
      const cRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/gi;
      let cm;
      while ((cm = cRe.exec(rm[1] || '')) !== null) {
        const value = readCellValue(cm[1], cm[2] || '', sharedStrings);
        if (value === '') continue;
        // Files may leave empty cells out, so take the column from the cell reference
        const column = getColumnIndex(cm[1]);
        if (column !== null && column < MAX_ALIGNED_COLUMNS) {
          while (cells.length < column) cells.push('');
        }
        cells.push(value);
      }
      if (cells.length > 0) rows.push(cells.join(' | '));
    }
    if (rows.length > 0) {
      out.push(`Sheet ${label}\n${rows.join('\n')}`);
    }
  }
  return out.join('\n\n');
}

function extractTextFromEpubBuffer(buf) {
  const entries = safeUnzip(buf);
  const containerXml = getZipEntryText(entries, 'META-INF/container.xml');
  let opfPath = null;
  if (containerXml) {
    const m = containerXml.match(/full-path="([^"]+\.opf)"/i);
    if (m) opfPath = m[1];
  }
  if (!opfPath) {
    opfPath = Object.keys(entries).find((k) => k.toLowerCase().endsWith('.opf')) || null;
  }

  let htmlKeys = [];
  if (opfPath) {
    const opfXml = getZipEntryText(entries, opfPath);
    if (opfXml) {
      const baseDir = path.posix.dirname(opfPath);
      const manifest = new Map();
      const itemRe = /<item\s+[^>]*>/gi;
      let im;
      while ((im = itemRe.exec(opfXml)) !== null) {
        const idM = im[0].match(/\bid="([^"]+)"/i);
        const hrefM = im[0].match(/\bhref="([^"]+)"/i);
        const mtM = im[0].match(/\bmedia-type="([^"]+)"/i);
        if (idM && hrefM && (!mtM || /html|xml/i.test(mtM[1]))) {
          const resolved = baseDir === '.' ? hrefM[1] : path.posix.join(baseDir, hrefM[1]);
          manifest.set(idM[1], decodeURIComponent(resolved));
        }
      }
      const refRe = /<itemref[^>]*\bidref="([^"]+)"/gi;
      let rm;
      while ((rm = refRe.exec(opfXml)) !== null) {
        const href = manifest.get(rm[1]);
        if (href) htmlKeys.push(href);
      }
    }
  }

  if (htmlKeys.length === 0) {
    htmlKeys = Object.keys(entries)
      .filter((k) => /\.(xhtml|html|htm)$/i.test(k))
      .sort();
  }

  const chapters = [];
  for (const key of htmlKeys) {
    const html = getZipEntryText(entries, key);
    if (!html) continue;
    const text = extractTextFromHtml(html);
    if (text) chapters.push(text);
  }
  return chapters.join('\n\n');
}

function extractReadableBinaryStrings(buf) {
  // Pull clean printable UTF-16LE and ASCII text runs for legacy binary PPT/Office formats
  const results = new Set();
  const asciiMatches = buf.toString('latin1').match(/[\x20-\x7E]{5,}/g) || [];
  for (const m of asciiMatches) {
    const t = m.trim();
    if (t.length >= 5 && !/^[A-Z0-9+/=]{20,}$/.test(t) && /[a-zA-Z]{2,}/.test(t)) {
      results.add(t);
    }
  }
  const utf16Matches = buf.toString('utf16le').match(/[\x20-\x7E]{5,}/g) || [];
  for (const m of utf16Matches) {
    const t = m.trim();
    if (t.length >= 5 && /[a-zA-Z]{2,}/.test(t)) results.add(t);
  }
  return [...results].slice(0, 500).join('\n');
}

async function extractTextFromDocument(inputPath, ext) {
  const cleanExt = ext.toLowerCase();
  if (cleanExt === 'txt') {
    return fsPromises.readFile(inputPath, 'utf8');
  }
  if (cleanExt === 'html' || cleanExt === 'htm') {
    return extractTextFromHtml(await fsPromises.readFile(inputPath, 'utf8'));
  }
  if (cleanExt === 'rtf') {
    return extractTextFromRtf(await fsPromises.readFile(inputPath, 'utf8'));
  }
  if (cleanExt === 'docx') {
    // Mammoth has no size limit of its own, so give it a copy that went through safeUnzip.
    // Embedded media is dropped because only the text is read.
    const entries = safeUnzip(await fsPromises.readFile(inputPath), (name) => /\.(xml|rels)$/i.test(name));
    const result = await mammoth.extractRawText({ buffer: Buffer.from(zipSync(entries, { level: 0 })) });
    return result.value || '';
  }
  if (cleanExt === 'doc') {
    const extractor = new WordExtractor();
    const doc = await extractor.extract(inputPath);
    return doc.getBody() || '';
  }
  if (cleanExt === 'odt') {
    return extractTextFromOdtBuffer(await fsPromises.readFile(inputPath));
  }
  if (cleanExt === 'pptx') {
    return extractTextFromPptxBuffer(await fsPromises.readFile(inputPath));
  }
  if (cleanExt === 'xlsx') {
    return extractTextFromXlsxBuffer(await fsPromises.readFile(inputPath));
  }
  if (cleanExt === 'ppt') {
    return extractReadableBinaryStrings(await fsPromises.readFile(inputPath));
  }
  if (cleanExt === 'epub') {
    return extractTextFromEpubBuffer(await fsPromises.readFile(inputPath));
  }
  if (cleanExt === 'fb2') {
    return extractTextFromHtml(await fsPromises.readFile(inputPath, 'utf8'));
  }
  throw new Error(`Unsupported document extraction format: .${cleanExt}`);
}

module.exports = {
  decodeWbmpToPng,
  decodeEpsToPng,
  extractTextFromDocument,
  extractTextFromHtml,
  extractTextFromRtf,
  safeUnzip,
};
