# Project Audit: Fileconverter ("Convertio.info")

Audit date: 2026-12-31. Commit: `fa094d6` on `main`. No project code was changed.

## Update: fixes so far (2026-12-31)

All four P0 problems are fixed in `backend/`. The rest of this report describes commit `fa094d6`, before the fixes, so its scores, line numbers and problem lists are unchanged.

| Item | What changed | Check |
|---|---|---|
| P0-1 Corrupt PNG crash | Images are re-encoded before the PDF step, which now runs in a worker | Returns 400 and the server keeps running |
| P0-2 Memory bombs | Limits of 50 megapixels, or 16 for GIF, WEBP and AVIF output and for PNG and GIF compression. DOCX goes through the ZIP limit. Workers have a 192 MB heap | Hostile files return 400 or 413. A 49-megapixel image to PDF peaked at 177 MB |
| P0-3 Frozen server | Document, PDF and SVG parsing runs in `documentWorker.js` with a 30 s limit. HTML is read in one pass | `/health` stays under 1 s in the tests |
| P0-4 FFmpeg playlists | Only real media formats and local files are allowed | Returns 400 with no outside request |

While fixing these, three more cases of the same bugs were found and fixed: a 10 MB TXT to PDF and a 1 MB SVG froze the server, and a 10 MB TXT to DOCX crashed it.

Later the same day, these were fixed too:

| Item | What changed |
|---|---|
| P1-4 Spreadsheet text lost | Blank and self-closing cells are read correctly, and values stay in their columns |
| P1-5 GIF animation lost | Every frame is kept, up to 100 megapixels in total. This also covers GIF and WEBP conversion |
| P1-6 Black background | Transparent areas become white in every JPG |
| P1-8 FB2 junk text | Embedded images are skipped |
| P1-13 Shared rate limit | Set with `TRUST_PROXY_HOPS`. **The value for Render (1) is not confirmed.** The server logs a warning if it is wrong |
| P1-14 Unlimited jobs | A queue runs 2 conversions at once (1 on Render), and at most 10 requests can be in progress. Cancelled or timed-out work is stopped |
| P2-19 Sideways photos | Phone photos are turned upright |
| P1-1 False deletion promise | The app deletes each server copy once the result reaches the browser. If that fails, the server still removes it within about 20 minutes |
| P1-2 Google Drive text | **Partly fixed.** The privacy page now says what access is requested. The code still asks for read access to the whole Drive |
| P1-11 False claims | "Millions of users", "hundreds of formats" and "300+" are gone. The site says "over 40 input formats" (47 in the code) |
| P1-12 Dead-end links | All related links now lead to a conversion that is offered, checked by a browser test. Added MP3, AAC, AIFF, WMA, MP4, MOV, WEBM and MKV |
| P1-3 Hindi text blank in PDF | Hindi, Greek, Cyrillic, curly quotes and currency signs are drawn with Noto Sans, and can be copied and searched. Languages the font lacks, such as Chinese, get a clear error |
| P1-9 Only the first PDF page | Every page is exported, up to 50. Several pages arrive as one ZIP |
| P1-7 ZIP and 7Z | Archives are unpacked and packed again, keeping names and folders. Limits: 10,000 entries, 500 MB unpacked. Password-protected archives and archives with links are refused |
| P1-15 PDF to image on Render | Not a problem: PDF to PNG worked on the live server on 2026-12-31 |
| P2-1 Formats that always fail | AAC, WMA, MKV, WMV and MPG use the right FFmpeg names. WMV, MPG, 3GP and 3G2 outputs were not retested and are not offered |
| P2-2 Old result kept | Changing a file's format removes its earlier result |
| P2-3 One bad file failed the batch | Each file gets its own result or error. Files of an unsupported type are left out when they are added |
| P2-5 Dark mode contrast | Dark text on the green Download and red Confirm buttons, 8:1 and 6:1 or better |
| P2-7 Garbled file names | Names in every language are kept. Files on the server have random names |
| P2-8 File names in logs | Converted file names are no longer logged |
| P3-4, P3-7 Outdated text | Corrected. The site also now says that documents keep text only and that archives are packed inside, not unpacked |

`npm test` now runs 47 tests: 18 existing, 9 hostile files, 15 output content and 5 job limits. There are 7 browser tests.

## Verdict

**Do not approve for real users yet.** This is a strong portfolio project with good screens and honest effort on security basics. But one small file can crash or freeze the whole server, and several conversions return "success" with wrong or empty output.

All existing tests pass. That is part of the problem: the tests check that a file came back, not that its contents are right.

