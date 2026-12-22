import type { GoogleWindow } from "../types/converter";

const scriptPromises = new Map<string, Promise<void>>();

function loadExternalScript(
  src: string,
  id: string,
  attributes?: Record<string, string>
): Promise<void> {
  if (typeof document === "undefined") {
    return Promise.reject(new Error("Browser environment required."));
  }
  const existingPromise = scriptPromises.get(src);
  if (existingPromise) return existingPromise;

  const existingEl = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
  if (existingEl && existingEl.dataset.loaded === "true") {
    return Promise.resolve();
  }

  const promise = new Promise<void>((resolve, reject) => {
    const script = existingEl || document.createElement("script");
    if (!existingEl) {
      script.src = src;
      script.id = id;
      script.async = true;
      script.defer = true;
      if (attributes) {
        Object.entries(attributes).forEach(([key, value]) => {
          script.setAttribute(key, value);
        });
      }
      document.body.appendChild(script);
    }

    const onLoad = () => {
      script.dataset.loaded = "true";
      resolve();
    };
    const onError = () => {
      scriptPromises.delete(src);
      reject(new Error(`Unable to load required external script: ${id}`));
    };

    script.addEventListener("load", onLoad, { once: true });
    script.addEventListener("error", onError, { once: true });
  });

  scriptPromises.set(src, promise);
  return promise;
}

export function getGoogleWindow(): GoogleWindow {
  return window as unknown as GoogleWindow;
}

export async function ensureDropboxSdk(appKey: string): Promise<void> {
  if (!appKey) {
    throw new Error("Dropbox integration is not configured (missing VITE_DROPBOX_APP_KEY).");
  }
  const win = getGoogleWindow();
  if (win.Dropbox) return;
  await loadExternalScript("https://www.dropbox.com/static/api/2/dropins.js", "dropboxjs", {
    "data-app-key": appKey,
  });
}

let gapiInitPromise: Promise<void> | null = null;

export async function ensureGooglePickerSdk(apiKey: string): Promise<void> {
  if (!apiKey) {
    throw new Error("Google Drive integration is not configured (missing VITE_GOOGLE_API_KEY).");
  }
  if (gapiInitPromise) return gapiInitPromise;

  gapiInitPromise = (async () => {
    await Promise.all([
      loadExternalScript("https://apis.google.com/js/api.js", "google-gapi-js"),
      loadExternalScript("https://accounts.google.com/gsi/client", "google-gsi-js"),
    ]);

    const win = getGoogleWindow();
    if (!win.gapi) {
      throw new Error("Google API client did not initialize.");
    }

    await new Promise<void>((resolve, reject) => {
      win.gapi!.load("client:picker", async () => {
        try {
          await win.gapi!.client.init({
            apiKey,
            discoveryDocs: ["https://www.googleapis.com/discovery/v1/apis/drive/v3/rest"],
          });
          resolve();
        } catch {
          reject(
            new Error(
              "Google Drive picker could not be authorized for this origin. Use local upload or Dropbox instead."
            )
          );
        }
      });
    });
  })().catch((err) => {
    gapiInitPromise = null;
    throw err;
  });

  return gapiInitPromise;
}
