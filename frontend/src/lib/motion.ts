export const MOTION_EASE = [0.22, 1, 0.36, 1] as const;

export const MOTION_DURATION = {
  instant: 0.12,
  fast: 0.18,
  standard: 0.26,
  panel: 0.32,
  reveal: 0.52,
  hero: 0.72,
} as const;

export const MOTION_STAGGER = 0.055;

export const VIEWPORT_ONCE = { once: true, amount: 0.2 } as const;

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
