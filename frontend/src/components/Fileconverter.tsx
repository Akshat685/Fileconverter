import { useState, type ComponentType } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  Archive,
  ArrowRight,
  BookOpen,
  ChevronDown,
  FileAudio,
  FileText,
  FileVideo,
  Globe,
  Image as ImageIcon,
  Minimize2,
  Smartphone,
} from "lucide-react";
import { CONVERTER_CATEGORIES } from "../data/formats";
import { MOTION_DURATION, MOTION_EASE } from "../lib/motion";
import { cn } from "../lib/cn";

const ICON_MAP: Record<string, ComponentType<{ className?: string }>> = {
  image: ImageIcon,
  document: FileText,
  audio: FileAudio,
  video: FileVideo,
  archive: Archive,
  compressor: Minimize2,
  ebook: BookOpen,
  device: Smartphone,
  webservice: Globe,
};

const CATALOG_CATEGORIES = CONVERTER_CATEGORIES.filter((cat) =>
  ["image", "document", "audio", "video", "archive", "compressor", "ebook"].includes(cat.slug)
);

export default function FileConverters() {
  const [openIds, setOpenIds] = useState<string[]>(["image", "document"]);
  const [filter, setFilter] = useState<string>("all");

  const toggleSection = (slug: string) => {
    setOpenIds((prev) =>
      prev.includes(slug) ? prev.filter((item) => item !== slug) : [...prev, slug]
    );
  };

  const visibleCategories =
    filter === "all"
      ? CATALOG_CATEGORIES
      : CATALOG_CATEGORIES.filter((cat) => cat.slug === filter);

  return (
    <section
      id="formats"
      aria-labelledby="format-directory-heading"
      className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20"
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between mb-8">
        <div>
          <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-accent-ink mb-2">
            Format Directory
          </p>
          <h2
            id="format-directory-heading"
            className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink"
          >
            Explore converters by category
          </h2>
          <p className="mt-2 text-sm text-ink-muted max-w-xl">
            Jump straight into a pre-configured converter workspace or popular format pair.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Filter converter categories"
          className="flex flex-wrap lg:flex-nowrap gap-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={filter === "all"}
            onClick={() => setFilter("all")}
            className={cn(
              "whitespace-nowrap min-h-[40px] rounded-lg border px-3 text-xs font-medium transition-colors cursor-pointer",
              filter === "all"
                ? "border-ink bg-ink text-canvas"
                : "border-line bg-surface text-ink-secondary hover:border-line-strong"
            )}
          >
            All
          </button>
          {CATALOG_CATEGORIES.map((cat) => (
            <button
              key={cat.slug}
              type="button"
              role="tab"
              aria-selected={filter === cat.slug}
              onClick={() => {
                setFilter(cat.slug);
                if (!openIds.includes(cat.slug)) {
                  setOpenIds((prev) => [...prev, cat.slug]);
                }
              }}
              className={cn(
                "whitespace-nowrap min-h-[40px] rounded-lg border px-3 text-xs font-medium transition-colors cursor-pointer",
                filter === cat.slug
                  ? "border-ink bg-ink text-canvas"
                  : "border-line bg-surface text-ink-secondary hover:border-line-strong"
              )}
            >
              {cat.shortLabel}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {visibleCategories.map((cat) => {
          const Icon = ICON_MAP[cat.slug] || FileText;
          const isOpen = filter !== "all" || openIds.includes(cat.slug);

          return (
            <div
              key={cat.slug}
              className="studio-card overflow-hidden rounded-xl transition-colors"
            >
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={`panel-${cat.slug}`}
                onClick={() => toggleSection(cat.slug)}
                className="flex min-h-[68px] w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-surface-subtle/60 cursor-pointer"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-surface-subtle text-accent">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-base font-semibold text-ink">
                        {cat.label}
                      </span>
                      {!cat.available && (
                        <span className="font-mono text-[10px] uppercase tracking-wider rounded bg-warn-soft px-1.5 py-0.5 text-warn">
                          Reference Only
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-ink-muted font-mono">
                      {cat.extensions.join(" · ")}
                    </p>
                  </div>
                </div>

                <ChevronDown
                  className={cn(
                    "h-5 w-5 shrink-0 text-ink-muted transition-transform duration-200",
                    isOpen && "rotate-180"
                  )}
                  aria-hidden="true"
                />
              </button>

              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    id={`panel-${cat.slug}`}
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: MOTION_DURATION.standard, ease: MOTION_EASE }}
                    className="overflow-hidden border-t border-line bg-surface-subtle/40"
                  >
                    <div className="p-5 space-y-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-sm text-ink-secondary max-w-xl">{cat.description}</p>
                        <Link
                          to={`/converter/${cat.slug}`}
                          className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 self-start rounded-lg border border-line-strong bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:border-accent/50 hover:text-accent-ink sm:self-auto"
                        >
                          Open workspace
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </div>

                      {cat.popularPairs.length > 0 && (
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                          {cat.popularPairs.map((pair) => (
                            <Link
                              key={`${cat.slug}-${pair.from}-${pair.to}`}
                              to={`/converter/${pair.slug}`}
                              className="group flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-3 font-mono text-xs font-medium text-ink transition-colors hover:border-accent/45 hover:bg-accent-soft hover:text-accent-ink"
                            >
                              <span>{pair.from}</span>
                              <ArrowRight
                                className="h-3 w-3 text-ink-muted transition-colors group-hover:text-accent"
                                aria-hidden="true"
                              />
                              <span>{pair.to}</span>
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </section>
  );
}
