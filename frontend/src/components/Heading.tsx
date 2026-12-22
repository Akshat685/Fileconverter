import { motion } from "motion/react";
import { ArrowRight } from "lucide-react";
import FormatPrism from "./FormatPrism";
import { getConverterHeadingMeta } from "../data/formats";
import { MOTION_DURATION, MOTION_EASE } from "../lib/motion";

interface HeadingProps {
  slug?: string;
  showSculpture?: boolean;
}

export default function Heading({ slug, showSculpture = false }: HeadingProps) {
  const meta = getConverterHeadingMeta(slug);

  return (
    <section className="relative pt-10 pb-6 sm:pt-14 sm:pb-8 lg:pt-16 lg:pb-9">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div
          className={
            showSculpture
              ? "grid grid-cols-1 lg:grid-cols-12 items-center gap-6 lg:gap-10"
              : "max-w-3xl"
          }
        >
          <div className={showSculpture ? "lg:col-span-7" : ""}>
            <motion.div
              initial={{ opacity: 1, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: MOTION_DURATION.fast, ease: MOTION_EASE }}
              className="mb-4 inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 font-mono text-[11px] font-medium uppercase tracking-wider text-ink-secondary"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
              {meta.isPair && meta.sourceExt && meta.targetExt ? (
                <span className="inline-flex items-center gap-1.5">
                  <span>{meta.sourceExt}</span>
                  <ArrowRight className="h-3 w-3 text-accent" aria-hidden="true" />
                  <span>{meta.targetExt}</span>
                </span>
              ) : (
                meta.eyebrow
              )}
            </motion.div>

            <motion.h1
              initial={{ opacity: 1, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: MOTION_DURATION.standard, ease: MOTION_EASE }}
              className="font-display text-[clamp(2rem,4.6vw,3.35rem)] font-semibold leading-[1.06] tracking-[-0.035em] text-ink min-h-[1.1em]"
            >
              {meta.title}
            </motion.h1>

            <motion.p
              initial={{ opacity: 1, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: MOTION_DURATION.standard, delay: 0.04, ease: MOTION_EASE }}
              className="mt-4 max-w-2xl text-[15px] sm:text-[17px] leading-relaxed text-ink-muted min-h-[4.875em] sm:min-h-0"
            >
              {meta.subtitle}
            </motion.p>

            {meta.categoryMeta?.available === false && meta.categoryMeta.note && (
              <div
                role="status"
                className="mt-5 rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn max-w-2xl"
              >
                {meta.categoryMeta.note}
              </div>
            )}
          </div>

          {showSculpture && (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: MOTION_DURATION.hero, delay: 0.12, ease: MOTION_EASE }}
              className="hidden lg:flex lg:col-span-5 items-center justify-end"
            >
              <div className="relative rounded-2xl border border-line bg-surface/65 p-4 studio-grid">
                <FormatPrism />
                <div className="mt-1 flex items-center justify-between px-2 font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                  <span>Input Sheet</span>
                  <span className="text-accent">Transform</span>
                  <span>Output Folio</span>
                </div>
              </div>
            </motion.div>
          )}
        </div>
      </div>
    </section>
  );
}
