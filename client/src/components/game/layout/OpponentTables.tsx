import { CardGroup } from "./CardGroup";
import { motion, useReducedMotion } from "framer-motion";
import { createPortal } from "react-dom";
import { useEffect, useState, type ReactNode } from "react";
import {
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
  nextId?: string;
  highlight?: string | null;
  focusPlayer?: (id: string) => void;
}

// A read-only view. Never mount drag targets or use private hand data here.
export function OpponentTables({
  players,
  highlight,
  nextId,
  focusPlayer,
}: Props) {
  const { t } = useI18n();
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const soc = useGameStore((s) => s.useSocialistTheme);
  const colorName = (color: PropertyColor) =>
    getPropertyColorLabel(t, color, soc);
  const reduceMotion = useReducedMotion();
  function label(card: Card) {
    if (
      card.type === CardType.PropertyWildcard &&
      (card.colors?.length ?? 0) > 2
    ) {
      return "Wild · " + card.value + "M";
    }
    const name =
      card.type === CardType.Property && card.name
        ? getPropertyName(card.name, soc)
        : [
            getCardTypeLabel(t, card.type, soc),
            card.colors && card.colors.length <= 2
              ? card.colors.map(colorName).join("/")
              : undefined,
          ]
            .filter(Boolean)
            .join(" ");
    return name + " · " + card.value + "M";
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
        <motion.section
          layout={reduceMotion ? false : "position"}
          transition={{ duration: 0.22 }}
          key={p.id}
          aria-label={p.name}
          className={`min-w-0 rounded-xl border bg-black/20 p-2 ${highlight === p.id ? "border-amber-300/70" : "border-white/10"}`}
        >
          {nextId === p.id && (
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
              {t.common.next}
            </div>
          )}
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
          {!collapsed.includes(p.id) && (
            <div className="mt-1 flex flex-wrap items-start gap-1.5">
              {p.properties.map((set) => {
                const cards = [
                  ...set.cards,
                  ...(set.house ? [set.house] : []),
                  ...(set.hotel ? [set.hotel] : []),
                ];
                const count =
                  set.color === PropertyColor.Unassigned
                    ? ""
                    : " " + set.cards.length + "/" + SET_SIZE[set.color];
                return (
                  <CardGroup
                    key={cards[0]?.id ?? set.color}
                    title={colorName(set.color) + count}
                    color={set.color}
                    complete={isSetComplete(set)}
                    owner={p.name}
                    cards={cards}
                    names={cards.map(label)}
                  />
                );
              })}
              {p.bank.length > 0 && (
                <CardGroup
                  title={soc ? t.socialist.bank : t.common.bank}
                  cards={p.bank}
                  owner={p.name}
                  names={p.bank.map(label)}
                />
              )}
              {!p.properties.length && (
                <span className="text-xs text-white/60">
                  {t.game.noProperties}
                </span>
              )}
            </div>
          )}
        </motion.section>
      ))}
    </div>
  );
}

export function OpponentView({
  players,
  highlight,
  nextId,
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
            nextId={nextId}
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
