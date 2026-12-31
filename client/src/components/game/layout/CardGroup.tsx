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
        className={`relative flex min-w-0 max-w-[96%] flex-col items-start gap-1 rounded-lg border border-white/10 p-1.5 text-left shadow-sm cursor-zoom-in focus-visible:outline-amber-200 ${color ? "hover:z-10 hover:scale-[1.12] hover:border-amber-200/80 hover:bg-[#22221f] motion-safe:transition-transform motion-safe:duration-150" : ""}`}
        style={{
          backgroundImage: `linear-gradient(145deg, ${accent}50, #0002)`,
        }}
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
                className={`flex w-10 shrink-0 flex-col overflow-hidden rounded border border-white/80 bg-[#fff8e6] text-[13px] font-black leading-none text-[#241f17] shadow-md ${color ? "h-14" : "h-10"}`}
                style={{ marginInlineStart: i ? -8 : 0 }}
              >
                <span
                  className="flex h-3 w-full"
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
                    <span className="text-[11px]">Wild</span>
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
                {cards.map((card, i) => (
                  <div key={card.id} className="w-[120px] text-center">
                    <GameCard
                      card={card}
                      width={120}
                      useSocialistTheme={soc}
                      disableHover
                    />
                    <div className="mt-1 break-words text-xs">{names[i]}</div>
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
