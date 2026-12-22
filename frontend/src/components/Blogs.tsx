import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, ArrowUpRight, CheckCircle2, X } from "lucide-react";
import { BLOG_ARTICLES, type BlogArticle } from "../data/blogs";
import TopicArtwork from "./TopicArtwork";
import { MOTION_DURATION, MOTION_EASE } from "../lib/motion";
import { cn } from "../lib/cn";

const FILTER_OPTIONS = [
  { id: "all", label: "All guides" },
  { id: "image", label: "Images" },
  { id: "document", label: "Documents" },
  { id: "audio", label: "Audio" },
  { id: "video", label: "Video" },
  { id: "compressor", label: "Compression" },
  { id: "archive", label: "Archives" },
  { id: "ebook", label: "Ebooks" },
];

export default function Blogs() {
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [activeArticle, setActiveArticle] = useState<BlogArticle | null>(null);

  useEffect(() => {
    if (!activeArticle) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActiveArticle(null);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [activeArticle]);

  const visibleArticles =
    selectedCategory === "all"
      ? BLOG_ARTICLES
      : BLOG_ARTICLES.filter((article) => article.type === selectedCategory);

  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
      <div className="mb-10 max-w-2xl">
        <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-accent-ink mb-3">
          Guides & Format Notes
        </p>
        <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-[-0.03em] text-ink">
          Field guides for sharper conversions.
        </h1>
        <p className="mt-3 text-base text-ink-muted">
          Practical explanations covering audio, video, PDF, image compression, archive packing, and device compatibility.
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Filter guide topics"
        className="mb-8 flex flex-wrap gap-2"
      >
        {FILTER_OPTIONS.map((option) => (
          <button
            key={option.id}
            type="button"
            role="tab"
            aria-selected={selectedCategory === option.id}
            onClick={() => setSelectedCategory(option.id)}
            className={cn(
              "min-h-[40px] rounded-lg border px-3.5 text-xs font-medium transition-colors cursor-pointer",
              selectedCategory === option.id
                ? "border-ink bg-ink text-canvas"
                : "border-line bg-surface text-ink-secondary hover:border-line-strong"
            )}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {visibleArticles.map((article) => (
          <motion.article
            layout
            key={article.id}
            className="studio-card group flex flex-col overflow-hidden rounded-2xl transition-colors hover:border-line-strong"
          >
            <TopicArtwork topic={article.type} />
            <div className="flex flex-1 flex-col p-5">
              <div className="mb-2.5 flex items-center justify-between gap-2 font-mono text-[11px] text-ink-muted">
                <span className="uppercase tracking-wider text-accent-ink">
                  {article.categoryLabel}
                </span>
                <span>{article.readTime}</span>
              </div>

              <h2 className="font-display text-lg font-semibold leading-snug text-ink mb-2">
                <button
                  type="button"
                  onClick={() => setActiveArticle(article)}
                  className="text-left transition-colors hover:text-accent-ink cursor-pointer"
                >
                  {article.title}
                </button>
              </h2>

              <p className="text-sm leading-relaxed text-ink-muted line-clamp-2 flex-1">
                {article.description}
              </p>

              <div className="mt-5 flex items-center justify-between border-t border-line pt-3.5">
                <button
                  type="button"
                  onClick={() => setActiveArticle(article)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-semibold text-ink hover:text-accent-ink transition-colors cursor-pointer"
                >
                  Read guide
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>

                <Link
                  to={`/converter/${article.converterSlug}`}
                  className="inline-flex min-h-[40px] items-center gap-1 font-mono text-[11px] text-ink-muted hover:text-accent-ink transition-colors"
                >
                  Open tool
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </motion.article>
        ))}
      </div>

      {/* Article Reader Modal */}
      <AnimatePresence>
        {activeArticle && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: MOTION_DURATION.fast }}
            onClick={() => setActiveArticle(null)}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="article-modal-title"
              initial={{ opacity: 0, y: 14, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.99 }}
              transition={{ duration: 0.16, ease: MOTION_EASE }}
              onClick={(e) => e.stopPropagation()}
              className="studio-popover relative max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-2xl"
            >
              <button
                type="button"
                aria-label="Close guide"
                onClick={() => setActiveArticle(null)}
                className="absolute right-3 top-3 z-10 inline-flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-surface/95 text-ink hover:bg-surface-subtle cursor-pointer"
              >
                <X className="h-4.5 w-4.5" aria-hidden="true" />
              </button>

              <TopicArtwork topic={activeArticle.type} hidePair className="aspect-auto h-36 sm:h-40" />

              <div className="p-5 sm:p-7 space-y-4">
                <div className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                  <span className="text-accent-ink">{activeArticle.categoryLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeArticle.readTime}</span>
                </div>

                <h2
                  id="article-modal-title"
                  className="font-display text-2xl sm:text-[28px] font-semibold text-ink leading-tight"
                >
                  {activeArticle.title}
                </h2>

                <div className="space-y-3 text-sm sm:text-[15px] leading-relaxed text-ink-secondary">
                  {activeArticle.body.map((paragraph, idx) => (
                    <p key={idx}>{paragraph}</p>
                  ))}
                </div>

                <div className="rounded-xl border border-line bg-surface-subtle p-4 space-y-2">
                  <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Practical notes
                  </h3>
                  <ul className="space-y-1.5">
                    {activeArticle.tips.map((tip, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-sm text-ink-secondary">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                  <button
                    type="button"
                    onClick={() => setActiveArticle(null)}
                    className="inline-flex min-h-[44px] items-center rounded-lg border border-line bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-subtle cursor-pointer"
                  >
                    Close
                  </button>
                  <Link
                    to={`/converter/${activeArticle.converterSlug}`}
                    onClick={() => setActiveArticle(null)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-accent px-5 text-sm font-medium text-white hover:bg-accent-hover transition-colors"
                  >
                    Open {activeArticle.categoryLabel} tool
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
