import { BankGroup } from "./BankGroup";
import { ResponseBadge } from "./TableIndicators";
import { CardGroup } from "./CardGroup";
import { motion, useReducedMotion } from "framer-motion";
import { createPortal } from "react-dom";
import { useEffect, useState, type ReactNode } from "react";
import {
  ChevronDown,
  ArrowRightCircle,
  Hourglass,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { useGameStore } from "../../../hooks/useGameStore";
import { useI18n } from "../../../i18n";
import {
  CardType,
  PropertyColor,
  SET_SIZE,
  PROPERTY_COLOR_HEX,
  calculateRent,
  getCardTypeLabel,
  getPropertyColorLabel,
  getPropertyName,
  isSetComplete,
  type Card,
  type ClientPlayer,
} from "../../../types/game";

interface Props {
  lanes?: boolean;
  players: Pick<ClientPlayer, "id" | "name" | "properties" | "bank">[];
  nextId?: string;
  waitingIds?: string[];
  highlight?: string | null;
}

function laneCardWidth(playerCount: number) {
  if (playerCount <= 1) return 108;
  if (playerCount === 2) return 94;
  if (playerCount === 3) return 96;
  if (playerCount === 4) return 94;
  return 90;
}

function opponentLaneWidth(
  partialSets: ClientPlayer["properties"],
  completeSets: ClientPlayer["properties"],
  hasBank: boolean,
  collapsed: boolean,
  cardWidth: number,
  unfoldPartials: boolean,
  unfoldCompletes: boolean,
) {
  if (collapsed) return 168;
  if (!partialSets.length && !completeSets.length && !hasBank) return 168;
  const partialWidth = unfoldPartials
    ? partialSets.reduce(
        (sum, set, i) =>
          sum +
          set.cards.length * cardWidth +
          Math.max(0, set.cards.length - 1) * 8 +
          (i > 0 ? 12 : 0),
        0,
      )
    : partialSets.length * cardWidth + Math.max(0, partialSets.length - 1) * 12;
  const completeWidth = unfoldCompletes
    ? completeSets.reduce((max, set) => {
        const count =
          set.cards.length + (set.house ? 1 : 0) + (set.hotel ? 1 : 0);
        return Math.max(
          max,
          count * cardWidth + Math.max(0, count - 1) * 6 + 16,
        );
      }, 0)
    : 0;
  const contentWidth = Math.max(partialWidth, completeWidth);
  return Math.max(
    completeSets.length ? 188 : 176,
    Math.min(440, contentWidth + 24),
  );
}

// A read-only view. Never mount drag targets or use private hand data here.
export function OpponentTables({
  lanes,
  players,
  highlight,
  nextId,
  waitingIds,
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
      className={`shrink-0 text-(--ink-primary) ${
        lanes
          ? "flex h-full flex-nowrap items-stretch gap-2"
          : "grid items-stretch gap-1.5"
      }`}
      style={{
        gridTemplateColumns: lanes
          ? undefined
          : "repeat(auto-fit,minmax(min(100%, clamp(148px, 23vw, 248px)),1fr))",
      }}
    >
      {players.map((p) => {
        const completeSets = p.properties.filter(isSetComplete);
        const partialSets = p.properties.filter((set) => !isSetComplete(set));
        const partialCardCount = partialSets.reduce((sum, s) => sum + s.cards.length, 0);
        const totalSets = partialSets.length + completeSets.length;
        const unfoldPartials = Boolean(
          lanes &&
            ((players.length <= 2 && partialCardCount <= 8) ||
              (players.length === 3 && partialSets.length <= 2 && partialCardCount <= 4)),
        );
        const unfoldCompletes = Boolean(
          lanes &&
            ((players.length <= 2 && totalSets <= 5) ||
              (players.length === 3 && completeSets.length <= 1 && totalSets <= 3)),
        );
        const isCollapsed = collapsed.includes(p.id);
        const cardWidth = lanes ? laneCardWidth(players.length) : undefined;
        const laneWidth = lanes
          ? opponentLaneWidth(
              partialSets,
              completeSets,
              p.bank.length > 0,
              isCollapsed,
              cardWidth!,
              unfoldPartials,
              unfoldCompletes,
            )
          : undefined;
        const compact = laneWidth !== undefined && laneWidth < 215;
        const setCount = completeSets.length;
        const setLabel = `${setCount} ${setCount === 1 ? "set" : "sets"}`;
        const close = [
          ...new Set(
            partialSets
              .filter(
                (set) =>
                  set.color !== PropertyColor.Unassigned &&
                  set.cards.length === SET_SIZE[set.color] - 1,
              )
              .map((set) => set.color),
          ),
        ];
        const colors = close.map(
          (c) => `color-mix(in srgb, ${PROPERTY_COLOR_HEX[c]} 82%, white)`,
        );
        const outline =
          colors.length > 1
            ? `linear-gradient(135deg, ${colors.join(", ")})`
            : colors[0];
        return (
          <motion.section
            layout={reduceMotion ? false : "position"}
            transition={{ duration: 0.18, ease: "easeOut" }}
            key={p.id}
            data-deal-player={p.id}
            aria-label={p.name}
            aria-description={
              close.length
                ? "One card away: " + close.map(colorName).join(", ")
                : undefined
            }
            style={{
              ...(laneWidth !== undefined && {
                minWidth: laneWidth,
                flex: "1 0 0px",
                scrollSnapAlign: "start",
                height: "100%",
                overflowY: "auto",
              }),
              ...(outline && {
                borderWidth: 2,
                borderTopWidth: 3,
                borderColor: "transparent",
                background: `linear-gradient(var(--surface-tray-elevated), var(--surface-tray-elevated)) padding-box, ${outline} border-box`,
              }),
            }}
            className={`${lanes ? "flex flex-col" : ""} deal-surface-card min-w-0 p-1.5 ${highlight === p.id ? "ring-1 ring-inset ring-amber-300/60" : ""}`}
          >
            <div className="flex shrink-0 items-center gap-1.5 text-sm font-bold">
              <button
                type="button"
                aria-expanded={!isCollapsed}
                onClick={() =>
                  setCollapsed((ids) =>
                    ids.includes(p.id)
                      ? ids.filter((id) => id !== p.id)
                      : [...ids, p.id],
                  )
                }
                className="flex min-h-8 min-w-0 flex-1 cursor-pointer items-center gap-1 hover:text-amber-200"
              >
                <ChevronDown
                  size={15}
                  className={
                    isCollapsed
                      ? "-rotate-90 shrink-0"
                      : "shrink-0"
                  }
                />
                <span className="truncate">{p.name}</span>
                {waitingIds?.includes(p.id) ? (
                  <ResponseBadge />
                ) : (
                  nextId === p.id && (
                    <ArrowRightCircle
                      role="img"
                      aria-label={t.common.next}
                      className="shrink-0 text-emerald-300"
                      size={16}
                    />
                  )
                )}
              </button>
              {laneWidth !== undefined && (
                <span
                  className="shrink-0 font-mono text-xs font-normal whitespace-nowrap text-(--ink-muted)"
                  title={setLabel}
                >
                  {compact ? (
                    <>
                      <span aria-hidden>{setCount}s</span>
                      <span className="sr-only">{setLabel}</span>
                    </>
                  ) : setLabel}
                </span>
              )}
              <span
                data-deal-bank
                className={
                  compact
                    ? "shrink-0 whitespace-nowrap [&_.lucide-landmark]:size-3 [&_span[aria-label]]:px-1 [&_span[aria-label]]:text-xs"
                    : lanes ? "shrink-0 whitespace-nowrap" : undefined
                }
              >
                <BankGroup owner={p.name} cards={p.bank} />
              </span>
            </div>
            {!isCollapsed && (
              <div
                className={
                  lanes
                    ? "mt-1 flex flex-col"
                    : "mt-1 flex flex-wrap items-start gap-2"
                }
              >
                {(lanes
                  ? [partialSets, completeSets]
                  : [[...partialSets, ...[...completeSets].sort((a, b) => a.cards.length - b.cards.length)]]
                ).map((sets, index) => (
                  <div
                    key={index}
                    className={
                      lanes
                        ? `flex w-full flex-wrap items-start ${index === 0 ? "gap-3" : "gap-1.5"} empty:hidden ${
                            index === 1 && partialSets.length > 0
                              ? "mt-3 border-t border-(--surface-hairline) pt-2.5"
                              : ""
                          }`
                        : "contents"
                    }
                  >
                    {sets.map((set) => {
                      const isComplete = isSetComplete(set);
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
                        <div
                          key={cards[0]?.id ?? set.color}
                          data-deal-color={set.color}
                          className="max-w-full"
                        >
                          {count && !isComplete && (
                            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold">
                              <span
                                className="size-2.5 rounded-sm"
                                style={{
                                  background: PROPERTY_COLOR_HEX[set.color],
                                }}
                              />
                              <span className="font-mono text-(--ink-secondary)">{count}</span>
                              <strong
                                aria-label={`Rent $${calculateRent(set)}M`}
                                className="rounded bg-(--surface-inset) px-1.5 py-0.5 text-(--ink-rent) tabular-nums"
                              >
                                ${calculateRent(set)}M
                              </strong>
                            </div>
                          )}
                          <CardGroup
                            unfolded={isComplete ? unfoldCompletes : unfoldPartials}
                            compact={!lanes}
                            cardWidth={cardWidth}
                            title={colorName(set.color) + count}
                            color={set.color}
                            complete={isComplete}
                            consolidated={isComplete}
                            rent={calculateRent(set)}
                            owner={p.name}
                            cards={cards}
                            names={cards.map(label)}
                          />
                        </div>
                      );
                    })}
                  </div>
                ))}
                {!p.properties.length && !p.bank.length && (
                  <span className="text-xs text-(--ink-muted)">
                    {t.game.noProperties}
                  </span>
                )}
              </div>
            )}
          </motion.section>
        );
      })}
    </div>
  );
}

