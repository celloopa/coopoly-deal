import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";

const SHOW_THRESHOLD = 0.15;
const TRIGGER_THRESHOLD = 0.5;
const TOP_GRAB_ZONE = 120;

export function PullToRefresh() {
  const [pull, setPull] = useState<{ ratio: number; reloading: boolean } | null>(null);
  const gesture = useRef<{ startX: number; startY: number; active: boolean } | null>(null);

  useEffect(() => {
    function onTouchStart(event: TouchEvent) {
      if (event.touches.length !== 1) {
        gesture.current = null;
        return;
      }
      const touch = event.touches[0];
      if (touch.clientY > TOP_GRAB_ZONE) return;
      if ((window.scrollY || document.documentElement.scrollTop) > 2) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-hand-slot], [data-floating-hand-pod], input, textarea")) return;
      gesture.current = { startX: touch.clientX, startY: touch.clientY, active: false };
    }

    function onTouchMove(event: TouchEvent) {
      const g = gesture.current;
      if (!g || event.touches.length !== 1) return;
      const touch = event.touches[0];
      const dy = touch.clientY - g.startY;
      const dx = Math.abs(touch.clientX - g.startX);
      if (!g.active) {
        if (dy < 16) return;
        if (dx > dy * 0.7) {
          gesture.current = null;
          return;
        }
        g.active = true;
      }
      const ratio = Math.max(0, dy / Math.max(1, window.innerHeight));
      if (ratio >= SHOW_THRESHOLD) {
        setPull({ ratio, reloading: false });
      } else {
        setPull(null);
      }
    }

    function onTouchEnd(event: TouchEvent) {
      const g = gesture.current;
      gesture.current = null;
      if (!g?.active) {
        setPull(null);
        return;
      }
      const touch = event.changedTouches[0];
      const dy = touch ? touch.clientY - g.startY : 0;
      const ratio = dy / Math.max(1, window.innerHeight);
      if (ratio >= TRIGGER_THRESHOLD) {
        setPull({ ratio: TRIGGER_THRESHOLD, reloading: true });
        window.location.reload();
      } else {
        setPull(null);
      }
    }

    function onTouchCancel() {
      gesture.current = null;
      setPull(null);
    }

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchCancel, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchCancel);
    };
  }, []);

  if (!pull) return null;

  const progress = Math.min(1, (pull.ratio - SHOW_THRESHOLD) / (TRIGGER_THRESHOLD - SHOW_THRESHOLD));
  const ready = pull.reloading || pull.ratio >= TRIGGER_THRESHOLD;
  const topOffset = Math.min(120, Math.round(16 + progress * 72));

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed left-1/2 z-[120] -translate-x-1/2"
      style={{ top: `calc(env(safe-area-inset-top, 0px) + ${topOffset}px)` }}
    >
      <div
        className={`flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-bold shadow-xl backdrop-blur-md transition-colors ${
          ready
            ? "border-amber-200/80 bg-amber-300 text-[#1a1208]"
            : "border-amber-300/35 bg-[#121c16]/95 text-[#fff4d6]"
        }`}
      >
        <RefreshCw
          className={`size-3.5 ${pull.reloading ? "animate-spin" : ""}`}
          style={pull.reloading ? undefined : { transform: `rotate(${Math.round(progress * 360)}deg)` }}
          aria-hidden
        />
        <span>
          {pull.reloading
            ? "Refreshing…"
            : ready
              ? "Release to refresh"
              : `Pull to refresh · ${Math.round(progress * 100)}%`}
        </span>
      </div>
    </div>
  );
}
