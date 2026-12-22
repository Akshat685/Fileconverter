# Frontend Redesign Inventory — Fileconverter

Every route, layout element, component, dependency, and UI state tracked from Phase 1 baseline through Phase 12 delivery.

## 1. Routes & Pages

| Route | Component | Purpose | Status |
| :--- | :--- | :--- | :--- |
| `/` | `src/pages/Homepage.tsx` | Primary workspace: hero, converter workbench, capabilities, format catalog | Pending |
| `/converter/:slug` | `src/pages/ConverterPage.tsx` | Category or pair converter (e.g., `/converter/image`, `/converter/mp3-to-wav`, `/converter/compressor`) with contextual dropzone, steps, and related tools | Pending |
| `/aboutpage` | `src/pages/AboutPage.tsx` | Brand mission, overview, format breadth, privacy principles | Pending |
| `/blogpage` | `src/pages/BlogPage.tsx` | Guides & format reference articles (preserve all 9 existing articles, add category filtering + readable article modal/drawer!) | Pending |
| `/contactpage` | `src/pages/ContactPage.tsx` | Support contact (`info@jahasoft.pk`), feedback info, copy-email action | Pending |
| `/privacy` | `src/pages/privacy.tsx` | Privacy policy (Google user data, cookies, retention, `convertio.info.help@gmail.com`) | Pending |
| `*` (404 fallback) | *Missing!* → Add `src/pages/NotFoundPage.tsx` | Proper 404 recovery page with quick links back to converter & categories | Pending |

## 2. Shared Components

| Component | Current File | Issues Found in Phase 1 Audit | Status |
| :--- | :--- | :--- | :--- |
| **Navbar** | `src/components/Navbar.tsx` | Hotlinks external `https://convertio.info/assets/img/logo.png`; uses `<a href>` full page reloads instead of `<Link>`; dropdown uses `fixed top-[50px]` disconnected from header height; mobile menu uses hardcoded `ml-10` causing offset/overflow; search triggers `window.location.href` full reload and lacks keyboard navigation/ARIA; no active route indicator; lacks mobile search | Pending |
| **Dropdownmenu** | `src/components/Dropdownmenu.tsx` | Uses clickable `<div>` instead of `<button>` / `<Link>` (not keyboard accessible); generic red icons on gray circles; no descriptions or format previews | Pending |
| **Heading** | `src/components/Heading.tsx` | Bare `<h1>` + `<p>` centered in flat red `#ec2d3f` with no editorial hierarchy, category badge, or visual framing | Pending |
| **Dropbox (Core Converter Workbench)** | `src/components/Dropbox.tsx` | 718-line monolith with 9 `any` errors + 1 unused var error; `.converter-wrapper { width: 800px }` fixed width causes mobile horizontal overflow; checkerboard `#3c3c3c` dark box feels dated; **no actual drag-and-drop event handlers** (`onDragOver`/`onDrop`); `FaFolderOpen`/`FaDropbox`/`FaGoogleDrive` are bare clickable SVG icons without `<button>` or keyboard access or 44px touch targets; format picker uses tiny dark popup anchored `right-12` that clips off-screen on mobile; hardcoded `console.log` leaking Google OAuth access token in console (**Security finding!**); Google scripts loaded unconditionally twice (`index.html` + `useEffect`); `VITE_API_URL` unguarded when undefined; `alert`/inline errors have poor contrast and no dismiss/recovery; timeout message says "120 seconds" while timeout is 300,000ms; missing `URL.revokeObjectURL` cleanup (memory leak!); missing "Remove all" / "Convert another" / "Download all" convenience actions; missing file size display & byte compression savings display; missing `selectSubSection` React state immutability bug (mutates array objects in place!) | Pending |
| **Features** | `src/components/Features.tsx` | Only 2 sparse circles with thin black borders and generic red icons; lacks scannable architectural craft and value pillars (formats, workflow speed, cloud import, privacy auto-delete) | Pending |
| **Fileconverter (Format Catalog)** | `src/components/Fileconverter.tsx` | Clickable `<div>` headers & option cards instead of `<button>` (inaccessible); inline `onMouseEnter`/`onMouseLeave` style mutation (`e.target` bug changes child text background!); flat harsh `#dc3545` red bars stacked vertically; lacks Document/PDF/Compressor categories; lacks quick filter | Pending |
| **Instruction** | `src/components/Instruction.tsx` | Contradicts app limits ("up to 20 files" vs actual **5 files max**); plain numbered text inside heavy `shadow-[0_0_20px_rgba(0,0,0,0.15)]` box; missing visual step progression | Pending |
| **RelatedTools** | `src/components/RelatedTools.tsx` | Only shown when `fromFileConverter` router state is set (hidden on direct URL visits and refreshes!); giant wall of identical `bg-red-600` buttons; unstyled empty state | Pending |
| **About** | `src/components/About.tsx` | Wall of plain text, inconsistent styling, no visual rhythm or structured pillars | Pending |
| **Blogs** | `src/components/Blogs.tsx` | All 9 cards reuse the exact same `convert.png` (331 KB PNG saying "JPG to PDF in Laptop" — irrelevant to Audio/Video/Archive/eBook!); every card `<a href="">` links to empty string (reloads page!); exports `blogs` constant alongside component (ESLint Fast Refresh error!) | Pending |
| **Contacts** | `src/components/Contacts.tsx` | Bare prose, no copy-to-clipboard button for `info@jahasoft.pk`, inconsistent blue link against red brand | Pending |
| **Privacy** | `src/pages/privacy.tsx` | Plain text dump, no table of contents/section nav, harsh red heading, missing consistent brand wordmark | Pending |
| **Footer** | `src/components/Footer.tsx` | Tool links all point to `href="#"` (broken!); `Terms of Use` points to `#` (broken!); mismatched email link text (`akshat.codagehabitation.com` linking to `mailto:akshatshettigar2001@gmail.com`); uses full-page `<a href>` instead of `<Link>` | Pending |