### Top 5 things to do first

1. **Stop one file from killing the server.** A corrupt PNG, a 291 KB DOCX and a 256 KB HTML file each crash or freeze it (P0-1, P0-2, P0-3).
2. **Restrict FFmpeg inputs.** An uploaded ".mp3" can make the server fetch URLs or read local media files (P0-4). This is a small, tested fix.
3. **Make the privacy promises true.** The site says files are deleted after download. They are not. It also asks for read access to the user's whole Google Drive (P1-1, P1-2).
4. **Fix silent wrong output.** Hindi text becomes a blank PDF, spreadsheets lose cell text, animated GIFs lose animation, and SVG logos get a black background (P1-3 to P1-9).
5. **Remove false claims and dead-end links.** "Trusted by millions" and "300+ formats" are untrue, and 19 of 73 related-converter links lead to a page that cannot do the conversion (P1-11, P1-12).

### Scores

| Area | Score | One reason |
|---|---|---|
| Security | 4/10 | Good upload names, path checks and CORS, but server-side requests and three easy denial-of-service paths were reproduced |
| Code quality | 6/10 | Strict TypeScript and clean lint, but a 1,526-line component and format lists copied between frontend and backend |
| Performance | 5/10 | Local image conversion is excellent, but a 777 KB PNG used 2.5 GB of server memory |
| UX | 6/10 | Good queue, progress and errors, but wrong results are shown as success |
| Testing | 5/10 | 18 API and 5 browser tests pass, but content correctness is almost untested |
| Production readiness | 3/10 | CI exists, but there is no monitoring, crash protection, job limit or setup guide |

**Level: portfolio project.** To become an MVP it needs crash isolation, correct output and truthful privacy text. To become production ready it also needs a job queue, monitoring and correctness tests.

---

## 1. Coverage and method

`git ls-files --cached --others --exclude-standard` lists **121 files**.

| Group | Count |
|---|---|
| Read in full | 64 |
| Audit JSON files, parsed with a script instead of read line by line | 2 |
| `frontend/src/assets/react.svg`, opened partly (unused template logo) | 1 |
| Skipped: PNG screenshots | 51 |
| Skipped: lock files | 2 |
| Skipped: `backend/.env` (real environment file, not opened) | 1 |

The project is about 7,300 source lines, so a separate `AUDIT_NOTES.md` was not needed.

Bugs marked **Reproduced** were triggered on a scratch copy of the code, on localhost. Items marked **ASSUMPTION** were not proven.

---

## 2. What the project is

**What it does.** A website that converts and compresses images, PDFs, documents, audio, video, ebooks and archives. No login is needed.

**Who uses it.** `docs/redesign/DIRECTION.md` names everyday users, designers, developers, students and knowledge workers.

**Problem solved.** Quick conversion without installing software or creating an account.

**Stack.** React 19, TypeScript, Vite 7 and Tailwind 4 in the frontend. Express 5, Multer, Sharp, FFmpeg, pdf-lib and Mammoth in the backend. Vercel and Render for hosting. GitHub Actions for CI.

**Folders.** `frontend/src` holds components, pages, format data and browser logic. `backend/server.js` holds the API and most conversions. `backend/converters.js` holds text extractors and custom decoders. `docs/redesign` holds design records.

### Architecture

```mermaid
flowchart LR
  U[User] --> FE[React app on Vercel]
  FE -->|PNG, JPG, WEBP| C[Browser canvas]
  FE -->|Picker| G[Google Drive]
  FE -->|Chooser| D[Dropbox]
  FE -->|POST /api/convert| API[Express on Render]
  API --> UP[(uploads folder)]
  API --> S[Sharp]
  API --> F[FFmpeg]
  API --> P[Poppler or pdf2pic]
  API --> T[Text extractors]
  S --> OUT[(converted folder)]
  F --> OUT
  P --> OUT
  T --> OUT
  FE -->|GET /converted/:file| OUT
  X[Cleanup every 5 min] --> UP
  X --> OUT
```

### Main flows

1. **Local image conversion.** The file is added in `Dropbox.tsx:197`. `canConvertClientSide` (`clientImageConvert.ts:9`) accepts it, and a canvas creates the result. Nothing is uploaded.
2. **Server conversion.** `Dropbox.tsx:729` uploads all remaining files in one request. `server.js:950` validates and converts them one by one, returns paths, and deletes the uploads. The browser then fetches each result (`Dropbox.tsx:768`).
3. **Cloud import.** Google Picker or Dropbox returns a link, the browser downloads the file, then flow 1 or 2 runs.
4. **Download.** Single download, or a ZIP built in the browser (`Dropbox.tsx:848`).
5. **Cleanup.** A timer removes files older than 15 minutes, every 5 minutes (`server.js:1112`).

