import { useCallback, useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Download,
  File as FileIcon,
  FileArchive,
  FileAudio,
  FileImage,
  FileText,
  FileVideo,
  FolderOpen,
  Loader2,
  Package,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { unzipSync, zipSync } from "fflate";
import {
  ACCEPTED_EXTENSIONS,
  COMPRESSIBLE_FORMATS,
  CONVERSION_TIMEOUT_MS,
  FORMAT_OPTIONS,
  MAX_FILE_SIZE_BYTES,
  MAX_FILE_SIZE_MB,
  MAX_FILES,
  QUALITY_MAP,
  SUPPORTED_DOCUMENT_INPUTS,
  SUPPORTED_EBOOK_INPUTS,
  formatBytes,
  getCurrentFormatOptions,
  getFormatSection,
  getSectionSubKeys,
} from "../data/formats";
import { ensureDropboxSdk, ensureGooglePickerSdk, getGoogleWindow } from "../lib/cloudPickers";
import { canConvertClientSide, convertImageInBrowser } from "../lib/clientImageConvert";
import { MOTION_DURATION, MOTION_EASE } from "../lib/motion";
import { cn } from "../lib/cn";
import type {
  ConvertedFile,
  DropboxChosenFile,
  FileItem,
  FormatSectionKey,
  GooglePickerData,
  GoogleTokenResponse,
} from "../types/converter";

interface DropboxProps {
  defaultTargetHint?: string;
}

function FileCategoryIcon({ section }: { section: FormatSectionKey }) {
  switch (section) {
    case "audio":
      return <FileAudio className="h-4.5 w-4.5" aria-hidden="true" />;
    case "video":
      return <FileVideo className="h-4.5 w-4.5" aria-hidden="true" />;
    case "image":
      return <FileImage className="h-4.5 w-4.5" aria-hidden="true" />;
    case "archive":
      return <FileArchive className="h-4.5 w-4.5" aria-hidden="true" />;
    case "pdfs":
    case "document":
      return <FileText className="h-4.5 w-4.5" aria-hidden="true" />;
    default:
      return <FileIcon className="h-4.5 w-4.5" aria-hidden="true" />;
  }
}

function DropboxMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M6 2L12 6L6 10L0 6L6 2ZM18 2L24 6L18 10L12 6L18 2ZM0 14L6 10L12 14L6 18L0 14ZM18 10L24 14L18 18L12 14L18 10ZM6 19.3L12 15.3L18 19.3L12 23.3L6 19.3Z" />
    </svg>
  );
}

function GoogleDriveMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M8.5 3.5H15.5L22 14.8H15L8.5 3.5Z" fill="currentColor" fillOpacity="0.88" />
      <path d="M2 14.8L5.5 8.8L12 20H5L2 14.8Z" fill="currentColor" fillOpacity="0.62" />
      <path d="M9.5 14.8H22L19 20H6.5L9.5 14.8Z" fill="currentColor" fillOpacity="0.42" />
    </svg>
  );
}

