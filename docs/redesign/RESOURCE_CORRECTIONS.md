# Resource Corrections & Verification Log

> Note: `RESOURCE_DIRECTORY.txt` was **not present** in the project root at the start of Phase 1. The priority list (20 resources), 34-category structure, and reported corrections from the Master Prompt were used instead.

## Verified Status of Reported Outdated Entries

Checked via live web search on 2026-12-22 before relying on any entry:

| Original Name | Updated Name / Status | Verified Details |
| :--- | :--- | :--- |
| **Windsurf** | **Devin Desktop** | Confirmed. Rebranded by Cognition in June 2026 into Devin Desktop (unified local/cloud Agent Command Center). |
| **Create.xyz** | **Anything** (shutting down / migration) | Confirmed. Rebranded from Create.xyz to Anything (`anything.com`). Search results indicate sunset/migration guidance toward Replit. Do not build new dependencies on it. |
| **Origin UI** | **coss ui** | Confirmed. Acquired/succeeded by Cal.com and rebranded to `coss ui` (`coss.com`), rebuilt on Base UI + Tailwind CSS. |
| **LambdaTest** | **TestMu AI** | Confirmed. Officially rebranded to TestMu AI in January 2026. |
| **Continue** | Acquired by Cursor | Listed in Master Prompt; not needed for this frontend transformation. Avoid adding new dependencies on legacy Continue branding. |
| **Firebase Studio** | **Closing March 22, 2027** | Confirmed via Google docs/announcements. New sign-ups disabled; final shutdown March 22, 2027. Do not build new dependencies on it. |
| **Cline** | Joining Replit / registration changes | Listed in Master Prompt (search confirms Cline remains an extension keyword; per prompt, note status and avoid new account dependencies). |

## Additional Library Version & License Checks (2026-12-22)

| Library | Verified Status | Decision for This Project |
| :--- | :--- | :--- |
| **Motion** (`motion`, formerly `framer-motion`) | `motion` v15.x, MIT License, native React 19 support, import from `motion/react` | **Adopt** for React-level component presence, layout animations, tab/dropdown/accordion choreography, and microinteractions. |
| **GSAP** (`gsap`) | v3.13–3.15+, 100% free including SplitText/ScrollTrigger/Flip under Webflow standard license (only restricts competing visual animation builders) | **Adopt selectively** (or evaluate whether Motion alone + CSS covers everything cleanly without duplicating engines — wait: we can use GSAP ScrollTrigger for scroll-linked editorial reveals / converter pipeline choreography, strictly never animating the same element/property as Motion). |
| **Three.js / React Three Fiber** (`@react-three/fiber@9`, `three`) | R3F v9 supports React 19; R3F v8 is React 18 only | **Evaluate in Phase 7** carefully with bundle weight budget! A lightweight procedural 3D prism/file-transform sculpture on the desktop hero OR a crisp custom WebGL shader/canvas? We will decide with written justification in Phase 7 so it serves the product and protects LCP ≤ 2.5s. |
| **Tailwind CSS v4** (`@tailwindcss/vite` v4.1.11) | Already installed; project mixes redundant v3 `tailwind.config.js` + `postcss.config.js` + `App.css` | **Clean up** to pure Tailwind v4 CSS-first `@theme` tokens in `src/index.css`! |
| **Lucide React** (`lucide-react` v0.525.0) | Already installed, MIT, tree-shakable | **Standardize** as the single icon family (remove `react-icons` to cut bundle weight and maintain stroke uniformity). |
| **Radix UI / shadcn/ui patterns** | Check accessible primitives needed (e.g., dropdowns, accordions, focus trap) | Build clean accessible custom components following shadcn/ui + WAI-ARIA patterns with Tailwind v4 tokens (zero extra bloat where native HTML/React works cleanly). |
| **Playwright** (`playwright` 1.66.1) | Pre-installed locally with Chromium, Firefox, and WebKit | **Adopt** for baseline audit, automated functional E2E tests, responsive checks, and before/after visual verification. |