### Data models

There is no database. The main shapes are `FileItem` and `ConvertedFile` (`frontend/src/types/converter.ts`), linked by `originalId`. The API takes `files` plus a JSON `formats` list, matched **by position**, not by ID.

### Feature status

| Status | Features |
|---|---|
| Finished | Local PNG/JPG/WEBP conversion, queue, progress, ZIP download, theme, search, guides, main audio conversions |
| Half-built | Document conversion (text only), PDF to image (first page only), compression of GIFs, cancel button |
| Broken | Archive conversion, non-Latin text to PDF, XLSX with blank cells, FB2 with a cover, 7 of 21 backend audio/video outputs |
| Dead | `DELETE /api/delete` (never called by the app), `MOTION_STAGGER`, `VIEWPORT_ONCE`, `fade-up-fallback` CSS, three "Quality N%" presets, `react.svg` |

### Where docs and code disagree

- `frontend/README.md` is the unchanged Vite template. It says nothing about this project.
- `PROGRESS.md:30` claims route-level `React.lazy` splitting. `App.tsx` imports every page directly.
- `blogs.ts:104` says ebook conversion is disabled. EPUB and FB2 conversion is enabled.
- `Dropbox.tsx:601` says only PDF and TXT documents are supported. Ten types are.
- The browser test named "zero CLS regression check" (`smoke.mjs:171`) never measures CLS.
- Commit `c4d61a7` says "160/160 verified". No such test exists in the repository.

---

## 3. Results of running it

Run on Windows 11 with Node 26 in a clean copy. CI and Render use Node 22.

| Check | Result |
|---|---|
| `npm ci`, backend | Pass, 14 s |
| `npm ci`, frontend | Pass, 48 s |
| `tsc -b --noEmit` | Pass, exit 0 |
| `npm run lint` | Pass, exit 0 |
| `npm run build` | Pass. Vite warns that one chunk is over 500 kB |
| Backend tests | 18 of 18 pass |
| Playwright browser tests | 5 of 5 pass |
| `npm audit`, backend | 7 issues: 2 high, 5 moderate |
| `npm audit`, frontend | 9 issues: 2 high, 7 moderate. With `--omit=dev`: 1 high |

**Not run:** the live website, GitHub Actions status, Google Drive and Dropbox import (they need real accounts), LibreOffice and Ghostscript paths (not installed here), and real Safari.

---

## 4. Problems

Effort is for one developer working by hand.

### P0: fix before any user

| Priority | File:line | Problem | What happens in real life | Fix | Effort |
|---|---|---|---|---|---|
| P0-1 | `backend/server.js:632`, `:644` | PNG files go straight to pdfkit, which throws inside a callback that `try/catch` cannot catch | **Reproduced.** One PNG with damaged pixel data converted to PDF ends the Node process (exit code 1). Everyone's conversions are lost | Fix A | 1 hour |
| P0-2 | `backend/converters.js:483`, `backend/server.js:667` | DOCX skips the ZIP size limit, and Sharp has no lower pixel limit | **Reproduced.** A 291 KB DOCX killed a server with a 400 MB heap. A 777 KB PNG converted to GIF raised memory to 2,569 MB. Render's free plan has 512 MB | Fix B | Half a day |
| P0-3 | `backend/converters.js:50-54` | Slow regular expressions run on the main thread | **Reproduced.** A 256 KB HTML file blocked `/health` for 4 s, and 512 KB for 9.5 s. Time grows about 4 times when size doubles, and 100 MB is allowed. The 120 s timeout cannot fire while the thread is blocked | Fix C | 1 to 2 days |
| P0-4 | `backend/server.js:825`, `:564-569` | FFmpeg guesses the input type from content, so a DASH playlist named `song.mp3` is accepted | **Reproduced.** The server fetched an internal URL, and also read a local media file and returned its audio. Limit: only media content comes back; other URLs are requested blindly. Tested with the Windows FFmpeg 6.1.1 binary. **ASSUMPTION:** the Linux binary behaves the same | Fix D | 1 hour |

**Fix A.** Re-encode every image first. In my test, Sharp rejected the corrupt file with a normal error.

```js
// convertImageToPDF: always create a clean raster, not only for other formats
tempRasterPath = path.join(uploadsDir, `raster_${crypto.randomUUID()}.png`);
await sharp(inputPath, { limitInputPixels: 50_000_000 }).rotate().png().toFile(tempRasterPath);
imagePathForPdf = tempRasterPath;
```