## 3. Stray / Unused Files & Dependencies

- `frontend/src/components/t.txt` — Old 1,248-line scratch copy of `Dropbox.tsx` + old `server.js` (tracked in git! Do NOT delete without verifying — wait: it's unused dead code, never imported; let's check if safe to leave or note in report rather than deleting a tracked file unexpectedly. Better: leave untouched and report it clearly, or check git history).
- `frontend/src/App.css` — Unused legacy Tailwind v3 directives (`@tailwind base/components/utilities`).
- `frontend/tailwind.config.js` & `frontend/postcss.config.js` — Redundant Tailwind v3 config alongside `@tailwindcss/vite` v4.1.11.
- `compress-images` in `frontend/package.json` — Unused Node package in browser dependencies.
- `react-icons` in `frontend/package.json` — Replace with single unified `lucide-react` icon family (plus minimal brand marks for Dropbox/Google Drive where needed as clean inline SVGs).
- `frontend/src/images/convert.png` — 331.64 KB PNG with text baked in ("JPG to PDF in Laptop"), reused for all 9 blog cards. Replace with bespoke lightweight SVG editorial illustrations tailored per topic category (zero external image risk, tiny payload, crisp at every DPR, theme-consistent!).

## 4. UI States Required Across Redesign

- [ ] Default, Hover, Active, Focus-visible, Disabled
- [ ] Drag-and-drop hover/active state on upload workbench
- [ ] Empty queue vs populated queue (1–5 files) vs max-5-files warning
- [ ] Format picker popover: category tabs, quality selector, mobile sheet/inline expansion, keyboard `Escape` close, click-outside close
- [ ] Unsupported compression format inline error
- [ ] Ebook backend notice (disabled Calibre engine on backend)
- [ ] Converting / loading state (live aria-live progress indicator + shimmer, prevent duplicate submission)
- [ ] Converted success state (download button + "Download all" + reset/clear confirmation for destructive clear)
- [ ] Conversion error / network offline / API missing / timeout state with retry guidance
- [ ] Search empty state / no matching formats
- [ ] Related tools visible even on direct URL navigation & page refresh
- [ ] Blog category filtering + readable article drawer/modal (since original `link: ""` was broken)
- [ ] Copy-to-clipboard feedback on Contact page
- [ ] 404 Not Found page + Error Boundary fallback
- [ ] Reduced-motion mode across CSS, Motion, GSAP, and Three.js/WebGL
