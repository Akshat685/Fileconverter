import type { BlogTopic } from "../data/blogs";

interface TopicArtworkProps {
  topic: BlogTopic;
  className?: string;
  hidePair?: boolean;
}

const META_LABEL: Record<BlogTopic, { code: string; pair: string }> = {
  audio: { code: "AUD", pair: "MP3 → FLAC" },
  video: { code: "VID", pair: "MP4 → AVI" },
  compressor: { code: "MIN", pair: "100% → 60%" },
  document: { code: "DOC", pair: "PDF → DOCX" },
  ebook: { code: "EBK", pair: "EPUB · MOBI" },
  archive: { code: "ARC", pair: "7Z ⇄ ZIP" },
  webservice: { code: "API", pair: "CLOUD IO" },
  image: { code: "IMG", pair: "PNG → WEBP" },
  device: { code: "DEV", pair: "MULTI-RES" },
};

export default function TopicArtwork({ topic, className, hidePair = false }: TopicArtworkProps) {
  const { code, pair } = META_LABEL[topic];

  return (
    <div
      className={`relative aspect-[16/10] w-full overflow-hidden bg-surface-subtle studio-grid border-b border-line flex items-center justify-center ${className ?? ""}`}
      aria-hidden="true"
    >
      <div className="absolute top-3 left-3 flex items-center gap-2">
        <span className="font-mono text-[11px] font-medium tracking-wider uppercase px-2 py-0.5 rounded bg-surface border border-line text-ink-secondary">
          {code}
        </span>
        {hidePair && (
          <span className="font-mono text-[10px] tracking-wide text-ink-muted">{pair}</span>
        )}
      </div>
      {!hidePair && (
        <div className="absolute top-3 right-3">
          <span className="font-mono text-[10px] tracking-wide text-ink-muted">{pair}</span>
        </div>
      )}

      {topic === "audio" && (
        <svg viewBox="0 0 220 96" className="max-h-[68%] max-w-[74%] h-auto w-auto mt-3" fill="none">
          {[14, 28, 44, 22, 58, 72, 48, 30, 62, 78, 52, 34, 66, 40, 20, 32, 16].map((h, i) => (
            <rect
              key={i}
              x={14 + i * 11.5}
              y={48 - h / 2}
              width="5.5"
              height={h}
              rx="2.75"
              fill={i >= 5 && i <= 10 ? "var(--accent-primary)" : "var(--text-primary)"}
              fillOpacity={i >= 5 && i <= 10 ? 0.9 : 0.22}
            />
          ))}
        </svg>
      )}

      {topic === "video" && (
        <svg viewBox="0 0 220 100" className="w-[76%] h-auto mt-3" fill="none">
          <rect x="20" y="18" width="180" height="64" rx="10" stroke="var(--text-primary)" strokeOpacity="0.22" strokeWidth="1.5" fill="var(--bg-surface)" />
          <line x1="20" y1="30" x2="200" y2="30" stroke="var(--border-default)" strokeWidth="1.2" />
          <line x1="20" y1="70" x2="200" y2="70" stroke="var(--border-default)" strokeWidth="1.2" />
          {[36, 56, 76, 96, 116, 136, 156, 176].map((x) => (
            <g key={x}>
              <rect x={x} y="22" width="10" height="4" rx="1.5" fill="var(--text-primary)" fillOpacity="0.2" />
              <rect x={x} y="74" width="10" height="4" rx="1.5" fill="var(--text-primary)" fillOpacity="0.2" />
            </g>
          ))}
          <path d="M102 41L123 50L102 59V41Z" fill="var(--accent-primary)" />
        </svg>
      )}

      {topic === "compressor" && (
        <svg viewBox="0 0 220 100" className="w-[72%] h-auto mt-3" fill="none">
          <rect x="26" y="16" width="68" height="68" rx="8" fill="var(--bg-surface)" stroke="var(--text-primary)" strokeOpacity="0.22" strokeWidth="1.5" />
          <rect x="38" y="28" width="44" height="44" rx="4" fill="var(--text-primary)" fillOpacity="0.08" />
          <path d="M102 50H126M126 50L119 43M126 50L119 57" stroke="var(--accent-primary)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="138" y="30" width="48" height="40" rx="7" fill="var(--accent-soft)" stroke="var(--accent-primary)" strokeWidth="1.6" />
          <rect x="148" y="42" width="28" height="16" rx="3" fill="var(--accent-primary)" fillOpacity="0.22" />
        </svg>
      )}

      {topic === "document" && (
        <svg viewBox="0 0 220 100" className="w-[72%] h-auto mt-3" fill="none">
          <rect x="44" y="14" width="58" height="72" rx="6" fill="var(--bg-surface)" stroke="var(--text-primary)" strokeOpacity="0.22" strokeWidth="1.5" />
          <rect x="54" y="26" width="28" height="5" rx="2.5" fill="var(--accent-primary)" />
          {[38, 48, 58, 68].map((y, idx) => (
            <rect key={y} x="54" y={y} width={idx === 3 ? 22 : 38} height="3.5" rx="1.75" fill="var(--text-primary)" fillOpacity="0.22" />
          ))}
          <rect x="118" y="14" width="58" height="72" rx="6" fill="var(--bg-surface)" stroke="var(--accent-primary)" strokeOpacity="0.65" strokeWidth="1.5" />
          <rect x="128" y="26" width="38" height="5" rx="2.5" fill="var(--text-primary)" fillOpacity="0.72" />
          {[38, 48, 58, 68].map((y, idx) => (
            <rect key={y} x="128" y={y} width={idx === 2 ? 30 : 38} height="3.5" rx="1.75" fill="var(--text-primary)" fillOpacity="0.18" />
          ))}
          <path d="M106 50H114" stroke="var(--accent-primary)" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )}

      {topic === "ebook" && (
        <svg viewBox="0 0 220 100" className="w-[70%] h-auto mt-3" fill="none">
          <path d="M110 22C94 18 68 18 52 24V78C68 72 94 72 110 78V22Z" fill="var(--bg-surface)" stroke="var(--text-primary)" strokeOpacity="0.24" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M110 22C126 18 152 18 168 24V78C152 72 126 72 110 78V22Z" fill="var(--bg-surface)" stroke="var(--accent-primary)" strokeOpacity="0.7" strokeWidth="1.5" strokeLinejoin="round" />
          {[36, 46, 56].map((y) => (
            <g key={y}>
              <line x1="64" y1={y} x2="98" y2={y - 1} stroke="var(--text-primary)" strokeOpacity="0.2" strokeWidth="2.5" strokeLinecap="round" />
              <line x1="122" y1={y - 1} x2="156" y2={y} stroke="var(--text-primary)" strokeOpacity="0.2" strokeWidth="2.5" strokeLinecap="round" />
            </g>
          ))}
          <circle cx="152" cy="24" r="3" fill="var(--accent-primary)" />
        </svg>
      )}

      {topic === "archive" && (
        <svg viewBox="0 0 220 100" className="w-[70%] h-auto mt-3" fill="none">
          <rect x="48" y="20" width="124" height="60" rx="8" fill="var(--bg-surface)" stroke="var(--text-primary)" strokeOpacity="0.24" strokeWidth="1.5" />
          <line x1="110" y1="20" x2="110" y2="80" stroke="var(--accent-primary)" strokeWidth="2" strokeDasharray="4 4" />
          {[30, 42, 54, 66].map((y, idx) => (
            <rect key={y} x={idx % 2 === 0 ? 100 : 112} y={y} width="8" height="5" rx="1.5" fill="var(--accent-primary)" />
          ))}
          <rect x="64" y="36" width="26" height="4" rx="2" fill="var(--text-primary)" fillOpacity="0.2" />
          <rect x="64" y="46" width="18" height="4" rx="2" fill="var(--text-primary)" fillOpacity="0.16" />
          <rect x="130" y="36" width="26" height="4" rx="2" fill="var(--text-primary)" fillOpacity="0.2" />
          <rect x="130" y="46" width="20" height="4" rx="2" fill="var(--text-primary)" fillOpacity="0.16" />
        </svg>
      )}

      {topic === "webservice" && (
        <svg viewBox="0 0 220 100" className="w-[72%] h-auto mt-3" fill="none">
          <circle cx="52" cy="50" r="14" fill="var(--bg-surface)" stroke="var(--text-primary)" strokeOpacity="0.25" strokeWidth="1.5" />
          <circle cx="110" cy="50" r="18" fill="var(--accent-soft)" stroke="var(--accent-primary)" strokeWidth="1.8" />
          <circle cx="168" cy="50" r="14" fill="var(--bg-surface)" stroke="var(--text-primary)" strokeOpacity="0.25" strokeWidth="1.5" />
          <line x1="66" y1="50" x2="92" y2="50" stroke="var(--accent-primary)" strokeWidth="1.8" strokeDasharray="3 3" />
          <line x1="128" y1="50" x2="154" y2="50" stroke="var(--accent-primary)" strokeWidth="1.8" strokeDasharray="3 3" />
          <circle cx="110" cy="50" r="5" fill="var(--accent-primary)" />
          <circle cx="52" cy="50" r="3" fill="var(--text-primary)" fillOpacity="0.35" />
          <circle cx="168" cy="50" r="3" fill="var(--text-primary)" fillOpacity="0.35" />
        </svg>
      )}

      {topic === "image" && (
        <svg viewBox="0 0 220 100" className="w-[72%] h-auto mt-3" fill="none">
          <rect x="38" y="18" width="144" height="64" rx="8" fill="var(--bg-surface)" stroke="var(--text-primary)" strokeOpacity="0.22" strokeWidth="1.5" />
          <path d="M52 70L88 38L114 60L138 42L168 70H52Z" fill="var(--text-primary)" fillOpacity="0.1" stroke="var(--text-primary)" strokeOpacity="0.3" strokeWidth="1.4" strokeLinejoin="round" />
          <circle cx="148" cy="34" r="7" fill="var(--accent-primary)" />
          <line x1="110" y1="18" x2="110" y2="82" stroke="var(--accent-primary)" strokeOpacity="0.6" strokeWidth="1.2" strokeDasharray="3 3" />
        </svg>
      )}

      {topic === "device" && (
        <svg viewBox="0 0 220 100" className="w-[72%] h-auto mt-3" fill="none">
          <rect x="36" y="20" width="96" height="58" rx="6" fill="var(--bg-surface)" stroke="var(--text-primary)" strokeOpacity="0.25" strokeWidth="1.5" />
          <line x1="26" y1="80" x2="142" y2="80" stroke="var(--text-primary)" strokeOpacity="0.35" strokeWidth="2.5" strokeLinecap="round" />
          <rect x="148" y="26" width="36" height="56" rx="7" fill="var(--bg-surface)" stroke="var(--accent-primary)" strokeWidth="1.6" />
          <rect x="155" y="34" width="22" height="34" rx="2.5" fill="var(--accent-soft)" />
          <circle cx="166" cy="75" r="2" fill="var(--accent-primary)" />
        </svg>
      )}
    </div>
  );
}
