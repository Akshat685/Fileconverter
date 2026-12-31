export type BlogTopic =
  | "audio"
  | "video"
  | "compressor"
  | "document"
  | "ebook"
  | "archive"
  | "webservice"
  | "image"
  | "device";

export interface BlogArticle {
  id: string;
  title: string;
  type: BlogTopic;
  categoryLabel: string;
  readTime: string;
  description: string;
  converterSlug: string;
  body: string[];
  tips: string[];
}

export const BLOG_ARTICLES: BlogArticle[] = [
  {
    id: "audio-conversion-tools",
    title: "Best Audio Conversion Tools",
    type: "audio",
    categoryLabel: "Audio",
    readTime: "3 min read",
    description: "Convert between MP3, WAV, FLAC, OGG, and OPUS with predictable sound quality.",
    converterSlug: "audio",
    body: [
      "Choosing the right audio container depends on whether you are editing, archiving, or streaming. Lossless formats such as WAV and FLAC preserve every sample from the source recording, while OGG and OPUS deliver compact files suited for web playback and messaging.",
      "Inside Convertio.info, audio files pass through an FFmpeg pipeline with MP3, WAV, FLAC, AAC, OGG, OPUS, AIFF, and WMA outputs. Upload up to 5 tracks at a time (100 MB maximum each) and pick the target format directly from the queue.",
    ],
    tips: [
      "Use FLAC instead of WAV when you want lossless archival quality in roughly half the storage.",
      "Avoid transcoding from one lossy format to another repeatedly; keep a lossless master copy.",
      "Pick OPUS for voice recordings and modern browser playback at low bitrates.",
    ],
  },
  {
    id: "video-format-guide",
    title: "Video Format Guide",
    type: "video",
    categoryLabel: "Video",
    readTime: "4 min read",
    description: "Everything you need to know about choosing between MP4, AVI, MOV, WEBM, and FLV.",
    converterSlug: "video",
    body: [
      "Video files combine a container format (such as MP4, MKV, AVI, or WEBM) with audio and video codecs inside. When a clip fails to open in an editor or player, converting the container resolves compatibility issues immediately.",
      "Our video converter supports common source formats including MP4, AVI, MOV, WEBM, MKV, FLV, WMV, 3GP, MPG, and OGV, producing MP4, MOV, WEBM, MKV, AVI, or FLV output through FFmpeg. Videos above 1080p may be scaled down.",
    ],
    tips: [
      "Large high-bitrate clips take longer to process; allow extra time when batch-converting multiple videos.",
      "Always verify playback in your target editor after converting legacy WMV or 3GP sources.",
    ],
  },
  {
    id: "image-compression-tips",
    title: "Image Compression Tips",
    type: "compressor",
    categoryLabel: "Compression",
    readTime: "3 min read",
    description: "Reduce JPG, PNG, GIF, SVG, and PDF payloads with minimal perceptual quality loss.",
    converterSlug: "compressor",
    body: [
      "Oversized images are one of the top reasons pages feel sluggish on mobile connections. Choosing High (80%), Medium (60%), or Low (40%) quality lets you balance crisp detail against dramatic file-size savings.",
      "Compress JPG, PNG, GIF, SVG, and PDF files right inside the same workbench: select the Compress sub-section in the format picker and pick your target preset before running the batch.",
    ],
    tips: [
      "Start with High Quality (80%) for photographs and hero assets where gradients matter.",
      "PDF documents with heavy embedded scans benefit significantly from Medium or Low presets.",
    ],
  },
  {
    id: "pdf-to-word-conversion",
    title: "PDF to Word Conversion",
    type: "document",
    categoryLabel: "Documents",
    readTime: "3 min read",
    description: "Turn fixed PDF documents into editable DOCX, TXT, RTF, or ODT files easily.",
    converterSlug: "document",
    body: [
      "PDF excels at locking layout across screens and printers, but editing paragraphs or copying structured sections back into a report works best in DOCX, ODT, RTF, or plain TXT.",
      "Upload your PDF, open the format picker, and choose Document to pick DOCX, TXT, RTF, or ODT. You can also switch to PDF to Image to export every page as JPG, PNG, or GIF, for PDFs of up to 50 pages. Several pages arrive together in one ZIP. Converted documents keep the text, not the original layout.",
    ],
    tips: [
      "Choose TXT when you only need clean unformatted copy without styles.",
      "Select ODT if your team collaborates inside LibreOffice or open-document workflows.",
    ],
  },
  {
    id: "ebook-formats-explained",
    title: "eBook Formats Explained",
    type: "ebook",
    categoryLabel: "Ebooks",
    readTime: "4 min read",
    description: "Learn the differences between EPUB, MOBI, AZW3, FB2, and fixed-layout PDF.",
    converterSlug: "ebook",
    body: [
      "Reflowable formats like EPUB and AZW3 adapt text size and line spacing smoothly to any screen, whereas PDF preserves exact margins, footnotes, and multi-column magazine spreads.",
      "Our ebook converter turns the text of EPUB and FB2 files into PDF, DOCX, TXT, RTF, or ODT. Covers, images, and styling are not carried over. MOBI, AZW3, and other Kindle formats need a desktop tool such as Calibre.",
    ],
    tips: [
      "Use EPUB as the open standard for cross-device reading.",
      "Keep PDF exclusively for heavily illustrated manuals, worksheets, and textbooks.",
    ],
  },
  {
    id: "archive-converter-guide",
    title: "Archive Converter Guide",
    type: "archive",
    categoryLabel: "Archives",
    readTime: "2 min read",
    description: "When to choose ZIP or 7Z, and how to convert between them.",
    converterSlug: "archive",
    body: [
      "ZIP opens natively on Windows, macOS, and Linux without extra software, making it the safest default when emailing bundles to clients. 7Z achieves higher compression ratios when storage space or transfer size matters most.",
      "The converter unpacks your archive on the server and packs the same files and folders into the new format. Archives can hold up to 10,000 files and 500 MB when unpacked. Password-protected archives are not supported.",
    ],
    tips: [
      "Send ZIP when compatibility matters more than shaving off the final few percent.",
      "Use 7Z for archiving large collections of text, logs, or uncompressed assets.",
    ],
  },
  {
    id: "webservice-file-conversion",
    title: "Webservice-Based File Conversion",
    type: "webservice",
    categoryLabel: "Webservice",
    readTime: "3 min read",
    description: "How cloud-backed conversion pipelines eliminate heavy desktop software installs.",
    converterSlug: "webservice",
    body: [
      "Installing separate desktop utilities for FFmpeg, Sharp, Ghostscript, and archive packing adds maintenance overhead. A unified web pipeline handles format detection, server-side processing, and immediate cleanup behind a single clean interface.",
      "Uploaded files are used only for conversion. Server copies are deleted once your results reach your browser, or within about 20 minutes if something interrupts that.",
    ],
    tips: [
      "Connect Google Drive or Dropbox when your source files already live in the cloud.",
      "Verify the target format badge beside each file before clicking Convert.",
    ],
  },
  {
    id: "image-conversion-explained",
    title: "Image Conversion Explained",
    type: "image",
    categoryLabel: "Images",
    readTime: "3 min read",
    description: "JPG vs PNG vs WEBP vs TIFF vs SVG — know exactly which format to export.",
    converterSlug: "image",
    body: [
      "JPG is ideal for photographs with smooth color transitions. PNG excels at screenshots, UI elements, and crisp transparency. WEBP merges strong lossy and lossless compression for modern websites, while TIFF retains full detail for print pipelines.",
      "Inside the image converter, you can also convert JPG and PNG files straight into A4 PDF documents or shrink existing images via the Compress tab.",
    ],
    tips: [
      "Export transparent logos and UI overlays as PNG or WEBP.",
      "Convert photographs to WEBP for web delivery to lower page weight without harsh artifacts.",
    ],
  },
  {
    id: "device-specific-conversions",
    title: "Device Specific Conversions",
    type: "device",
    categoryLabel: "Devices",
    readTime: "3 min read",
    description: "Prepare photos, audio, and video clips so they play reliably on phones and tablets.",
    converterSlug: "device",
    body: [
      "Mobile devices, older media players, and classroom projectors often support a narrower subset of formats than desktop computers. Preparing compatible exports ahead of time prevents last-minute playback hiccups.",
      "Start with our Device workspace to select standard image, audio, or video outputs before transferring files over AirDrop, email, or cloud storage.",
    ],
    tips: [
      "Test one short sample file before converting a full presentation deck or video reel.",
      "Use compressed JPG or PDF versions when sharing large slide decks over cellular data.",
    ],
  },
];
