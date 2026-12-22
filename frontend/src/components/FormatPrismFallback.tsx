export default function FormatPrismFallback({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 320 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="fp-top" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="var(--accent-primary)" stopOpacity="0.95" />
          <stop offset="100%" stopColor="var(--accent-hover)" stopOpacity="0.88" />
        </linearGradient>
      </defs>
      {/* Shadow base */}
      <ellipse cx="160" cy="186" rx="102" ry="18" fill="var(--text-primary)" fillOpacity="0.06" />

      {/* Bottom raw sheet */}
      <g transform="translate(0, 12)">
        <polygon
          points="160,104 252,136 160,168 68,136"
          fill="var(--bg-surface-subtle)"
          stroke="var(--border-strong)"
          strokeWidth="1.2"
        />
        <polygon
          points="68,136 160,168 160,175 68,143"
          fill="var(--border-default)"
        />
        <polygon
          points="252,136 160,168 160,175 252,143"
          fill="var(--border-strong)"
        />
      </g>

      {/* Middle precision aperture plate */}
      <g transform="translate(0, -14)">
        <polygon
          points="160,96 244,125 160,154 76,125"
          fill="var(--bg-surface)"
          stroke="var(--text-primary)"
          strokeOpacity="0.32"
          strokeWidth="1.2"
        />
        <polygon
          points="76,125 160,154 160,160 76,131"
          fill="var(--border-default)"
        />
        <polygon
          points="244,125 160,154 160,160 244,131"
          fill="var(--border-strong)"
        />
        <polygon
          points="160,109 208,125 160,141 112,125"
          fill="var(--bg-canvas)"
          stroke="var(--accent-primary)"
          strokeOpacity="0.45"
          strokeDasharray="3 3"
          strokeWidth="1"
        />
      </g>

      {/* Top transformed vermilion slab */}
      <g transform="translate(0, -40)">
        <polygon
          points="160,88 232,113 160,138 88,113"
          fill="url(#fp-top)"
        />
        <polygon
          points="88,113 160,138 160,145 88,120"
          fill="#9E2418"
        />
        <polygon
          points="232,113 160,138 160,145 232,120"
          fill="#7D1C12"
        />
        <path
          d="M144 113L157 108M157 108L152 104M176 113L163 118M163 118L168 122"
          stroke="#FFFFFF"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity="0.92"
        />
      </g>

      {/* Registration tick lines */}
      <line x1="60" y1="68" x2="60" y2="148" stroke="var(--text-primary)" strokeOpacity="0.14" strokeDasharray="2 4" />
      <line x1="260" y1="68" x2="260" y2="148" stroke="var(--text-primary)" strokeOpacity="0.14" strokeDasharray="2 4" />
    </svg>
  );
}
