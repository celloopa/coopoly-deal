import { useTableScale, useViewportPosture } from "../../hooks/useLayout";
import { TurnClock } from "./TurnClock";
import { MovesLeft } from "./MovesLeft";
import type { ClientGameState, Card, PropertyColor } from "../../types/game";
import { TurnPhase, isPlayerWaitingForAction } from "../../types/game";
import { CardBack } from "../cards/GameCard";
import { CardHand } from "./CardHand";
import { useI18n } from "../../i18n";
import { useGameStore } from "../../hooks/useGameStore";
import { FloatingHandPod } from "./FloatingHandPod";
import { Clock } from "lucide-react";
import { motion } from "framer-motion";

interface PlayerTurnBarProps {
  gameState: ClientGameState;
  playerId: string;
  playerRefs: React.MutableRefObject<(HTMLDivElement | null)[]>;
  cardHandRef: React.RefObject<HTMLDivElement | null>;
  needsDiscard: boolean;
  paused: boolean;
  timeLeft: number | null;
  selectedCard: Card | null;
  highlightedCardIds?: string[];
  shakingCardId: string | null;
  onEndTurn: () => void;
  onCardClick: (card: Card) => void;
  onPlayToBank: (cardId: string) => void;
  /** Fired when a card is dropped on a property set zone. */
  onDropToProperty?: (card: Card, color: PropertyColor) => void;
  /** Fired when a card is dropped on the "new set" zone. */
  onCreateNewSet?: (card: Card) => void;
  setDraggingCard: (card: Card | null) => void;
  /** When true, hide the redundant player-switcher pill and mini deck/discard
   * (which are already provided by OpponentRail and the right-rail pile in the
   * desktop layout). */
  hideRedundantChrome?: boolean;
  isHandFloating: boolean;
  onHandModeChange: (mode: "floating" | "docked") => void;
  summary?: React.ReactNode;
  /** Tick this to clear the hand's peek state. */
  peekResetSignal?: number | string | null;
}

