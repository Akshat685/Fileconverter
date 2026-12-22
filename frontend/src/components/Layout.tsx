import { useEffect, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { motion } from "motion/react";
import Navbar from "./Navbar";
import Footer from "./Footer";
import { MOTION_DURATION, MOTION_EASE } from "../lib/motion";

interface LayoutProps {
  children: ReactNode;
  pageTitle?: string;
}

export default function Layout({ children, pageTitle }: LayoutProps) {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (pageTitle) {
      document.title = `${pageTitle} — Convertio.info`;
    } else {
      document.title = "Convertio.info — Precision Online File Converter";
    }
  }, [pageTitle]);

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
