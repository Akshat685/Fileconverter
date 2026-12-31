const fs = require('fs');
const path = require('path');
const { pipeline } = require('stream/promises');
const fsPromises = fs.promises;
const { ZipArchive } = require('archiver');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const { Document, Packer, Paragraph, TextRun } = require('docx');
const { HttpError } = require('./httpError');

// Covers Latin, Hindi and other Devanagari languages, Greek, and Cyrillic
const UNICODE_FONT_PATH = path.join(__dirname, 'fonts', 'NotoSans-Regular.ttf');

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

async function createLatinPdf(text, outputPath) {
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

/** Refuses text the font mostly cannot draw. A few missing characters are drawn as empty boxes instead. */
function assertFontCovers(text) {
  const font = require('fontkit').openSync(UNICODE_FONT_PATH);
  const visible = text.replace(/[\s\p{C}]/gu, '');
  let total = 0;
  let missing = 0;
  for (const ch of visible) {
    total += 1;
    if (!font.hasGlyphForCodePoint(ch.codePointAt(0))) missing += 1;
  }
  if (missing > total / 2) {
    throw new HttpError(400, 'PDF output does not support the language of this text yet. Try DOCX, ODT, or TXT instead.');
  }
}

/** Splits a word that is wider than a line, without separating a letter from its vowel signs. */
function breakLongWord(word, fits) {
  const parts = [];
  let current = '';
  for (const { segment } of new Intl.Segmenter().segment(word)) {
    if (current && !fits(current + segment)) {
      parts.push(current);
      current = '';
    }
    current += segment;
  }
  return [...parts, current];
}

function wrapParagraph(paragraph, measure, maxWidth) {
  const fits = (value) => measure(value) <= maxWidth;
  const spaceWidth = measure(' ');
  const lines = [];
  let line = '';
  let lineWidth = 0;
  const words = paragraph.split(/\s+/).filter(Boolean);
  for (const part of words.flatMap((word) => (fits(word) ? word : breakLongWord(word, fits)))) {
    const width = measure(part);
    if (line && lineWidth + spaceWidth + width > maxWidth) {
      lines.push(line);
      line = '';
    }
    lineWidth = line ? lineWidth + spaceWidth + width : width;
    line = line ? `${line} ${part}` : part;
  }
  return [...lines, line];
}

/** pdf-lib ignores the glyph positions that Hindi needs, so this uses pdfkit, which applies them. */
async function createUnicodePdf(text, outputPath) {
  const PdfKitDocument = require('pdfkit');

  // Glyphs are stored in drawing order, which scrambles Hindi when copied or searched, so each line also
  // carries its real text. The markers must sit right around the text block: pdfkit flips the page
  // outside it, and PDF readers then return the text in the wrong order.
  class PdfDocument extends PdfKitDocument {
    addContent(operator) {
      if (operator === 'BT') {
        const hex = Buffer.from(this.lineText, 'utf16le').swap16().toString('hex');
        super.addContent(`/Span <</ActualText <FEFF${hex}>>> BDC`);
      }
      super.addContent(operator);
      if (operator === 'ET') super.addContent('EMC');
      return this;
    }
  }

  const margin = 48;
  const lineHeight = 17;
  // Joiners (U+200C and U+200D) change how Hindi letters combine, so they stay
  const cleaned = text.normalize('NFC').replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u200B\u2060\uFEFF]/g, '');
  assertFontCovers(cleaned);

  const doc = new PdfDocument({ size: 'LETTER', margin: 0, font: UNICODE_FONT_PATH });
  const written = pipeline(doc, fs.createWriteStream(outputPath));
  doc.fontSize(11).fillColor('#141414');
  const maxWidth = doc.page.width - margin * 2;
  let y = margin;

  for (const paragraph of cleaned.split('\n')) {
    for (const line of wrapParagraph(paragraph, (value) => doc.widthOfString(value), maxWidth)) {
      if (y + lineHeight > doc.page.height - margin) {
        doc.addPage();
        y = margin;
      }
      if (line) {
        doc.lineText = line;
        doc.text(line, margin, y, { lineBreak: false });
      }
      y += lineHeight;
    }
  }
  doc.end();
  await written;
}

async function createPdfFromText(text, outputPath) {
  const content = String(text || '');
  if (/[^\u0000-\u00FF]/.test(content.replace(/^\uFEFF/, ''))) await createUnicodePdf(content, outputPath);
  else await createLatinPdf(content, outputPath);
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
    throw new Error(`Unsupported document output format: ${format}.`);
  }
}

module.exports = { writeTextAsFormat };