**Fix B.** Set a pixel limit on every `sharp()` call that reads an upload (tested: the 256-megapixel file is rejected). Check DOCX files before Mammoth reads them. The 50 MB limit may still be too high for 512 MB of memory, so test a lower one.

```js
const openImage = (p, opts = {}) => sharp(p, { limitInputPixels: 50_000_000, ...opts });

const buffer = await fsPromises.readFile(inputPath);
safeUnzip(buffer); // throws when the archive is too large
const result = await mammoth.extractRawText({ buffer });
```

**Fix C.** Use a real parser such as `htmlparser2`, and run document work in a worker that can be stopped. Not tested.

```js
const worker = new Worker('./extract-worker.js', {
  workerData: { inputPath, ext }, resourceLimits: { maxOldGenerationSizeMb: 200 },
});
const timer = setTimeout(() => worker.terminate(), 30_000);
```

**Fix D.** Allow only real media containers. In my test this blocked both attacks, and 8 normal media files still converted.

```js
const MEDIA = 'mov,mp4,m4a,3gp,3g2,mj2,mp3,wav,aac,flac,ogg,asf,aiff,avi,matroska,webm,flv,mpeg,mpegts,mmf,m4v,mpegvideo';
ffmpeg(inputPath).inputOptions(['-format_whitelist', MEDIA]).toFormat(format);
```

The BMP, ICO and TGA decoder at `server.js:564` needs its own list of image formats.

### P1: fix before launch

| Priority | File:line | Problem | What happens in real life | Fix | Effort |
|---|---|---|---|---|---|
| P1-1 | `Dropbox.tsx:1483`, `Features.tsx:35`, `Footer.tsx:36`, `Instruction.tsx:34`, `blogs.ts:138` | The site says files are deleted after download. The app never calls delete | A user's private file stays on the server for 15 to 20 minutes. The backend test even requires a second download to work (`test_all_endpoints.js:164`) | After fetching the blob: `void fetch(API_URL + '/api/delete/' + encodeURIComponent(id), { method: 'DELETE' })`. Say "within 20 minutes" as the fallback | 2 hours |
| P1-2 | `Dropbox.tsx:387`, `privacy.tsx:14` | The code asks for `drive.readonly`, which covers all Drive files. The privacy page says only chosen files | Users grant far more than promised. Google lists this as a restricted scope. **ASSUMPTION:** public launch would need Google's extra verification | Use `https://www.googleapis.com/auth/drive.file`, which Google recommends with its Picker. Retest the import | Half a day |
| P1-3 | `server.js:460` | Characters outside basic Latin become spaces | **Reproduced.** Hindi text converts to a PDF with those lines blank, and the API returns 200. Curly quotes and the euro sign also vanish | Embed Noto fonts with `@pdf-lib/fontkit`. Until then, return a 400 when text cannot be drawn. Check Hindi letter shaping | 1 to 2 days |
| P1-4 | `converters.js:369` | The cell pattern treats an empty styled cell as the start of the next cell | **Reproduced.** A row with blank, "Alice", 42 becomes `1 \| 42`. The name is replaced by an internal number | `/<c\b([^>]*?)(?:\/>\|>([\s\S]*?)<\/c>)/g` and keep empty cells (pattern tested). A spreadsheet library is better | 3 hours |
| P1-5 | `server.js:924`, `:930` | GIFs are opened without animation | **Reproduced.** A 3-frame GIF is "compressed" to 1 frame. The user thinks it shrank nicely | `sharp(inputPath, { animated: true })` for GIF (tested) | 1 hour |
| P1-6 | `server.js:667` | Transparent images become JPG without a background | **Reproduced.** A transparent SVG logo gets a black background. "SVG to JPG" is a promoted link | `.flatten({ background: '#ffffff' })` when the target is JPG (tested) | 30 min |
| P1-7 | `server.js:842-863` | Archives are wrapped, not converted | **Reproduced.** 7Z to ZIP gives a ZIP holding `in.7z`. ZIP to 7Z gives an archive holding a file with a random 32-character name | Extract to a temporary folder with size and path limits, then repack. Or remove the feature | 1 day |
| P1-8 | `converters.js:506` | FB2 cover images are treated as text | **Reproduced.** A one-word book with a 30 KB cover produced 40,006 bytes of junk text | Remove `<binary>` blocks before extracting | 1 hour |
| P1-9 | `server.js:691`, `:698`, `:718` | Only the first PDF page becomes an image | **Reproduced.** A 3-page PDF returned 1 image with no warning. A guide says it can "export pages" (`blogs.ts:87`) | Convert all pages and return a ZIP, with a page limit. Until then, label it "first page" | 1 day |
| P1-10 | `server.js:808-815` | Without LibreOffice, documents become plain text | DOCX to PDF is a promoted link, but tables, images and styles disappear with no warning. LibreOffice is not on Render's list of installed tools | Install LibreOffice through Docker, or show "text only" before converting | 1 to 2 days |
| P1-11 | `About.tsx:45-47`, `Features.tsx:12` | "Millions of users", "hundreds of file formats" and "300+ formats" are not supported by the code | False advertising. The backend accepts 47 input extensions and the screen offers 18 outputs | Replace with the real numbers | 15 min |
| P1-12 | `formats.ts:36`, `:39`, `:262` | 19 of 73 related links promise outputs the picker does not offer | **Reproduced.** The "MP4 to MOV" page shows "Preset target: .MOV" but offers only AVI and FLV. WAV to MP3 and AVI to MP4 are also impossible | Add MP3, AIFF, MP4, MOV and WEBM to the picker. The backend already produced them in my test. This fixes 13 links. Fix the other 6 with P2-1 | 2 hours |
| P1-13 | `server.js:300`, `:69` | `trust proxy` is not set | **Reproduced.** 32 requests with 32 different forwarded addresses shared one limit, and 2 got a 429. Behind Render's proxy, strangers can block each other | `app.set('trust proxy', 1)`. Confirm the correct hop count on Render | 1 hour |
| P1-14 | `server.js:950`, `:184-199`, `:698` | No limit on jobs at the same time, and work is not stopped on cancel | **Reproduced.** FFmpeg was still running 2.5 s after the client cancelled. The Poppler call also has no timeout. A few videos could use up a small server | Allow 1 or 2 jobs with `p-limit`, use an `AbortController` on `res.on('close')`, and set a timeout on every `execFile` | 1 day |
| P1-15 | `server.js:704-731` | PDF to image needs Poppler, or GraphicsMagick for the fallback. Neither is on Render's list | **Reproduced** without those tools: PDF to PNG and JPG return 500. It likely always fails in production. **ASSUMPTION:** the live site was not tested | Render lists ImageMagick, so try `converter.setGMClass(true)`, or use Docker with Poppler | 3 hours |
| P1-16 | Git history of `frontend/.env`, `Dropbox.tsx`, `t.txt`, `lighthouse-report.json` | 3 different Google-style API keys are in old commits. `backend/.env` is still tracked | Anyone who can read the repository can find them. Browser keys are public by design, so restrictions matter most | Restrict keys by website and API, delete unused ones, then `git rm --cached backend/.env` | 1 hour |
| P1-17 | `BrandLogo.tsx`, `INVENTORY.md:21` | The brand matches an outside site. The old code loaded its logo from `convertio.info` | **ASSUMPTION:** a legal complaint or takedown is possible | Choose an original name before launch | 1 day |

