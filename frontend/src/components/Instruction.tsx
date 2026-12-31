import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { MAX_FILES, MAX_FILE_SIZE_MB } from "../data/formats";

gsap.registerPlugin(ScrollTrigger);

interface InstructionsProps {
  converterType: string;
}

function getSteps(converterType: string): Array<{ title: string; detail: string }> {
  const isCompressor = converterType.toLowerCase().includes("compress");
  return [
    {
      title: "Add your files",
      detail: `Drop files onto the workbench or click "Choose files" (up to ${MAX_FILES} files, ${MAX_FILE_SIZE_MB} MB each). Dropbox and Google Drive imports are ready too.`,
    },
    {
      title: isCompressor ? "Pick compression quality" : "Choose the output format",
      detail: isCompressor
        ? "Open the format selector beside each JPG, PNG, GIF, SVG, or PDF file and pick High, Medium, or Low quality."
        : `Open the selector beside each file to pick your target format for ${converterType.toLowerCase()}.`,
    },
    {
      title: isCompressor ? "Run compression" : "Start conversion",
      detail: isCompressor
        ? 'Click "Convert files" and let the server optimize your payload cleanly.'
        : 'Click "Convert files". Live progress updates appear directly on each row.',
    },
    {
      title: "Download your results",
      detail:
        'Click "Download" on individual files or "Download all" once the batch completes. Server copies are deleted as soon as your results are ready.',
    },
  ];
}

export default function Instructions({ converterType }: InstructionsProps) {
  const steps = getSteps(converterType);
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const ctx = gsap.context(() => {
        gsap.fromTo(
          ".step-card",
          { y: 14, opacity: 0.99 },
          {
            y: 0,
            opacity: 1,
            duration: 0.45,
            stagger: 0.055,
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
      aria-labelledby="how-to-heading"
      className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8"
    >
      <div className="mb-7">
        <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-accent-ink mb-2">
          Workflow
        </p>
        <h2
          id="how-to-heading"
          className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink"
        >
          How to use {converterType}
        </h2>
      </div>

      <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((step, index) => (
          <li
            key={step.title}
            className="step-card studio-card rounded-xl p-5 flex flex-col gap-3"
          >
            <span className="font-mono text-xs font-semibold text-accent-ink">
              0{index + 1}
            </span>
            <h3 className="font-display text-base font-semibold text-ink">{step.title}</h3>
            <p className="text-sm leading-relaxed text-ink-muted">{step.detail}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
