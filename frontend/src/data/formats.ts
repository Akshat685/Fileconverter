import type { FormatOptionGroups, FormatSectionKey } from "../types/converter";

export const MAX_FILES = 5;
export const MAX_FILE_SIZE_MB = 100;
export const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;
export const CONVERSION_TIMEOUT_MS = 300_000;

export const COMPRESSIBLE_FORMATS = ["jpg", "jpeg", "png", "gif", "svg", "pdf"] as const;

export const ACCEPTED_EXTENSIONS = [
  ".mp3", ".wav", ".aac", ".flac", ".ogg", ".opus", ".wma", ".aiff", ".m4v", ".mmf", ".3g2",
  ".mp4", ".avi", ".mov", ".webm", ".mkv", ".flv", ".wmv", ".3gp", ".mpg", ".ogv",
  ".png", ".jpg", ".jpeg", ".webp", ".svg", ".bmp", ".gif", ".ico", ".tga", ".tiff", ".wbmp",
  ".pdf", ".doc", ".docx", ".txt", ".rtf", ".odt", ".html", ".ppt", ".pptx", ".xlsx",
  ".zip", ".7z",
  ".epub", ".mobi", ".azw3", ".fb2", ".lit", ".lrf", ".pdb", ".tcr",
];

export const SUPPORTED_DOCUMENT_INPUTS = ["pdf", "txt"] as const;

export const FORMAT_OPTIONS: FormatOptionGroups = {
  image: {
    image: ["GIF", "JPG", "PNG", "TIFF", "WEBP"],
    compressor: ["High Quality", "Medium Quality", "Low Quality"],
    pdf: ["PDF"],
  },
  pdfs: {
    document: ["DOCX", "TXT", "RTF", "ODT"],
    compressor: ["High Quality", "Medium Quality", "Low Quality"],
    pdf_to_image: ["JPG", "PNG", "GIF"],
  },
  audio: {
    audio: ["FLAC", "OGG", "OPUS", "WAV"],
  },
  video: {
    video: ["AVI", "FLV"],
  },
  document: ["PDF", "DOCX", "RTF", "ODT"],
  archive: ["ZIP", "7Z"],
  ebook: [],
};

export const QUALITY_MAP: Record<string, number> = {
  "Quality 90%": 90,
  "Quality 70%": 70,
  "Quality 50%": 50,
  "High Quality": 80,
  "Medium Quality": 60,
  "Low Quality": 40,
};

export function getFormatSection(ext: string): FormatSectionKey {
  const clean = ext.toLowerCase().replace(/^\./, "");
  if (clean === "pdf") return "pdfs";
  if (["bmp", "eps", "gif", "ico", "png", "svg", "tga", "tiff", "wbmp", "webp", "jpg", "jpeg"].includes(clean)) {
    return "image";
  }
  if (["doc", "docx", "txt", "rtf", "odt", "html", "ppt", "pptx", "xlsx"].includes(clean)) {
    return "document";
  }
  if (["mp3", "wav", "aac", "flac", "ogg", "opus", "wma", "aiff", "m4v", "mmf", "3g2"].includes(clean)) {
    return "audio";
  }
  if (["mp4", "avi", "mov", "webm", "mkv", "flv", "wmv", "3gp", "mpg", "ogv"].includes(clean)) {
    return "video";
  }
  if (["zip", "7z"].includes(clean)) return "archive";
  if (["epub", "mobi", "azw3", "fb2", "lit", "lrf", "pdb", "tcr"].includes(clean)) return "ebook";
  return "image";
}

export function getCurrentFormatOptions(section: FormatSectionKey, subSection?: string): string[] {
  const options = FORMAT_OPTIONS[section];
  if (Array.isArray(options)) return options;
  const key = subSection || Object.keys(options)[0];
  return (options as Record<string, string[]>)[key] || [];
}

export function getSectionSubKeys(section: FormatSectionKey): string[] {
  const options = FORMAT_OPTIONS[section];
  if (Array.isArray(options)) return [section];
  return Object.keys(options);
}

export interface ConverterCategoryMeta {
  slug: string;
  label: string;
  shortLabel: string;
  description: string;
  extensions: string[];
  popularPairs: Array<{ from: string; to: string; slug: string }>;
  available: boolean;
  note?: string;
}

