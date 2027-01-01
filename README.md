# Fileconverter

A website that converts images, PDFs, documents, audio, video, archives and e-books. No sign-up is needed.

**Live site:** https://fileconverter-sand.vercel.app (shown there as "Convertio.info")

The backend runs on a free server that sleeps when idle, so the first conversion can take longer.

![Three converted files, ready to download](docs/screenshot.png)

## What it does

- Converts up to 5 files at once, 100 MB each, with a separate output format for each file
- Keeps going when one file in a batch fails, and shows why it failed
- Converts common images inside the browser, so those files are never uploaded
- Compresses JPG, PNG, GIF, SVG and PDF files
- Exports every page of a PDF as an image, up to 50 pages
- Writes Hindi, Greek and Cyrillic text to PDF, so it can be searched and copied
- Repacks ZIP and 7Z archives, keeping folders and file names
- Imports files from Google Drive and Dropbox, if you add your own keys
- Deletes the server's copy once the result reaches the browser, or within about 20 minutes if that fails

| Type | Input | Output |
|---|---|---|
| Image | PNG, JPG, JPEG, WEBP, SVG, BMP, GIF, ICO, TGA, TIFF, WBMP | GIF, JPG, PNG, TIFF, WEBP, PDF |
| PDF | PDF | DOCX, TXT, RTF, ODT, JPG, PNG, GIF |
| Document | DOC, DOCX, TXT, RTF, ODT, HTML, PPT, PPTX, XLSX | PDF, DOCX, TXT, RTF, ODT |
| Audio | MP3, WAV, AAC, FLAC, OGG, OPUS, WMA, AIFF, M4V, MMF, 3G2 | MP3, WAV, FLAC, AAC, OGG, OPUS, AIFF, WMA |
| Video | MP4, AVI, MOV, WEBM, MKV, FLV, WMV, 3GP, MPG, OGV | MP4, MOV, WEBM, MKV, AVI, FLV |
| Archive | ZIP, 7Z | ZIP, 7Z |
| E-book | EPUB, FB2 | PDF, TXT, DOCX, RTF, ODT |

## Run it on your computer

You need [Node.js 22](https://nodejs.org) and Git. FFmpeg and 7-Zip are installed by `npm`.

**1. Get the code**

```
git clone https://github.com/Akshat685/Fileconverter.git
cd Fileconverter
```

**2. Start the backend**

```
cd backend
npm ci
npm start
```

Wait for `Server running on http://localhost:5000`. The first start can take a while.

**3. Start the website, in a second terminal**

```
cd frontend
npm ci
```

Copy `frontend/.env.example` to `frontend/.env.local`, then run:

```
npm run dev
```

Open http://localhost:5173. If that port is already in use, Vite picks another one and the backend blocks it. Run `npm run dev -- --port 4173` instead.

### Optional programs

The backend uses these when they are on your `PATH`:

| Program | Used for | Without it |
|---|---|---|
| [Poppler](https://poppler.freedesktop.org) | PDF to image | PDF to image needs GraphicsMagick and Ghostscript instead, or fails |
| [Ghostscript](https://www.ghostscript.com) | PDF compression | `pdf-lib` is used |
| [LibreOffice](https://www.libreoffice.org) | Document layout | Only the text is converted |

On Ubuntu: `sudo apt-get install poppler-utils ghostscript libreoffice`

### Settings

Every setting is optional except `VITE_API_URL`. They are explained in [backend/.env.example](backend/.env.example) and [frontend/.env.example](frontend/.env.example).

## How it works

```mermaid
flowchart LR
  U[Files chosen in the browser] --> C{Common image?}
  C -->|Yes| B[Converted in the browser]
  C -->|No| S[Uploaded to the Express server]
  S --> Q[Checks and queue]
  Q --> I[Images: Sharp]
  Q --> M[Audio and video: FFmpeg]
  Q --> D[Documents: worker thread]
  Q --> A[Archives: 7-Zip]
  I --> R[Result downloaded, server copy deleted]
  M --> R
  D --> R
  A --> R
```

There is no database and there are no user accounts. Files are kept on the server's disk only while they are needed.

| Folder or file | Contents |
|---|---|
| `frontend/src/components/Dropbox.tsx` | The converter: choosing files, converting and downloading |
| `frontend/src/lib/clientImageConvert.ts` | Image conversion in the browser |
| `frontend/src/data/formats.ts` | Formats and limits shown on the site |
| `backend/server.js` | API, upload checks, and image, PDF and media conversion |
| `backend/jobs.js` | Queue, time limit and cancelling |
| `backend/documentWorker.js` | Reads documents in a separate thread with limited memory |
| `backend/converters.js`, `backend/documentWriters.js` | Read text from documents, and write it to new ones |
| `backend/archives.js` | ZIP and 7Z |

**Built with:** React 19, TypeScript, Vite, Tailwind CSS, Express 5, Sharp, FFmpeg, 7-Zip, Poppler, pdf-lib and PDFKit.

### API

| Request | Purpose |
|---|---|
| `POST /api/convert` | Converts 1 to 5 files. Send `files`, plus `formats`: a JSON list with `name`, `type`, `target` and an optional `quality` for each file |
| `GET /converted/:filename` | Downloads a result |
| `DELETE /api/delete/:filename` | Deletes a result |
| `GET /health` | Shows that the server is running |

`POST /api/convert` answers with one entry per file, in the order they were sent: `name` and `path` for a result, or `name` and `error` for a file that failed.

## Handling risky files

Anyone can upload anything, so a file is treated as unsafe until it is checked:

- Limits on image size, unpacked archive size and number of files stop small files that expand to fill the memory.
- Documents are read in a separate thread with a memory and time limit, so a bad file cannot freeze the server.
- FFmpeg accepts only real media formats and local files, so a disguised playlist cannot make the server open other addresses.
- Archives with links to other files are refused.
- Conversions wait in a queue, stop after two minutes, and stop when the visitor cancels.
- Each visitor can start 30 conversion requests a minute.

## Tests

| Command | Run in | Checks |
|---|---|---|
| `npm test` | `backend` | 51 tests: conversions, the contents of the results, hostile files and job limits |
| `npm run lint` | `frontend` | Code style |
| `npm run build` | `frontend` | Types and production build |
| `npm run test:e2e` | `frontend` | 8 tests in a real browser |

`npm test` needs Poppler. Before the browser tests, run `npx playwright install chromium`, then `npm run build`.

GitHub Actions runs all of these on Linux for every pull request and every push to `main`.

## Deployment

- **Backend, on Render:** create a web service with `backend` as its root directory. The settings are in [backend/render.yaml](backend/render.yaml). Set `FRONTEND_URL` to your website's address, or the browser will block requests.
- **Website, on Vercel:** create a project with `frontend` as its root directory, and set `VITE_API_URL` to your backend's address.

## Known limits

- Without LibreOffice, as on the live site, documents keep their text but lose tables, images and styling.
- Scanned PDFs have no text to extract. They can only become images.
- PDF text in languages the included font lacks, such as Chinese and Tamil, is refused with a message.
- Large jobs can reach the two-minute limit on the free server. A 50-page PDF took 40 seconds to export as PNG there.
- Video that has to be re-encoded is scaled down to 1080p.
- Google Drive import asks for read access to the whole Drive, not only the chosen files.

## Fonts

PDF output uses Noto Sans, under the [SIL Open Font License](backend/fonts/OFL.txt).
