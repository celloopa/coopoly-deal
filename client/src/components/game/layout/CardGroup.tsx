import { CardPreview } from "./BankGroup";
import { Check, House, Hotel, Sparkles, Building2 } from "lucide-react";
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
  color: PropertyColor;
  complete?: boolean;
  names: string[];
}

// Loose properties stay face up. Only complete sets need a preview.
export function CardGroup({
  owner,
  title,
  cards,
  color,
  complete,
  names,
}: Props) {
  const soc = useGameStore((s) => s.useSocialistTheme);
  if (!cards.length) return null;
  function face(card: Card, width: number) {
    return (
      <GameCard
        card={card}
        width={width}
        orientation={color && card.colors?.[1] === color ? "bottom" : "top"}
        useSocialistTheme={soc}
        disableHover
      />
    );
  }

  if (!complete) {
    return (
      <div
        role="group"
        aria-label={title}
        className="[--property-name-wrap:normal] [--property-name-case:none] flex max-w-full min-w-0 flex-wrap gap-1.5 rounded-lg border-t-4 bg-black/15 p-1"
        style={{ borderColor: PROPERTY_COLOR_HEX[color] }}
      >
        {cards.map((card) => (
          <div key={card.id} className="shrink-0">
            {face(card, 96)}
          </div>
        ))}
      </div>
    );
  }

  const accent = PROPERTY_COLOR_HEX[color];
  return (
    <CardPreview
      owner={owner}
      cards={cards}
      color={color}
      label={title + " · " + names.join(", ")}
      heading={title}
    >
      <span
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
          const Icon = wild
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
              className="flex h-14 w-10 shrink-0 flex-col overflow-hidden rounded-md border border-white/80 bg-[#fff8e6] text-sm font-black leading-none text-[#241f17] shadow-md"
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
                <Icon size={14} />
                {card.value}M
              </span>
            </span>
          );
        })}
      </span>
    </CardPreview>
  );
}