export const CONVERTER_CATEGORIES: ConverterCategoryMeta[] = [
  {
    slug: "image",
    label: "Image Converter",
    shortLabel: "Images",
    description: "Transform PNG, JPG, WEBP, GIF, TIFF, SVG, and PDFs cleanly without bloat.",
    extensions: ["PNG", "JPG", "WEBP", "GIF", "TIFF", "SVG", "BMP", "ICO", "TGA", "WBMP"],
    popularPairs: [
      { from: "PNG", to: "JPG", slug: "png-to-jpg" },
      { from: "JPG", to: "PNG", slug: "jpg-to-png" },
      { from: "WEBP", to: "JPG", slug: "webp-to-jpg" },
      { from: "SVG", to: "JPG", slug: "svg-to-jpg" },
      { from: "JPG", to: "PDF", slug: "jpg-to-pdf" },
      { from: "PNG", to: "WEBP", slug: "png-to-webp" },
    ],
    available: true,
  },
  {
    slug: "document",
    label: "Document Converter",
    shortLabel: "Documents",
    description: "Switch between PDF, DOCX, TXT, RTF, and ODT for editing or sharing.",
    extensions: ["PDF", "DOCX", "DOC", "TXT", "RTF", "ODT", "HTML", "PPT", "PPTX", "XLSX"],
    popularPairs: [
      { from: "PDF", to: "DOCX", slug: "pdf-to-docx" },
      { from: "PDF", to: "TXT", slug: "pdf-to-txt" },
      { from: "PDF", to: "RTF", slug: "pdf-to-rtf" },
      { from: "PDF", to: "ODT", slug: "pdf-to-odt" },
      { from: "DOCX", to: "PDF", slug: "docx-to-pdf" },
      { from: "PDF", to: "PNG", slug: "pdf-to-png" },
    ],
    available: true,
  },
  {
    slug: "audio",
    label: "Audio Converter",
    shortLabel: "Audio",
    description: "Convert MP3, WAV, AAC, FLAC, OGG, and OPUS with crisp bitrate integrity.",
    extensions: ["MP3", "WAV", "AAC", "FLAC", "OGG", "OPUS", "WMA", "AIFF", "M4V", "MMF", "3G2"],
    popularPairs: [
      { from: "MP3", to: "WAV", slug: "mp3-to-wav" },
      { from: "WAV", to: "FLAC", slug: "wav-to-flac" },
      { from: "AAC", to: "OGG", slug: "aac-to-ogg" },
      { from: "FLAC", to: "OPUS", slug: "flac-to-opus" },
      { from: "MP3", to: "FLAC", slug: "mp3-to-flac" },
      { from: "MP3", to: "OGG", slug: "mp3-to-ogg" },
    ],
    available: true,
  },
  {
    slug: "video",
    label: "Video Converter",
    shortLabel: "Video",
    description: "Transcode MP4, AVI, MOV, WEBM, MKV, FLV, and WMV clips via FFmpeg.",
    extensions: ["MP4", "AVI", "MOV", "WEBM", "MKV", "FLV", "WMV", "3GP", "MPG", "OGV"],
    popularPairs: [
      { from: "MP4", to: "AVI", slug: "mp4-to-avi" },
      { from: "MOV", to: "AVI", slug: "mov-to-avi" },
      { from: "WEBM", to: "AVI", slug: "webm-to-avi" },
      { from: "MP4", to: "FLV", slug: "mp4-to-flv" },
      { from: "AVI", to: "FLV", slug: "avi-to-flv" },
      { from: "MKV", to: "AVI", slug: "mkv-to-avi" },
    ],
    available: true,
  },
  {
    slug: "archive",
    label: "Archive Converter",
    shortLabel: "Archives",
    description: "Package and re-compress files cleanly into ZIP or 7Z archives.",
    extensions: ["ZIP", "7Z"],
    popularPairs: [
      { from: "7Z", to: "ZIP", slug: "7z-to-zip" },
      { from: "ZIP", to: "7Z", slug: "zip-to-7z" },
    ],
    available: true,
  },
  {
    slug: "compressor",
    label: "Image Compressor",
    shortLabel: "Compress",
    description: "Shrink JPG, PNG, GIF, SVG, and PDF payloads with selectable quality presets.",
    extensions: ["JPG", "JPEG", "PNG", "GIF", "SVG", "PDF"],
    popularPairs: [
      { from: "JPG", to: "MIN", slug: "compressor" },
      { from: "PNG", to: "MIN", slug: "compressor" },
      { from: "PDF", to: "MIN", slug: "compressor" },
    ],
    available: true,
  },
  {
    slug: "ebook",
    label: "Ebook Converter",
    shortLabel: "Ebooks",
    description: "Reference formats for EPUB, MOBI, AZW3, FB2, and digital reading workflows.",
    extensions: ["EPUB", "MOBI", "AZW3", "FB2", "LIT", "LRF", "PDB", "TCR"],
    popularPairs: [
      { from: "EPUB", to: "PDF", slug: "epub-to-pdf" },
      { from: "MOBI", to: "PDF", slug: "mobi-to-pdf" },
      { from: "AZW3", to: "PDF", slug: "azw3-to-pdf" },
    ],
    available: false,
    note: "Hosted ebook conversion requires desktop Calibre and is currently disabled on the server.",
  },
  {
    slug: "device",
    label: "Device Converter",
    shortLabel: "Device",
    description: "Prepare media files optimized for phones, tablets, and portable displays.",
    extensions: ["MP4", "AVI", "MOV", "MP3", "JPG", "PNG"],
    popularPairs: [
      { from: "MOV", to: "AVI", slug: "mov-to-avi" },
      { from: "MP4", to: "AVI", slug: "mp4-to-avi" },
    ],
    available: true,
  },
  {
    slug: "webservice",
    label: "Webservice Converter",
    shortLabel: "Webservice",
    description: "Optimize images, clips, and documents for fast web delivery and sharing.",
    extensions: ["WEBP", "JPG", "PNG", "PDF", "MP4", "OPUS"],
    popularPairs: [
      { from: "PNG", to: "WEBP", slug: "png-to-webp" },
      { from: "JPG", to: "WEBP", slug: "jpg-to-webp" },
    ],
    available: true,
  },
];

