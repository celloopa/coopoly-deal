import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ChevronUp, GripHorizontal } from "lucide-react";
import { useTableScale } from "../../hooks/useLayout";

type Point = { x: number; y: number };
const positionKey = "deal-floating-hand-pos";
const scaleKey = "deal-floating-hand-scale";
const MIN_USER_SCALE = 0.8;
const MAX_USER_SCALE = 1.35;

export const HAND_DRAG_EVENT = "deal:floating-hand-drag";
export interface HandDragDetail {
  dragging: boolean;
  overDock: boolean;
}

function isOverDockZone(clientY: number): boolean {
  const platter = document.querySelector("[data-platter]");
  if (!platter) return false;
  return clientY >= platter.getBoundingClientRect().top - 12;
}

function emitDrag(detail: HandDragDetail) {
  window.dispatchEvent(new CustomEvent<HandDragDetail>(HAND_DRAG_EVENT, { detail }));
}

function savedScale(): number {
  try {
    const val = Number(localStorage.getItem(scaleKey));
    if (Number.isFinite(val)) {
      return Math.max(MIN_USER_SCALE, Math.min(MAX_USER_SCALE, val));
    }
  } catch { /* Ignore invalid or unavailable storage. */ }
  return 1;
}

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
  const [userScale, setUserScale] = useState<number>(savedScale);
  const [collapsed, setCollapsed] = useState(false);
  const podRef = useRef<HTMLDivElement>(null);
  const drag = useRef<(Point & { id: number; overDock: boolean }) | null>(null);
  const resize = useRef<{ id: number; startX: number; startScale: number; baseWidth: number } | null>(null);
  const totalScale = scale * userScale;

  function persistScale(next: number) {
    try {
      localStorage.setItem(scaleKey, String(Math.round(next * 100) / 100));
    } catch { /* Resizing still works without storage. */ }
  }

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
      data-floating-hand-pod
      className={`deal-surface-popover fixed z-40 overflow-visible border border-white/15 shadow-2xl ${collapsed ? "rounded-full" : "rounded-2xl"}`}
      style={{ width: collapsed ? "max-content" : Math.round(380 * totalScale) }}
    >
      <div
        className="flex cursor-grab touch-none select-none items-center gap-1 py-1 pr-1.5 pl-3 text-sm font-semibold text-white active:cursor-grabbing"
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0 || (event.target as Element).closest("button")) return;
          const { x, y } = podRef.current!.getBoundingClientRect();
          drag.current = { id: event.pointerId, x: event.clientX - x, y: event.clientY - y, overDock: false };
          event.currentTarget.setPointerCapture(event.pointerId);
          emitDrag({ dragging: true, overDock: false });
        }}
        onPointerMove={(event) => {
          const offset = drag.current;
          if (offset?.id !== event.pointerId) return;
          const overDock = isOverDockZone(event.clientY);
          offset.overDock = overDock;
          place(podRef.current!, { x: event.clientX - offset.x, y: event.clientY - offset.y });
          emitDrag({ dragging: true, overDock });
        }}
        onPointerUp={(event) => {
          if (drag.current?.id === event.pointerId) event.currentTarget.releasePointerCapture(event.pointerId);
        }}
        onLostPointerCapture={(event) => {
          const active = drag.current;
          if (active?.id !== event.pointerId) return;
          drag.current = null;
          emitDrag({ dragging: false, overDock: false });
          if (active.overDock) {
            onDock();
            return;
          }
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
      </div>
      {!collapsed && (
        <div className="relative overflow-visible">
          <div style={userScale !== 1 ? { zoom: userScale } : undefined}>
            {children}
          </div>
          <div
            role="separator"
            aria-label="Resize hand"
            title="Drag to resize (double-click to reset)"
            className="absolute right-0.5 bottom-0.5 z-20 flex size-5 cursor-nwse-resize touch-none items-end justify-end rounded-br-2xl p-1 text-white/35 hover:text-amber-200"
            onDoubleClick={() => {
              setUserScale(1);
              persistScale(1);
            }}
            onPointerDown={(event) => {
              if (!event.isPrimary || event.button !== 0) return;
              event.stopPropagation();
              resize.current = {
                id: event.pointerId,
                startX: event.clientX,
                startScale: userScale,
                baseWidth: 380 * scale,
              };
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => {
              const r = resize.current;
              if (r?.id !== event.pointerId) return;
              const delta = (event.clientX - r.startX) / r.baseWidth;
              const next = Math.max(
                MIN_USER_SCALE,
                Math.min(MAX_USER_SCALE, Math.round((r.startScale + delta) * 20) / 20),
              );
              setUserScale(next);
            }}
            onPointerUp={(event) => {
              if (resize.current?.id === event.pointerId) {
                event.currentTarget.releasePointerCapture(event.pointerId);
              }
            }}
            onLostPointerCapture={(event) => {
              if (resize.current?.id !== event.pointerId) return;
              resize.current = null;
              persistScale(userScale);
            }}
          >
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
              <path d="M9 3L3 9M9 6.5L6.5 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
