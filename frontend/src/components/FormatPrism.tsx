import { Component, Suspense, lazy, useEffect, useState, type ReactNode } from "react";
import FormatPrismFallback from "./FormatPrismFallback";
import { prefersReducedMotion } from "../lib/motion";

const FormatPrismCanvas = lazy(() => import("./FormatPrismCanvas"));

class CanvasErrorBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

function canUseWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") || canvas.getContext("webgl"))
    );
  } catch {
    return false;
  }
}

export default function FormatPrism() {
  const [enable3D, setEnable3D] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const isDesktop = window.matchMedia("(min-width: 1024px)").matches;
    if (!isDesktop || prefersReducedMotion() || !canUseWebGL()) {
      return;
    }

    const schedule =
      "requestIdleCallback" in window
        ? (cb: () => void) => window.requestIdleCallback(cb, { timeout: 1200 })
        : (cb: () => void) => window.setTimeout(cb, 250);

    const cancel =
      "cancelIdleCallback" in window
        ? (id: number) => window.cancelIdleCallback(id)
        : (id: number) => window.clearTimeout(id);

    const handle = schedule(() => setEnable3D(true));
    return () => cancel(handle as number);
  }, []);

  const fallback = <FormatPrismFallback className="h-[220px] w-[320px]" />;

  if (!enable3D) {
    return (
      <div className="relative flex h-[220px] w-[320px] items-center justify-center">
        {fallback}
      </div>
    );
  }

  return (
    <div className="relative flex h-[220px] w-[320px] items-center justify-center">
      <CanvasErrorBoundary fallback={fallback}>
        <Suspense fallback={fallback}>
          <FormatPrismCanvas onContextLost={() => setEnable3D(false)} />
        </Suspense>
      </CanvasErrorBoundary>
    </div>
  );
}
