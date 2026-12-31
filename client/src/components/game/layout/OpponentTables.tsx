import { createPortal } from "react-dom";
import { useEffect, useState, type ReactNode } from "react";
import {
  Check,
  House,
  Hotel,
  Sparkles,
  Zap,
  Landmark,
  ChevronDown,
  Columns2,
  Layers3,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { useGameStore } from "../../../hooks/useGameStore";
import { useI18n } from "../../../i18n";
import {
  CardType,
  PropertyColor,
  PROPERTY_COLOR_HEX,
  SET_SIZE,
  getCardTypeLabel,
  getPropertyColorLabel,
  getPropertyName,
  isSetComplete,
  type Card,
  type ClientPlayer,
} from "../../../types/game";

interface Props {
  players: Pick<ClientPlayer, "id" | "name" | "properties" | "bank">[];
  highlight?: string | null;
  focusPlayer?: (id: string) => void;
}

// A read-only view. Never mount drag targets or use private hand data here.
export function OpponentTables({ players, highlight, focusPlayer }: Props) {
  const { t } = useI18n();
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const soc = useGameStore((s) => s.useSocialistTheme);
  const colorName = (color: PropertyColor) =>
    getPropertyColorLabel(t, color, soc);
  const [selected, setSelected] = useState<string | null>(null);
  function label(card: Card) {
    const name =
      card.type === CardType.Property && card.name
        ? getPropertyName(card.name, soc)
        : [
            getCardTypeLabel(t, card.type, soc),
            card.colors?.map(colorName).join("/"),
          ]
            .filter(Boolean)
            .join(" ");
    return name + " · " + card.value + "M";
  }

  function miniCard(card: Card, setColor?: PropertyColor) {
    const wild = card.type === CardType.PropertyWildcard;
    const colors =
      wild && card.colors?.length ? card.colors : setColor ? [setColor] : [];
    const Icon = wild
      ? Sparkles
      : card.type === CardType.House
        ? House
        : card.type === CardType.Hotel
          ? Hotel
          : card.type === CardType.Property
            ? Landmark
            : card.type === CardType.Money
              ? null
              : Zap;
    const active = selected === card.id;
    return (
      <button
        key={card.id}
        type="button"
        title={label(card)}
        aria-label={label(card)}
        aria-pressed={active}
        onClick={() => setSelected(active ? null : card.id)}
        className={`flex w-7 shrink-0 cursor-pointer flex-col items-center overflow-hidden rounded-[4px] border border-white/60 bg-[#fff7e6] text-[11px] font-extrabold text-[#251e15] shadow-sm hover:ring-2 hover:ring-white/60 aria-pressed:ring-2 aria-pressed:ring-amber-300 ${setColor ? "h-10" : "h-7"}`}
      >
        <span
          className="flex h-2 w-full shrink-0"
          style={{ background: `var(--m-${card.value}, #b8b8b8)` }}
        >
          {colors.map((c) => (
            <span
              key={c}
              className="flex-1"
              style={{ background: PROPERTY_COLOR_HEX[c] }}
            />
          ))}
        </span>
        <span className="flex flex-1 flex-col items-center justify-center leading-none tabular-nums">
          {setColor && Icon && <Icon size={12} className="mb-0.5" />}
          {card.value}M
        </span>
      </button>
    );
  }

  return (
    <div
      className="grid shrink-0 items-start gap-2 text-[#f5ead0]"
      style={{
        gridTemplateColumns:
          "repeat(auto-fit,minmax(min(100%, clamp(138px, 19vw, 228px)),1fr))",
      }}
    >
      {players.map((p) => (
        <section
          key={p.id}
          aria-label={p.name}
          className={`min-w-0 rounded-xl border bg-black/20 p-2 ${highlight === p.id ? "border-amber-300/70" : "border-white/10"}`}
        >
          <div className="flex flex-wrap items-center gap-x-2 text-sm font-bold">
            <button
              type="button"
              aria-expanded={!collapsed.includes(p.id)}
              onClick={() =>
                setCollapsed((ids) =>
                  ids.includes(p.id)
                    ? ids.filter((id) => id !== p.id)
                    : [...ids, p.id],
                )
              }
              className="flex min-h-8 min-w-[50%] flex-1 cursor-pointer items-center gap-1 hover:text-amber-200"
            >
              <ChevronDown
                size={15}
                className={
                  collapsed.includes(p.id) ? "-rotate-90 shrink-0" : "shrink-0"
                }
              />
              <span className="truncate">{p.name}</span>
            </button>
            {focusPlayer && (
              <button
                type="button"
                className="cursor-pointer p-2 hover:text-amber-200"
                aria-label={p.name + " · " + t.game.table}
                onClick={() => focusPlayer(p.id)}
              >
                <Layers3 size={15} />
              </button>
            )}
            <span className="text-xs text-amber-200">
              {soc ? t.socialist.bank : t.common.bank} ·{" "}
              {p.bank.reduce((n, c) => n + c.value, 0)}M
            </span>
          </div>
          <div hidden={collapsed.includes(p.id)}>
            {p.bank.length > 0 && (
              <div className="my-1 flex flex-wrap gap-1">
                {p.bank.map((card) => miniCard(card))}
              </div>
            )}
            {!p.properties.length && (
              <span className="text-xs text-white/60">
                {t.game.noProperties}
              </span>
            )}
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              {p.properties.map((set) => (
                <div
                  key={set.cards[0]?.id ?? set.color}
                  className="mt-1 min-w-0 max-w-full"
                >
                  <div className="mb-1 flex items-center gap-1 text-xs font-semibold">
                    {colorName(set.color)}
                    {set.color !== PropertyColor.Unassigned && (
                      <span>
                        {set.cards.length}/{SET_SIZE[set.color]}
                      </span>
                    )}
                    {isSetComplete(set) && (
                      <Check
                        size={14}
                        className="text-emerald-300"
                        aria-label={t.finished.completeSets}
                      />
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {set.cards.map((card) => miniCard(card, set.color))}
                    {set.house && miniCard(set.house, set.color)}
                    {set.hotel && miniCard(set.hotel, set.color)}
                  </div>
                </div>
              ))}
            </div>
            {selected &&
              [
                ...p.bank,
                ...p.properties.flatMap((set) => [
                  ...set.cards,
                  set.house,
                  set.hotel,
                ]),
              ].map(
                (card) =>
                  card?.id === selected && (
                    <p
                      key={card.id}
                      role="status"
                      className="mt-2 break-words text-xs text-amber-200"
                    >
                      {label(card)}
                    </p>
                  ),
              )}
          </div>
        </section>
      ))}
    </div>
  );
}

export function OpponentView({
  players,
  highlight,
  children,
  focusPlayer,
  overview,
  toggle,
}: Props & {
  children: ReactNode;
  overview: boolean;
  toggle: () => void;
}) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!expanded) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [expanded]);
  if (!players.length) return children;
  const panel = (
    <div
      className={
        expanded
          ? "fixed inset-2 z-50 flex flex-col rounded-xl bg-[#191613] p-3 shadow-2xl"
          : "flex min-h-0 flex-1 flex-col"
      }
    >
      <div className="mb-1 flex shrink-0 items-center gap-2">
        <button
          type="button"
          aria-pressed={overview}
          onClick={() => {
            setExpanded(false);
            toggle();
          }}
          className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-white/80 aria-pressed:border-amber-200/40 aria-pressed:bg-amber-200/10 aria-pressed:text-amber-200"
        >
          <Columns2 size={14} />
          {t.ui.allOpponents}
        </button>
        {overview && (
          <button
            type="button"
            aria-label={t.game.table}
            aria-pressed={expanded}
            className="ms-auto cursor-pointer rounded-lg p-2 text-amber-200 hover:bg-white/10"
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
        )}
      </div>
      {overview ? (
        <div className="min-h-0 overflow-y-auto">
          <OpponentTables
            players={players}
            highlight={highlight}
            focusPlayer={(id) => {
              setExpanded(false);
              focusPlayer?.(id);
            }}
          />
        </div>
      ) : (
        children
      )}
    </div>
  );
  return expanded ? createPortal(panel, document.body) : panel;
}
