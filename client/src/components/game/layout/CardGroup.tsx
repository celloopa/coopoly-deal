import { useEffect, useRef, useState, type CSSProperties, type HTMLAttributes } from "react";
import { CardPreview } from "./BankGroup";
import { Check, House, Hotel, Sparkles, Building2 } from "lucide-react";
import { GameCard } from "../../cards/GameCard";
import {
  CardType,
  PROPERTY_COLOR_HEX,
  PropertyColor,
  type Card,
} from "../../../types/game";
import { useGameStore } from "../../../hooks/useGameStore";

interface Props {
  owner: string;
  title: string;
  cards: Card[];
  color: PropertyColor;
  compact?: boolean;
  cardWidth?: number;
  tableScale?: number;
  complete?: boolean;
  consolidated?: boolean;
  unfolded?: boolean;
  rent: number;
  names: string[];
}

export function PartialSet({
  enabled,
  ...props
}: HTMLAttributes<HTMLDivElement> & { enabled: boolean }) {
  return <div {...props} data-partial-set={enabled || undefined} />;
}

export function PartialCard({
  index,
  count,
  ...props
}: HTMLAttributes<HTMLDivElement> & { index: number; count: number }) {
  const card = useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = useState(false);
  const buried = index < count - 1;
  const front = buried && pinned;

  useEffect(() => {
    if (!front) return;
    function outside(event: PointerEvent) {
      if (!card.current?.contains(event.target as Node)) setPinned(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      card.current?.setAttribute("data-dismissed", "");
      setPinned(false);
    }
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape);
    };
  }, [front]);

  return (
    <div
      {...props}
      ref={card}
      className="deal-stack-card"
      style={{ "--stack-index": index } as CSSProperties}
      data-stack-front={front || undefined}
      onPointerLeave={(event) => event.currentTarget.removeAttribute("data-dismissed")}
      onClick={buried ? () => setPinned(true) : undefined}
    />
  );
}

// Only compact completed sets need a preview.
export function CardGroup({
  owner,
  title,
  cards,
  color,
  compact,
  cardWidth,
  tableScale = 1,
  complete,
  consolidated,
  unfolded,
  rent,
  names,
}: Props) {
  const soc = useGameStore((s) => s.useSocialistTheme);
  if (!cards.length) return null;
  const resolvedWidth = cardWidth ?? (compact ? 76 : 90);
  const stackStep = compact ? 30 : Math.round(resolvedWidth * 0.32);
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

  const visibleCards = unfolded && cards.map((card, index) => (
    <div key={card.id} data-inspect-card role="img" aria-label={names[index]}>
      {face(card, resolvedWidth)}
    </div>
  ));

  const accent = PROPERTY_COLOR_HEX[color];
  if (!complete) {
    if (unfolded) {
      return (
        <div
          role="group"
          aria-label={title}
          className={`flex flex-wrap [--property-name-wrap:normal] [--property-name-case:none] ${
            cards.length > 1 ? "gap-1.5" : "gap-2"
          }`}
        >
          {visibleCards}
        </div>
      );
    }

    return (
      <PartialSet
        enabled={cards.length > 1}
        role="group"
        aria-label={title}
        style={{ "--stack-step": `${stackStep}px` } as CSSProperties}
        className="deal-loose [--property-name-wrap:normal] [--property-name-case:none]"
      >
        {cards.map((card, index) => (
          <PartialCard
            key={card.id}
            data-compact-buried={(compact && index < cards.length - 1) || undefined}
            index={index}
            count={cards.length}
            data-inspect-card
            role="img"
            aria-label={names[index]}
          >
            {face(card, resolvedWidth)}
          </PartialCard>
        ))}
      </PartialSet>
    );
  }

  const lightBand =
    color === PropertyColor.LightBlue || color === PropertyColor.Yellow;
  const bandInk = lightBand ? "#16140e" : "#ffffff";
  const frameStyle = {
    borderColor: `color-mix(in srgb, ${accent} 72%, rgba(255,255,255,0.22))`,
    background: `color-mix(in srgb, ${accent} 16%, var(--surface-inset))`,
  };
  const chipSize = (px: number) => Math.round(px * (1 + (tableScale - 1) / 2));
  const header = (
    <span
      className="flex items-center justify-between gap-2 px-2 py-1 text-xs font-bold"
      style={{
        background: accent,
        color: bandInk,
        boxShadow: "inset 0 1px 0 rgba(255,255,255,0.2), inset 0 -1px 0 rgba(0,0,0,0.2)",
      }}
    >
      <Check size={chipSize(14)} strokeWidth={2.75} />
      <strong className="text-sm font-extrabold tabular-nums" style={tableScale > 1 ? { fontSize: chipSize(14) } : undefined}>${rent}M</strong>
    </span>
  );
  if (unfolded) {
    return (
      <div
        role="group"
        aria-label={title + " · Rent $" + rent + "M"}
        className="overflow-hidden rounded-[var(--r-button)] border shadow-sm"
        style={frameStyle}
      >
        {header}
        <div className="flex flex-wrap gap-1.5 p-1.5 [--property-name-wrap:normal] [--property-name-case:none]">
          {visibleCards}
        </div>
      </div>
    );
  }

  return (
    <CardPreview
      owner={owner}
      cards={cards}
      color={color}
      label={title + " · Rent $" + rent + "M · " + names.join(", ")}
      heading={title}
    >
      {consolidated ? (
        <span
          className="block overflow-hidden rounded-[var(--r-button)] border text-(--ink-primary) shadow-sm"
          style={frameStyle}
        >
          {header}
          <span className="flex divide-x divide-(--surface-hairline) text-(--ink-secondary)">
            {cards.map((card) => {
              const Icon =
                card.type === CardType.House
                  ? House
                  : card.type === CardType.Hotel
                    ? Hotel
                    : card.type === CardType.PropertyWildcard
                      ? Sparkles
                      : Building2;
              return (
                <span
                  key={card.id}
                  className="flex min-w-8 flex-1 flex-col items-center gap-1 py-1 text-xs font-bold"
                  style={tableScale > 1 ? {
                    minWidth: chipSize(32),
                    paddingBlock: chipSize(4),
                    fontSize: chipSize(12),
                  } : undefined}
                >
                  <Icon size={chipSize(13)} />
                  {card.value}M
                </span>
              );
            })}
          </span>
        </span>
      ) : (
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
      )}
    </CardPreview>
  );
}
