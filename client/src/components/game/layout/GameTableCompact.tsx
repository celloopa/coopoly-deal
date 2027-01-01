import { TurnClock } from "../TurnClock";
import { MovesLeft } from "../MovesLeft";
import { OpponentTables, OpponentView } from "./OpponentTables";
// GameTableCompact — mobile/tablet layout (<1024px).
// Mirrors the design's MockupGameMobile: vertical flow.
//
//   TopBar (44)
//   Opponent rail compact (64)
//   Opponent tables (flex:1, horizontal-scroll if many sets)
//   You-strip (deck/discard counts | Your Turn pill | End Turn)
//   Your sets+bank gold platter (compact)
//   DragPeekHand (~152)

import { useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Maximize2, Minimize2 } from "lucide-react";
import { useHaptics } from "../../../hooks/useHaptics";
import type {
  ClientGameState,
  Card,
} from "../../../types/game";
import {
  TurnPhase,
  CardType,
  PropertyColor,
  isSetComplete,
  getCardTypeLabel,
  getPropertyName,
} from "../../../types/game";
import { useI18n } from "../../../i18n";
import {
  OpponentRail,
} from "./Chrome";

import { PlayerBoard, completeSetsCount } from "./PlayerBoard";
import { CardHand } from "../CardHand";
import { PrimaryButton } from "../../ui/Button";
import {
  useGameTableState,
  makePlayerBoardHandlers,
} from "./useGameTableState";

interface GameTableCompactProps {
  waitingIds: string[];
  paused: boolean;
  timeLeft: number | null;
  gameState: ClientGameState;
  playerId: string;
  draggingCard: Card | null;
  selectedCard: Card | null;
  shakingCardId: string | null;
  needsDiscard: boolean;
  onPlayToBank: (cardId: string) => void;
  onPlayToProperty: (cardId: string, color: PropertyColor) => void;
  onRainbowDrop: (card: Card) => void;
  onWildcardClick: (card: Card, currentColor: PropertyColor) => void;
  onRearrangeProperty?: (
    cardId: string,
    toColor: PropertyColor,
    createNewSet?: boolean,
  ) => void;
  onCardClick: (card: Card) => void;
  onConfirmCard?: (card: Card) => void;
  onCancelSelection?: () => void;
  onPlayAction: (payload: Record<string, unknown>) => void;
  onEndTurn: () => void;
  setDraggingCard: (card: Card | null) => void;
  /** Unified drop callback for pointer-drag onto property sets. */
  onDropToProperty?: (card: Card, color: PropertyColor) => void;
  /** Unified drop callback for pointer-drag onto "new set" zone. */
  onCreateNewSet?: (card: Card) => void;
  peekResetSignal?: number | string | null;
}