export const SEARCHABLE_FORMATS: Array<{ ext: string; section: string; label: string }> = [
  ...["mp3", "wav", "aac", "flac", "ogg", "opus", "wma", "aiff", "m4v", "mmf", "3g2"].map((ext) => ({
    ext,
    section: "audio",
    label: "Audio Converter",
  })),
  ...["mp4", "avi", "mov", "webm", "mkv", "flv", "wmv", "3gp", "mpg", "ogv"].map((ext) => ({
    ext,
    section: "video",
    label: "Video Converter",
  })),
  ...["png", "jpg", "jpeg", "webp", "svg", "bmp", "gif", "ico", "tga", "tiff", "wbmp"].map((ext) => ({
    ext,
    section: "image",
    label: "Image Converter",
  })),
  ...["pdf", "doc", "docx", "txt", "rtf", "odt", "html", "ppt", "pptx", "xlsx"].map((ext) => ({
    ext,
    section: "document",
    label: "Document Converter",
  })),
  ...["zip", "7z"].map((ext) => ({
    ext,
    section: "archive",
    label: "Archive Converter",
  })),
  ...["epub", "mobi", "azw3", "fb2", "lit", "lrf", "pdb", "tcr"].map((ext) => ({
    ext,
    section: "ebook",
    label: "Ebook Converter",
  })),
];

export const RELATED_TOOL_LIST: string[] = [
  // MP3
  "MP3 to AAC Converter", "MP3 to AIFF Converter", "MP3 to FLAC Converter", "MP3 to M4V Converter",
  "MP3 to MMF Converter", "MP3 to OGG Converter", "MP3 to OPUS Converter", "MP3 to WAV Converter",
  "MP3 to WMA Converter", "MP3 to 3G2 Converter",
  // WAV
  "WAV to AAC Converter", "WAV to AIFF Converter", "WAV to FLAC Converter", "WAV to MP3 Converter",
  "WAV to OGG Converter", "WAV to OPUS Converter", "WAV to WMA Converter",
  // AAC
  "AAC to FLAC Converter", "AAC to MP3 Converter", "AAC to OGG Converter", "AAC to OPUS Converter",
  "AAC to WAV Converter", "AAC to AIFF Converter",
  // FLAC
  "FLAC to AAC Converter", "FLAC to MP3 Converter", "FLAC to OGG Converter", "FLAC to OPUS Converter",
  "FLAC to WAV Converter",
  // Video
  "MP4 to AVI Converter", "MP4 to FLV Converter", "AVI to MP4 Converter", "AVI to WMV Converter",
  "AVI to MOV Converter", "AVI to MKV Converter", "AVI to FLV Converter", "AVI to WEBM Converter",
  "MOV to MP4 Converter", "MOV to AVI Converter", "MOV to MKV Converter", "MOV to FLV Converter",
  "WEBM to MP4 Converter", "WEBM to AVI Converter", "WEBM to MOV Converter", "WEBM to FLV Converter",
  // Archive
  "ZIP to 7Z Converter", "7Z to ZIP Converter", "ZIP to TAR.GZ Converter", "TAR.GZ to ZIP Converter",
  // Ebook
  "EPUB to PDF Converter", "MOBI to PDF Converter", "AZW3 to PDF Converter",
  // PDF
  "PDF to DOCX Converter", "PDF to DOC Converter", "PDF to HTML Converter", "PDF to ODT Converter",
  "PDF to RTF Converter", "PDF to TXT Converter", "PDF to XLSX Converter", "PDF to PPTX Converter",
  "PDF to PNG Converter", "PDF to JPG Converter", "PDF to GIF Converter",
  // Image
  "PNG to JPG Converter", "PNG to WEBP Converter", "PNG to GIF Converter", "PNG to TIFF Converter",
  "PNG to PDF Converter", "PNG to SVG Converter", "PNG to ICO Converter",
  "JPG to PNG Converter", "JPG to WEBP Converter", "JPG to GIF Converter", "JPG to TIFF Converter",
  "JPG to PDF Converter", "JPG to BMP Converter", "JPG to ICO Converter",
  "WEBP to JPG Converter", "WEBP to PNG Converter", "WEBP to GIF Converter", "WEBP to TIFF Converter",
  "SVG to JPG Converter", "SVG to PNG Converter", "SVG to WEBP Converter", "SVG to PDF Converter",
];