### P2: quality

| Priority | File:line | Problem | What happens in real life | Fix | Effort |
|---|---|---|---|---|---|
| P2-1 | `server.js:101-102` | The API lists formats that always fail | **Reproduced.** AAC, WMA, 3G2, MKV, WMV, 3GP and MPG returned 400 | Map names: `aac: 'adts', wma: 'asf', wmv: 'asf', mkv: 'matroska', mpg: 'mpeg'`. Set codecs for 3GP and 3G2 | 3 hours |
| P2-2 | `Dropbox.tsx:453-483` | Changing the format keeps the old result | **Reproduced.** The row says GIF, but Download gives `a.webp` | Remove that file's converted entry in `selectFormat` and `applyFormatToAll` | 1 hour |
| P2-3 | `server.js:1065-1068` | One bad file fails the whole server batch | **Reproduced.** One good and one empty TXT gave zero downloads | Return a result or error for each file, matched by ID | 1 day |
| P2-4 | `formats.ts:41` | The picker offers the file's own format | **Reproduced.** TXT to TXT is offered, then fails with 400 | Hide the source format | 1 hour |
| P2-5 | `Dropbox.tsx:1352`, `:1164`, `index.css:83`, `:87` | Low contrast in dark mode | White on the green Download button is 2.22:1, and on Confirm 2.79:1. The accessibility minimum is 4.5:1 | Use dark text on these buttons in dark mode | 1 hour |
| P2-6 | `Blogs.tsx:147` | Focus does not move into the guide dialog | **Reproduced.** After opening and pressing Tab, focus is still behind it. Keyboard users get lost | Use the native `<dialog>` with `showModal()` | 2 hours |
| P2-7 | `server.js:326`, `:112` | File names are read as Latin-1, then stripped to ASCII | **Reproduced.** `résumé.txt` becomes `rA_sumA.pdf`, and Hindi names become `a_a_a_aa_a_a_a.pdf` | Set `defParamCharset: 'utf8'` in Multer and allow `\p{L}\p{N}` | 1 hour |
| P2-8 | `server.js:274` | Logs include converted file names | Names can be personal. A log reader could also open the file while it exists | Log the route and a request ID only | 1 hour |
| P2-9 | `server.js:543-552` | PDF compression does nothing without Ghostscript | **Reproduced.** All three quality levels returned the same 1,919,045 bytes. Render lists Ghostscript, so production may work | Say "already optimised" when the size does not drop, and test with Ghostscript | 2 hours |
| P2-10 | `formats.ts:6`, `Dropbox.tsx:733` | The 300 s limit covers upload and conversion | Five 100 MB files need about 14 Mbps upload speed just to finish uploading in time | Upload one file per request, with a time limit for each | 1 day |
| P2-11 | `render.yaml:5`, `Dropbox.tsx:1457` | Render's free plan sleeps after 15 idle minutes and takes about a minute to wake | The first visitor sees a stuck progress bar | Call `/health` on page load and show "Waking the server", or use a paid plan | 2 hours |
| P2-12 | `server.js:825` | No video quality settings | A 4,933 kb/s sample became a 1,709 kb/s AVI, with a similarity score of 0.93. MP4 scored 0.996 | Add `-q:v 4` for AVI and FLV, or offer quality levels | 2 hours |
| P2-13 | `server.js:889-893` | The whole file, up to 100 MB, is loaded to check a few header bytes | Wastes memory for every image, PDF and archive | Use `fileTypeFromFile(inputPath)` | 30 min |
| P2-14 | `backend/package.json` | `svgo` and `archiver` bring in packages with known issues | `svgo` reads user files. **ASSUMPTION:** its flaws can be reached this way | Watch for fixed versions. The automatic fix downgrades both, so do not force it | 2 hours |
| P2-15 | `Dropbox.tsx`, `formats.ts:67`, `server.js:80-106` | One 1,526-line component, and format rules kept in two places | This duplication caused P1-12, P2-1 and P2-4 | Serve one list from `GET /api/formats`. Split the queue, picker, cloud import and convert logic | 2 to 3 days |
| P2-16 | `server.js:1175` | No clean shutdown, error tracking or alerts | Deploys cut off running jobs, and you learn about crashes from users | Handle `SIGTERM`, add Sentry and an uptime check | Half a day |
| P2-17 | `App.tsx`, `Features.tsx:2`, `Instruction.tsx:2` | About 628 kB of JavaScript (213 kB gzip) loads at the start | In the project's own audit files, median first paint went from 192 ms to 728 ms after the redesign (single local runs) | Lazy-load pages. Remove GSAP (45 kB gzip), since Motion can do the same reveals | 1 day |
| P2-18 | `formats.ts:365`, `Layout.tsx:35` | Any made-up converter page is accepted | **Reproduced.** `/converter/banana` returns 200 with the title "Banana Converter" and its own canonical link. Search engines may index junk pages | Show the 404 page for unknown pairs and add `noindex` | 2 hours |
| P2-19 | `server.js:667` | Phone photo rotation is lost for GIF | **Reproduced.** Rotated photos come out sideways | Call `.rotate()` before converting | 30 min |
| P2-20 | `clientImageConvert.ts:76-78` | The result type is never checked | If a browser cannot create WEBP, the user gets a PNG named `.webp`. I simulated this. Playwright's WebKit handled WEBP correctly. **ASSUMPTION:** some Safari versions do not | Reject when `result.type !== mime`, then use the server | 1 hour |
| P2-21 | `Dropbox.tsx:341` | Google Docs, Sheets and Slides cannot be fetched as plain files | **ASSUMPTION:** choosing one shows a 403 error | Use the Drive `export` endpoint, or hide those types | 3 hours |
| P2-22 | Repository root | No README and no `.env.example` | A new developer cannot find the setup steps or variable names | See Docs below | 2 hours |

