import { cn } from "../lib/cn";

interface BrandLogoProps {
  className?: string;
  compact?: boolean;
}

export default function BrandLogo({ className, compact = false }: BrandLogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        width="28"
        height="28"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="32" height="32" rx="8" fill="var(--accent-primary)" />
        <path
          d="M8.5 12.25H19.5L16.5 9.25"
          stroke="#FFFFFF"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M23.5 19.75H12.5L15.5 22.75"
          stroke="#FFFFFF"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {!compact && (
        <span className="font-display text-[17px] font-semibold tracking-[-0.03em] text-ink leading-none">
          Convertio
          <span className="text-accent">.info</span>
        </span>
      )}
    </span>
  );
}
