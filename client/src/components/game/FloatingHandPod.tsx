import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowDownToLine, ChevronDown, ChevronUp, GripHorizontal } from "lucide-react";
import { useTableScale } from "../../hooks/useLayout";

type Point = { x: number; y: number };
const positionKey = "deal-floating-hand-pos";

function savedPosition(): Point | null {
  try {
    const point = JSON.parse(localStorage.getItem(positionKey) ?? "null");
    if (Number.isFinite(point?.x) && Number.isFinite(point?.y)) return point;
  } catch { /* Ignore invalid or unavailable storage. */ }
  return null;
}

function place(pod: HTMLDivElement, point: Point, save = false) {
  const x = Math.max(8, Math.min(point.x, window.innerWidth - pod.offsetWidth - 8));
  const y = Math.max(60, Math.min(point.y, window.innerHeight - pod.offsetHeight - 8));
  pod.style.left = x + "px";
  pod.style.top = y + "px";
  if (save) {
    try {
      localStorage.setItem(positionKey, JSON.stringify({ x, y }));
    } catch { /* Dragging still works without storage. */ }
  }
}

interface FloatingHandPodProps {
  count: number;
  isMyTurn: boolean;
  onDock: () => void;
  children: ReactNode;
}

export function FloatingHandPod({ count, isMyTurn, onDock, children }: FloatingHandPodProps) {
  const scale = useTableScale();
  const [collapsed, setCollapsed] = useState(false);
  const podRef = useRef<HTMLDivElement>(null);
  const drag = useRef<(Point & { id: number }) | null>(null);

  useLayoutEffect(() => {
    const pod = podRef.current!;
    const trayHeight = document.querySelector("[data-platter]")?.getBoundingClientRect().height ?? 0;
    place(pod, savedPosition() ?? {
      x: window.innerWidth - pod.offsetWidth - 20,
      y: window.innerHeight - trayHeight - pod.offsetHeight - 14,
    });

    function clamp() {
      const { x, y } = pod.getBoundingClientRect();
      place(pod, { x, y }, true);
    }
    const observer = new ResizeObserver(clamp);
    observer.observe(pod);
    window.addEventListener("resize", clamp);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", clamp);
    };
  }, []);

  const buttonClass = "rounded-full p-1.5 text-white/75 hover:bg-white/10 hover:text-white";
  return createPortal(
    <div
      ref={podRef}
      className={`deal-surface-popover fixed z-40 overflow-visible border border-white/15 shadow-2xl ${collapsed ? "rounded-full" : "rounded-2xl"}`}
      style={{ width: collapsed ? "max-content" : Math.round(380 * scale) }}
    >
      <div
        className="flex cursor-grab touch-none select-none items-center gap-1 py-1 pr-1.5 pl-3 text-sm font-semibold text-white active:cursor-grabbing"
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0 || (event.target as Element).closest("button")) return;
          const { x, y } = podRef.current!.getBoundingClientRect();
          drag.current = { id: event.pointerId, x: event.clientX - x, y: event.clientY - y };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          const offset = drag.current;
          if (offset?.id !== event.pointerId) return;
          place(podRef.current!, { x: event.clientX - offset.x, y: event.clientY - offset.y });
        }}
        onPointerUp={(event) => {
          if (drag.current?.id === event.pointerId) event.currentTarget.releasePointerCapture(event.pointerId);
        }}
        onLostPointerCapture={(event) => {
          if (drag.current?.id !== event.pointerId) return;
          drag.current = null;
          const pod = podRef.current!;
          place(pod, pod.getBoundingClientRect(), true);
        }}
      >
        <GripHorizontal size={16} className="text-white/50" />
        <span className="mr-auto px-1">Hand ({count})</span>
        {isMyTurn && <span className="mx-2 size-1.5 rounded-full bg-amber-300 ring-4 ring-amber-300/15" />}
        <button
          type="button"
          className={buttonClass}
          aria-label={collapsed ? "Expand hand" : "Collapse hand"}
          onClick={() => setCollapsed(!collapsed)}
        >
          {collapsed ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
        <button type="button" className={buttonClass} title="Dock hand to bottom tray" aria-label="Dock hand" onClick={onDock}>
          <ArrowDownToLine size={16} />
        </button>
      </div>
      {!collapsed && children}
    </div>,
    document.body,
  );
}