### P3: polish

| Priority | File:line | Problem | What happens in real life | Fix | Effort |
|---|---|---|---|---|---|
| P3-1 | `server.js:776` | Text files are always read as UTF-8 | **Reproduced.** An older Windows "café" becomes "caf�" | Detect the encoding first | 2 hours |
| P3-2 | `server.js:1009` | Result names end with only 8 random characters | Guessing is slow with the rate limit, but a full ID costs nothing | Use the full `randomUUID()` | 10 min |
| P3-3 | `vercel.json:16` | The security policy allows inline scripts and localhost | Weaker protection if a script injection is ever found | Hash the theme script and remove localhost | 2 hours |
| P3-4 | `Dropbox.tsx:601`, `:1314`, `blogs.ts:104` | Outdated messages | Users read that supported formats do not work | Update the text | 30 min |
| P3-5 | Git history | 31,858 `node_modules` entries in old commits. `.git` is 89 MB | Slow clones | Rewriting history is optional and risky. Leave it unless it hurts | None |
| P3-6 | `ci.yml:68`, `smoke.mjs:12-31` | Playwright is not a listed dependency | The version can change without notice, and `npm run test:e2e` may fail on a new machine | Add `playwright` to `devDependencies` | 30 min |
| P3-7 | `privacy.tsx:20` | Mentions analytics cookies | No analytics code exists | Correct the text | 10 min |