export function OpponentView({
  desktop = false,
  expanded: controlledExpanded,
  onToggleExpand,
  players,
  waitingIds,
  children,
}: Pick<Props, "players" | "waitingIds"> & {
  desktop?: boolean;
  expanded?: boolean;
  onToggleExpand?: () => void;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const [internalExpanded, setInternalExpanded] = useState(false);
  const controlled = controlledExpanded !== undefined && !!onToggleExpand;
  const expanded = controlled ? controlledExpanded : internalExpanded;
  const toggleExpand = controlled
    ? onToggleExpand
    : () => setInternalExpanded((v) => !v);
  useEffect(() => {
    if (!expanded) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (controlled) onToggleExpand();
        else setInternalExpanded(false);
      }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [expanded, controlled, onToggleExpand]);
  if (!players.length) return children;
  const pendingNames = players
    .filter((player) => waitingIds?.includes(player.id))
    .map((player) => player.name);
  const waiting = pendingNames.length > 0;
  const showInlineExpand = !desktop && (!controlled || expanded);

  const panel = (
    <div
      className={
        expanded
          ? "fixed inset-2 z-50 flex flex-col rounded-xl deal-surface-popover p-3 shadow-2xl"
          : "flex min-h-0 flex-1 flex-col"
      }
    >
      {(waiting || showInlineExpand) && (
        <div className="mb-1 flex shrink-0 items-center gap-2">
          {waiting && (
            <div
              role="status"
              aria-atomic="true"
              className="flex min-w-0 flex-1 flex-wrap items-center justify-center gap-x-3 rounded-lg bg-amber-300 px-2 py-1 text-center text-[#281900] shadow-md"
            >
              <strong className="inline-flex items-center gap-1.5 text-lg font-black leading-tight tracking-wide sm:text-xl">
                <Hourglass aria-hidden size={18} />
                {t.game.waitingOn}
              </strong>
              <span className="max-h-16 min-w-0 overflow-y-auto text-base font-bold leading-tight wrap-anywhere">
                {pendingNames.join(" · ")}
              </span>
            </div>
          )}
          {showInlineExpand && (
            <button
              type="button"
              aria-label={t.game.table}
              aria-pressed={expanded}
              className="ml-auto cursor-pointer rounded-lg p-2 text-amber-200 hover:bg-white/10"
              onClick={toggleExpand}
            >
              {expanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
          )}
        </div>
      )}
      <div
        tabIndex={desktop ? 0 : undefined}
        className={
          desktop
            ? "@container min-h-0 flex-1 snap-x snap-proximity overflow-x-auto overscroll-x-contain"
            : "min-h-0 overflow-y-auto"
        }
      >
        {children}
      </div>
    </div>
  );
  return expanded ? createPortal(panel, document.body) : panel;
}
