import Layout from "../components/Layout";

const SECTIONS = [
  {
    id: "information",
    number: "01",
    title: "Information We Collect",
    body: "We only collect data necessary for file conversions, and we do not store your files after the conversion is complete.",
  },
  {
    id: "google-data",
    number: "02",
    title: "Google User Data",
    body: "If you connect Google Drive, we only request access to the files you choose. We do not access, store, or share your Google account info. All access tokens are short-lived and used only for file retrieval.",
  },
  {
    id: "cookies",
    number: "03",
    title: "Cookies",
    body: "We may use cookies for functionality and analytics. You can manage cookie preferences in your browser settings.",
  },
  {
    id: "contact",
    number: "04",
    title: "Contact",
    body: null,
  },
] as const;

export default function PrivacyPolicy() {
  return (
    <Layout pageTitle="Privacy Policy">
      <article className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8 lg:py-20">
        <div className="mb-10 max-w-2xl">
          <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-accent-ink mb-3">
            Legal & Data Handling
          </p>
          <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-[-0.03em] text-ink">
            Privacy Policy
          </h1>
          <p className="mt-4 text-base sm:text-lg leading-relaxed text-ink-muted">
            At <strong className="font-semibold text-ink">Convertio.info</strong>, your privacy is
            important to us. This policy explains what data we collect and how we use it.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <aside className="lg:col-span-4">
            <nav
              aria-label="Privacy policy sections"
              className="studio-card rounded-xl p-4 lg:sticky lg:top-24"
            >
              <p className="px-2 pb-2 font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                Contents
              </p>
              <ul className="space-y-1">
                {SECTIONS.map((sec) => (
                  <li key={sec.id}>
                    <a
                      href={`#${sec.id}`}
                      className="flex min-h-[40px] items-center gap-2.5 rounded-lg px-2 text-sm text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink"
                    >
                      <span className="font-mono text-[11px] text-accent-ink">{sec.number}</span>
                      <span>{sec.title}</span>
                    </a>
                  </li>
                ))}
              </ul>
              <p className="mt-4 border-t border-line px-2 pt-3 font-mono text-[11px] text-ink-muted">
                Last updated: December 22, 2026
              </p>
            </nav>
          </aside>

          <div className="space-y-4 lg:col-span-8">
            {SECTIONS.map((sec) => (
              <section
                key={sec.id}
                id={sec.id}
                className="studio-card scroll-mt-24 rounded-2xl p-6 sm:p-7"
              >
                <div className="mb-2 flex items-baseline gap-3">
                  <span className="font-mono text-xs font-semibold text-accent-ink">
                    {sec.number}
                  </span>
                  <h2 className="font-display text-xl font-semibold text-ink">{sec.title}</h2>
                </div>
                {sec.body ? (
                  <p className="text-[15px] leading-relaxed text-ink-secondary">{sec.body}</p>
                ) : (
                  <p className="text-[15px] leading-relaxed text-ink-secondary">
                    For questions regarding privacy, email us at{" "}
                    <a
                      href="mailto:convertio.info.help@gmail.com"
                      className="font-mono text-sm font-medium text-accent-ink underline underline-offset-4 hover:text-accent"
                    >
                      convertio.info.help@gmail.com
                    </a>
                    .
                  </p>
                )}
              </section>
            ))}
          </div>
        </div>
      </article>
    </Layout>
  );
}
