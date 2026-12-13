"use client";
// Fixed background layer with a 3D Bitcoin coin that spins as you scroll.
// three.js is loaded on its own, after the page is ready, so it never slows down the first paint.
// Skipped when WebGL is missing; shown still (no spinning) for people who prefer reduced motion.
import { useEffect, useRef } from "react";

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export default function ScrollCoin() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el || !hasWebGL()) return;
    let cleanup: (() => void) | undefined;
    let cancelled = false;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const start = () => {
      import("@/lib/coin-scene")
        .then(({ mountCoin }) => {
          if (cancelled) return;
          cleanup = mountCoin(el, { still });
          el.classList.add("is-ready");
        })
        .catch(() => {
          /* background only: fail silently */
        });
    };

    const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    const handle = idle ? idle(start, { timeout: 1500 }) : window.setTimeout(start, 300);

    return () => {
      cancelled = true;
      if (!idle) window.clearTimeout(handle);
      cleanup?.();
    };
  }, []);

  return <div ref={host} className="scroll-coin" aria-hidden />;
}
