import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  House,
  Hotel,
  Sparkles,
  Landmark,
  Building2,
  X,
} from "lucide-react";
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

// Hover is local to a property set. Only an explicit click opens full cards.
export function CardGroup({
  owner,
  title,
  cards,
  color,
  complete,
  names,
}: Props) {
  const soc = useGameStore((s) => s.useSocialistTheme);
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);
  if (!cards.length) return null;
  const accent = color ? PROPERTY_COLOR_HEX[color] : "#b4a16e";
  return (
    <>
      <button
        type="button"
        aria-label={title + " · " + names.join(", ")}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="relative flex max-w-full min-w-0 flex-wrap gap-1 rounded-lg border p-1 text-left shadow-sm cursor-zoom-in focus-visible:outline-amber-200"
        style={{
          backgroundImage: `linear-gradient(145deg, ${accent}50, #0002)`,
          borderColor: complete ? "#6ee7b780" : "rgba(255,255,255,.1)",
        }}
      >
        {complete && (
          <Check
            aria-hidden
            size={18}
            className="absolute -right-1 -top-1 rounded-full bg-emerald-300 p-0.5 text-emerald-950"
            strokeWidth={3}
          />
        )}
        {cards.map((card) => {
          const wild = card.type === CardType.PropertyWildcard;
          const strips =
            wild && card.colors?.length ? card.colors : color ? [color] : [];
          const Icon = !color
            ? Landmark
            : wild
              ? Sparkles
              : card.type === CardType.House
                ? House
                : card.type === CardType.Hotel
                  ? Hotel
                  : Building2;
          return (
            <span
              key={card.id}
              aria-hidden
              className={`flex shrink-0 flex-col overflow-hidden rounded-md border border-white/80 bg-[#fff8e6] font-black leading-none text-[#241f17] shadow-md ${complete ? "h-14 w-10 text-sm" : color ? "h-[76px] w-[54px] text-base" : "h-[54px] w-11 text-sm"}`}
            >
              <span
                className="flex h-1/4 w-full"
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
              <span className="flex flex-1 flex-col items-center justify-center gap-1 tabular-nums">
                <Icon size={complete || !color ? 14 : 20} />
                {card.value}M
              </span>
            </span>
          );
        })}
      </button>
      {open &&
        createPortal(
          <dialog
            ref={dialog}
            aria-label={owner + " · " + title}
            className="fixed inset-0 m-auto max-h-[82dvh] max-w-[94vw] overflow-y-auto overscroll-contain rounded-xl border border-white/20 bg-[#171c21] p-0 text-white shadow-2xl backdrop:bg-black/55"
            style={{
              width: Math.min(670, Math.max(260, cards.length * 128 + 24)),
            }}
            onClose={() => setOpen(false)}
            onKeyDown={(e) => {
              if (e.key === "Escape") e.stopPropagation();
            }}
            onClick={(e) => {
              if (e.target === e.currentTarget) dialog.current?.close();
            }}
          >
            <div className="p-3">
              <div className="mb-2 flex items-center justify-between gap-2 text-sm font-bold text-amber-100">
                <span className="break-all">
                  {owner} · {title}
                </span>
                <button
                  type="button"
                  aria-label="Close preview"
                  className="cursor-pointer p-2"
                  onClick={() => dialog.current?.close()}
                >
                  <X size={18} />
                </button>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {cards.map((card) => (
                  <div key={card.id} className="w-[120px] text-center">
                    <GameCard
                      card={card}
                      width={120}
                      useSocialistTheme={soc}
                      disableHover
                    />
                  </div>
                ))}
              </div>
            </div>
          </dialog>,
          document.body,
        )}
    </>
  );
}
