import { useState, useEffect } from "react";

/**
 * Layout mode picked by viewport width.
 *
 * - `compact` (<1024px): mobile/tablet. Carousel, bottom-sheet dialogs,
 *   single-column flow.
 * - `table` (≥1024px): desktop. Around-the-table layout with the gold
 *   platter, opponent rail, deck/discard center.
 *
 * Components should NOT sniff `window.innerWidth` directly — go through
 * this hook so the breakpoint is defined in one place.
 */
export type LayoutMode = "compact" | "table";

const TABLE_MIN_WIDTH = 1024;

function pickMode(): LayoutMode {
  if (typeof window === "undefined") return "table"; // SSR safe default
  return window.innerWidth >= TABLE_MIN_WIDTH ? "table" : "compact";
}

export function useLayout(): LayoutMode {
  const [mode, setMode] = useState<LayoutMode>(pickMode);

  useEffect(() => {
    let raf = 0;
    const onResize = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setMode(pickMode()));
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      cancelAnimationFrame(raf);
    };
  }, []);

  return mode;
}

function pickTableScale(): number {
  if (typeof window === "undefined") return 1;
  const { innerWidth: w, innerHeight: h } = window;
  if (w < 1800 || h < 920) return 1;
  const widthFactor = Math.min(1.5, 1 + (w - 1600) / 2800);
  const heightFactor = Math.min(1.5, Math.max(1, h / 920));
  return Math.round(Math.min(widthFactor, heightFactor) * 20) / 20;
}

/**
 * Responsive desktop scale factor for large / ultrawide monitors.
 * Returns `1` on standard laptops (<1800px wide or <920px tall),
 * scaling smoothly up to `1.5` on 2560×1440 / 3440×1440 ultrawides.
 */
export function useTableScale(): number {
  const [scale, setScale] = useState<number>(pickTableScale);

  useEffect(() => {
    let raf = 0;
    const onResize = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setScale(pickTableScale()));
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      cancelAnimationFrame(raf);
    };
  }, []);

  return scale;
}
