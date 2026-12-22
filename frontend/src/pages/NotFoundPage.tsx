import { Link } from "react-router-dom";
import { ArrowLeft, Compass } from "lucide-react";
import Layout from "../components/Layout";

export default function NotFoundPage() {
  return (
    <Layout pageTitle="Page Not Found">
      <section className="mx-auto flex max-w-2xl flex-col items-center px-4 py-24 text-center sm:px-6">
        <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-line bg-surface text-accent shadow-sm">
          <Compass className="h-7 w-7" aria-hidden="true" />
        </div>
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-accent-ink mb-2">
          Error 404
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink">
          This route does not exist.
        </h1>
        <p className="mt-3 text-base text-ink-muted max-w-md">
          The page or converter path you requested could not be found. Return to the main workbench or browse supported formats.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Converter
          </Link>
          <Link
            to="/#formats"
            className="inline-flex min-h-[44px] items-center rounded-lg border border-line bg-surface px-5 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-surface-subtle"
          >
            Browse Formats
          </Link>
        </div>
      </section>
    </Layout>
  );
}
