import { BankGroup } from "./BankGroup";
import { BankStack } from "./TableObjects";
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
import { useTableScale } from "../../../hooks/useLayout";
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
  horizontal?: boolean;
  asyncMode?: boolean;
  players: Pick<ClientPlayer, "id" | "name" | "properties" | "bank" | "connected" | "isBot">[];
  nextId?: string;
  waitingIds?: string[];
  highlight?: string | null;
}

function laneCardWidth(playerCount: number, scale: number) {
  const index = Math.max(0, Math.min(playerCount - 1, 4));
  const base = [108, 94, 96, 94, 90][index];
  const max = [156, 138, 140, 132, 126][index];
  return Math.round(base + (max - base) * (scale - 1) * 2);
}

function oneAway(set: ClientPlayer["properties"][number]) {
  return set.color !== PropertyColor.Unassigned &&
    set.cards.length === SET_SIZE[set.color] - 1;
}

function opponentLaneWidth(
  partialSets: ClientPlayer["properties"],
  completeSets: ClientPlayer["properties"],
  hasBank: boolean,
  collapsed: boolean,
  cardWidth: number,
  scale: number,
  unfoldPartials: boolean,
  unfoldCompletes: boolean,
) {
  if (collapsed) return Math.round(168 * scale);
  if (!partialSets.length && !completeSets.length && !hasBank) return Math.round(168 * scale);
  const partialWidth = unfoldPartials
    ? partialSets.reduce(
        (sum, set, i) =>
          sum +
          set.cards.length * cardWidth +
          // Every partial set shares the same 6px padding + 1px border frame for alignment.
          (set.cards.length > 1 ? (set.cards.length - 1) * 6 : 0) +
          14 +
          (i > 0 ? 16 : 0),
        0,
      )
    : partialSets.reduce(
        (sum, _set, i) => sum + cardWidth + 14 + (i > 0 ? 12 : 0),
        0,
      );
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
    Math.round((completeSets.length ? 188 : 176) * scale),
    Math.min(Math.round(440 * scale), contentWidth + Math.round(24 * scale)),
  );
}

