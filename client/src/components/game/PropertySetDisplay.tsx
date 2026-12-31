import { useRef, useCallback, useState, type CSSProperties } from "react";
import { Building2, Check, Hotel, House, Sparkles } from "lucide-react";
import { useTableScale, useViewportPosture } from "../../hooks/useLayout";
import { useI18n } from "../../i18n";
import { CardPreview } from "./layout/BankGroup";
import {
  calculateRent,
  getPropertyColorLabel,
  CardType,
  PropertyColor,
  PROPERTY_COLOR_HEX,
  SET_SIZE,
  isSetComplete,
} from "../../types/game";
import type { PropertySet, Card } from "../../types/game";
import { PartialCard, PartialSet } from "./layout/CardGroup";
import { GameCard } from "../cards/GameCard";
import { motion, AnimatePresence } from "framer-motion";
import {
  findDropZoneAt,
  setActiveDropZone,
  type TouchDropSpec,
} from "../../utils/drop-zone";

const DRAG_THRESHOLD = 8; // px of movement before drag activates

interface PropertySetDisplayProps {
  set: PropertySet;
  onWildcardClick?: (card: Card, currentColor: PropertyColor) => void;
  isYou: boolean;
  isCurrentTurn: boolean;
  isDragOver?: boolean;
  useSocialistTheme?: boolean;
  cardWidth?: number;
  compact?: boolean;
  /** Drop-target visual cue: 'valid' = green ring, 'invalid' = red ring. */
  dropTarget?: "valid" | "invalid" | null;

  // ── Unified pointer-drag callbacks (mouse + touch) ────────────
  /** Fired when the user drags a wildcard to a drop zone. */
  onWildcardDrop?: (
    card: Card,
    sourceColor: PropertyColor,
    targetSpec: TouchDropSpec,
  ) => void;
  /** Fired when wildcard drag starts/ends, so parent can set draggingCard. */
  onDragActiveChange?: (isDragging: boolean, card: Card | null) => void;
}

/**
 * A stacked "house" of property cards in one color, mirroring the design's
 * skeuomorphic stack: cards overlap so each card's color banner peeks out
 * from underneath the one above it. Progress badge sits on top.
 */