### Area by area

1. **Security.** There are no logins, so user permissions, CSRF and SQL injection are not applicable. Path traversal, disguised EXE files and unknown origins are blocked, and tests prove it. HLS and concat playlists, and external links in SVG files, were also blocked in my tests. No current secret was found in tracked source, apart from the unopened `backend/.env`.
2. **Bugs.** Double clicks on Convert are blocked (`Dropbox.tsx:574`), and a lost server gives a clear message (reproduced). The main risk is wrong output reported as success.
3. **Architecture.** The frontend and backend are clearly separated. The weak points are large files and duplicated format rules.
4. **Database.** Not applicable. This is a good choice for this product.
5. **API.** Errors consistently use `{ error }` with sensible codes. Unknown routes return HTML, there is no versioning, and errors have no machine-readable code.
6. **Scale.** No load test was run, so these are **ASSUMPTIONS** based on the code.
   - *100 users:* a few conversions at once exhaust a 512 MB server, because nothing limits jobs.
   - *10,000 users:* you need several servers, but results live on one server's disk, so downloads would fail on the others. Object storage and a queue are needed.
   - *1,000,000 users:* video processing and bandwidth cost dominate. Moving more work into the browser matters most.
7. **Frontend and UX.** Mobile width 375 px has no sideways scrolling. Layout shift on the MP3 to WAV page is now 0.03, improved from 0.14 in the saved audit.
8. **Testing.** Most dangerous gaps: output content, corrupt files, memory limits, all video conversions, and cloud import. No automated test covers audio or video at all.
9. **Production readiness.** `/health` always says OK, even when tools are missing. Docker, monitoring and alerts were not found. Backups are not applicable.
10. **AI features.** Not applicable.
11. **Docs.** Installing took about a minute, but a new developer would struggle to finish in 10 minutes, because the variable names and start commands are written nowhere.

### False alarms removed

- **Truncated PNG crash:** a cut-off PNG is rejected safely. Only damaged pixel data in an otherwise complete file crashes the server.
- **SVG fetching outside files:** blocked by the image library.
- **Ghostscript missing on Render:** Render's documentation lists it as available.
- **Sideways JPG to PDF:** the PDF library includes rotation support.

---

## 5. What to add

Ranked by value against effort. Effort is developer time.

### Must have

| Feature | User value | Effort | Files | First step |
|---|---|---|---|---|
| MP4, MOV, WEBM and MP3 outputs | Very high. These are basic expectations | Hours | `formats.ts` | Add them to `FORMAT_OPTIONS` |
| Result for each file, with retry | High. One bad file stops ruining a batch | 1 day | `server.js`, `Dropbox.tsx` | Return an `id` and `status` for each file |
| HEIC and M4A input | High. iPhones create both, and neither is accepted now | 1 to 2 days | `server.js`, `formats.ts` | Add M4A first, since FFmpeg reads it. Check HEIC licensing and support |
| All PDF pages to images | High | 1 day | `server.js` | Remove `-singlefile` and ZIP the pages |
| Real DOCX to PDF | High | 1 to 2 days | New `Dockerfile` | Build an image with LibreOffice, Poppler and fonts |

### Stand out

