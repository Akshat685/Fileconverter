import { Link } from "react-router-dom";
import BrandLogo from "./BrandLogo";

const TOOL_LINKS = [
  { to: "/converter/video", label: "Video Converter" },
  { to: "/converter/audio", label: "Audio Converter" },
  { to: "/converter/document", label: "Document Converter" },
  { to: "/converter/image", label: "Image Converter" },
  { to: "/converter/archive", label: "Archive Converter" },
  { to: "/converter/compressor", label: "Image Compressor" },
];

const SITE_LINKS = [
  { to: "/", label: "Home" },
  { to: "/aboutpage", label: "About" },
  { to: "/blogpage", label: "Guides & Blog" },
  { to: "/contactpage", label: "Contact" },
  { to: "/privacy", label: "Privacy Policy" },
];

export default function Footer() {
  return (
    <footer className="border-t border-line bg-surface mt-auto">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          <div className="md:col-span-5 space-y-4">
            <Link
              to="/"
              className="inline-flex min-h-[44px] items-center rounded-lg"
              aria-label="Convertio.info home"
            >
              <BrandLogo />
            </Link>
            <p className="max-w-sm text-sm leading-relaxed text-ink-muted">
              An online utility for converting images, documents, PDFs, audio, video, and archives
              directly in your browser. Files are processed strictly for conversion and removed
              automatically after download.
            </p>
            <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-subtle px-3 py-1.5 font-mono text-[11px] text-ink-secondary">
              <span className="h-1.5 w-1.5 rounded-full bg-ok" aria-hidden="true" />
              Max 5 files · 100 MB per file
            </div>
          </div>

          <div className="md:col-span-3 md:col-start-7">
            <h2 className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted mb-3">
              Navigation
            </h2>
            <ul className="space-y-1">
              {SITE_LINKS.map((link) => (
                <li key={link.to}>
                  <Link
                    to={link.to}
                    className="inline-flex min-h-[44px] md:min-h-[40px] items-center text-sm text-ink-secondary transition-colors hover:text-ink"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-3">
            <h2 className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted mb-3">
              Converters
            </h2>
            <ul className="space-y-1">
              {TOOL_LINKS.map((link) => (
                <li key={link.to}>
                  <Link
                    to={link.to}
                    className="inline-flex min-h-[44px] md:min-h-[40px] items-center text-sm text-ink-secondary transition-colors hover:text-ink"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-4 border-t border-line pt-6 text-xs text-ink-muted sm:flex-row sm:items-center sm:justify-between">
          <p>©2025 JahaSoft. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link to="/privacy" className="inline-flex min-h-[44px] sm:min-h-[40px] items-center hover:text-ink transition-colors">
              Privacy Policy
            </Link>
            <a
              href="mailto:info@jahasoft.pk"
              className="inline-flex min-h-[44px] sm:min-h-[40px] items-center hover:text-ink transition-colors"
            >
              info@jahasoft.pk
            </a>
            <a
              href="mailto:akshatshettigar2001@gmail.com"
              className="inline-flex min-h-[44px] sm:min-h-[40px] items-center hover:text-ink transition-colors"
            >
              akshatshettigar2001@gmail.com
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
