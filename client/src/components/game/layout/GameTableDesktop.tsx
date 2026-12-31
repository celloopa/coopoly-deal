// GameTableDesktop — around-the-table layout for ≥880px viewports.
// Scroll opponent columns independently of the history and hand.

import { useTableScale, useViewportPosture } from "../../../hooks/useLayout";
import { CardPreview } from "./BankGroup";
import { OpponentTables, OpponentView } from "./OpponentTables";
import { useEffect, useRef } from "react";
import { ArrowDownToLine, PictureInPicture2 } from "lucide-react";
import type {
  ClientGameState,
  Card,
  PropertyColor,
  ClientPlayer,
} from "../../../types/game";
import { OpponentRail } from "./Chrome";
import { useI18n } from "../../../i18n";
import { CardStack } from "./TableObjects";
import { PlayerBoard } from "./PlayerBoard";
import { Banknote, Building2, Zap } from "lucide-react";
import { CardType, PROPERTY_COLOR_HEX } from "../../../types/game";
import {
  useGameTableState,
  makePlayerBoardHandlers,
} from "./useGameTableState";

function DiscardToken({ card }: { card: Card }) {
  const money = card.type === CardType.Money;
  const property = card.type === CardType.Property || card.type === CardType.PropertyWildcard;
  const Icon = money ? Banknote : property ? Building2 : Zap;
  return (
    <span className="flex size-full flex-col items-center overflow-hidden rounded-(--r-card) border border-black/30 bg-amber-50 text-slate-950">
      <span className={`flex h-3 w-full ${money ? "bg-emerald-500" : "bg-amber-400"}`}>
        {card.colors?.map((color) => (
          <span key={color} className="flex-1" style={{ background: PROPERTY_COLOR_HEX[color] }} />
        ))}
      </span>
      <Icon className="mt-1" size={20} aria-hidden />
      <span className="font-mono text-xs font-bold leading-5">${card.value}M</span>
    </span>
  );
}

interface GameTableDesktopProps {
  floatingHand: boolean;
  summary?: React.ReactNode;

  waitingIds: string[];
  gameState: ClientGameState;
  playerId: string;
  draggingCard: Card | null;
  onPlayToBank: (cardId: string) => void;
  onPlayToProperty: (cardId: string, color: PropertyColor) => void;
  onPlayAction: (payload: Record<string, unknown>) => void;
  onRainbowDrop: (card: Card) => void;
  onWildcardClick: (card: Card, currentColor: PropertyColor) => void;
  onRearrangeProperty?: (
    cardId: string,
    toColor: PropertyColor,
    createNewSet?: boolean,
  ) => void;
  setDraggingCard: (card: Card | null) => void;
  onToggleFloatingHand?: () => void;
  /** Bottom-bar (turn pill, end turn, hand). Already handles hand interactions. */
  bottomBar: React.ReactNode;
}

