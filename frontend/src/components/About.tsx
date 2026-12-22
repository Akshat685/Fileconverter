import { Link } from "react-router-dom";
import { ArrowRight, Layers, Lock, Zap } from "lucide-react";

const PILLARS = [
  {
    icon: Zap,
    title: "Seamless conversion",
    text: "Built to stay focused and uncluttered so you can upload, select an output format, and download without hunting through pop-ups.",
  },
  {
    icon: Layers,
    title: "Broad format coverage",
    text: "Convert documents, PDFs, images, audio, video, and archives from one consistent workbench across desktop and mobile.",
  },
  {
    icon: Lock,
    title: "Privacy & care",
    text: "Files are used solely to perform the conversion you request, keeping your workflow clean and ephemeral.",
  },
] as const;

export default function About() {
  return (
    <article className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8 lg:py-20">
      <div className="mb-10">
        <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-accent-ink mb-3">
          About Convertio.info
        </p>
        <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-[-0.03em] text-ink leading-[1.08]">
          Simplicity meets efficiency for everyday file conversion.
        </h1>
        <p className="mt-5 text-base sm:text-lg leading-relaxed text-ink-muted max-w-2xl">
          At <strong className="font-semibold text-ink">Convertio.info</strong>, we understand how
          important it is to have a reliable, fast, and easy-to-use tool for converting files.
        </p>
      </div>

      <div className="studio-card rounded-2xl p-6 sm:p-9 space-y-5 text-[15px] sm:text-base leading-relaxed text-ink-secondary">
        <p>
          Whether you are working with documents, images, audio, video, or any other file type, our
          platform is designed to make the process seamless and hassle-free.
        </p>
        <p>
          Our mission is to provide a one-stop solution for all your file conversion needs. With
          support for hundreds of file formats, advanced conversion options, and a user-friendly
          interface, <strong className="font-semibold text-ink">Convertio.info</strong> is trusted
          by millions of users worldwide.
        </p>
        <p>
          We prioritize your privacy, security, and convenience, ensuring that your files are
          handled with care and precision.
        </p>
        <p>Join us today and experience the easiest way to convert files online.</p>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
        {PILLARS.map(({ icon: Icon, title, text }) => (
          <div key={title} className="studio-card rounded-xl p-5 space-y-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface-subtle text-accent">
              <Icon className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <h2 className="font-display text-base font-semibold text-ink">{title}</h2>
            <p className="text-sm leading-relaxed text-ink-muted">{text}</p>
          </div>
        ))}
      </div>

      <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-8">
        <p className="font-display text-lg font-medium text-ink">
          Convertio.info <span className="text-ink-muted">— where simplicity meets efficiency.</span>
        </p>
        <Link
          to="/"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
        >
          Open Converter
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