export function PropertySetDisplay({
  set,
  onWildcardClick,
  isYou,
  isCurrentTurn,
  isDragOver,
  useSocialistTheme = false,
  cardWidth = 88,
  compact = cardWidth < 88,
  dropTarget = null,
  onWildcardDrop,
  onDragActiveChange,
}: PropertySetDisplayProps) {

  const { t } = useI18n();
  const tableScale = useTableScale();
  const { short } = useViewportPosture();
  const scale = isYou && !compact ? 1 + (tableScale - 1) * 0.7 : 1;
  const scaled = (px: number) => Math.round(px * scale);
  const complete = isSetComplete(set);
  const loose = !complete;
  const chip = isYou && complete;
  const allCards = [
    ...set.cards,
    ...(set.house ? [set.house] : []),
    ...(set.hotel ? [set.hotel] : []),
  ];
  const tallPlayerStack = isYou && loose && allCards.length >= 3;
  const cardW = isYou
    ? tallPlayerStack
      ? compact ? 52 : short ? 56 : scaled(64)
      : compact ? 58 : short ? 64 : Math.round(74 + (tableScale - 1) * 56)
    : loose ? Math.min(90, Math.max(76, cardWidth)) : cardWidth;
  // Two title lines plus vertical padding and the banner border.
  const overlap = compact
    ? Math.ceil((2 * 11.5 * 1.1 + 10) * Math.max(0.7, cardW / 96)) + 1
    : 28;
  const cardH = Math.round(cardW * 1.5);
  // Leave 18px for the badge; tall 3+ stacks switch buried titles to 1 line so every name fits cleanly.
  const stackStep = isYou
    ? tallPlayerStack
      ? compact ? 17 : short ? 18 : scaled(21)
      : compact ? 19 : short ? 20 : scaled(23)
    : compact ? 26 : 29;
  const rent = calculateRent(set);
  const needed = SET_SIZE[set.color] ?? 3;
  const bandHex =
    PROPERTY_COLOR_HEX[set.color] ?? PROPERTY_COLOR_HEX[PropertyColor.Brown];
  const bandFg =
    set.color === PropertyColor.Yellow ||
    set.color === PropertyColor.LightBlue
      ? "#3a2a08"
      : "#fff";

  const getCardOrientation = (card: Card): "top" | "bottom" | undefined => {
    if (
      card.type !== CardType.PropertyWildcard ||
      !card.colors ||
      card.colors.length !== 2
    ) {
      return undefined;
    }
    return card.colors[1] === set.color ? "bottom" : "top";
  };

  // ── Drop ring ─────────────────────────────────────────────────
  const dropRing =
    dropTarget === "valid"
      ? "#7adb88"
      : dropTarget === "invalid"
        ? "#e26a6a"
        : isDragOver
          ? "#7adb88"
          : null;
  const completeShadow =
    "inset 0 0 0 1px rgba(212,168,96,0.28), inset 0 1px 0 rgba(255,225,170,0.12), 0 0 0 1px rgba(212,168,96,0.12)";
  const restShadow = "inset 0 0 0 1px rgba(255,255,255,0.04)";
  const finalShadow = dropRing
    ? `0 0 0 2px ${dropRing}, inset 0 0 0 1px rgba(255,255,255,0.05)`
    : complete
      ? completeShadow
      : restShadow;

  // ── Pointer-based wildcard drag ───────────────────────────────
  // Works on both mouse and touch via unified PointerEvent API.
  // Uses elementsFromPoint + [data-touch-drop] for zone detection,
  // the same system that DragPeekHand (hand cards) uses.

  const dragRef = useRef<{
    card: Card;
    pointerId: number;
    startX: number;
    startY: number;
    isDragging: boolean;
    ghostEl: HTMLElement | null;
    sourceEl: HTMLElement | null;
    /** Viewport position of source element at drag start. */
    initialX: number;
    initialY: number;
    activeZone: HTMLElement | null;
  } | null>(null);

  // Track which card id is being dragged (for dimming the source).
  const [draggingCardId, setDraggingCardId] = useState<string | null>(null);

  const tappedCard = useRef<string | null>(null);

  const cleanupDrag = useCallback(() => {
    const s = dragRef.current;
    if (!s) return;
    if (s.ghostEl) {
      s.ghostEl.remove();
      s.ghostEl = null;
    }
    if (s.sourceEl) {
      s.sourceEl.style.opacity = "";
    }
    setActiveDropZone(s.activeZone, null);
    s.activeZone = null;
    if (s.isDragging) {
      onDragActiveChange?.(false, null);
    }
    setDraggingCardId(null);
    dragRef.current = null;
  }, [onDragActiveChange]);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent, card: Card, sourceEl: HTMLElement | null) => {
      // Only primary button (left click / single touch)
      if (e.button !== 0) return;
      tappedCard.current = null;
      // Prevent text selection & browser default touch behaviors
      e.preventDefault();
      e.stopPropagation();

      dragRef.current = {
        card,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        isDragging: false,
        ghostEl: null,
        sourceEl,
        initialX: 0,
        initialY: 0,
        activeZone: null,
      };

      // Capture pointer so we get move/up events even if pointer
      // leaves the element (or the card is small).
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    },
    [],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      const s = dragRef.current;
      if (!s) return;

      const dx = e.clientX - s.startX;
      const dy = e.clientY - s.startY;

      if (!s.isDragging) {
        // Check threshold
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
        // Activate drag
        s.isDragging = true;
        setDraggingCardId(s.card.id);
        onDragActiveChange?.(true, s.card);
        // Dim source card
        if (s.sourceEl) {
          s.sourceEl.style.opacity = "0";
        }
        // Create ghost by cloning the source card element
        if (s.sourceEl) {
          const rect = s.sourceEl.getBoundingClientRect();
          s.initialX = rect.left;
          s.initialY = rect.top;

          const ghost = s.sourceEl.cloneNode(true) as HTMLElement;
          ghost.style.cssText = `
            position: fixed;
            left: 0px;
            top: 0px;
            width: ${rect.width}px;
            height: ${rect.height}px;
            pointer-events: none;
            z-index: 9999;
            filter: drop-shadow(0 8px 16px rgba(0,0,0,0.4));
            transform: translate(${rect.left + dx}px, ${rect.top + dy}px) scale(1.08);
            transition: none;
            will-change: transform;
          `;
          document.body.appendChild(ghost);
          s.ghostEl = ghost;
        }
      }

      // Update ghost position (direct DOM mutation for 60fps)
      if (s.ghostEl) {
        s.ghostEl.style.transform = `translate(${s.initialX + dx}px, ${s.initialY + dy}px) scale(1.08)`;
      }

      // Detect drop zone under pointer
      const zone = findDropZoneAt(e.clientX, e.clientY);
      setActiveDropZone(s.activeZone, zone?.el ?? null);
      s.activeZone = zone?.el ?? null;
    },
    [onDragActiveChange],
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent) => {
      const s = dragRef.current;
      if (!s) return;

      if (s.isDragging) {
        const zone = findDropZoneAt(e.clientX, e.clientY);
        if (zone && onWildcardDrop) {
          onWildcardDrop(s.card, set.color, zone.spec);
        }
      } else {
        tappedCard.current = s.card.id;
      }
      cleanupDrag();
    },
    [set.color, onWildcardDrop, cleanupDrag],
  );

  const handlePointerCancel = useCallback(() => {
    cleanupDrag();
  }, [cleanupDrag]);

  // Card refs for cloning into ghost
  const cardElRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const content = (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: isYou ? 0 : loose ? 6 : 4 }}>
      {/* progress badge */}
      {set.color !== PropertyColor.Unassigned && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: isYou ? 3 : 6,
            padding: chip ? "0 6px" : loose ? 0 : "2px 8px",
            width: chip ? "100%" : undefined,
            justifyContent: chip ? "space-between" : undefined,
            height: isYou ? scaled(18) : loose ? 20 : undefined,
            borderRadius: chip ? "6px 6px 0 0" : 999,
            background: loose ? "transparent" : bandHex,
            color: loose ? "#e1eee7" : bandFg,
            fontFamily: "var(--font-mono)",
            fontSize: isYou ? scaled(10) : loose ? 12 : 9.5,
            fontWeight: 700,
            letterSpacing: isYou ? 0 : "0.06em",
            boxShadow: loose ? "none" : "inset 0 1px 0 rgba(255,255,255,0.2)",
          }}
        >
          {chip ? <Check size={scaled(13)} strokeWidth={3} /> : <span
            style={{
              width: 7,
              height: 7,
              borderRadius: 2,
              background: complete ? "rgba(255,255,255,0.7)" : bandHex,
              boxShadow: "inset 0 1px 0 rgba(255,255,255,0.3)",
              flexShrink: 0,
            }}
          />}
          <span style={{ lineHeight: 1 }}>
            {set.cards.length}/{needed}
          </span>
          <strong style={{ whiteSpace: "nowrap", color: loose ? "#ffdf85" : undefined }}>${rent}M</strong>
        </div>
      )}

      {/* Card stack */}
      <PartialSet
        enabled={loose && allCards.length > 1}
        className={loose ? "deal-loose" : undefined}
        style={chip ? {
          display: "flex",
          background: `color-mix(in srgb, ${bandHex} 16%, var(--surface-inset))`,
          borderRadius: "0 0 6px 6px",
        } : loose ? {
          "--stack-step": `${stackStep}px`,
          ...(tallPlayerStack
            ? { "--property-name-wrap": "nowrap", "--property-name-overflow": "ellipsis" }
            : {}),
        } as CSSProperties : {
          position: "relative",
          width: cardW,
          height: cardH + Math.max(0, allCards.length - 1) * overlap,
        }}
      >
        <AnimatePresence initial={false}>
          {allCards.map((card, i) => {
            const tilt = (i % 2 === 0 ? -1 : 1) * 0.5;
            const isDraggable =
              isYou && isCurrentTurn && card.type === CardType.PropertyWildcard;
            const Icon = card.type === CardType.PropertyWildcard ? Sparkles
              : card.type === CardType.House ? House
              : card.type === CardType.Hotel ? Hotel : Building2;
            const face = (
              <motion.div
                key={card.id ?? i}
                ref={(el) => {
                  if (el) cardElRefs.current.set(card.id, el);
                  else cardElRefs.current.delete(card.id);
                }}
                initial={{ opacity: 0, y: -18, scale: 0.94 }}
                animate={{
                  opacity:
                    draggingCardId === card.id ? 0 : 1,
                  y: 0,
                  scale: 1,
                  rotate: isYou || loose ? 0 : tilt,
                }}
                exit={{ opacity: 0, y: 14, scale: 0.94 }}
                transition={{
                  type: "spring",
                  stiffness: 320,
                  damping: 26,
                  opacity: draggingCardId === card.id
                    ? { duration: 0 }
                    : undefined,
                }}
                style={{
                  position: isYou || loose ? "relative" : "absolute",
                  left: 0,
                  top: isYou || loose ? 0 : i * overlap,
                  marginTop: isYou && loose ? i * stackStep : undefined,
                  gridArea: isYou && loose ? "1 / 1" : undefined,
                  alignSelf: "start",
                  cursor: isDraggable ? "grab" : isYou ? "pointer" : "default",
                  // Prevent browser gestures (scroll, back-swipe) while
                  // dragging a wildcard — required for pointer capture.
                  touchAction: isDraggable ? "none" : undefined,
                }}
                // Pointer-based drag for wildcards (mouse + touch)
                onPointerDown={
                  isDraggable
                    ? (e) =>
                        handlePointerDown(
                          e as unknown as React.PointerEvent,
                          card,
                          cardElRefs.current.get(card.id) ?? null,
                        )
                    : undefined
                }
                onPointerMove={
                  isDraggable
                    ? (e) =>
                        handlePointerMove(
                          e as unknown as React.PointerEvent,
                        )
                    : undefined
                }
                onPointerUp={
                  isDraggable
                    ? (e) =>
                        handlePointerUp(
                          e as unknown as React.PointerEvent,
                        )
                    : undefined
                }
                onPointerCancel={isDraggable ? handlePointerCancel : undefined}
                // Opening on pointerup lets the ensuing touch click dismiss
                // the new dialog. Ignore clicks synthesized after a drag.
                onClick={isDraggable ? (event) => {
                  // Suppress the enclosing preview button's native popover action too.
                  event.preventDefault();
                  event.stopPropagation();
                  if (tappedCard.current !== card.id) return;
                  tappedCard.current = null;
                  onWildcardClick?.(card, set.color);
                } : undefined}
              >
                {chip ? (
                  <span
                    className="flex w-8 flex-col items-center gap-1 py-1 text-xs font-bold text-(--ink-primary)"
                    style={scale > 1 ? { width: scaled(32), fontSize: scaled(12), paddingBlock: scaled(4) } : undefined}
                  >
                    <Icon size={scaled(14)} />
                    {card.value}M
                  </span>
                ) : <GameCard
                  card={card}
                  width={cardW}
                  orientation={getCardOrientation(card)}
                  useSocialistTheme={useSocialistTheme}
                  disableHover
                />}
              </motion.div>
            );
            // Keep CSS hover transforms separate from Motion and the drag ghost.
            return loose && !isYou ? (
              <PartialCard key={card.id ?? i} index={i} count={allCards.length}>
                {face}
              </PartialCard>
            ) : face;
          })}
        </AnimatePresence>
      </PartialSet>
    </div>
  );

  return (
    <div
      data-deal-color={set.color} data-property-drop-zone={set.color}
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: isYou || loose ? 0 : "6px 8px 4px",
        borderRadius: 10,
        background: loose ? "transparent" : "rgba(0,0,0,0.16)",
        boxShadow: loose && !dropRing ? "none" : finalShadow,
        transition: "box-shadow var(--d-quick) var(--ease-out-soft)",
      }}
    >
      {isYou ? (
        <CardPreview
          owner={t.common.you}
          cards={allCards}
          color={set.color}
          label={`${getPropertyColorLabel(t, set.color, useSocialistTheme)} · ${set.cards.length}/${needed} · $${rent}M`}
        >
          {content}
        </CardPreview>
      ) : content}
    </div>
  );
}