export function GameTableCompact({
  waitingIds,
  paused,
  timeLeft,
  gameState,
  playerId,
  draggingCard,
  selectedCard,
  shakingCardId,
  needsDiscard,
  onPlayToBank,
  onPlayToProperty,

  onWildcardClick,
  onRearrangeProperty,
  onCardClick,
  onConfirmCard,
  onCancelSelection,
  onPlayAction,
  onEndTurn,
  setDraggingCard,
  onDropToProperty: onDropToPropertyCb,
  onCreateNewSet: onCreateNewSetCb,
  peekResetSignal = null,
}: GameTableCompactProps) {
  const { t } = useI18n();
  const {
    me,
    opponents,
    visibleOpponents,
    selectedOppIds,
    isAllSelected,
    selectAll,
    togglePlayer,
    seatPlayers,
    myPosition,
    nextId,
    allowDuplicateSets,
    deckCount,
    discardCount,
    isMyTurn,
    useSocialistTheme,
    setToast,
  } = useGameTableState(gameState, playerId);

  const yourTableRef = useRef<HTMLDivElement | null>(null);
  const [oppExpanded, setOppExpanded] = useState(false);

  const turnPhase = gameState.turn?.phase;
  const cardsPlayed = gameState.turn?.cardsPlayed ?? 0;
  const currentTurnPlayer = gameState.players.find(
    (p) => p.id === gameState.turn?.playerId,
  );

  const { haptic } = useHaptics();
  const responding = turnPhase === TurnPhase.ActionPending;
  const canActNow = isMyTurn && !responding;
  const handTurnKey = `${gameState.turn?.playerId ?? ""}:${responding ? "r" : "p"}:${gameState.turnHistory?.length ?? 0}`;
  const [handOverride, setHandOverride] = useState<{ key: string; open: boolean } | null>(null);
  const handExpanded = handOverride?.key === handTurnKey ? handOverride.open : canActNow;
  const setHandExpanded = (open: boolean) => setHandOverride({ key: handTurnKey, open });
  const armed = isMyTurn && !responding && !needsDiscard && !draggingCard
    ? selectedCard : null;
  const confirmCard = isMyTurn && !responding && !draggingCard ? selectedCard : null;
  const confirmCardLabel = confirmCard
    ? confirmCard.type === CardType.Money
      ? `$${confirmCard.value}M`
      : confirmCard.type === CardType.Property && confirmCard.name
        ? getPropertyName(confirmCard.name, useSocialistTheme)
        : getCardTypeLabel(t, confirmCard.type, useSocialistTheme)
    : "";
  const canBankConfirmCard = Boolean(
    confirmCard &&
      !needsDiscard &&
      confirmCard.value > 0 &&
      confirmCard.type !== CardType.Property &&
      confirmCard.type !== CardType.PropertyWildcard,
  );
  const canPlayConfirmCard = Boolean(
    confirmCard &&
      !needsDiscard &&
      confirmCard.type !== CardType.Money &&
      confirmCard.type !== CardType.JustSayNo,
  );
  const canDragToTable = Boolean(
    draggingCard &&
      draggingCard.type !== CardType.Money &&
      draggingCard.type !== CardType.Property &&
      draggingCard.type !== CardType.PropertyWildcard &&
      draggingCard.type !== CardType.JustSayNo &&
      draggingCard.type !== CardType.House &&
      draggingCard.type !== CardType.Hotel,
  );
  const draggingLabel = draggingCard
    ? getCardTypeLabel(t, draggingCard.type, useSocialistTheme)
    : "";
  const confirmPrompt = confirmCard
    ? needsDiscard
      ? `Discard ${confirmCardLabel}?`
      : canPlayConfirmCard
        ? `Play ${confirmCardLabel}?`
        : `Bank ${confirmCardLabel}?`
    : "";
  const property = armed?.type === CardType.Property || armed?.type === CardType.PropertyWildcard;
  const canStartSet = property && (armed.type === CardType.PropertyWildcard ||
    !me?.properties.some(set => set.color === armed.colors?.[0] && !isSetComplete(set)));

  // Reuse the actual drop cells so tapping and dragging target the same board.
  useLayoutEffect(() => {
    const board = yourTableRef.current;
    if (!board || !armed || !me) return;
    const cells = Array.from(board.querySelectorAll<HTMLElement>("[data-touch-drop]"));
    const setCells = cells.filter(el => el.dataset.touchDrop?.startsWith("set:"));
    const eligible = cells.filter(el => {
      const target = el.dataset.touchDrop;
      if (target === "bank") return !property && armed.value > 0;
      if (target === "new-set") return canStartSet;
      const set = me.properties[setCells.indexOf(el)];
      if (!set || set.color === PropertyColor.Unassigned) return false;
      if (property) return !isSetComplete(set) && armed.colors?.includes(set.color);
      if (!isSetComplete(set) || set.color === PropertyColor.Utility || set.color === PropertyColor.Railroad) return false;
      if (armed.type === CardType.House) return !set.house;
      return armed.type === CardType.Hotel && !set.hotel && (!gameState.settings.requireHouseBeforeHotel || !!set.house);
    });
    for (const el of eligible) el.dataset.touchDropActive = "true";
    return () => { for (const el of eligible) delete el.dataset.touchDropActive; };
  }, [armed, canStartSet, me, property, gameState.settings.requireHouseBeforeHotel]);

  const tapDestination = (event: React.MouseEvent) => {
    if (!armed) return;
    const cell = (event.target as HTMLElement).closest<HTMLElement>("[data-touch-drop-active]");
    if (!cell) return;
    event.stopPropagation();
    const target = cell.dataset.touchDrop;
    if (target === "bank") onPlayToBank(armed.id);
    else if (target === "new-set") onCreateNewSetCb?.(armed);
    else if (target?.startsWith("set:")) {
      const color = target.slice(4) as PropertyColor;
      if (property) onDropToPropertyCb?.(armed, color);
      else onPlayAction({ action: armed.type, cardId: armed.id, setColor: color });
    }
    haptic("play");
    onCancelSelection?.();
  };

  const boardHandlers = me
    ? makePlayerBoardHandlers({
        me,
        onPlayToBank,
        onPlayToProperty,
        onPlayAction,
        setToast,
        setDraggingCard,
      })
    : null;

  return (
    <div data-compact-game
      style={{
        position: "absolute",
        top: 48, // below TopBar
        left: 0,
        right: 0,
        bottom: 0,
        overflowY: "auto",
        display: "flex",
        flexDirection: "column",
        zIndex: 4,
      }}
    >
      {/* 1. Opponent rail */}
      <OpponentRail
        players={seatPlayers} myPosition={myPosition}
        selectedOppIds={selectedOppIds}
        isAllSelected={isAllSelected}
        onSelectAll={selectAll}
        onSelect={togglePlayer}
        leadingAction={opponents.length > 0 ? (
          <button
            type="button"
            aria-label={t.game.table}
            aria-pressed={oppExpanded}
            onClick={() => setOppExpanded((v) => !v)}
            className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-full border border-(--surface-hairline) bg-(--surface-inset) text-(--ink-secondary) hover:text-(--accent)"
          >
            {oppExpanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          </button>
        ) : undefined}
        compact
        asyncMode={gameState.settings.asyncMode}
      />

      {/* 2. Opponent tables */}
      <div
        data-table-panel
        data-touch-drop={canDragToTable ? "action" : undefined}
        onClick={() => {
          if (handExpanded && !armed && !draggingCard) {
            setHandExpanded(false);
          }
        }}
        className={
          canDragToTable
            ? "relative rounded-xl border border-dashed border-amber-300/60 bg-amber-300/8 transition-colors"
            : "relative"
        }
        style={{
          flex: 1,
          minHeight: 185,
          margin: "2px 6px 0",
          padding: "4px 6px",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {canDragToTable && (
          <div className="pointer-events-none absolute inset-x-0 bottom-2 z-20 flex justify-center">
            <span className="rounded-full border border-amber-300/60 bg-[#1a150b]/95 px-3 py-1 text-xs font-extrabold text-(--accent) shadow-lg">
              Drop here to play {draggingLabel}
            </span>
          </div>
        )}
        <OpponentView
          players={opponents}
          waitingIds={waitingIds}
          expanded={oppExpanded}
          onToggleExpand={() => setOppExpanded((v) => !v)}
        >
          <OpponentTables
            horizontal
            asyncMode={gameState.settings.asyncMode}
            players={visibleOpponents}
            waitingIds={waitingIds}
            nextId={nextId}
            highlight={gameState.turn?.playerId}
          />
        </OpponentView>
      </div>

      <div data-platter={me ? true : undefined} data-deal-player={me?.id} className="deal-surface-tray shrink-0">
        <div className="flex items-center justify-between gap-2 border-b border-(--surface-hairline) px-2.5 py-1">
          <div className="shrink-0 font-mono text-[11px] leading-tight text-(--ink-muted)">
            <div>{t.game.deck} {deckCount}</div>
            <div>{t.game.discardPile} {discardCount}</div>
          </div>
          <div className="flex min-w-0 flex-wrap items-center justify-center gap-2">
            {isMyTurn ? (
              <MovesLeft limit={gameState.settings.movesPerTurn} played={cardsPlayed} />
            ) : (
              <span className="flex max-w-32 items-center gap-1.5 text-sm font-semibold text-(--ink-primary)">
                {gameState.settings.asyncMode &&
                  currentTurnPlayer &&
                  !currentTurnPlayer.isBot &&
                  currentTurnPlayer.connected && (
                    <span
                      title="Online — actively moving"
                      className="size-2 shrink-0 rounded-full bg-emerald-400 motion-safe:animate-pulse"
                    />
                  )}
                <span className="truncate">{currentTurnPlayer?.name}</span>
              </span>
            )}
            <TurnClock seconds={timeLeft} paused={paused} />
          </div>
          {isMyTurn && turnPhase !== TurnPhase.ActionPending && (
            <PrimaryButton onClick={onEndTurn} disabled={needsDiscard} size="sm">
              {t.game.endTurn}
            </PrimaryButton>
          )}
        </div>

        {me && (
          <div
            ref={yourTableRef}
            onClickCapture={tapDestination}
            className="flex flex-col overflow-hidden px-2"
          >
            <div className="flex items-center gap-2 border-b border-(--surface-hairline) px-1 py-0.5 text-sm">
              <strong className="truncate">{me.name}</strong>
              <span className="ml-auto shrink-0 font-mono text-[11px] text-(--ink-muted)">
                {completeSetsCount(me, allowDuplicateSets)}/{gameState.settings.setsToWin} sets
              </span>
              <span className="shrink-0 font-mono text-[11px] text-(--ink-muted)">
                {me.hand?.length ?? 0} {me.hand?.length === 1 ? "card" : "cards"}
              </span>
            </div>
            <div
              style={{
                maxHeight: 165,
                minHeight: 0,
                overflowX: "auto",
                overflowY: "auto",
                display: "flex",
                alignItems: "center",
                justifyContent: "flex-start",
                // Padding inside the scroll container so the cards' drop
                // shadows + selection rings don't get clipped at the
                // overflow boundary (overflow-x:auto also clips y).
                padding: "4px",
              }}
              className="scrollbar-hide"
            >
              <div style={{ margin: "auto" }}>
                <PlayerBoard
                  player={me}
                  isYou
                  isCurrentTurn={isMyTurn}
                  settings={gameState.settings}
                  draggingCard={draggingCard ?? (canStartSet ? armed : null)}
                  compact
                  onWildcardClick={onWildcardClick}
                  onRearrangeProperty={onRearrangeProperty}
                  onDragActiveChange={boardHandlers!.onDragActiveChange}
                />
              </div>
            </div>
          </div>
        )}

        <AnimatePresence initial={false}>
          {me && handExpanded && (
            <motion.div
              key="compact-hand"
              initial={{ opacity: 0, y: 48 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 48 }}
              transition={{ duration: 0.2, ease: [0.22, 0.9, 0.32, 1] }}
              className="relative border-t border-(--surface-hairline) pb-[max(0.25rem,env(safe-area-inset-bottom))]"
            >
              {confirmCard && (
                <div className="flex items-center gap-1.5 border-b border-(--surface-hairline) bg-black/45 px-2.5 py-2">
                  <span className="min-w-0 flex-1 truncate text-xs font-extrabold text-(--ink-primary)">
                    {confirmPrompt}
                  </span>
                  {needsDiscard ? (
                    <button
                      type="button"
                      onClick={() => {
                        haptic("play");
                        onConfirmCard?.(confirmCard);
                      }}
                      className="shrink-0 cursor-pointer rounded-lg bg-red-500/85 px-2.5 py-1 text-xs font-bold text-white"
                    >
                      Discard
                    </button>
                  ) : (
                    <>
                      {canPlayConfirmCard && (
                        <button
                          type="button"
                          onClick={() => {
                            haptic("play");
                            onConfirmCard?.(confirmCard);
                          }}
                          className="shrink-0 cursor-pointer rounded-lg bg-(--accent) px-2.5 py-1 text-xs font-extrabold text-[#1a1208]"
                        >
                          {confirmCard.type === CardType.Property ? "Play set" : "Play"}
                        </button>
                      )}
                      {canBankConfirmCard && (
                        <button
                          type="button"
                          onClick={() => {
                            haptic("play");
                            onCancelSelection?.();
                            onPlayToBank(confirmCard.id);
                          }}
                          className={`shrink-0 cursor-pointer rounded-lg px-2.5 py-1 text-xs font-bold ${
                            canPlayConfirmCard
                              ? "border border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                              : "bg-(--accent) font-extrabold text-[#1a1208]"
                          }`}
                        >
                          Bank ${confirmCard.value}M
                        </button>
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      haptic("micro");
                      onCancelSelection?.();
                    }}
                    className="shrink-0 cursor-pointer rounded-lg border border-(--surface-hairline) bg-(--surface-inset) px-2 py-1 text-xs font-semibold text-(--ink-secondary)"
                  >
                    Put back
                  </button>
                </div>
              )}
              <CardHand
                cards={me.hand ?? []}
                onCardClick={(card) => {
                  if (selectedCard?.id !== card.id) haptic("select");
                  onCardClick(card);
                }}
                selectedCardId={selectedCard?.id ?? null}
                shakingCardId={shakingCardId}
                disabled={!isMyTurn || responding}
                needsDiscard={needsDiscard}
                onDragToBank={(card) => onPlayToBank(card.id)}
                onDropToProperty={onDropToPropertyCb}
                onCreateNewSet={onCreateNewSetCb}
                onDropToAction={onConfirmCard}
                onDragStart={setDraggingCard}
                onDragEnd={() => setDraggingCard(null)}
                useSocialistTheme={useSocialistTheme}
                fanMode="drag"
                peekResetSignal={peekResetSignal}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {me && (
        <motion.button
          layout
          type="button"
          transition={{ duration: 0.2, ease: [0.22, 0.9, 0.32, 1] }}
          aria-expanded={handExpanded}
          aria-label={handExpanded ? "Close hand" : `Open hand (${me.hand?.length ?? 0} cards)`}
          title={handExpanded ? "Close hand" : "Open hand"}
          onClick={() => {
            haptic("micro");
            if (handExpanded) onCancelSelection?.();
            setHandExpanded(!handExpanded);
          }}
          style={{
            bottom: handExpanded
              ? "calc(138px + env(safe-area-inset-bottom))"
              : "max(0.75rem, env(safe-area-inset-bottom))",
          }}
          className={`fixed right-3 z-30 grid size-12 cursor-pointer place-items-center rounded-full border shadow-xl backdrop-blur-md transition-colors active:scale-95 ${
            handExpanded
              ? "border-amber-300/75 bg-[#1c160b]/95 text-(--accent) ring-2 ring-amber-300/30"
              : canActNow
                ? "border-amber-300/80 bg-[#1a150b]/95 text-(--accent) ring-2 ring-amber-300/35"
                : "border-(--surface-hairline-strong) bg-[#121a15]/92 text-(--ink-primary)"
          }`}
        >
          <svg width="21" height="21" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M5 5 2 6a1 1 0 0 0-.6 1.3l2.5 7a1 1 0 0 0 1.3.6L7 14.2M13 5l3 1a1 1 0 0 1 .6 1.3l-2.5 7a1 1 0 0 1-1.3.6L11 14.2" />
            <rect x="5.8" y="2" width="6.4" height="11" rx="1.2" />
          </svg>
          <span
            className={`absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full px-1 py-0.5 font-mono text-[10px] leading-none font-extrabold tabular-nums shadow ${
              canActNow || handExpanded
                ? "bg-(--accent) text-[#1a1208]"
                : "border border-(--surface-hairline-strong) bg-[#1f2923] text-(--ink-primary)"
            }`}
          >
            {me.hand?.length ?? 0}
          </span>
        </motion.button>
      )}
    </div>
  );
}
