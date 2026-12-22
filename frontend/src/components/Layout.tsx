import { useEffect, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { motion } from "motion/react";
import Navbar from "./Navbar";
import Footer from "./Footer";
import { MOTION_DURATION, MOTION_EASE } from "../lib/motion";

const SITE_ORIGIN = "https://fileconverter-6uso.vercel.app";
const DEFAULT_TITLE = "Convertio.info — Precision Online File Converter";
const DEFAULT_DESCRIPTION =
  "Convert images, PDFs, documents, audio, video, and archives directly in your browser. Fast, private, and free — up to 5 files (100 MB each) per batch.";

interface LayoutProps {
  children: ReactNode;
  pageTitle?: string;
  description?: string;
}

function upsertMeta(selector: string, attrs: Record<string, string>, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement("meta");
    Object.entries(attrs).forEach(([k, v]) => el!.setAttribute(k, v));
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

export default function Layout({ children, pageTitle, description }: LayoutProps) {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    const title = pageTitle ? `${pageTitle} — Convertio.info` : DEFAULT_TITLE;
    const desc = description || DEFAULT_DESCRIPTION;
    const canonicalUrl = `${SITE_ORIGIN}${pathname === "/" ? "/" : pathname}`;

    document.title = title;
    upsertMeta('meta[name="description"]', { name: "description" }, desc);
    upsertMeta('meta[property="og:title"]', { property: "og:title" }, title);
    upsertMeta('meta[property="og:description"]', { property: "og:description" }, desc);
    upsertMeta('meta[property="og:url"]', { property: "og:url" }, canonicalUrl);

    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.setAttribute("rel", "canonical");
      document.head.appendChild(canonical);
    }
    canonical.setAttribute("href", canonicalUrl);
  }, [pageTitle, description, pathname]);

  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: "smooth" });
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [pathname, hash]);

  return (
    <div className="flex min-h-[100svh] flex-col bg-canvas text-ink">
      <Navbar />
      <motion.main
        id="main-content"
        key={pathname}
        initial={{ opacity: 1, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: MOTION_DURATION.fast, ease: MOTION_EASE }}
        className="flex-1"
      >
        {children}
      </motion.main>
      <Footer />
    </div>
  );
}
