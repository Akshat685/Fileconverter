import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Cloud, Layers, ShieldCheck, Zap } from "lucide-react";

gsap.registerPlugin(ScrollTrigger);

const CAPABILITIES = [
  {
    index: "01",
    icon: Layers,
    title: "Over 40 input formats",
    description:
      "Built for cross-format workflows across images, PDFs, documents, audio, video, and archives in one unified toolset.",
  },
  {
    index: "02",
    icon: Zap,
    title: "Fast and easy",
    description:
      "Drop your files on the page, choose an output format or compression preset, and convert your batch in seconds.",
  },
  {
    index: "03",
    icon: Cloud,
    title: "Local or cloud import",
    description:
      "Pull files directly from your device, Dropbox, or Google Drive with lazy-loaded pickers that never slow down initial load.",
  },
  {
    index: "04",
    icon: ShieldCheck,
    title: "Private by design",
    description:
      "Common image conversions never leave your browser. Other files are deleted from our server once your results are ready, and you never need an account.",
  },
] as const;

export default function Features() {
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const ctx = gsap.context(() => {
        gsap.fromTo(
          ".capability-item",
          { y: 14, opacity: 0.99 },
          {
            y: 0,
            opacity: 1,
            duration: 0.5,
            stagger: 0.06,
            ease: "power3.out",
            clearProps: "transform",
            scrollTrigger: {
              trigger: el,
              start: "top 95%",
              once: true,
            },
          }
        );
      }, el);
      return () => ctx.revert();
    });

    return () => mm.revert();
  }, []);

  return (
    <section
      ref={sectionRef}
      aria-label="Key capabilities"
      className="border-y border-line bg-surface/60"
    >
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8 lg:py-14">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
          {CAPABILITIES.map(({ index, icon: Icon, title, description }) => (
            <div
              key={index}
              className="capability-item flex flex-col gap-3 lg:border-l lg:border-line lg:pl-6 lg:first:border-l-0 lg:first:pl-0"
            >
              <div className="flex items-center justify-between">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-accent">
                  <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                </div>
                <span className="font-mono text-[11px] text-ink-muted">{index}</span>
              </div>
              <h2 className="font-display text-base font-semibold text-ink">{title}</h2>
              <p className="text-sm leading-relaxed text-ink-muted">{description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