export function PlayerTurnBar({
  gameState,
  playerId,
  playerRefs,
  cardHandRef,
  needsDiscard,
  paused,
  timeLeft,
  selectedCard,
  highlightedCardIds,
  shakingCardId,
  onEndTurn,
  onCardClick,
  onPlayToBank,
  onDropToProperty,
  onCreateNewSet,
  setDraggingCard,
  hideRedundantChrome = false,
  isHandFloating,
  onHandModeChange,
  summary,
  peekResetSignal = null,
}: PlayerTurnBarProps) {
  const { t } = useI18n();
  const tableScale = useTableScale();
  const { short } = useViewportPosture();
  const railScale = hideRedundantChrome ? tableScale : 1;
  const textScale = 1 + (railScale - 1) * 0.7;
  const buttonPadding = `${Math.round(6 * railScale)}px ${Math.round(2 * railScale)}px`;
  const useSocialistTheme = useGameStore((s) => s.useSocialistTheme);

  const me = gameState.players.find((p) => p.id === playerId);
  const allPlayers = gameState.players;
  const isMyTurn = gameState.turn?.playerId === playerId;
  const turnPhase = gameState.turn?.phase;
  const cardsPlayed = gameState.turn?.cardsPlayed ?? 0;

  const currentTurnPlayer = gameState.players.find(
    (p) => p.id === gameState.turn?.playerId,
  );

  if (!me) return null;

  // HoverFanHand fills its rail with absolutely positioned cards. Give the
  // flex item a preferred width so the grid can measure the uncompressed fan.
  const cardWidth = short ? 68 : Math.round(92 + (railScale - 1) * 68);
  const intervals = Math.max(0, (me.hand?.length ?? 0) - 1);
  const fanWidth = Math.ceil(cardWidth * (1 + Math.min(0.6 * intervals, 3.24)) + 14 * railScale);

  const dockedLift = hideRedundantChrome && !isHandFloating
    ? (short ? 14 : Math.round(24 * railScale))
    : 0;

  const hand = (
    <div
      ref={cardHandRef}
      data-hand-landing={hideRedundantChrome && !isHandFloating ? "" : undefined}
      style={
        hideRedundantChrome && !isHandFloating
          ? { width: fanWidth + 8, top: -dockedLift }
          : undefined
      }
      className={
        hideRedundantChrome
          ? "relative z-10 min-w-0 overflow-visible"
          : "border-t border-white/10 overflow-y-auto max-h-[40vh]"
      }
    >
      <div className={hideRedundantChrome ? "px-1 pb-1" : short ? "px-2 py-1.5" : "px-3 py-4"}>
        <CardHand
          cards={me.hand ?? []}
          onCardClick={onCardClick}
          selectedCardId={selectedCard?.id ?? null}
          highlightedCardIds={highlightedCardIds}
          shakingCardId={shakingCardId}
          disabled={!isMyTurn || turnPhase === TurnPhase.ActionPending}
          needsDiscard={needsDiscard}
          onDragToBank={(card) => onPlayToBank(card.id)}
          onDropToProperty={onDropToProperty}
          onCreateNewSet={onCreateNewSet}
          onDragStart={setDraggingCard}
          onDragEnd={() => setDraggingCard(null)}
          useSocialistTheme={useSocialistTheme}
          fanMode={hideRedundantChrome ? "hover" : null}
          peekResetSignal={peekResetSignal}
        />
      </div>
    </div>
  );

  return (
    <div
      style={hideRedundantChrome ? { height: short ? 115 : Math.round(158 + (railScale - 1) * 112) } : undefined}
      className={hideRedundantChrome ? "relative flex overflow-visible flex-row-reverse items-center" : "z-10 deal-surface-tray flex flex-col shrink-0 relative"}>
      {/* Player indicators */}
      {!hideRedundantChrome && (
      <div className="absolute left-1/2 -translate-x-1/2 -top-3 z-20">
        <div className="flex gap-1.5 px-3 py-1 bg-gray-900/90 backdrop-blur-md rounded-full border border-white/10 shadow-lg">
          {allPlayers.map((player, idx) => {
            const isCurrentTurn = gameState.turn?.playerId === player.id;
            const isMe = player.id === playerId;
            const isWaiting = isPlayerWaitingForAction(gameState, player.id);

            return (
              <button
                key={player.id}
                onClick={() => {
                  const targetEl = playerRefs.current[idx];
                  if (targetEl) {
                    targetEl.scrollIntoView({
                      behavior: "smooth",
                      block: "nearest",
                      inline: "center",
                    });
                  }
                }}
                className={`
                  relative px-2 py-0.5 rounded-full text-[10px] font-bold transition-all duration-300 flex items-center gap-0.5
                  ${
                    isCurrentTurn
                      ? "bg-yellow-400 text-black scale-110 shadow-md"
                      : "bg-white/10 text-gray-400 hover:bg-white/20 hover:text-white"
                  }
                  ${isMe ? "ring-1 ring-blue-400" : ""}
                `}
              >
                {isWaiting && (
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{
                      duration: 1.5,
                      repeat: Infinity,
                      ease: "linear",
                    }}
                  >
                    <Clock className="w-2.5 h-2.5" />
                  </motion.div>
                )}
                {player.name.split(" ")[0]}
                {isMe && ` (${t.common.you})`}
              </button>
            );
          })}
        </div>
      </div>
      )}

      {/* Combined turn info bar with deck/discard */}
      <div
        style={hideRedundantChrome ? {
          height: short ? 114 : Math.round(156 + (railScale - 1) * 112),
          width: Math.round(122 * railScale),
          marginLeft: isHandFloating ? 0 : 6,
          padding: short ? "4px 8px" : railScale > 1 ? `${6 * railScale}px ${8 * railScale}px` : undefined,
        } : undefined}
        className={hideRedundantChrome ? "flex shrink-0 flex-col items-center justify-between gap-1 rounded-xl border border-[var(--surface-hairline)] bg-[var(--surface-inset)] px-2 py-1.5" : `flex items-center justify-between px-3 shrink-0 ${short ? "py-0.5" : "py-1.5 mt-1"}`}>
        {hideRedundantChrome && (
          <div style={textScale > 1 ? { zoom: textScale } : undefined} className="flex w-full flex-col items-center justify-center gap-0.5">
            <strong className="max-w-full truncate text-sm leading-4 font-bold tracking-tight text-[var(--ink-primary)] [font-family:var(--font-display)]">
              {me.name}
            </strong>
            {summary && <div className="relative flex shrink-0 justify-center">{summary}</div>}
          </div>
        )}
        {/* Deck/Discard - left side */}
        {!hideRedundantChrome && (
        <div className="flex items-center gap-1.5 scale-75 origin-left">
          <div className="relative">
            <CardBack
              width={64}
              useSocialistTheme={useSocialistTheme}
            />
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <span className="text-white text-xs font-bold drop-shadow-lg">
                {gameState.deckCount}
              </span>
            </div>
          </div>
          <div className="relative">
            <CardBack
              width={64}
              useSocialistTheme={useSocialistTheme}
            />
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-gray-200 text-[7px] font-bold drop-shadow">
                {t.game.discardPile}
              </span>
              <span className="text-white text-xs font-bold drop-shadow-lg">
                {gameState.discardPile.length}
              </span>
            </div>
          </div>
        </div>
        )}

        {/* Turn info - center */}
        <div
          style={textScale > 1 ? { zoom: textScale } : undefined}
          className={
            hideRedundantChrome
              ? `${!isMyTurn ? "flex flex-1 flex-col items-center justify-center " : ""}w-full text-center [&>div.inline-flex]:p-1 [&_p]:text-[10px] [&_p]:leading-3 [&_p>span]:hidden`
              : "flex-1 text-center"
          }
        >
          {needsDiscard && gameState.settings.maxHandSize !== 999 ? (
            <div className="inline-flex bg-red-500/20 border border-red-500/50 rounded px-2 py-1 shadow-lg backdrop-blur-sm animate-pulse">
              <p className="text-red-200 text-xs font-semibold text-center flex items-center gap-1">
                <span className="text-sm">⚠️</span>
                Must discard{" "}
                {(me?.hand?.length ?? 0) - gameState.settings.maxHandSize} card
                {(me?.hand?.length ?? 0) - gameState.settings.maxHandSize > 1
                  ? "s"
                  : ""}{" "}
                to end turn
              </p>
            </div>
          ) : (
            <div
              className={
                hideRedundantChrome
                  ? isMyTurn
                    ? "flex items-center justify-center gap-2 [&_svg]:size-3.5 [&_[role=status]]:gap-1 [&_strong]:text-lg [&_[role=timer]]:text-[16px] [&_[role=timer].text-white]:text-amber-200"
                    : `flex w-full flex-col items-center justify-center ${short ? "gap-0.5 [&_svg]:size-3.5 [&_[role=timer]]:text-[17px]" : "gap-1.5 [&_svg]:size-4 [&_[role=timer]]:text-[22px]"} [&_[role=timer].text-white]:text-amber-200`
                  : "flex flex-wrap items-center justify-center gap-3"
              }
            >
              {isMyTurn ? (
                <>
                  <MovesLeft limit={gameState.settings.movesPerTurn} played={cardsPlayed} />
                  <TurnClock seconds={timeLeft} paused={paused} />
                </>
              ) : hideRedundantChrome ? (
                <>
                  <TurnClock seconds={timeLeft} paused={paused} />
                  <span
                    title={currentTurnPlayer?.name}
                    className={`w-full text-xs font-semibold leading-tight text-(--ink-primary) ${short ? "truncate" : "line-clamp-2 break-words"}`}
                  >
                    {currentTurnPlayer?.name}
                  </span>
                </>
              ) : (
                <>
                  <span className="max-w-full truncate text-sm font-semibold text-(--ink-primary)">
                    {currentTurnPlayer?.name}
                  </span>
                  <TurnClock seconds={timeLeft} paused={paused} />
                </>
              )}
            </div>
          )}
        </div>

        {/* End Turn Button - aligned to right */}
        {isMyTurn && turnPhase !== TurnPhase.ActionPending && (
          <button
            onClick={needsDiscard ? undefined : onEndTurn}
            disabled={needsDiscard}
            className={`relative whitespace-nowrap overflow-hidden ${hideRedundantChrome ? "w-full" : ""} ${needsDiscard ? "cursor-not-allowed text-white" : "text-[#1a1208] hover:brightness-110"} shrink-0`}
            style={
              needsDiscard
                ? {
                    padding: hideRedundantChrome ? buttonPadding : "8px 14px",
                    fontFamily: "var(--font-display)",
                    fontSize: hideRedundantChrome ? Math.round(11 * textScale) : 12,
                    fontWeight: 700,
                    letterSpacing: "0.12em",
                    textTransform: "uppercase",
                    borderRadius: 8,
                    background: "rgba(255,255,255,0.06)",
                  }
                : {
                    padding: hideRedundantChrome ? buttonPadding : "9px 18px",
                    fontFamily: "var(--font-display)",
                    fontSize: hideRedundantChrome ? Math.round(11 * textScale) : 12,
                    fontWeight: 700,
                    letterSpacing: "0.12em",
                    textTransform: "uppercase",
                    borderRadius: 8,
                    background:
                      "linear-gradient(180deg, var(--accent) 0%, color-mix(in oklab, var(--accent) 70%, #000) 100%)",
                    boxShadow:
                      "inset 0 1px 0 rgba(255,255,255,0.4), inset 0 -1px 0 rgba(0,0,0,0.18), 0 1px 0 rgba(0,0,0,0.5), 0 4px 10px -2px rgba(0,0,0,0.5)",
                  }
            }
          >
            <span className="relative z-10">{t.game.endTurn}</span>
          </button>
        )}

        {/* Spacer when no button to maintain layout */}
        {!hideRedundantChrome && (!isMyTurn || turnPhase === TurnPhase.ActionPending) && (
          <div className="shrink-0" style={{ width: "70px" }}></div>
        )}
      </div>

      {/* Keep a landing spot beside the controls when the fan leaves the tray. */}
      {hideRedundantChrome && isHandFloating && (
        <div data-hand-landing aria-hidden className="w-11 shrink-0" />
      )}
      {isHandFloating ? (
        <FloatingHandPod
          count={me.hand?.length ?? 0}
          isMyTurn={isMyTurn}
          onDock={() => onHandModeChange("docked")}
        >
          {hand}
        </FloatingHandPod>
      ) : hand}
    </div>
  );
}
