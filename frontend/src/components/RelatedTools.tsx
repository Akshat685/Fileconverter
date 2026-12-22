import { Link, useParams } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { RELATED_TOOL_LIST, formatSlugToTitle } from "../data/formats";

export default function RelatedTools() {
  const { slug } = useParams<{ slug: string }>();

  const formatted = slug ? formatSlugToTitle(slug) : "";
  const sourceFormat = formatted.includes(" to ") ? formatted.split(" to ")[0] : formatted;

  const exactMatches = sourceFormat
    ? RELATED_TOOL_LIST.filter((tool) =>
        tool.toLowerCase().startsWith(`${sourceFormat.toLowerCase()} to`)
      )
    : [];

  const categoryFallback =
    slug === "audio"
      ? RELATED_TOOL_LIST.filter((t) => /^(MP3|WAV|AAC|FLAC) /i.test(t)).slice(0, 12)
      : slug === "video"
      ? RELATED_TOOL_LIST.filter((t) => /^(MP4|AVI|MOV|WEBM) /i.test(t)).slice(0, 12)
      : slug === "image" || slug === "compressor"
      ? RELATED_TOOL_LIST.filter((t) => /^(PNG|JPG|WEBP|SVG) /i.test(t)).slice(0, 12)
      : slug === "document"
      ? RELATED_TOOL_LIST.filter((t) => /^PDF /i.test(t)).slice(0, 12)
      : slug === "archive"
      ? RELATED_TOOL_LIST.filter((t) => /^(ZIP|7Z) /i.test(t))
      : slug === "ebook"
      ? RELATED_TOOL_LIST.filter((t) => /^(EPUB|MOBI|AZW3) /i.test(t))
      : RELATED_TOOL_LIST.slice(0, 12);

  const related = exactMatches.length > 0 ? exactMatches : categoryFallback;

  if (related.length === 0) return null;

  return (
    <section
      aria-labelledby="related-tools-heading"
      className="mx-auto max-w-6xl px-4 pb-16 pt-4 sm:px-6 lg:px-8"
    >
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-accent-ink mb-2">
            More Shortcuts
          </p>
          <h2
            id="related-tools-heading"
            className="font-display text-2xl font-semibold tracking-tight text-ink"
          >
            Related converters
          </h2>
        </div>
        <Link
          to="/#formats"
          className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-accent-ink transition-colors"
        >
          Browse all categories
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {related.map((tool) => {
          const toolSlug = tool
            .replace(" Converter", "")
            .toLowerCase()
            .replace(/\s+/g, "-");
          const label = tool.replace(" Converter", "");

          return (
            <Link
              key={tool}
              to={`/converter/${toolSlug}`}
              className="group flex min-h-[48px] items-center justify-between rounded-xl border border-line bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:border-accent/45 hover:bg-accent-soft hover:text-accent-ink"
            >
              <span className="font-mono text-xs">{label}</span>
              <ArrowRight
                className="h-3.5 w-3.5 shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                aria-hidden="true"
              />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