export function GameTableDesktop({
  floatingHand,
  onToggleFloatingHand,
  waitingIds,
  gameState,
  playerId,
  draggingCard,
  onPlayToBank,
  onPlayToProperty,
  onPlayAction,
  onRainbowDrop,
  onWildcardClick,
  onRearrangeProperty,
  setDraggingCard,
  bottomBar,
}: GameTableDesktopProps) {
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
    deckCount,
    discardCount,
    topDiscard,
    isMyTurn,
    setToast,
  } = useGameTableState(gameState, playerId);

  const tableScale = useTableScale();
  const { short } = useViewportPosture();
  const tight = short && tableScale === 1;
  const bottom = me ? (tight ? 136 : Math.round(148 * tableScale)) : 80;
  const pileWidth = tight ? 29 : Math.round(34 * tableScale);
  const pileHeight = tight ? 44 : Math.round(51 * tableScale);
  useEffect(() => {
    function magnify(event: KeyboardEvent) {
      if (event.key !== "Alt" || event.repeat) return;
      const down = event.type === "keydown";
      document.body.toggleAttribute("data-deal-zoom", down);
      if (down) {
        const card = document.querySelector<HTMLElement>("[data-inspect-card]:hover");
        card?.dispatchEvent(new PointerEvent("pointermove", {bubbles:true,altKey:true,pointerType:"mouse"}));
      }
    }
    const clear = () => document.body.removeAttribute("data-deal-zoom");
    window.addEventListener("keydown", magnify);
    window.addEventListener("keyup", magnify);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", magnify);
      window.removeEventListener("keyup", magnify);
      window.removeEventListener("blur", clear);
      clear();
    };
  }, []);
  const piles = <>
    <CardStack depth={3} width={pileWidth} height={pileHeight} faceDown />
    <span className="flex w-full justify-center gap-0.5 text-[10px] leading-3 tabular-nums text-(--ink-muted)"><span className="truncate" title={t.game.deck}>{t.game.deck}</span>{deckCount}</span>
    <CardPreview owner={t.game.table} cards={[...(gameState.discardPile ?? [])].reverse()}
      label={t.game.discardPile} heading={t.game.discardPile}>
      <CardStack depth={discardCount ? 2 : 1} width={pileWidth} height={pileHeight}>
        {topDiscard && <DiscardToken card={topDiscard} />}
      </CardStack>
    </CardPreview>
    <span className="flex w-full justify-center gap-0.5 text-[10px] leading-3 tabular-nums text-(--ink-muted)"><span className="truncate" title={t.game.discardPile}>{t.game.discardPile}</span>{discardCount}</span>
  </>;

  return (
    <>
      {/* Opponent rail */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 255,
          right: 260,
          zIndex: 31,
          height: 56,
        }}
      >
        <OpponentRail
          players={seatPlayers}
          myPosition={myPosition}
          selectedOppIds={selectedOppIds}
          isAllSelected={isAllSelected}
          onSelectAll={selectAll}
          onSelect={togglePlayer}
        />
      </div>

      <div className="flex flex-1 flex-col min-h-0 pt-[56px] relative z-[4]">
        <div data-table-panel className={`flex-1 min-h-0 flex flex-col px-1.5 overflow-hidden ${tight ? "py-0.5" : "pb-1.5 pt-1"}`}>
          <OpponentView desktop players={opponents} waitingIds={waitingIds}>
            <OpponentTables lanes
              players={visibleOpponents}
              waitingIds={waitingIds}
              nextId={nextId}
              highlight={gameState.turn?.playerId}
            />
          </OpponentView>
        </div>
        {!me && <div className="flex h-20 shrink-0 items-center justify-center gap-4">{piles}</div>}
        {me && (
          <div data-platter data-deal-player={me.id} className={`relative ${tight ? "deal-dashboard py-1" : "deal-dashboard"}`} style={{ height: bottom }}>
            <div
              className="deal-dashboard-grid"
              style={{
                gap: tight ? 4 : undefined,
                gridTemplateColumns: `${Math.round(52 * tableScale)}px minmax(0, 1fr)`,
                maxWidth: tableScale > 1 ? 2160 : undefined,
              }}
            >
              <div className="deal-piles" style={tight ? { gap: 0 } : undefined}>{piles}</div>
              <YourTableGrid
                floatingHand={floatingHand}
                tableScale={tableScale}
                tight={tight}
                me={me}
                settings={gameState.settings}
                isMyTurn={isMyTurn}
                draggingCard={draggingCard}
                onPlayToBank={onPlayToBank}
                onPlayToProperty={onPlayToProperty}
                onPlayAction={onPlayAction}
                onRainbowDrop={onRainbowDrop}
                onWildcardClick={onWildcardClick}
                onRearrangeProperty={onRearrangeProperty}
                setDraggingCard={setDraggingCard}
                setToast={setToast}
                bottomBar={bottomBar}
              />
            </div>
            {onToggleFloatingHand && (
              <button
                type="button"
                onClick={onToggleFloatingHand}
                title={floatingHand ? "Dock hand to bottom tray" : "Pop out movable hand"}
                aria-label={floatingHand ? "Dock hand" : "Pop out hand"}
                aria-pressed={floatingHand}
                className={`absolute bottom-1.5 left-1/2 z-20 grid size-7 -translate-x-1/2 cursor-pointer place-items-center rounded-full border shadow-md transition-colors ${
                  floatingHand
                    ? "border-amber-300/60 bg-[#14171c]/95 text-amber-200 hover:bg-[#1e232c]"
                    : "border-white/15 bg-black/50 text-white/65 hover:border-white/30 hover:bg-black/75 hover:text-white"
                }`}
              >
                {floatingHand ? <ArrowDownToLine size={14} aria-hidden /> : <PictureInPicture2 size={14} aria-hidden />}
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}

// ────────────────────────────────────────────────────────────────────
// YourTableGrid — the sets+bank | hand split inside the player tray.
// Pulled out so a ResizeObserver can measure the actual sets-column
// width and pass it through to PropertySetsRow as maxWidth — without
// that the grid was capping everything at a fixed 420px even on a
// 1440px viewport, making my-table cards look comically small.
// ────────────────────────────────────────────────────────────────────

interface YourTableGridProps {
  floatingHand: boolean;
  tableScale: number;
  tight: boolean;
  me: ClientPlayer;
  settings: ClientGameState["settings"];
  isMyTurn: boolean;
  draggingCard: Card | null;
  onPlayToBank: (cardId: string) => void;
  onPlayToProperty: (cardId: string, color: PropertyColor) => void;
  onPlayAction: (payload: Record<string, unknown>) => void;
  onRainbowDrop: (card: Card) => void;
  onWildcardClick: (card: Card, currentColor: PropertyColor) => void;
  onRearrangeProperty?: (
    cardId: string,
    toColor: PropertyColor,
    createNewSet?: boolean,
  ) => void;
  setDraggingCard: (card: Card | null) => void;
  setToast: (msg: string) => void;
  bottomBar: React.ReactNode;
}

function YourTableGrid({
  floatingHand,
  tableScale,
  tight,
  me,
  settings,
  isMyTurn,
  draggingCard,
  onPlayToBank,
  onPlayToProperty,
  onPlayAction,

  onWildcardClick,
  onRearrangeProperty,
  setDraggingCard,
  setToast,
  bottomBar,
}: YourTableGridProps) {
  const setsColRef = useRef<HTMLDivElement | null>(null);

  const boardHandlers = makePlayerBoardHandlers({
    me,
    onPlayToBank,
    onPlayToProperty,
    onPlayAction,
    setToast,
    setDraggingCard,
  });

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: floatingHand
          ? `minmax(0, 1fr) ${Math.round(134 * tableScale)}px`
          : "minmax(0, 1fr) minmax(380px, 50%)",
        gap: tight ? 4 : 8,
        alignItems: "center",
        minHeight: 0,
        flex: 1,
      }}
    >
      <div
        ref={setsColRef}
        style={{
          minWidth: 0,
          overflowX: "auto",
          overflowY: "auto",
          alignSelf: "stretch",
          display: "flex",
          alignItems: "center",
          padding: "0 2px",
          height: tight ? 115 : Math.round(138 * tableScale),
        }}
        className="scrollbar-hide"
      >
        <PlayerBoard
          player={me}
          isYou
          isCurrentTurn={isMyTurn}
          settings={settings}
          draggingCard={draggingCard}
          onWildcardClick={onWildcardClick}
          onRearrangeProperty={onRearrangeProperty}
          onDragActiveChange={boardHandlers.onDragActiveChange}
        />
      </div>
      <div
        style={{
          minWidth: 0,
          display: "flex",
          flexDirection: "column",
          borderLeft: "1px solid var(--deal-divider)",
          paddingLeft: tight ? 4 : 8,
        }}
      >
        {bottomBar}
      </div>
    </div>
  );
}
