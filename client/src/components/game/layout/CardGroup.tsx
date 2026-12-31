import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, House, Hotel, X } from "lucide-react";
import { GameCard } from "../../cards/GameCard";
import {
  CardType,
  PROPERTY_COLOR_HEX,
  type Card,
  type PropertyColor,
} from "../../../types/game";
import { useGameStore } from "../../../hooks/useGameStore";

interface Props {
  owner: string;
  title: string;
  cards: Card[];
  color?: PropertyColor;
  complete?: boolean;
  names: string[];
}

// Keep the preview outside scroll containers and away from the hovered group.
export function CardGroup({
  owner,
  title,
  cards,
  color,
  complete,
  names,
}: Props) {
  const soc = useGameStore((s) => s.useSocialistTheme);
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const [pinned, setPinned] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  function close() {
    setPinned(false);
    setAnchor(null);
  }
  useEffect(() => {
    if (!anchor) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        if (pinned) button.current?.focus();
        close();
      }
    };
    if (pinned) closeButton.current?.focus();
    window.addEventListener("keydown", escape, true);
    window.addEventListener("resize", close);
    if (!pinned) window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("keydown", escape, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [anchor, pinned]);
  if (!cards.length) return null;
  const accent = color ? PROPERTY_COLOR_HEX[color] : "#b4a16e";
  const width = anchor
    ? Math.min(
        window.innerWidth - 24,
        Math.max(236, cards.length * 104 + 24),
        552,
      )
    : 0;
  const above = anchor && anchor.top > window.innerHeight / 2;
  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={title + " · " + names.join(", ")}
        aria-expanded={!!anchor}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse")
            setAnchor(e.currentTarget.getBoundingClientRect());
        }}
        onPointerLeave={() => {
          if (!pinned) setAnchor(null);
        }}
        onFocus={(e) => {
          if (e.currentTarget.matches(":focus-visible"))
            setAnchor(e.currentTarget.getBoundingClientRect());
        }}
        onBlur={() => {
          if (!pinned) setAnchor(null);
        }}
        onClick={(e) => {
          setAnchor(e.currentTarget.getBoundingClientRect());
          setPinned(true);
        }}
        className="flex min-w-0 max-w-full flex-col items-start gap-1 rounded-lg border border-white/10 p-1.5 text-left shadow-sm cursor-zoom-in hover:border-amber-200/80 focus-visible:outline-amber-200"
        style={{ background: `linear-gradient(145deg, ${accent}50, #0002)` }}
      >
        <span className="flex items-center gap-1 text-[11px] font-semibold leading-tight">
          {title}
          {complete && <Check size={13} className="text-emerald-300" />}
        </span>
        <span aria-hidden className="flex max-w-full flex-wrap gap-y-1">
          {cards.map((card, i) => {
            const wild = card.type === CardType.PropertyWildcard;
            const strips =
              wild && card.colors?.length ? card.colors : color ? [color] : [];
            const Icon =
              card.type === CardType.House
                ? House
                : card.type === CardType.Hotel
                  ? Hotel
                  : null;
            return (
              <span
                key={card.id}
                className={`flex w-8 shrink-0 flex-col overflow-hidden rounded border border-white/80 bg-[#fff8e6] text-[11px] font-black leading-none text-[#241f17] shadow-md ${color ? "h-11" : "h-8"}`}
                style={{ marginInlineStart: i ? -6 : 0 }}
              >
                <span
                  className="flex h-2.5 w-full"
                  style={{ background: `var(--m-${card.value}, #b8b8b8)` }}
                >
                  {strips.map((c) => (
                    <span
                      key={c}
                      className="flex-1"
                      style={{ background: PROPERTY_COLOR_HEX[c] }}
                    />
                  ))}
                </span>
                <span className="flex flex-1 flex-col items-center justify-center gap-0.5 pe-1 tabular-nums">
                  {wild ? (
                    <span className="text-[9px]">Wild</span>
                  ) : (
                    Icon && <Icon size={12} />
                  )}
                  {card.value}M
                </span>
              </span>
            );
          })}
        </span>
      </button>
      {anchor &&
        createPortal(
          <div
            className={`fixed inset-0 z-[200] ${pinned ? "flex items-center justify-center bg-black/55" : "pointer-events-none"}`}
            onClick={(e) => {
              if (e.target === e.currentTarget) close();
            }}
          >
            <div
              role={pinned ? "dialog" : "tooltip"}
              aria-label={owner + " · " + title}
              className="overflow-y-auto overscroll-contain rounded-xl border border-white/20 bg-[#171c21] p-3 text-white shadow-2xl"
              style={{
                width,
                maxHeight: pinned ? "82dvh" : "48dvh",
                ...(!pinned
                  ? {
                      position: "absolute",
                      left: Math.max(
                        12,
                        Math.min(
                          window.innerWidth - width - 12,
                          anchor.left + anchor.width / 2 - width / 2,
                        ),
                      ),
                      ...(above
                        ? { bottom: window.innerHeight - anchor.top + 6 }
                        : { top: anchor.bottom + 6 }),
                    }
                  : {}),
              }}
            >
              <div className="mb-2 flex items-center justify-between gap-2 text-sm font-bold text-amber-100">
                <span className="break-all">
                  {owner} · {title}
                </span>
                {pinned && (
                  <button
                    type="button"
                    ref={closeButton}
                    aria-label="Close preview"
                    className="cursor-pointer p-2"
                    onClick={() => {
                      button.current?.focus();
                      close();
                    }}
                  >
                    <X size={18} />
                  </button>
                )}
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {cards.map((card, i) => (
                  <div key={card.id} className="w-24 text-center">
                    <GameCard
                      card={card}
                      width={96}
                      useSocialistTheme={soc}
                      disableHover
                    />
                    <div className="mt-1 break-words text-xs">{names[i]}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