// A read-only view. Never mount drag targets or use private hand data here.
export function OpponentTables({
  lanes,
  horizontal,
  asyncMode,
  players,
  highlight,
  nextId,
  waitingIds,
}: Props) {
  const { t } = useI18n();
  const tableScale = useTableScale();
  const scale = lanes ? tableScale : 1;
  const wide = scale >= 1.25;
  const cardWidth = lanes ? laneCardWidth(players.length, scale) : undefined;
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

  const rowScroll = Boolean(lanes || horizontal);
  const centerCards = Boolean(lanes && players.length <= 2);
  return (
    <div
      className={`shrink-0 text-(--ink-primary) ${
        lanes
          ? "flex h-full flex-nowrap items-stretch gap-2"
          : horizontal
            ? "flex h-full flex-nowrap items-stretch gap-1.5"
            : "grid items-stretch gap-1.5"
      }`}
      style={{
        gridTemplateColumns: rowScroll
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
            partialSets.length <= (wide ? 4 : 3) &&
            ((players.length <= 2 && partialCardCount <= 8) ||
              (players.length === 3 && partialSets.length <= 2 && partialCardCount <= 4) ||
              (wide && players.length <= 5 && partialSets.length <= 2 && partialCardCount <= 5)),
        );
        const unfoldCompletes = Boolean(
          lanes &&
            ((players.length <= 2 && totalSets <= 5) ||
              (players.length === 3 && completeSets.length <= 1 && totalSets <= 3) ||
              (wide && players.length <= 4 && completeSets.length <= 2)),
        );
        const isCollapsed = collapsed.includes(p.id);
        // Show the opponent's bank as a full card stack when there's room
        // (up to 4-player games = <=3 opponents, and board isn't crowded with sets).
        // Consolidate to the header pill for 5+ player games, collapsed lanes, or full boards.
        const showBankCard = Boolean(
          lanes &&
            !isCollapsed &&
            players.length <= 3 &&
            (players.length <= 2
              ? totalSets <= (wide ? 6 : 5)
              : totalSets <= (wide ? 4 : 3)),
        );
        const laneWidth = lanes
          ? opponentLaneWidth(
              partialSets,
              completeSets,
              p.bank.length > 0,
              isCollapsed,
              cardWidth!,
              scale,
              unfoldPartials,
              unfoldCompletes,
            )
          : undefined;
        const compact = laneWidth !== undefined && laneWidth < 215;
        const setCount = completeSets.length;
        const setLabel = `${setCount} ${setCount === 1 ? "set" : "sets"}`;
        const close = [
          ...new Set(
            partialSets.filter(oneAway).map((set) => set.color),
          ),
        ];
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
                // Cap scaled minimums at an equal share of the opponent rail.
                minWidth: scale > 1
                  ? `min(${laneWidth}px, calc((100cqw - ${(players.length - 1) * 8}px) / ${players.length}))`
                  : laneWidth,
                padding: scale > 1 ? Math.round(6 * scale) : undefined,
                flex: "1 0 0px",
                scrollSnapAlign: "start",
                height: "100%",
                overflowY: "auto",
              }),
              ...(horizontal && !lanes && {
                flex: players.length <= 2 ? "1 0 0px" : "0 0 min(46%, 220px)",
                minWidth: players.length <= 2 ? 0 : 164,
                scrollSnapAlign: "start",
                height: "100%",
                overflowY: "auto",
              }),
              borderColor: highlight === p.id ? "var(--accent)" : undefined,
            }}
            className={`${rowScroll ? "flex flex-col" : ""} deal-surface-card min-w-0 p-1.5 ${highlight === p.id ? "ring-1 ring-inset ring-amber-300/60" : ""}`}
          >
            <div
              className="flex shrink-0 items-center gap-1.5 text-sm font-bold"
              style={scale > 1 ? { fontSize: Math.round(14 + 5 * (scale - 1)) } : undefined}
            >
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
                {asyncMode && !p.isBot && p.connected && (
                  <span
                    title={
                      highlight === p.id || waitingIds?.includes(p.id)
                        ? "Online — actively moving"
                        : "Online now"
                    }
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300"
                  >
                    <span
                      className={`size-1.5 rounded-full bg-emerald-400 ${
                        highlight === p.id || waitingIds?.includes(p.id)
                          ? "motion-safe:animate-pulse"
                          : ""
                      }`}
                    />
                    {highlight === p.id || waitingIds?.includes(p.id) ? "Moving" : "Online"}
                  </span>
                )}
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
              {!showBankCard && (
                <span
                  data-deal-bank
                  className={
                    compact
                      ? "shrink-0 whitespace-nowrap [&_.lucide-landmark]:size-3 [&_span[aria-label]]:px-1 [&_span[aria-label]]:text-xs"
                      : wide ? "shrink-0 whitespace-nowrap [&_.text-sm]:text-base [&_.text-sm]:px-2"
                      : lanes ? "shrink-0 whitespace-nowrap" : undefined
                  }
                >
                  <BankGroup owner={p.name} cards={p.bank} />
                </span>
              )}
            </div>
            {!isCollapsed && (
              <div
                className={
                  lanes
                    ? centerCards
                      ? "my-auto flex flex-col items-center py-2"
                      : "mt-1 flex flex-col"
                    : "mt-1 flex flex-wrap items-start gap-2"
                }
              >
                {(lanes
                  ? [partialSets, completeSets]
                  : [[...partialSets, ...[...completeSets].sort((a, b) => a.cards.length - b.cards.length)]]
                ).map((sets, index) => {
                  const bankHere =
                    showBankCard &&
                    (index === 0
                      ? partialSets.length > 0 || completeSets.length === 0
                      : partialSets.length === 0 && completeSets.length > 0);
                  return (
                  <div
                    key={index}
                    className={
                      lanes
                        ? `flex w-full flex-wrap items-start ${centerCards ? "justify-center" : ""} ${index === 1 ? "gap-1.5" : unfoldPartials ? "gap-4" : "gap-3"} empty:hidden ${
                            index === 1 && partialSets.length > 0
                              ? "mt-3 border-t border-(--surface-hairline) pt-2.5"
                              : ""
                          }`
                        : "contents"
                    }
                  >
                    {bankHere && (
                      <div className="shrink-0 rounded-lg border border-transparent p-1.5 pt-5">
                        <BankStack
                          cards={p.bank}
                          owner={p.name}
                          isYou={false}
                          useSocialistTheme={soc}
                          cardWidth={cardWidth}
                          cardHeight={Math.round((cardWidth ?? 96) * 1.5)}
                        />
                      </div>
                    )}
                    {sets.map((set) => {
                      const isComplete = isSetComplete(set);
                      const nearComplete = !isComplete && oneAway(set);
                      const groupedUnfolded =
                        !isComplete && unfoldPartials && set.cards.length > 1;
                      const setAccent = PROPERTY_COLOR_HEX[set.color];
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
                          data-one-away={nearComplete || undefined}
                          className={`max-w-full ${!isComplete ? "rounded-lg border border-transparent p-1.5" : ""}`}
                          style={
                            nearComplete
                              ? {
                                  borderColor: `color-mix(in srgb, ${setAccent} 62%, transparent)`,
                                  background: `color-mix(in srgb, ${setAccent} 13%, transparent)`,
                                  boxShadow: `0 0 12px color-mix(in srgb, ${setAccent} 22%, transparent)`,
                                }
                              : groupedUnfolded
                                ? {
                                    borderColor: `color-mix(in srgb, ${setAccent} 34%, transparent)`,
                                    background: `color-mix(in srgb, ${setAccent} 8%, transparent)`,
                                  }
                                : undefined
                          }
                        >
                          {count && !isComplete && (
                            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold">
                              <span
                                className="size-2.5 rounded-sm ring-1 ring-white/25"
                                style={{
                                  background: setAccent,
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
                            tableScale={scale}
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
                  );
                })}
                {!p.properties.length && !p.bank.length && !showBankCard && (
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
            : "min-h-0 flex-1 snap-x snap-proximity overflow-x-auto overscroll-x-contain"
        }
      >
        {children}
      </div>
    </div>
  );
  return expanded ? createPortal(panel, document.body) : panel;
}
