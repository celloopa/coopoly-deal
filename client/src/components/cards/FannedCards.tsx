import { useTableScale, useViewportPosture } from "../../hooks/useLayout";
import { useState, useEffect, useRef, useLayoutEffect } from "react";
import { motion } from "framer-motion";
import type { Card } from "../../types/game";
import { GameCard, CardBack } from "./GameCard";
import { useHaptics } from "../../hooks/useHaptics";
import {
  findDropZoneAt,
  setActiveDropZone,
  type TouchDropSpec,
} from "../../utils/drop-zone";

// ────────────────────────────────────────────────────────────────────
// FannedCards — collapsed-by-default fan that expands on hover/tap.
// Used in compact card displays (player areas, end-game stats, etc.).
// ────────────────────────────────────────────────────────────────────

interface FannedCardsProps {
  cards: Card[];
  cardWidth?: number; // Target card width (will scale down if needed)
  showBacks?: boolean;
  maxVisible?: number;
  onCardClick?: (card: Card) => void;
  onPointerDown?: (e: React.PointerEvent, card: Card) => void;
  draggable?: (card: Card) => boolean;
  orientation?: "top" | "bottom";
  getCardOrientation?: (card: Card) => "top" | "bottom" | undefined;
  useSocialistTheme?: boolean;
}

