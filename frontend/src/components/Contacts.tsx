import { useState } from "react";
import { Check, Copy, Mail, MessageSquare } from "lucide-react";

const SUPPORT_EMAIL = "info@jahasoft.pk";

export default function Contacts() {
  const [copied, setCopied] = useState(false);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(SUPPORT_EMAIL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <article className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8 lg:py-20">
      <div className="mb-10 max-w-2xl">
        <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-accent-ink mb-3">
          Support & Feedback
        </p>
        <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-[-0.03em] text-ink">
          We'd love to hear from you.
        </h1>
        <p className="mt-4 text-base sm:text-lg leading-relaxed text-ink-muted">
          At <strong className="font-semibold text-ink">Convertio.info / JahaSoft (Pvt) Ltd</strong>,
          your voice matters. Whether you have feedback, questions, or concerns, our team is here to assist.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
        <section className="studio-card rounded-2xl p-6 sm:p-8 md:col-span-7 flex flex-col justify-between gap-6">
          <div>
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-surface-subtle text-accent">
              <Mail className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="font-display text-xl font-semibold text-ink mb-2">How to reach us</h2>
            <p className="text-sm sm:text-[15px] leading-relaxed text-ink-muted">
              If you need help, have a suggestion, or want to share your thoughts, send an email directly to our dedicated support team.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-line bg-surface-subtle p-3">
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="flex-1 min-w-[180px] inline-flex min-h-[44px] items-center px-2 font-mono text-sm font-medium text-ink hover:text-accent-ink transition-colors"
            >
              {SUPPORT_EMAIL}
            </a>
            <button
              type="button"
              onClick={handleCopyEmail}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:border-line-strong cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-ok" aria-hidden="true" />
                  <span className="text-ok">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy email
                </>
              )}
            </button>
          </div>
        </section>

        <section className="studio-card rounded-2xl p-6 sm:p-8 md:col-span-5 space-y-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-surface-subtle text-accent">
            <MessageSquare className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="font-display text-xl font-semibold text-ink">Why your feedback matters</h2>
          <ul className="space-y-3 text-sm leading-relaxed text-ink-secondary">
            <li className="flex items-start gap-2.5">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
              Improve our services to better meet your needs
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
              Address any concerns promptly and effectively
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
              Innovate and grow with your ideas and suggestions
            </li>
          </ul>
        </section>
      </div>

      <div className="mt-6 studio-card rounded-2xl p-6 sm:p-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-lg font-semibold text-ink">Thank you for trusting us</h2>
          <p className="mt-1 text-sm text-ink-muted max-w-xl">
            We are grateful for your support in <strong className="text-ink">Convertio.info / JahaSoft (Pvt) Ltd</strong> and look forward to serving you.
          </p>
        </div>
        <p className="font-mono text-xs text-ink-muted shrink-0">
          — The Convertio.info Team
        </p>
      </div>
    </article>
  );
}