| Feature | User value | Effort | Files | First step |
|---|---|---|---|---|
| "Never uploaded" badge with proof | Privacy is your best real advantage, and it already exists for images | 1 day | `Dropbox.tsx` | Rename "Instant local" and explain it |
| Compress to a target size, such as "under 200 KB" | Very useful for job and exam forms | 1 to 2 days | `clientImageConvert.ts` | Search for the best quality value in a loop |
| Before and after preview slider | Users can judge quality before downloading | 1 to 2 days | New component | Start with JPG |
| Quality warnings, such as "layout will be simplified" | Builds trust that few converters offer | 1 day | `server.js`, `Dropbox.tsx` | Add a `warnings` list to each result |
| More work in the browser, such as PDF merge and split | Private, and free to run | 3 to 5 days | New `lib` file | Use `pdf-lib` in the browser |

### Do not build

- User accounts and conversion history. They add personal data and break the simple promise.
- Kubernetes or microservices. One queue and one worker are enough.
- AI features. They do not solve a problem users have here.
- More 3D graphics. The current one already costs 254 kB gzip.
- Dozens of rare formats. Correct common ones matter more.

---

## 6. Roadmap

**This week.** All four P0 fixes, truthful text and links (P1-1, P1-11, P1-12), JPG background, GIF animation, spreadsheet and FB2 fixes, proxy setting, and key restrictions. Add a test for each fixed bug.

**Next 2 weeks.** Docker image with Poppler, LibreOffice and fonts. Job limit and cancellation. Per-file results. Unicode PDFs. Google scope change. Real archive conversion or its removal. README and error tracking.

**Later.** Shared format list, splitting `Dropbox.tsx`, HEIC input, target-size compression, object storage with a queue if traffic grows.

---

## 7. Interview and resume

### 60-second explanation

> "I built a file converter with React and TypeScript in front and Express behind it. It accepts 47 input file types. The key design choice is that common image conversions run inside the browser, so those files never leave the device. Everything else goes to an API that uses Sharp, FFmpeg and PDF tools, with fallbacks when a system tool is missing. There are no accounts and no database, and temporary files are cleaned up on a timer. I protected uploads with random names, type limits, path checks and rate limits. CI runs type checks, lint, 18 API tests and 5 browser tests. When I audited it, I found that my tests checked that files came back, not that they were correct. That taught me the most, and it is what I am fixing now."

### 10 hard questions

1. **What happens if someone uploads a corrupt PNG?** Today, converting it to PDF can crash the process, because pdfkit throws in a callback. The fix is to re-encode with Sharp first and isolate conversions.
2. **Your timeout is 120 seconds. Does it always work?** No. A JavaScript timer cannot fire while a slow regular expression blocks the thread. It also stops FFmpeg but not every other tool.
3. **How do you stop FFmpeg from reading other files or URLs?** I did not at first. A DASH playlist disguised as an MP3 worked. A format whitelist blocks it.
4. **Why no database?** Jobs are short and there are no accounts. The cost is that results live on one server's disk, so I cannot simply add servers.
5. **What breaks first with more users?** Memory and CPU, because nothing limits simultaneous jobs.
6. **Is DOCX to PDF accurate?** Only with LibreOffice installed. Otherwise it keeps text only, and the screen should say so.
7. **Why use XMLHttpRequest instead of fetch?** To show upload progress and support cancelling.
8. **Does your rate limiter work behind a proxy?** Not correctly. `trust proxy` was missing, so users could share one limit.
9. **Are files really deleted after download?** No, a timer deletes them after 15 to 20 minutes. The text was wrong and needs correcting.
10. **All tests passed, so why were there bugs?** Most tests check the status and the first byte. I need tests that open the output and compare its content.

### Weakest decision

**Running untrusted file parsing inside the web server process.** One bad file affects everyone.

*How to defend it:* it was the simplest way to build a first version on a free server, and it kept deployment to one service.

*How to fix it:* run each conversion in a separate worker with memory and time limits, and allow only one or two at once. The API then survives any single file.

### Resume bullets

- Built a full-stack file converter with React 19, TypeScript and Express 5 that accepts 47 input file extensions, using Sharp, FFmpeg and pdf-lib.
- Designed a hybrid pipeline that converts PNG, JPG and WEBP images in the browser without uploading them, and sends other formats to a REST API in batches of up to 5 files of 100 MB each.
- Set up a three-stage GitHub Actions pipeline with type checks, linting, 18 API tests and 5 Playwright browser tests, covering path traversal, disguised executables and CORS.

Do not use "300+ formats", "millions of users" or "160/160 verified". The code does not support them.

---

## Sources outside the repository

- Render installed tools: https://render.com/docs/native-runtimes
- Render free plan limits: https://render.com/docs/free
- Render memory sizes: https://render.com/pricing
- Google Drive scopes: https://developers.google.com/workspace/drive/api/guides/api-specific-auth
