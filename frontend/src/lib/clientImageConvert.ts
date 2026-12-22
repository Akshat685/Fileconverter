const CLIENT_INPUT_EXTS = new Set(["png", "jpg", "jpeg", "webp"]);
const CLIENT_OUTPUT_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export function canConvertClientSide(
  inputExt: string,
  targetExt: string,
  isCompressor: boolean
): boolean {
  const src = inputExt.toLowerCase().replace(/^\./, "");
  const dst = targetExt.toLowerCase().replace(/^\./, "");
  if (!CLIENT_INPUT_EXTS.has(src)) return false;
  if (isCompressor) {
    return src === "jpg" || src === "jpeg" || src === "webp";
  }
  return Boolean(CLIENT_OUTPUT_MIME[dst]);
}

function loadImageElement(file: File): Promise<{ img: HTMLImageElement; objectUrl: string }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, objectUrl });
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Unable to decode image "${file.name}".`));
    };
    img.src = objectUrl;
  });
}

export async function convertImageInBrowser(
  file: File,
  targetExt: string,
  quality?: number
): Promise<{ blob: Blob; outputName: string }> {
  const dst = targetExt.toLowerCase().replace(/^\./, "");
  const mime = CLIENT_OUTPUT_MIME[dst];
  if (!mime) {
    throw new Error(`Unsupported browser image output: ${dst}`);
  }

  const { img, objectUrl } = await loadImageElement(file);
  try {
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (width <= 0 || height <= 0) {
      throw new Error(`Invalid image dimensions in "${file.name}".`);
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas 2D context unavailable.");
    }

    // Fill white background when flattening transparent images into JPEG
    if (mime === "image/jpeg") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(img, 0, 0, width, height);

    const q =
      mime === "image/png"
        ? undefined
        : Math.min(1, Math.max(0.1, (quality ?? 85) / 100));

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) resolve(result);
          else reject(new Error("Browser failed to encode converted image."));
        },
        mime,
        q
      );
    });

    const dotIdx = file.name.lastIndexOf(".");
    const baseName = dotIdx > 0 ? file.name.slice(0, dotIdx) : file.name;
    const outExt = dst === "jpeg" ? "jpg" : dst;
    return { blob, outputName: `${baseName}.${outExt}` };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