function formatSubSectionLabel(sub: string): string {
  return sub
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function tryMatchDefaultFormat(section: FormatSectionKey, hint?: string): {
  selectedSubSection?: string;
  selectedFormat: string;
} {
  if (!hint) return { selectedFormat: "" };
  const target = hint.toUpperCase();
  const options = FORMAT_OPTIONS[section];

  if (Array.isArray(options)) {
    if (options.includes(target)) {
      return { selectedSubSection: section, selectedFormat: `${section}:${target}` };
    }
    return { selectedFormat: "" };
  }

  for (const [sub, list] of Object.entries(options)) {
    if (list.includes(target)) {
      return { selectedSubSection: sub, selectedFormat: `${sub}:${target}` };
    }
  }
  return { selectedFormat: "" };
}

export default function Dropbox({ defaultTargetHint }: DropboxProps) {
  const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";
  const GOOGLE_API_KEY = import.meta.env.VITE_GOOGLE_API_KEY || "";
  const DROPBOX_APP_KEY = import.meta.env.VITE_DROPBOX_APP_KEY || "";
  const API_URL = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const queueContainerRef = useRef<HTMLDivElement>(null);
  const convertedUrlsRef = useRef<Set<string>>(new Set());
  const previewUrlsRef = useRef<Set<string>>(new Set());
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const handleConvertRef = useRef<() => void>(() => {});

  const [selectedFiles, setSelectedFiles] = useState<FileItem[]>([]);
  const [convertedFiles, setConvertedFiles] = useState<ConvertedFile[]>([]);
  const [isConverting, setIsConverting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [isZipping, setIsZipping] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [cloudLoading, setCloudLoading] = useState<"dropbox" | "google" | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [compressErrors, setCompressErrors] = useState<Record<string, string>>({});
  const [confirmClear, setConfirmClear] = useState(false);
  const [statusAnnouncement, setStatusAnnouncement] = useState("");

  // Revoke any object URLs and abort pending upload on unmount to avoid leaks
  useEffect(() => {
    const convertedUrls = convertedUrlsRef.current;
    const previewUrls = previewUrlsRef.current;
    return () => {
      xhrRef.current?.abort();
      convertedUrls.forEach((url) => URL.revokeObjectURL(url));
      convertedUrls.clear();
      previewUrls.forEach((url) => URL.revokeObjectURL(url));
      previewUrls.clear();
    };
  }, []);

  // Close open format menus on click outside or Escape
  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (
        queueContainerRef.current &&
        !queueContainerRef.current.contains(event.target as Node)
      ) {
        setSelectedFiles((prev) =>
          prev.some((item) => item.showMenu) ? prev.map((item) => ({ ...item, showMenu: false })) : prev
        );
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedFiles((prev) =>
          prev.some((item) => item.showMenu) ? prev.map((item) => ({ ...item, showMenu: false })) : prev
        );
        setConfirmClear(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, []);

  const revokeConvertedUrls = useCallback((items: ConvertedFile[]) => {
    items.forEach((item) => {
      if (item.url) {
        URL.revokeObjectURL(item.url);
        convertedUrlsRef.current.delete(item.url);
      }
    });
  }, []);

  /** Removes results that no longer match the chosen format. */
  const discardResults = (ids: string[]) => {
    const isStale = (file: ConvertedFile) => ids.includes(file.originalId);
    revokeConvertedUrls(convertedFiles.filter(isStale));
    setConvertedFiles((prev) => prev.filter((file) => !isStale(file)));
  };

  const appendFiles = useCallback(
    (chosen: Array<{ file: File; source: FileItem["source"]; sourceUrl?: string }>) => {
      // The server refuses a whole upload if one file has an unknown type
      const isSupported = ({ file }: { file: File }) =>
        ACCEPTED_EXTENSIONS.includes(`.${file.name.split(".").pop()?.toLowerCase()}`);
      const incoming = chosen.filter(isSupported);
      const skipped = chosen.filter((entry) => !isSupported(entry)).map((entry) => `"${entry.file.name}"`);
      const skippedMessage =
        skipped.length > 0 ? `Not added, because the file type is not supported: ${skipped.join(", ")}.` : null;
      if (incoming.length === 0) {
        if (skippedMessage) setErrorMessage(skippedMessage);
        return;
      }

      const oversized = incoming.find((entry) => entry.file.size > MAX_FILE_SIZE_BYTES);
      if (oversized) {
        setErrorMessage(
          `"${oversized.file.name}" exceeds the ${MAX_FILE_SIZE_MB} MB per-file limit.`
        );
        return;
      }

      setSelectedFiles((prev) => {
        if (prev.length + incoming.length > MAX_FILES) {
          setErrorMessage(`Maximum ${MAX_FILES} files allowed per batch.`);
          return prev;
        }

        const mapped: FileItem[] = incoming.map(({ file, source, sourceUrl }) => {
          const ext = file.name.split(".").pop()?.toLowerCase() || "";
          const section = getFormatSection(ext);
          const prefill = tryMatchDefaultFormat(section, defaultTargetHint);
          let previewUrl: string | undefined;
          if (file.type.startsWith("image/") && typeof URL.createObjectURL === "function") {
            previewUrl = URL.createObjectURL(file);
            previewUrlsRef.current.add(previewUrl);
          }
          return {
            id: `${file.name}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
            file,
            source,
            sourceUrl,
            section,
            selectedSubSection: prefill.selectedSubSection,
            selectedFormat: prefill.selectedFormat,
            showMenu: false,
            previewUrl,
          };
        });

        setConvertedFiles((old) => {
          revokeConvertedUrls(old);
          return [];
        });
        setErrorMessage(skippedMessage);
        setConfirmClear(false);
        setStatusAnnouncement(`Added ${mapped.length} file${mapped.length > 1 ? "s" : ""} to the queue.`);
        return [...prev, ...mapped];
      });
    },
    [defaultTargetHint, revokeConvertedUrls]
  );

  const handleLocalFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length > 0) {
      appendFiles(Array.from(files).map((file) => ({ file, source: "local" as const })));
      event.target.value = "";
    }
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!isDragOver) setIsDragOver(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (event.currentTarget.contains(event.relatedTarget as Node)) return;
    setIsDragOver(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragOver(false);
    const files = event.dataTransfer?.files;
    if (files && files.length > 0) {
      appendFiles(Array.from(files).map((file) => ({ file, source: "local" as const })));
    }
  };

  const handleDropboxUpload = async () => {
    setErrorMessage(null);
    setCloudLoading("dropbox");
    try {
      await ensureDropboxSdk(DROPBOX_APP_KEY);
      const win = getGoogleWindow();
      if (!win.Dropbox) {
        throw new Error("Dropbox chooser is unavailable.");
      }

      win.Dropbox.choose({
        linkType: "direct",
        multiselect: true,
        extensions: ACCEPTED_EXTENSIONS,
        success: async (files: DropboxChosenFile[]) => {
          try {
            const fetched = await Promise.all(
              files.map(async (entry) => {
                const response = await fetch(entry.link);
                if (!response.ok) throw new Error(`Failed to fetch ${entry.name}`);
                const blob = await response.blob();
                return {
                  file: new File([blob], entry.name, { type: blob.type }),
                  source: "dropbox" as const,
                  sourceUrl: entry.link,
                };
              })
            );
            appendFiles(fetched);
          } catch (err) {
            setErrorMessage(
              err instanceof Error ? err.message : "Failed to load selected files from Dropbox."
            );
          } finally {
            setCloudLoading(null);
          }
        },
        cancel: () => setCloudLoading(null),
        error: () => {
          setErrorMessage("Failed to load files from Dropbox.");
          setCloudLoading(null);
        },
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to connect to Dropbox."
      );
      setCloudLoading(null);
    }
  };

  const handlePickerResponse = useCallback(
    async (data: GooglePickerData, token: string) => {
      const win = getGoogleWindow();
      if (data.action !== win.google?.picker?.Action.PICKED) {
        setCloudLoading(null);
        return;
      }

      try {
        const fetched = await Promise.all(
          data.docs.map(async (doc) => {
            const response = await fetch(
              `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(doc.id)}?alt=media`,
              { headers: { Authorization: `Bearer ${token}` } }
            );
            if (!response.ok) {
              throw new Error(`Could not retrieve "${doc.name}" from Google Drive (${response.status}).`);
            }
            const blob = await response.blob();
            return {
              file: new File([blob], doc.name, { type: blob.type }),
              source: "google" as const,
              sourceUrl: doc.url,
            };
          })
        );
        appendFiles(fetched);
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to import files from Google Drive."
        );
      } finally {
        setCloudLoading(null);
      }
    },
    [appendFiles]
  );

  const handleGoogleDriveUpload = async () => {
    setErrorMessage(null);
    if (!GOOGLE_CLIENT_ID) {
      setErrorMessage("Google Drive integration is not configured (missing VITE_GOOGLE_CLIENT_ID).");
      return;
    }

    setCloudLoading("google");
    try {
      await ensureGooglePickerSdk(GOOGLE_API_KEY);
      const win = getGoogleWindow();
      const oauth2 = win.google?.accounts?.oauth2;
      const pickerApi = win.google?.picker;

      if (!oauth2 || !pickerApi) {
        throw new Error("Google Drive picker is unavailable in this browser.");
      }

      const tokenClient = oauth2.initTokenClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: "https://www.googleapis.com/auth/drive.readonly",
        callback: (response: GoogleTokenResponse) => {
          if (!response?.access_token) {
            setErrorMessage("Google sign-in did not return access permission.");
            setCloudLoading(null);
            return;
          }
          try {
            const view = new pickerApi.View(pickerApi.ViewId.DOCS);
            const picker = new pickerApi.PickerBuilder()
              .addView(view)
              .setOAuthToken(response.access_token)
              .setDeveloperKey(GOOGLE_API_KEY)
              .setOrigin(window.location.origin)
              .setCallback((data) => handlePickerResponse(data, response.access_token!))
              .build();
            picker.setVisible(true);
          } catch {
            setErrorMessage("Failed to open Google Drive Picker.");
            setCloudLoading(null);
          }
        },
      });

      tokenClient.requestAccessToken();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to initialize Google Drive picker."
      );
      setCloudLoading(null);
    }
  };

  const toggleMenu = (id: string) => {
    setCompressErrors({});
    setSelectedFiles((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, showMenu: !item.showMenu } : { ...item, showMenu: false }
      )
    );
  };

  const selectSubSection = (id: string, subSection: string) => {
    setCompressErrors({});
    discardResults([id]);
    setSelectedFiles((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        if (subSection === "compressor") {
          const ext = item.file.name.split(".").pop()?.toLowerCase() || "";
          if (!COMPRESSIBLE_FORMATS.includes(ext as (typeof COMPRESSIBLE_FORMATS)[number])) {
            setCompressErrors((errs) => ({
              ...errs,
              [id]: "Compression is only supported for JPG, PNG, GIF, SVG, or PDF files.",
            }));
          }
        }
        return {
          ...item,
          selectedSubSection: subSection,
          selectedFormat: "",
          selectedQuality: undefined,
        };
      })
    );
  };

  const selectFormat = (id: string, format: string, subSection: string) => {
    const target = selectedFiles.find((item) => item.id === id);
    if (!target) return;
    const ext = target.file.name.split(".").pop()?.toLowerCase() || "";
    if (
      subSection === "compressor" &&
      !COMPRESSIBLE_FORMATS.includes(ext as (typeof COMPRESSIBLE_FORMATS)[number])
    ) {
      setCompressErrors((errs) => ({
        ...errs,
        [id]: "Compression is only supported for JPG, PNG, GIF, SVG, or PDF files.",
      }));
      return;
    }

    setCompressErrors({});
    setErrorMessage(null);
    if (target.selectedFormat !== `${subSection}:${format}`) discardResults([id]);
    setSelectedFiles((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              selectedSubSection: subSection,
              selectedFormat: `${subSection}:${format}`,
              selectedQuality: subSection === "compressor" ? QUALITY_MAP[format] || 80 : undefined,
              showMenu: false,
            }
          : item
      )
    );
  };

  const applyFormatToAll = (encoded: string) => {
    if (!encoded) return;
    const [subSection, fmt] = encoded.split(":");
    setCompressErrors({});
    setErrorMessage(null);
    discardResults(selectedFiles.filter((item) => item.selectedFormat !== encoded).map((item) => item.id));
    setSelectedFiles((prev) =>
      prev.map((item) => {
        if (subSection === "compressor") {
          const ext = item.file.name.split(".").pop()?.toLowerCase() || "";
          if (!COMPRESSIBLE_FORMATS.includes(ext as (typeof COMPRESSIBLE_FORMATS)[number])) {
            return item;
          }
        }
        return {
          ...item,
          selectedSubSection: subSection,
          selectedFormat: encoded,
          selectedQuality: subSection === "compressor" ? QUALITY_MAP[fmt] || 80 : undefined,
          showMenu: false,
        };
      })
    );
  };

  const removeFile = (id: string) => {
    setSelectedFiles((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
        previewUrlsRef.current.delete(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
    setConvertedFiles((prev) => {
      const removed = prev.filter((item) => item.originalId === id);
      revokeConvertedUrls(removed);
      return prev.filter((item) => item.originalId !== id);
    });
    setCompressErrors((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setErrorMessage(null);
  };

  const clearQueue = () => {
    previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    previewUrlsRef.current.clear();
    revokeConvertedUrls(convertedFiles);
    setSelectedFiles([]);
    setConvertedFiles([]);
    setCompressErrors({});
    setErrorMessage(null);
    setConfirmClear(false);
    setStatusAnnouncement("Queue cleared.");
  };

  // Clipboard paste (Ctrl/Cmd + V) for screenshots/files
  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const files = Array.from(event.clipboardData?.files || []);
      if (files.length === 0) return;
      event.preventDefault();
      appendFiles(
        files.map((file, idx) => {
          const ext = file.name?.split(".").pop() || (file.type.split("/")[1] || "png");
          const normalized = file.name && file.name !== "image.png"
            ? file
            : new File([file], `pasted-${Date.now()}-${idx + 1}.${ext}`, { type: file.type });
          return { file: normalized, source: "local" as const };
        })
      );
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [appendFiles]);

  const handleConvert = async () => {
    if (isConverting) return;
    if (selectedFiles.length === 0) {
      setErrorMessage("Add at least one file before converting.");
      return;
    }
    const unsupportedEbook = selectedFiles.find((item) => {
      const ext = item.file.name.split(".").pop()?.toLowerCase() || "";
      return (
        item.section === "ebook" &&
        !SUPPORTED_EBOOK_INPUTS.includes(ext as (typeof SUPPORTED_EBOOK_INPUTS)[number])
      );
    });
    if (unsupportedEbook) {
      setErrorMessage(
        `Converting "${unsupportedEbook.file.name}" requires desktop Calibre. EPUB and FB2 are supported natively.`
      );
      return;
    }
    const unsupportedDoc = selectedFiles.find((item) => {
      const ext = item.file.name.split(".").pop()?.toLowerCase() || "";
      return (
        item.section === "document" &&
        !SUPPORTED_DOCUMENT_INPUTS.includes(ext as (typeof SUPPORTED_DOCUMENT_INPUTS)[number])
      );
    });
    if (unsupportedDoc) {
      setErrorMessage(
        `Converting "${unsupportedDoc.file.name}" is not supported yet.`
      );
      return;
    }
    if (selectedFiles.some((item) => !item.selectedFormat)) {
      setErrorMessage("Choose an output format for every file in the queue.");
      return;
    }

    type PreparedTask = {
      item: FileItem;
      name: string;
      target: string;
      type: string;
      subSection: string;
      id: string;
      quality?: number;
      useClient: boolean;
    };

    let tasks: PreparedTask[];
    try {
      tasks = selectedFiles.map((item) => {
        const [subSection, targetLabel] = item.selectedFormat.split(":");
        const ext = item.file.name.split(".").pop()?.toLowerCase() || "";
        const isCompressor = subSection === "compressor";

        if (
          isCompressor &&
          !COMPRESSIBLE_FORMATS.includes(ext as (typeof COMPRESSIBLE_FORMATS)[number])
        ) {
          throw new Error("Compression is only supported for JPG, PNG, GIF, SVG, or PDF files.");
        }
        if (isCompressor && !item.selectedQuality) {
          throw new Error(`Select a compression quality preset for "${item.file.name}".`);
        }

        const target = isCompressor ? ext : targetLabel?.toLowerCase() || "";
        return {
          item,
          name: item.file.name,
          target,
          type: isCompressor ? "compressor" : item.section,
          subSection,
          id: item.id,
          quality: isCompressor ? item.selectedQuality : undefined,
          useClient: canConvertClientSide(ext, target, isCompressor),
        };
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Invalid format selection.");
      return;
    }

    const clientTasks = tasks.filter((t) => t.useClient);
    const serverTasks = tasks.filter((t) => !t.useClient);

    if (serverTasks.length > 0 && !API_URL) {
      setErrorMessage("Conversion server URL is not configured (missing VITE_API_URL).");
      return;
    }

    revokeConvertedUrls(convertedFiles);
    setConvertedFiles(
      tasks.map((task) => ({
        originalId: task.id,
        name: task.name,
        url: "",
        loading: false,
        converting: true,
      }))
    );
    setIsConverting(true);
    setUploadProgress(serverTasks.length > 0 ? 0 : null);
    setErrorMessage(null);
    setStatusAnnouncement(`Converting ${tasks.length} file${tasks.length > 1 ? "s" : ""}...`);

    const completedMap = new Map<string, ConvertedFile>();
    const markFailed = (task: PreparedTask, error: string) => {
      completedMap.set(task.id, {
        originalId: task.id,
        name: task.name,
        url: "",
        loading: false,
        converting: false,
        error,
      });
    };

    try {
      // 1. Instant browser-side image conversion / compression
      await Promise.all(
        clientTasks.map(async (task) => {
          try {
            const { blob, outputName } = await convertImageInBrowser(
              task.item.file,
              task.target,
              task.quality
            );
            const url = URL.createObjectURL(blob);
            convertedUrlsRef.current.add(url);
            completedMap.set(task.id, {
              originalId: task.id,
              name: outputName,
              url,
              blob,
              size: blob.size,
              loading: false,
              converting: false,
              viaClient: true,
            });
          } catch (err) {
            markFailed(
              task,
              err instanceof Error ? err.message : `Failed to convert "${task.name}" in browser.`
            );
          }
        })
      );

      // 2. Server-side pipeline for remaining formats
      if (serverTasks.length > 0) {
        const formData = new FormData();
        serverTasks.forEach((task) => formData.append("files", task.item.file));
        formData.append(
          "formats",
          JSON.stringify(
            serverTasks.map((t) => ({
              name: t.name,
              target: t.target,
              type: t.type,
              subSection: t.subSection,
              id: t.id,
              quality: t.quality,
            }))
          )
        );

        const responseText = await new Promise<string>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhrRef.current = xhr;
          xhr.open("POST", `${API_URL}/api/convert`);
          xhr.timeout = CONVERSION_TIMEOUT_MS;

          xhr.upload.onprogress = (event) => {
            if (event.lengthComputable) {
              const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
              setUploadProgress(pct);
            }
          };

          xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
              resolve(xhr.responseText);
            } else {
              let serverMsg = `Conversion failed with status ${xhr.status}.`;
              try {
                const errorData = JSON.parse(xhr.responseText) as { error?: string; files?: unknown[] };
                // Every file failed, and the server gives a reason for each one
                if (errorData.files) {
                  resolve(xhr.responseText);
                  return;
                }
                if (errorData.error) serverMsg = errorData.error;
              } catch {
                // Keep status message
              }
              reject(new Error(serverMsg));
            }
          };

          xhr.onerror = () => reject(new Error("Failed to fetch"));
          xhr.ontimeout = () => reject(new Error("timeout"));
          xhr.onabort = () => reject(new Error("cancelled"));
          xhr.send(formData);
        });

        xhrRef.current = null;
        setUploadProgress(100);

        const data = JSON.parse(responseText) as {
          files: Array<{ name: string; path?: string; pages?: number; error?: string }>;
        };

        await Promise.all(
          data.files.map(async (file, index) => {
            const task = serverTasks[index];
            if (!file.path) {
              markFailed(task, file.error || "This file could not be converted.");
              return;
            }
            try {
              const fileRes = await fetch(`${API_URL}${file.path}`);
              if (!fileRes.ok) throw new Error(`Download fetch failed (${fileRes.status})`);
              const blob = await fileRes.blob();
              // The result is safe in this tab, so remove the server copy. If this fails, the server's
              // own cleanup removes it within about 20 minutes.
              const serverFile = file.path.split("/").pop() || "";
              void fetch(`${API_URL}/api/delete/${encodeURIComponent(serverFile)}`, {
                method: "DELETE",
                keepalive: true,
              }).catch(() => {});
              const url = URL.createObjectURL(blob);
              convertedUrlsRef.current.add(url);
              completedMap.set(task.id, {
                originalId: task.id,
                name: file.name,
                url,
                blob,
                size: blob.size,
                loading: false,
                converting: false,
                viaClient: false,
                pages: file.pages,
              });
            } catch {
              markFailed(task, `Failed to download converted file "${file.name}".`);
            }
          })
        );
      }

      const results = tasks
        .map((t) => completedMap.get(t.id))
        .filter((entry): entry is ConvertedFile => Boolean(entry));
      setConvertedFiles(results);

      const failed = results.filter((entry) => entry.error);
      const convertedCount = results.length - failed.length;
      if (failed.length === 0) {
        setStatusAnnouncement(`All ${convertedCount} files ready to download.`);
      } else {
        setErrorMessage(
          tasks.length === 1
            ? failed[0].error || "Conversion failed."
            : `${failed.length} of ${tasks.length} files could not be converted. The reason is shown next to each one.`
        );
        setStatusAnnouncement(
          convertedCount === 0 ? "Conversion failed." : `${convertedCount} of ${tasks.length} files converted.`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unknown error during conversion.";
      if (msg === "cancelled") {
        setErrorMessage(null);
        setStatusAnnouncement("Conversion cancelled.");
      } else {
        setErrorMessage(
          msg.toLowerCase().includes("timeout")
            ? "Conversion timed out after 300 seconds. Try smaller files or retry shortly."
            : msg.includes("Failed to fetch")
            ? "Could not reach the conversion server. Check your connection and try again."
            : `Conversion failed: ${msg}`
        );
        setStatusAnnouncement("Conversion encountered an error.");
      }
      setConvertedFiles((prev) =>
        [
          ...completedMap.values(),
          ...prev
            .filter((f) => !completedMap.has(f.originalId))
            .map((file) => ({ ...file, converting: false })),
        ]
      );
    } finally {
      xhrRef.current = null;
      setUploadProgress(null);
      setIsConverting(false);
    }
  };

  const handleCancelConvert = () => {
    if (xhrRef.current) {
      xhrRef.current.abort();
    }
  };

  const handleDownloadAllZip = async () => {
    if (completedFiles.length === 0 || isZipping) return;
    setIsZipping(true);
    try {
      const entries: Record<string, Uint8Array> = {};
      const usedNames = new Map<string, number>();

      for (const file of completedFiles) {
        const blob = file.blob ?? (await (await fetch(file.url)).blob());
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let name = file.name;
        const count = usedNames.get(name) || 0;
        if (count > 0) {
          const dot = name.lastIndexOf(".");
          name = dot > 0 ? `${name.slice(0, dot)}_${count}${name.slice(dot)}` : `${name}_${count}`;
        }
        usedNames.set(file.name, count + 1);
        if (file.pages && file.pages > 1) {
          // Put page images in a folder instead of nesting one ZIP inside another
          const folder = name.replace(/\.zip$/, "");
          for (const [imageName, image] of Object.entries(unzipSync(bytes))) {
            entries[`${folder}/${imageName}`] = image;
          }
        } else {
          entries[name] = bytes;
        }
      }

      const zipped = zipSync(entries, { level: 6 });
      const zipBuffer = new Uint8Array(zipped.byteLength);
      zipBuffer.set(zipped);
      const zipBlob = new Blob([zipBuffer], { type: "application/zip" });
      const zipUrl = URL.createObjectURL(zipBlob);
      const anchor = document.createElement("a");
      anchor.href = zipUrl;
      anchor.download = "convertio-batch.zip";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(zipUrl), 2000);
      setStatusAnnouncement(`Downloaded ${completedFiles.length} files as convertio-batch.zip.`);
    } catch {
      setErrorMessage("Could not bundle converted files into a ZIP. Try individual downloads.");
    } finally {
      setIsZipping(false);
    }
  };

  const handleDownload = (file: ConvertedFile) => {
    setConvertedFiles((prev) =>
      prev.map((item) => (item.originalId === file.originalId ? { ...item, loading: true } : item))
    );
    try {
      const anchor = document.createElement("a");
      anchor.href = file.url;
      anchor.download = file.name;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } finally {
      window.setTimeout(() => {
        setConvertedFiles((prev) =>
          prev.map((item) =>
            item.originalId === file.originalId ? { ...item, loading: false } : item
          )
        );
      }, 300);
    }
  };

  const completedFiles = convertedFiles.filter((file) => !file.converting && Boolean(file.url));
  const readyToConvert =
    !isConverting &&
    selectedFiles.length > 0 &&
    selectedFiles.every((item) => {
      const ext = item.file.name.split(".").pop()?.toLowerCase() || "";
      if (
        item.section === "ebook" &&
        !SUPPORTED_EBOOK_INPUTS.includes(ext as (typeof SUPPORTED_EBOOK_INPUTS)[number])
      ) {
        return false;
      }
      if (
        item.section === "document" &&
        !SUPPORTED_DOCUMENT_INPUTS.includes(ext as (typeof SUPPORTED_DOCUMENT_INPUTS)[number])
      ) {
        return false;
      }
      if (!item.selectedFormat) return false;
      if (item.selectedSubSection === "compressor" && !item.selectedQuality) return false;
      return true;
    });

  // Keyboard shortcut: Ctrl/Cmd + Enter to convert when queue is ready
  handleConvertRef.current = () => {
    if (readyToConvert) {
      void handleConvert();
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
        event.preventDefault();
        handleConvertRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const firstSection = selectedFiles[0]?.section;
  const sharedBatchSection =
    selectedFiles.length >= 2 &&
    firstSection &&
    selectedFiles.every((item) => {
      const ext = item.file.name.split(".").pop()?.toLowerCase() || "";
      if (item.section !== firstSection) return false;
      if (item.section === "ebook") {
        return SUPPORTED_EBOOK_INPUTS.includes(ext as (typeof SUPPORTED_EBOOK_INPUTS)[number]);
      }
      if (item.section === "document") {
        return SUPPORTED_DOCUMENT_INPUTS.includes(ext as (typeof SUPPORTED_DOCUMENT_INPUTS)[number]);
      }
      return true;
    })
      ? firstSection
      : null;

  const batchOptions = sharedBatchSection
    ? getSectionSubKeys(sharedBatchSection).flatMap((sub) =>
        getCurrentFormatOptions(sharedBatchSection, sub).map((fmt) => ({
          value: `${sub}:${fmt}`,
          label: sub === "compressor" ? `Compress · ${fmt}` : fmt,
        }))
      )
    : [];

  return (
    <section className="mx-auto max-w-6xl px-4 pb-12 sm:px-6 lg:px-8" aria-label="File conversion workbench">
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {statusAnnouncement}
      </div>

      <div
        onDragEnter={handleDragOver}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          "studio-card relative rounded-2xl p-4 sm:p-7 lg:p-8 transition-colors duration-200",
          isDragOver && "border-accent bg-accent-soft/45"
        )}
      >
        {/* Dropzone surface */}
        <div
          className={cn(
            "studio-grid relative rounded-xl border border-dashed px-5 py-9 sm:px-8 sm:py-11 text-center transition-colors duration-200",
            isDragOver
              ? "border-accent bg-accent-soft/50"
              : "border-line-strong bg-surface-subtle/60 hover:border-ink-muted"
          )}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            onChange={handleLocalFileChange}
            className="hidden"
            accept={ACCEPTED_EXTENSIONS.join(",")}
            aria-label="Choose files from device"
          />

          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-line bg-surface text-accent shadow-sm">
            <UploadCloud className="h-5.5 w-5.5" aria-hidden="true" />
          </div>

          <h2 className="font-display text-lg sm:text-xl font-semibold text-ink">
            {isDragOver ? "Release to add files to queue" : "Drop files or choose a source"}
          </h2>
          <p className="mt-1.5 text-sm text-ink-muted">
            Supports images, PDFs, Office docs, audio, video, and archives.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-accent-hover cursor-pointer"
            >
              <FolderOpen className="h-4 w-4" aria-hidden="true" />
              Choose files
            </button>

            <button
              type="button"
              onClick={handleDropboxUpload}
              disabled={cloudLoading !== null}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-line bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:border-line-strong hover:bg-surface-subtle disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer"
            >
              {cloudLoading === "dropbox" ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <DropboxMark />
              )}
              Dropbox
            </button>

            <button
              type="button"
              onClick={handleGoogleDriveUpload}
              disabled={cloudLoading !== null}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-line bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:border-line-strong hover:bg-surface-subtle disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer"
            >
              {cloudLoading === "google" ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <GoogleDriveMark />
              )}
              Google Drive
            </button>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 font-mono text-[11px] text-ink-muted">
            <span>Max {MAX_FILE_SIZE_MB} MB / file</span>
            <span aria-hidden="true">·</span>
            <span>Up to {MAX_FILES} files per batch</span>
            <span aria-hidden="true" className="hidden sm:inline">·</span>
            <span className="hidden sm:inline">Paste with Ctrl/Cmd + V</span>
            {defaultTargetHint && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-accent-ink">Preset target: .{defaultTargetHint.toUpperCase()}</span>
              </>
            )}
          </div>
        </div>

        {/* Error Banner */}
        <AnimatePresence>
          {errorMessage && (
            <motion.div
              role="alert"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: MOTION_DURATION.fast, ease: MOTION_EASE }}
              className="mt-4 flex items-start justify-between gap-3 rounded-xl border border-err/25 bg-err-soft px-4 py-3 text-sm text-err"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errorMessage}</span>
              </div>
              <button
                type="button"
                aria-label="Dismiss error"
                onClick={() => setErrorMessage(null)}
                className="inline-flex h-8 w-8 -mr-1 -mt-1 shrink-0 items-center justify-center rounded-md hover:bg-err/10 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* File Queue */}
        <div ref={queueContainerRef}>
          <AnimatePresence initial={false}>
            {selectedFiles.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: MOTION_DURATION.standard, ease: MOTION_EASE }}
                className="mt-6"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                      Queue ({selectedFiles.length}/{MAX_FILES})
                    </span>

                    {sharedBatchSection && batchOptions.length > 0 && !isConverting && (
                      <label className="inline-flex items-center gap-2 text-xs text-ink-muted">
                        <span className="hidden sm:inline">Convert all to</span>
                        <select
                          aria-label="Convert all queued files to format"
                          defaultValue=""
                          onChange={(e) => {
                            applyFormatToAll(e.target.value);
                            e.currentTarget.value = "";
                          }}
                          className="min-h-[36px] rounded-lg border border-line bg-surface px-2.5 font-mono text-[11px] font-medium text-ink focus:border-accent focus:outline-none cursor-pointer"
                        >
                          <option value="" disabled>
                            Convert all…
                          </option>
                          {batchOptions.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {!confirmClear ? (
                      <button
                        type="button"
                        disabled={isConverting}
                        onClick={() => setConfirmClear(true)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-ink-muted transition-colors hover:bg-surface-subtle hover:text-err disabled:opacity-40 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Clear queue
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="text-ink-muted">Remove all?</span>
                        <button
                          type="button"
                          onClick={clearQueue}
                          className="min-h-[34px] rounded-md bg-err px-2.5 font-medium text-white dark:text-canvas cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClear(false)}
                          className="min-h-[34px] rounded-md border border-line bg-surface px-2.5 font-medium text-ink cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <AnimatePresence initial={false}>
                    {selectedFiles.map((item) => {
                      const ext = item.file.name.split(".").pop()?.toUpperCase() || "FILE";
                      const convertedFile = convertedFiles.find(
                        (file) => file.originalId === item.id
                      );
                      const subKeys = getSectionSubKeys(item.section);
                      const activeSub = item.selectedSubSection || subKeys[0];
                      const formatChoices = getCurrentFormatOptions(item.section, activeSub);
                      const selectedLabel = item.selectedFormat.split(":")[1];
                      const isEbook =
                        item.section === "ebook" &&
                        !SUPPORTED_EBOOK_INPUTS.includes(
                          ext.toLowerCase() as (typeof SUPPORTED_EBOOK_INPUTS)[number]
                        );
                      const isUnsupportedDoc =
                        item.section === "document" &&
                        !SUPPORTED_DOCUMENT_INPUTS.includes(
                          ext.toLowerCase() as (typeof SUPPORTED_DOCUMENT_INPUTS)[number]
                        );

                      return (
                        <motion.div
                          layout
                          key={item.id}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, x: -16 }}
                          transition={{ duration: MOTION_DURATION.fast, ease: MOTION_EASE }}
                          className={cn(
                            "relative rounded-xl border bg-surface p-3.5 sm:p-4 transition-colors",
                            convertedFile?.converting
                              ? "border-accent/40 overflow-hidden progress-shimmer"
                              : convertedFile && !convertedFile.converting && convertedFile.url
                              ? "border-ok/35"
                              : "border-line"
                          )}
                        >
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex min-w-0 items-center gap-3">
                              <div
                                className={cn(
                                  "flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border",
                                  convertedFile?.url
                                    ? "border-ok/30 bg-ok-soft text-ok"
                                    : "border-line bg-surface-subtle text-ink-secondary"
                                )}
                              >
                                {convertedFile?.converting ? (
                                  <Loader2 className="h-4.5 w-4.5 animate-spin text-accent" aria-hidden="true" />
                                ) : item.previewUrl && !convertedFile?.url ? (
                                  <img
                                    src={item.previewUrl}
                                    alt=""
                                    className="h-full w-full object-cover"
                                  />
                                ) : convertedFile?.url ? (
                                  <CheckCircle2 className="h-4.5 w-4.5" aria-hidden="true" />
                                ) : (
                                  <FileCategoryIcon section={item.section} />
                                )}
                              </div>

                              <div className="min-w-0 flex-1">
                                <p
                                  className="truncate text-sm font-medium text-ink"
                                  title={item.file.name}
                                >
                                  {item.file.name}
                                </p>
                                <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-ink-muted">
                                  <span className="rounded bg-surface-subtle px-1.5 py-0.5 text-ink-secondary">
                                    .{ext}
                                  </span>
                                  <span>{formatBytes(item.file.size)}</span>
                                  {selectedLabel &&
                                    canConvertClientSide(
                                      ext,
                                      item.selectedSubSection === "compressor" ? ext : selectedLabel,
                                      item.selectedSubSection === "compressor"
                                    ) &&
                                    !convertedFile?.url && (
                                      <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[10px] font-medium text-accent-ink">
                                        Instant local
                                      </span>
                                    )}
                                  {item.source !== "local" && (
                                    <span className="capitalize">via {item.source}</span>
                                  )}
                                  {convertedFile?.converting && (
                                    <span className="text-accent-ink">Converting…</span>
                                  )}
                                  {convertedFile?.url && typeof convertedFile.size === "number" && (
                                    <span className="inline-flex items-center gap-1.5">
                                      <span className="text-ok">
                                        → {formatBytes(convertedFile.size)}
                                      </span>
                                      {item.file.size > 0 && (() => {
                                        const pct = Math.round(
                                          ((convertedFile.size - item.file.size) / item.file.size) * 100
                                        );
                                        if (pct === 0) return null;
                                        return (
                                          <span
                                            className={cn(
                                              "rounded px-1.5 py-0.5 text-[10px] font-semibold",
                                              pct < 0
                                                ? "bg-ok-soft text-ok"
                                                : "bg-surface-subtle text-ink-muted"
                                            )}
                                          >
                                            {pct > 0 ? `+${pct}%` : `${pct}%`}
                                          </span>
                                        );
                                      })()}
                                      {convertedFile.viaClient && (
                                        <span className="rounded bg-surface-subtle px-1.5 py-0.5 text-[10px] text-ink-muted">
                                          Local
                                        </span>
                                      )}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                              {isEbook ? (
                                <span className="rounded-lg border border-warn/30 bg-warn-soft px-3 py-2 text-xs font-medium text-warn">
                                  Requires Calibre (use EPUB or FB2)
                                </span>
                              ) : isUnsupportedDoc ? (
                                <span className="rounded-lg border border-warn/30 bg-warn-soft px-3 py-2 text-xs font-medium text-warn">
                                  Not supported yet
                                </span>
                              ) : (
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-[11px] uppercase text-ink-muted">
                                    to
                                  </span>
                                  <button
                                    type="button"
                                    aria-expanded={item.showMenu}
                                    disabled={convertedFile?.converting}
                                    onClick={() => toggleMenu(item.id)}
                                    className={cn(
                                      "inline-flex min-h-[44px] min-w-[132px] items-center justify-between gap-2 rounded-lg border px-3 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
                                      selectedLabel
                                        ? "border-accent/35 bg-accent-soft text-accent-ink font-mono"
                                        : "border-line-strong bg-surface-subtle text-ink hover:bg-surface"
                                    )}
                                  >
                                    <span className="truncate">
                                      {selectedLabel || "Select format"}
                                    </span>
                                    <ChevronDown
                                      className={cn(
                                        "h-3.5 w-3.5 shrink-0 transition-transform",
                                        item.showMenu && "rotate-180"
                                      )}
                                      aria-hidden="true"
                                    />
                                  </button>
                                </div>
                              )}

                              {convertedFile && !convertedFile.converting && convertedFile.url && (
                                <button
                                  type="button"
                                  onClick={() => handleDownload(convertedFile)}
                                  disabled={convertedFile.loading}
                                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-ok px-3.5 text-xs font-semibold text-white dark:text-canvas transition-opacity hover:opacity-90 disabled:opacity-55 cursor-pointer"
                                >
                                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                  {convertedFile.loading
                                    ? "Saving…"
                                    : convertedFile.pages && convertedFile.pages > 1
                                    ? `Download ${convertedFile.pages} pages`
                                    : "Download"}
                                </button>
                              )}

                              <button
                                type="button"
                                aria-label={`Remove ${item.file.name}`}
                                disabled={convertedFile?.converting}
                                onClick={() => removeFile(item.id)}
                                className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-transparent text-ink-muted transition-colors hover:border-line hover:bg-surface-subtle hover:text-err disabled:opacity-40 cursor-pointer"
                              >
                                <X className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>
                          </div>

                          {/* Format picker (responsive inline expansion on mobile, anchored popover on desktop) */}
                          <AnimatePresence>
                            {item.showMenu && !isEbook && !isUnsupportedDoc && (
                              <motion.div
                                initial={{ opacity: 0, y: -4 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -4 }}
                                transition={{ duration: MOTION_DURATION.fast, ease: MOTION_EASE }}
                                className="mt-3 sm:absolute sm:right-4 sm:top-full sm:mt-2 sm:w-[360px] z-40 studio-popover rounded-xl p-3"
                              >
                                <div className="flex flex-col sm:flex-row gap-3">
                                  {subKeys.length > 1 && (
                                    <div className="flex sm:flex-col gap-1 border-b sm:border-b-0 sm:border-r border-line pb-2 sm:pb-0 sm:pr-3 overflow-x-auto sm:min-w-[116px]">
                                      {subKeys.map((sub) => (
                                        <button
                                          key={sub}
                                          type="button"
                                          onClick={() => selectSubSection(item.id, sub)}
                                          className={cn(
                                            "whitespace-nowrap rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors min-h-[38px] cursor-pointer",
                                            activeSub === sub
                                              ? "bg-accent-soft text-accent-ink"
                                              : "text-ink-muted hover:bg-surface-subtle hover:text-ink"
                                          )}
                                        >
                                          {formatSubSectionLabel(sub)}
                                        </button>
                                      ))}
                                    </div>
                                  )}

                                  <div className="flex-1">
                                    <div className="grid grid-cols-2 gap-1.5">
                                      {formatChoices.map((fmt) => {
                                        const isActive =
                                          item.selectedFormat === `${activeSub}:${fmt}`;
                                        return (
                                    <button
                                      key={fmt}
                                      type="button"
                                      onClick={() => selectFormat(item.id, fmt, activeSub)}
                                      className={cn(
                                        "min-h-[42px] rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors cursor-pointer",
                                        activeSub === "compressor" ? "font-sans" : "font-mono",
                                        isActive
                                          ? "border-accent bg-accent text-white"
                                          : "border-line bg-surface-subtle text-ink hover:border-accent/50 hover:text-accent-ink"
                                      )}
                                    >
                                            {fmt}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>

                          {convertedFile?.error && selectedFiles.length > 1 && (
                            <p className="mt-2.5 text-xs font-medium text-err">{convertedFile.error}</p>
                          )}

                          {compressErrors[item.id] && (
                            <p className="mt-2.5 text-xs font-medium text-err">
                              {compressErrors[item.id]}
                            </p>
                          )}
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Upload Progress Bar (when converting) */}
        <AnimatePresence>
          {isConverting && uploadProgress !== null && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="mt-5 rounded-xl border border-line bg-surface-subtle p-3.5"
              aria-live="polite"
            >
              <div className="mb-2 flex items-center justify-between gap-2 text-xs font-mono text-ink-secondary">
                <span>
                  {uploadProgress < 100
                    ? `Uploading batch… ${uploadProgress}%`
                    : "Processing on server…"}
                </span>
                <button
                  type="button"
                  onClick={handleCancelConvert}
                  className="inline-flex min-h-[32px] items-center rounded-md border border-line bg-surface px-2.5 text-[11px] font-sans font-semibold text-err hover:border-err/40 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-line">
                <div
                  className="h-full rounded-full bg-accent transition-[width] duration-150"
                  style={{ width: `${Math.max(uploadProgress, 6)}%` }}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Action Bar */}
        <div className="mt-6 flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-ink-muted">
            Verify source files match their extensions before converting. Server copies are deleted once your results are ready.
          </p>

          <div className="flex flex-wrap items-center gap-2.5">
            {completedFiles.length > 1 && (
              <button
                type="button"
                disabled={isZipping}
                onClick={handleDownloadAllZip}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-ok/35 bg-ok-soft px-4 py-2.5 text-sm font-semibold text-ok transition-colors hover:bg-ok hover:text-white dark:hover:text-canvas disabled:opacity-60 cursor-pointer"
              >
                {isZipping ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Package className="h-4 w-4" aria-hidden="true" />
                )}
                {isZipping ? "Packing ZIP…" : `Download all (${completedFiles.length}) as .zip`}
              </button>
            )}

            <button
              type="button"
              onClick={handleConvert}
              disabled={!readyToConvert}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-ink px-6 py-2.5 text-sm font-semibold text-canvas transition-opacity hover:opacity-90 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
            >
              {isConverting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Converting…
                </>
              ) : (
                <>
                  Convert files
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
