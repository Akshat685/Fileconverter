export type FormatSectionKey =
  | "image"
  | "pdfs"
  | "audio"
  | "video"
  | "document"
  | "archive"
  | "ebook";

export interface FormatOptionGroups {
  image: {
    image: string[];
    compressor: string[];
    pdf: string[];
  };
  pdfs: {
    document: string[];
    compressor: string[];
    pdf_to_image: string[];
  };
  audio: {
    audio: string[];
  };
  video: {
    video: string[];
  };
  document: string[];
  archive: string[];
  ebook: string[];
}

export interface FileItem {
  id: string;
  file: File;
  source: "local" | "dropbox" | "google";
  sourceUrl?: string;
  section: FormatSectionKey;
  selectedSubSection?: string;
  selectedFormat: string;
  selectedQuality?: number;
  showMenu: boolean;
  previewUrl?: string;
}

export interface ConvertedFile {
  originalId: string;
  name: string;
  url: string;
  blob?: Blob;
  size?: number;
  loading: boolean;
  converting: boolean;
  viaClient?: boolean;
  /** More than 1 when the result is a ZIP with one image per PDF page. */
  pages?: number;
  /** Why this file could not be converted. */
  error?: string;
}

export interface DropboxChosenFile {
  name: string;
  link: string;
  bytes?: number;
}

export interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
}

export interface GooglePickerDoc {
  id: string;
  name: string;
  url?: string;
  mimeType?: string;
}

export interface GooglePickerData {
  action: string;
  docs: GooglePickerDoc[];
}

export interface GooglePickerBuilderInstance {
  addView: (view: unknown) => GooglePickerBuilderInstance;
  setOAuthToken: (token: string) => GooglePickerBuilderInstance;
  setDeveloperKey: (key: string) => GooglePickerBuilderInstance;
  setOrigin: (origin: string) => GooglePickerBuilderInstance;
  setCallback: (cb: (data: GooglePickerData) => void) => GooglePickerBuilderInstance;
  build: () => { setVisible: (visible: boolean) => void };
}

export interface GoogleWindow {
  Dropbox?: {
    choose: (options: {
      linkType: "direct" | "preview";
      multiselect: boolean;
      extensions: string[];
      success: (files: DropboxChosenFile[]) => void;
      cancel?: () => void;
      error?: (err: unknown) => void;
    }) => void;
  };
  gapi?: {
    load: (api: string, callback: () => void | Promise<void>) => void;
    client: {
      init: (config: { apiKey: string; discoveryDocs: string[] }) => Promise<void>;
    };
  };
  google?: {
    accounts?: {
      oauth2?: {
        initTokenClient: (config: {
          client_id: string;
          scope: string;
          callback: (response: GoogleTokenResponse) => void;
        }) => { requestAccessToken: () => void };
      };
    };
    picker?: {
      View: new (viewId: unknown) => unknown;
      ViewId: { DOCS: unknown };
      Action: { PICKED: string; CANCEL: string };
      PickerBuilder: new () => GooglePickerBuilderInstance;
    };
  };
}