const UPPER_TOKENS = new Set([
  "mp3", "wav", "aac", "flac", "ogg", "opus", "wma", "aiff", "m4v", "mmf", "3g2",
  "mp4", "avi", "mov", "webm", "mkv", "flv", "wmv", "3gp", "mpg", "ogv",
  "png", "jpg", "jpeg", "webp", "svg", "bmp", "gif", "ico", "tga", "tiff", "wbmp",
  "pdf", "doc", "docx", "txt", "rtf", "odt", "html", "ppt", "pptx", "xlsx", "ods", "odp", "xls",
  "zip", "7z", "tar", "gz", "tar.gz", "epub", "mobi", "azw3", "fb2", "lit", "lrf", "pdb", "tcr", "eps",
]);

export function formatSlugToken(token: string): string {
  const lower = token.toLowerCase();
  if (lower === "to") return "to";
  if (UPPER_TOKENS.has(lower)) return lower.toUpperCase();
  return token.charAt(0).toUpperCase() + token.slice(1).toLowerCase();
}

export function formatSlugToTitle(slug: string): string {
  return decodeURIComponent(slug)
    .split("-")
    .map(formatSlugToken)
    .join(" ");
}

export function getConverterHeadingMeta(slug?: string): {
  title: string;
  subtitle: string;
  eyebrow: string;
  isPair: boolean;
  sourceExt?: string;
  targetExt?: string;
  categoryMeta?: ConverterCategoryMeta;
} {
  if (!slug) {
    return {
      title: "Convert any file with studio precision.",
      subtitle:
        "Transform images, PDFs, documents, audio, video, and archives in seconds. No sign-up, no desktop installs, up to 5 files at 100 MB each.",
      eyebrow: "Online File Workbench",
      isPair: false,
    };
  }

  const matchedCat = CONVERTER_CATEGORIES.find((cat) => cat.slug === slug.toLowerCase());
  if (matchedCat) {
    return {
      title: matchedCat.label,
      subtitle: matchedCat.description,
      eyebrow: `${matchedCat.shortLabel} Workspace`,
      isPair: false,
      categoryMeta: matchedCat,
    };
  }

  const decoded = decodeURIComponent(slug);
  const pairMatch = decoded.match(/^([a-z0-9.]+)-to-([a-z0-9.]+)$/i);
  if (pairMatch) {
    const sourceExt = pairMatch[1].toUpperCase();
    const targetExt = pairMatch[2].toUpperCase();
    const section = getFormatSection(pairMatch[1]);
    const categoryMeta = CONVERTER_CATEGORIES.find(
      (cat) => cat.slug === (section === "pdfs" ? "document" : section)
    );
    return {
      title: `${sourceExt} to ${targetExt} Converter`,
      subtitle: `Convert ${sourceExt} files to ${targetExt} online at Convertio.info. Fast, private, and free — no software needed.`,
      eyebrow: `${sourceExt} → ${targetExt}`,
      isPair: true,
      sourceExt,
      targetExt,
      categoryMeta,
    };
  }

  const title = `${formatSlugToTitle(slug)} Converter`;
  return {
    title,
    subtitle: `Convert ${formatSlugToTitle(slug)} files online at Convertio.info. Fast, private, and free — no software needed.`,
    eyebrow: "Specialized Tool",
    isPair: false,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, idx);
  return `${value >= 100 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}