export function FannedCards({
  cards,
  cardWidth: targetCardWidth = 96, // Default target width
  showBacks = false,
  maxVisible = 10,
  onCardClick,
  onPointerDown,
  draggable,
  orientation,
  getCardOrientation,
  useSocialistTheme = false,
}: FannedCardsProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [isHovered, setIsHovered] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [collapseTimeout, setCollapseTimeout] = useState<number | null>(null);
  const [isTouchDevice] = useState(() => typeof window !== "undefined" && ("ontouchstart" in window || navigator.maxTouchPoints > 0));

  const cardCount = cards.length;
  const visibleCount = Math.min(cardCount, maxVisible);

  // Card dimensions (aspect ratio 2:3)
  const CARD_WIDTH = targetCardWidth;
  const CARD_HEIGHT = targetCardWidth * 1.5;
  const COLLAPSED_SPREAD = targetCardWidth * 0.125; // 12.5% of card width
  const EXPANDED_SPREAD = CARD_WIDTH + 4;
  const spread = isHovered || isExpanded ? EXPANDED_SPREAD : COLLAPSED_SPREAD;

  // Calculate scale to fit container
  useEffect(() => {
    if (!containerRef.current || visibleCount === 0) return;

    const updateScale = () => {
      const containerWidth = containerRef.current!.offsetWidth;
      const requiredWidth = CARD_WIDTH + (visibleCount - 1) * COLLAPSED_SPREAD;
      const newScale = Math.min(1, containerWidth / requiredWidth);
      setScale(newScale);
    };

    updateScale();
    window.addEventListener("resize", updateScale);
    return () => window.removeEventListener("resize", updateScale);
  }, [visibleCount, CARD_WIDTH, COLLAPSED_SPREAD]);

  const scaledCardWidth = CARD_WIDTH * scale;
  const scaledCardHeight = CARD_HEIGHT * scale;
  const scaledSpread = spread * scale;

  // Handle tap to expand on mobile
  const handleTap = () => {
    if (!isTouchDevice) return;

    if (isExpanded) {
      return;
    }

    setIsExpanded(true);
    if (collapseTimeout) {
      window.clearTimeout(collapseTimeout);
    }
    const timeout = window.setTimeout(() => {
      setIsExpanded(false);
    }, 3000);
    setCollapseTimeout(timeout);
  };

  const handleCardClick = (card: Card) => {
    if (isTouchDevice && !isExpanded) {
      handleTap();
      return;
    }
    if (onCardClick) {
      onCardClick(card);
    }
  };

  const getTransform = (index: number) => {
    const totalWidth = (visibleCount - 1) * scaledSpread;
    const centerOffset = -totalWidth / 2;
    const x = centerOffset + index * scaledSpread;

    return {
      x,
      y: 0,
      rotate: 0,
      scale: 1,
      zIndex: isHovered || isExpanded ? 100 + index : index,
    };
  };

  if (cardCount === 0) return null;

  const containerWidth =
    scaledCardWidth + (visibleCount - 1) * (COLLAPSED_SPREAD * scale);

  return (
    <div
      ref={containerRef}
      className="relative flex items-center justify-center w-full"
      style={{
        minWidth: `${containerWidth}px`,
        height: `${scaledCardHeight}px`,
        zIndex: isHovered || isExpanded ? 100 : "auto",
      }}
      onMouseEnter={() => !isTouchDevice && setIsHovered(true)}
      onMouseLeave={() => !isTouchDevice && setIsHovered(false)}
      onClick={handleTap}
    >
      {cards.slice(0, maxVisible).map((card, index) => {
        const isDraggable = draggable ? draggable(card) : false;
        return (
          <motion.div
            key={card.id}
            className={`absolute ${isDraggable ? "cursor-grab active:cursor-grabbing touch-none" : ""}`}
            initial={{ opacity: 1 }}
            animate={getTransform(index)}
            transition={{ type: "spring", stiffness: 300, damping: 25 }}
            onPointerDown={
              isDraggable && onPointerDown
                ? (e) => onPointerDown(e as unknown as React.PointerEvent, card)
                : undefined
            }
            style={{
              transformOrigin: "center center",
              left: "50%",
              top: "50%",
              marginLeft: `${-scaledCardWidth / 2}px`,
              marginTop: `${-scaledCardHeight / 2}px`,
            }}
          >
            {showBacks ? (
              <CardBack
                scale={scale}
                useSocialistTheme={useSocialistTheme}
                width={CARD_WIDTH}
              />
            ) : (
              <GameCard
                card={card}
                onClick={onCardClick ? () => handleCardClick(card) : undefined}
                orientation={
                  getCardOrientation ? getCardOrientation(card) : orientation
                }
                scale={scale}
                useSocialistTheme={useSocialistTheme}
                width={CARD_WIDTH}
              />
            )}
          </motion.div>
        );
      })}

      {cardCount > maxVisible && (
        <div className="absolute -bottom-2 -right-2 bg-gray-800 text-white text-xs font-bold rounded-full w-6 h-6 flex items-center justify-center shadow-lg border-2 border-white z-50">
          +{cardCount - maxVisible}
        </div>
      )}
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────
// HoverFanHand — desktop hand display.
// Cards arc-fan along the bottom. As the cursor moves over the rail,
// the nearest card is "peeked": lifted, un-rotated, vertically centered
// in the fan. Neighboring cards stay in place.
// Spread is dynamic — more cards = tighter spacing — so the whole fan
// always fits within its container at any count.
// ────────────────────────────────────────────────────────────────────

export interface HandRenderItem {
  id: string;
  /** Pre-rendered card element (caller controls width/orientation/disabled). */
  node: React.ReactNode;
  /** Whether this card is legal to play this turn. Drives illegal styling AND blocks drag/click. */
  legal?: boolean;
  /** Whether this card can be dragged. */
  draggable?: boolean;
  onClick?: () => void;
  /** Pointer-based drag initiation (replaces HTML5 drag). */
  onPointerDown?: (e: React.PointerEvent) => void;
}

interface HoverFanHandProps {
  items: HandRenderItem[];
  spread?: number | null;
  selectedId?: string | null;
  cardWidth?: number;
  cardHeight?: number;
  /** Initial peek (0-indexed) for screenshots / non-pointer devices. */
  peekedDefault?: number | null;
  /** When this prop changes, the hand un-peeks. Wire it to a counter that
   *  ticks whenever a card is played, a dialog opens, etc. */
  resetSignal?: number | string | null;
}

/**
 * Hand of cards that "peeks" the nearest card under the cursor.
 *
 * @param items list of cards to render with per-card drag/click hooks
 * @param spread base px between fan centers (auto if null)
 * @param selectedId card id rendered "selected"
 * @param cardWidth card width in px (default 116 — desktop large)
 * @param cardHeight card height in px (default 174)
 */
export function HoverFanHand({
  items,
  spread = null,
  selectedId = null,
  cardWidth: sourceWidth = 116,
  cardHeight: sourceHeight = 174,
  peekedDefault = null,
  resetSignal = null,
}: HoverFanHandProps) {
  const tableScale = useTableScale();
  const { short } = useViewportPosture();
  const lift = short ? 20 : Math.round(26 * tableScale);
  const n = items.length;
  const mid = (n - 1) / 2;
  const railRef = useRef<HTMLDivElement>(null);
  // Peeking only changes paint. Keep React and the other cards out of the pointer path.
  const raised = useRef<HTMLElement | null>(null);
  function setHovered(index: number | null) {
    const next = index == null ? null : railRef.current?.children.item(index) as HTMLElement | null;
    if (next === raised.current) return;
    if (raised.current) {
      raised.current.removeAttribute("data-peeking");
    }
    raised.current = next;
    if (next) {
      next.setAttribute("data-peeking", "");
    }
  }
  useLayoutEffect(() => {
    setHovered(peekedDefault);
  }, [resetSignal, peekedDefault, n]);
  const [railW, setRailW] = useState(700);

  // CardHand supplies pre-rendered faces. Size only the in-tray copies.
  const cardWidth = short ? 68 : Math.round(92 + (tableScale - 1) * 68);
  const faceScale = cardWidth / sourceWidth;
  const fanHeight = Math.round(sourceHeight * faceScale) + Math.round(14 * tableScale);

  // Measure rail width via ResizeObserver so the fan fits at any container size.
  useLayoutEffect(() => {
    const el = railRef.current;
    if (!el) return;
    const measure = () => setRailW(el.clientWidth || 700);
    measure();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const sideMargin = 7 * tableScale;
  const effective = Math.max(240, railW - 2 * sideMargin);
  const fitSpread = (effective - cardWidth) / Math.max(1, n - 1);
  const step = cardWidth * Math.min(0.6, 3.24 / Math.max(1, n - 1));
  const baseSpread = Math.max(15 * tableScale, Math.min(spread == null ? step : spread * tableScale, fitSpread));
  const maxAngle = Math.min(5, mid * 2);
  const centerX = railW - sideMargin - cardWidth / 2 - mid * baseSpread;

  const onMove = (e: React.MouseEvent) => {
    const el = railRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) * railW / (r.width || railW);
    const offsetFromCenter = x - centerX;
    if (Math.abs(offsetFromCenter) > mid * baseSpread + cardWidth / 2 + sideMargin) {
      setHovered(peekedDefault);
      return;
    }
    const i = Math.round(offsetFromCenter / Math.max(1, baseSpread) + mid);
    setHovered(Math.max(0, Math.min(n - 1, i)));
  };

  return (
    <>
      <style>{`
        [data-fan-hand] > [data-hand-slot][data-peeking] {
          translate: none;
          z-index: 40;
        }
        [data-fan-hand] > [data-hand-slot] > div {
          transform: var(--fan-pose);
          border-radius: var(--r-card);
        }
        [data-fan-hand] > [data-hand-slot][data-peeking] > div {
          transform: translateY(-${lift}px) rotate(0deg) scale(1.12);
          box-shadow: 0 9px 16px rgba(0,0,0,0.38), 0 2px 4px rgba(0,0,0,0.25);
        }
        [data-deal-zoom] [data-fan-hand] > [data-hand-slot][data-peeking] > div {
          transform: translateY(-${lift}px) rotate(0deg) scale(1.2);
        }
        @media (prefers-reduced-motion: no-preference) {
          [data-fan-hand] > [data-hand-slot] > div {
            transition: transform 140ms cubic-bezier(0.22, 1, 0.36, 1);
          }
        }
      `}</style>
      <div
        ref={railRef}
        data-fan-hand
        style={{
          position: "relative",
          height: fanHeight,
          width: "100%",
          display: "flex",
          justifyContent: "center",
          alignItems: "flex-end",
        }}
        onMouseMove={onMove}
        onMouseLeave={() => setHovered(peekedDefault)}
      >
        {items.map((item, i) => {
          const x = (i - mid) * baseSpread;
          const angle = ((i - mid) / Math.max(1, mid)) * maxAngle;
          const drop = (short ? 5 : 8) * tableScale * (angle / 5) ** 2;
          return (
            <div
              key={item.id}
              data-hand-slot={i}
              // Keep the hit area in place while the face lifts under the cursor.
              onClick={item.onClick}
              onPointerDown={item.draggable ? item.onPointerDown : undefined}
              data-selected={selectedId === item.id || undefined}
              style={{
                position: "absolute",
                touchAction: item.draggable ? "none" : undefined,
                cursor: item.onClick || item.draggable ? "pointer" : "default",
                bottom: 6 * tableScale,
                left: centerX,
                transform: `translateX(calc(-50% + ${x}px))`,
                ["--fan-pose" as string]: `translateY(${drop}px) rotate(${angle}deg)`,
                scale: "none",
                transition: "none",
              }}
            >
              <div>
                <div style={{ zoom: faceScale }}>{item.node}</div>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

// ────────────────────────────────────────────────────────────────────
// DragPeekHand — mobile/touch hand display.
// Horizontal rail. Touch a card → it peeks. Drag horizontally → peek
// follows the finger across cards. Drag in any direction past the
// "lift" threshold → the peeked card detaches and follows the finger
// freely in 2D. Release over a [data-touch-drop] zone → the drop
// dispatches via onTouchDrop. Release elsewhere → tap → onClick.
// ────────────────────────────────────────────────────────────────────

// TouchDropSpec and findDropZoneAt are now in ../../utils/drop-zone.ts
// Re-export TouchDropSpec for consumers that imported from here.
export type { TouchDropSpec } from "../../utils/drop-zone";

interface DragPeekHandProps {
  items: HandRenderItem[];
  peekedIdx?: number | null;
  selectedId?: string | null;
  cardWidth?: number;
  cardHeight?: number;
  /** When this prop changes, the hand un-peeks. Wire it to a counter that
   *  ticks whenever a card is played, a dialog opens, etc. so the lifted
   *  card returns to its slot. */
  resetSignal?: number | string | null;
  /** Fired when the user releases a dragged card over a drop zone. The
   *  spec comes from the zone's `data-touch-drop` attribute. */
  onTouchDrop?: (item: HandRenderItem, spec: TouchDropSpec) => void;
  /** Fired when a touch-drag enters lift mode (so the parent can mark
   *  the global "dragging" state, the same way HTML5 drag does on
   *  desktop). */
  onTouchDragStart?: (item: HandRenderItem) => void;
  /** Fired on touchend regardless of whether a drop happened. */
  onTouchDragEnd?: () => void;
}

export function DragPeekHand({
  items,
  peekedIdx = null,
  selectedId = null,
  cardWidth = 96,
  cardHeight = 144,
  resetSignal = null,
  onTouchDrop,
  onTouchDragStart,
  onTouchDragEnd,
}: DragPeekHandProps) {
  const n = items.length;
  const mid = (n - 1) / 2;
  const railRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<number | null>(peekedIdx);
  const { haptic } = useHaptics();

  // Track the last index we fired a peek-tap haptic on so we only
  // pulse when the peek SLOT actually changes — not on every
  // touchmove that lands on the same card.
  const lastHapticIdx = useRef<number | null>(peekedIdx ?? null);

  // setHovered wrapper that fires a light haptic tap when the index
  // crosses to a different card. Used by all the peek-update paths
  // (touchmove scrub, mouse hover, card-touchstart).
  const setHoveredWithTap = (
    next: number | null | ((cur: number | null) => number | null),
  ) => {
    setHovered((cur) => {
      const resolved = typeof next === "function" ? next(cur) : next;
      if (
        resolved != null &&
        resolved !== lastHapticIdx.current &&
        // Don't pulse on the very first peek of the gesture — only
        // when the user crosses from one card to another. Use the
        // smallest tier ("micro") since these fire repeatedly across
        // a scrub gesture and would otherwise feel noisy.
        lastHapticIdx.current != null
      ) {
        haptic("micro");
      }
      lastHapticIdx.current = resolved;
      return resolved;
    });
  };

  // Clear peek state when resetSignal changes (parent triggers it on play /
  // dialog open).
  useEffect(() => {
    setInspection(null);
    setLiftActive(false);
    setHovered(peekedIdx);
    lastHapticIdx.current = peekedIdx ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- deliberate: only react to resetSignal
  }, [resetSignal]);
  const [railW, setRailW] = useState(360);
  const sideMargin = 8;

  useLayoutEffect(() => {
    const el = railRef.current;
    if (!el) return;
    const measure = () => setRailW(el.getBoundingClientRect().width || 360);
    measure();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const effective = Math.max(220, railW - 2 * sideMargin);
  const pushHeadroom = Math.min(cardWidth * 0.45, effective * 0.12);
  const overlap =
    n <= 1
      ? 0
      : Math.max(
          20,
          Math.min(56, (effective - cardWidth - pushHeadroom * 2) / (n - 1)),
        );

  const { short } = useViewportPosture();
  const railHeight = short ? 94 : 102;
  const paddingBottom = short ? 8 : 10;
  const cardLift = 18;
  const tiltStep = 1.6;
  const minPush = Math.max(0, cardWidth * 0.3 - overlap + 8);
  const pushAmount = Math.max(minPush, Math.min(overlap * 0.9 + 12, pushHeadroom));

  // ─── Touch gesture state machine ──────────────────────────────────
  // HTML5 drag is disabled (kills the ghost during peek scrubs) and we
  // run our own pointer logic:
  //
  //   touchstart on a card: lock the gesture to that card index, peek
  //   it. State enters "pending".
  //
  //   touchmove: until the gesture exceeds AXIS_DECISION_PX, we wait.
  //   At the threshold we commit immediately based on dominant axis:
  //     • |dx| > |dy| → "horizontal" (peek-scrub)
  //     • |dy| > |dx| AND dy < 0 → "lift" (card detaches and follows
  //       the finger in any direction; we hit-test [data-touch-drop]
  //       zones via elementsFromPoint for highlight + drop)
  //     • |dy| > |dx| AND dy > 0 → "horizontal" (downward isn't
  //       useful — drop zones are above the hand)
  //
  //   touchend:
  //     • lift over a drop zone → onTouchDrop(item, spec)
  //     • lift not over a zone → return card; treat as cancelled
  //     • horizontal → no action; peek remains sticky
  //     • pending → no movement; native onClick fires (= tap to play)
  //
  // Earlier versions had a separate LIFT_THRESHOLD that required
  // dy < -26 to enter lift, but the axis decision triggered at
  // |movement| > 8 so we always committed to horizontal before
  // hitting -26 → drag was never reachable. Decide at the threshold
  // based purely on dominant axis.
  const AXIS_DECISION_PX = 10;
  const swipeRef = useRef<{
    idx: number;
    startX: number;
    startY: number;
    dx: number;
    dy: number;
    kind: "pending" | "horizontal" | "lift" | "inspect";
    /** Currently-active drop-zone element (for highlight management). */
    activeZone: HTMLElement | null;
  } | null>(null);

  // Lift position tracked via ref + direct DOM mutation for 60fps
  // drag without React re-renders. The `liftActive` state triggers
  // a single re-render on lift start/end to apply z-index/filter.
  const liftXYRef = useRef<{ x: number; y: number } | null>(null);
  const [liftActive, setLiftActive] = useState(false);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);

  const holdTimer = useRef<number | undefined>(undefined);
  const suppressClick = useRef(false);
  const [inspection, setInspection] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => () => {
    window.clearTimeout(holdTimer.current);
    setActiveDropZone(swipeRef.current?.activeZone ?? null, null);
    swipeRef.current = null;
  }, [resetSignal]);

  const setActiveZone = (next: HTMLElement | null) => {
    const cur = swipeRef.current?.activeZone ?? null;
    setActiveDropZone(cur, next);
    if (swipeRef.current) swipeRef.current.activeZone = next;
  };

  // Update peek index from a clientX coordinate (cross-card scrub).
  const peekFromClientX = (clientX: number) => {
    const el = railRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = clientX - r.left;
    const center = r.width / 2;
    const offsetFromCenter = x - center;
    const i = Math.round(offsetFromCenter / Math.max(1, overlap) + mid);
    setHoveredWithTap(Math.max(0, Math.min(n - 1, i)));
  };

  const onMouseMove = (e: React.MouseEvent) => peekFromClientX(e.clientX);

  const onCardTouchStart = (e: React.TouchEvent, i: number) => {
    const t = e.touches[0];
    if (e.touches.length !== 1 || !t) {
      onCardTouchEnd(e, true);
      return;
    }
    suppressClick.current = false;
    window.clearTimeout(holdTimer.current);
    holdTimer.current = window.setTimeout(() => {
      const gesture = swipeRef.current;
      if (!gesture || gesture.kind !== "pending") return;
      gesture.kind = "inspect";
      setInspection({ x: gesture.startX, y: gesture.startY });
      haptic("micro");
    }, 260);
    swipeRef.current = {
      idx: i,
      startX: t.clientX,
      startY: t.clientY,
      dx: 0,
      dy: 0,
      kind: "pending",
      activeZone: null,
    };
    // First touch starts the gesture — peek the card under the finger
    // but DON'T pulse. The tap haptic only fires when the user CROSSES
    // to a different card later.
    setHovered(i);
    lastHapticIdx.current = i;
    liftXYRef.current = null;
  };

  const onCardTouchMove = (e: React.TouchEvent) => {
    const s = swipeRef.current;
    const t = e.touches[0];
    if (!s || !t) return;
    s.dx = t.clientX - s.startX;
    s.dy = t.clientY - s.startY;

    if (s.kind === "pending") {
      const adx = Math.abs(s.dx);
      const ady = Math.abs(s.dy);
      if (adx > AXIS_DECISION_PX || ady > AXIS_DECISION_PX) {
        window.clearTimeout(holdTimer.current);
        if (s.dy < -AXIS_DECISION_PX && ady * 1.4 >= adx && items[s.idx]?.draggable) {
          s.kind = "lift";
          setLiftActive(true);
          const item = items[s.idx];
          if (item) onTouchDragStart?.(item);
        } else {
          s.kind = "horizontal";
        }
      }
    } else if (s.kind === "inspect" && s.dy < -18 && items[s.idx]?.draggable) {
      setInspection(null);
      s.kind = "lift";
      setLiftActive(true);
      const item = items[s.idx];
      if (item) onTouchDragStart?.(item);
    }

    if (s.kind === "lift") {
      // Direct DOM mutation for smooth 60fps drag
      liftXYRef.current = { x: s.dx, y: s.dy };
      const el = cardRefs.current[s.idx];
      if (el) {
        const off = s.idx - mid;
        const x = off * overlap;
        const y = -(cardLift) + Math.abs(off) * 1.5;
        el.style.transform = `translateX(calc(-50% + ${x + s.dx}px)) translateY(${y + s.dy}px) rotate(0deg)`;
        el.style.transition = "none";
      }
      const zone = findDropZoneAt(t.clientX, t.clientY);
      setActiveZone(zone?.el ?? null);
      if (e.cancelable) e.preventDefault();
    } else if (s.kind === "horizontal" || s.kind === "inspect") {
      if (s.kind === "inspect") setInspection({ x: t.clientX, y: t.clientY });
      peekFromClientX(t.clientX);
      liftXYRef.current = null;
    }
  };

  const onCardTouchEnd = (e?: React.TouchEvent, cancelled = false) => {
    window.clearTimeout(holdTimer.current);
    setInspection(null);
    const s = swipeRef.current;
    if (!s) return;
    suppressClick.current = cancelled || s.kind !== "pending";
    if (cancelled || s.kind === "inspect" || s.kind === "lift" || s.kind === "pending") {
      setHovered(peekedIdx);
    }
    if (s.kind === "lift") {
      const t = e?.changedTouches?.[0];
      const px = t?.clientX ?? s.startX + s.dx;
      const py = t?.clientY ?? s.startY + s.dy;
      const zone = cancelled ? null : findDropZoneAt(px, py);
      setActiveZone(null);
      // Reset the DOM element's inline style so CSS transition takes over
      const el = cardRefs.current[s.idx];
      if (el) {
        el.style.transform = "";
        el.style.transition = "";
      }
      if (zone) {
        const item = items[s.idx];
        if (item) {
          const itemRef = item;
          const specRef = zone.spec;
          Promise.resolve().then(() => onTouchDrop?.(itemRef, specRef));
        }
      }
      onTouchDragEnd?.();
    }
    swipeRef.current = null;
    liftXYRef.current = null;
    setLiftActive(false);
  };

  return (
    <div
      ref={railRef}
      style={{
        position: "relative",
        width: "100%",
        height: railHeight + paddingBottom,
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
        paddingBottom,
        // While in lift mode the card may travel above the rail's box;
        // keep overflow visible. The drag layer below is fixed-position
        // anyway, so it isn't clipped here.
        overflow: "visible",
      }}
      onMouseMove={onMouseMove}
      onMouseLeave={() => setHovered(peekedIdx)}
    >
      {inspection && hovered != null && items[hovered] && (
        <div aria-hidden="true" data-hand-preview style={{
          pointerEvents: "none", position: "fixed", zIndex: 240,
          left: Math.max(8, Math.min(window.innerWidth - cardWidth * 1.5 - 8, inspection.x - cardWidth * .75)),
          top: Math.max(8, inspection.y - cardHeight * 1.5 - 36),
          width: cardWidth, height: cardHeight, transformOrigin: "top left",
          transform: "scale(1.5)", filter: "drop-shadow(0 8px 16px #0009)",
        }}>{items[hovered].node}</div>
      )}
      <div style={{ position: "relative", height: railHeight, width: "100%" }}>
        {items.map((item, i) => {
          const off = i - mid;
          const tilt = off * tiltStep;
          let x = off * overlap;
          let y = Math.abs(off) * 1.5;
          let extraTilt = 0;
          let z = i;

          const isPeeked = hovered === i;
          if (hovered != null) {
            if (isPeeked) {
              y -= cardLift;
              extraTilt = -tilt;
              z = 100;
            } else {
              const dist = i - hovered;
              const sign = dist > 0 ? 1 : -1;
              const falloff = 1 / Math.max(1, Math.abs(dist) * 0.6);
              x += sign * pushAmount * falloff;
            }
          } else if (selectedId === item.id) {
            y -= cardLift * 0.6;
          }

          // Lift mode: the actively-lifted card gets boosted z-index +
          // heavy shadow. Position is handled by direct DOM mutation in
          // touchmove for performance — no React re-render per frame.
          const isLifted = liftActive && swipeRef.current?.idx === i;

          return (
            <div
              key={item.id}
              ref={(el) => { cardRefs.current[i] = el; }}
              onMouseEnter={() => setHovered(i)}
              onTouchStart={(e) => onCardTouchStart(e, i)}
              onTouchMove={onCardTouchMove}
              onTouchEnd={(e) => onCardTouchEnd(e)}
              onTouchCancel={(e) => onCardTouchEnd(e, true)}
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(event) => {
                if (event.pointerType !== "mouse") return;
                // A cancelled touch may never have emitted its synthetic click.
                suppressClick.current = false;
                if (item.draggable) item.onPointerDown?.(event);
              }}
              draggable={false}
              onClick={(event) => {
                if (event.detail && suppressClick.current) {
                  suppressClick.current = false;
                  return;
                }
                if (item.legal !== false) item.onClick?.();
              }}
              style={{
                position: "absolute",
                bottom: 0,
                left: "50%",
                transform: `translateX(calc(-50% + ${x}px)) translateY(${y}px) rotate(${isLifted ? 0 : tilt + extraTilt}deg)`,
                transformOrigin: "bottom center",
                zIndex: isLifted ? 200 : z,
                transition: isLifted
                  ? "none"
                  : "transform var(--d-base, 220ms) var(--ease-out-soft, cubic-bezier(.22,.9,.32,1))",
                cursor: item.onClick ? "pointer" : "default",
                filter: isLifted
                  ? "drop-shadow(0 18px 28px rgba(0,0,0,0.7))"
                  : isPeeked
                    ? "drop-shadow(0 8px 16px rgba(0,0,0,0.6))"
                    : hovered != null
                      ? "brightness(0.92)"
                      : "none",
                WebkitTouchCallout: "none",
                WebkitUserSelect: "none",
                userSelect: "none",
                // We handle pans ourselves; tell the browser not to
                // interpret them as scroll/zoom gestures.
                touchAction: "none",
              }}
            >
              <div style={{ zoom: railHeight / cardHeight }}>{item.node}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
