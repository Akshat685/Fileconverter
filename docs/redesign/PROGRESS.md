# Frontend Transformation v2 — Live Progress Checklist

> Working directly on `main` branch (per user override: "dont create new branch work in main branch").
> `RESOURCE_DIRECTORY.txt` was absent in repo root; priority list & 34-category framework applied.

- [x] **Phase 1: Project Analysis & Baseline Audit**
  - Checked `git status` (clean on `main`), inspected entire `frontend/` and read-only `backend/server.js`.
  - Ran baseline `tsc -b`, `eslint .` (12 pre-existing errors), `vite build` (0 errors, 284.95 kB JS / 31.74 kB CSS / 331.64 kB PNG).
  - Captured 21 baseline Playwright screenshots across 7 routes × 3 viewports (375, 768, 1440px) in `docs/redesign/screenshots/baseline/` + `baseline-audit.json`.
  - Cataloged full inventory in `docs/redesign/INVENTORY.md` and verified resource corrections in `docs/redesign/RESOURCE_CORRECTIONS.md`.
- [x] **Phase 2: Design Research & Creative Direction**
  - Evaluated 3 original creative directions with 10-criterion scorecard.
  - Selected **Direction A: "Editorial Studio Paper"** (Swiss precision light-first + Carbon Dark Mode, Space Grotesk + DM Sans + JetBrains Mono, Signal Vermilion accent).
  - Documented rationale, palette contrast math, motion language, and Phase 7 3D decision in `docs/redesign/DIRECTION.md`.
- [ ] **Phase 3: Design System & Architecture**
  - Clean Tailwind v4 CSS-first architecture, remove unused legacy configs/deps, install self-hosted fonts + `motion` + `gsap` + `three`/`@react-three/fiber`.
  - Build centralized semantic tokens (`src/index.css`), theme context, shared format catalog/data (`src/data/formats.ts`, `src/data/blogs.ts`), UI primitives (`src/components/ui/`), motion utilities (`src/lib/motion.ts`).
- [ ] **Phase 4: Global Layout & Shared Components**
  - Brand wordmark SVG, sticky Navbar (mobile drawer, instant keyboard-accessible converter search, theme toggle, megamenu dropdown), Footer (working routes, accurate links, legal), ErrorBoundary, NotFoundPage.
- [ ] **Phase 5: Page-by-Page Redesign**
  - Homepage (hero + workbench + capabilities + interactive filterable format catalog + workflow strip)
  - ConverterPage (contextual header, workbench pre-targeted to slug format, accurate 5-file steps, always-visible RelatedTools)
  - AboutPage, BlogPage (bespoke SVG editorial covers + category filters + article reader modal), ContactPage (copy email + quick links), PrivacyPolicy (structured TOC + clear sections).
- [ ] **Phase 6: Motion & Microinteractions**
  - MotionConfig reduced motion, hero choreography, tactile drag/drop/queue/popover transitions, scroll-linked GSAP reveals, route fade transitions, View Transitions API progressive enhancement.
- [ ] **Phase 7: Three.js / WebGL Signature Experience**
  - Lazy-loaded Format Prism sculpture (R3F v9, pure Three.js geometries, demand render loop, GPU disposal, static SVG fallback).
- [ ] **Phase 8: Responsive Refinement**
  - Verify 320, 360, 375, 390, 430, 768, 820, 1024, 1280, 1366, 1440, 1536, 1920, 2560px + landscape.
- [ ] **Phase 9: Performance & Accessibility (WCAG 2.2 AA)**
  - Fix security findings (stop logging Google OAuth token, guard `window.onerror`, lazy-load Google/Dropbox SDKs, sanitize/validate).
  - Run automated a11y checks (contrast, keyboard, focus, ARIA, headings, targets ≥ 44px, reduced motion) & bundle/LCP/CLS verification.
- [ ] **Phase 10: Browser Testing & Verification**
  - Playwright E2E suite covering routes, search, dropdown, drag-and-drop upload queue, format selection, compression errors, mocked/intercepted conversion download flow, blog filters/reader, contact copy, dark mode, 404, reduced motion, Chromium + Firefox + WebKit sanity check.
- [ ] **Phase 11: Three Mandatory Review Passes**
  - Pass 1 (Visual), Pass 2 (Motion & Interaction), Pass 3 (Engineering & Production) comparing before/after screenshots.
- [ ] **Phase 12: Final Production Build & Delivery**
  - Zero TS/lint errors, green build, clean git commits on `main`, complete 16-point delivery report.
