# Resources Used Log

Tracking only resources genuinely adopted from the Priority List & 34-Category framework during this transformation.

| Phase | Resource | Category | Reason Adopted |
| :--- | :--- | :--- | :--- |
| 1 | **Playwright** (1.66.1) | 16 (Testing) | Baseline & post-redesign screenshots, DOM/a11y/perf metrics, E2E interactive testing across Chromium, Firefox, WebKit |
| 2 | **Linear / Vercel / Stripe principles** | 04 (Inspiration) | Structural restraint, monospace technical metadata, hairline precision, frictionless dropzone UX (zero assets/branding copied) |
| 3 | **Tailwind CSS v4** (`@tailwindcss/vite`) | 29 (Frontend Frameworks) | Existing styling engine cleaned up to CSS-first `@theme` design tokens |
| 3 | **Space Grotesk / DM Sans / JetBrains Mono** (`@fontsource-variable/*`) | 07 (Fonts & Typography) | Distinct architectural display, clean utility UI body, and technical mono pairing; self-hosted for zero external blocking |
| 3 | **Lucide React** | 08 (Icons) | Single consistent stroke icon family across the entire app (replacing mixed `react-icons`) |
| 3 | **shadcn/ui patterns** | 03 (UI Components) | Accessible button, dialog/drawer, popover, accordion, badge, and toast architecture tailored to our tokens |
| 6 | **Motion** (`motion` v15, `motion/react`) | 05 (Animations, Motion & 3D) | React presence, layout transitions, format popover, accordion, modal, mobile drawer, and `<MotionConfig reducedMotion="user">` |
| 6 | **GSAP** (`gsap` + `ScrollTrigger`) | 05 (Animations, Motion & 3D) | Scroll-linked section choreography and hairline progress rail using `gsap.context()` + `gsap.matchMedia()` |
| 7 | **Three.js + React Three Fiber v9** | 05 (Animations, Motion & 3D) | Lazy-loaded, demand-rendered hero Format Transformation sculpture on desktop with static SVG fallback |
| 9 | **Vite manualChunks & React.lazy** | 18 (Performance Optimization) | Route-level code splitting and vendor chunk isolation cutting initial app shell chunk from 563.91 kB to 81.42 kB |
