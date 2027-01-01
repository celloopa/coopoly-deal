import { BellRing, Maximize2, Minimize2 } from "lucide-react";
import { CopyRoomLinkButton } from "../lobby/CopyRoomLinkButton";
import { AsyncWaitingPopup } from "./AsyncWaitingPopup";
import { RoomChatButton, RoomChatDrawer } from "./RoomChatDrawer";
import type { TurnAlerts } from "../../hooks/usePushNotifications";
import { GameRulesModal } from "../common/GameRulesModal";
import { turnOrder } from "./layout/turnOrder";
import { OpeningRoll } from "./OpeningRoll";
import { TurnSummary } from "./TurnSummary";
import { useState, useCallback, useEffect, useRef } from "react";
import type { Card, ClientGameState, PropertyColor } from "../../types/game";
import {
  GamePhase,
  TurnPhase,
  CardType,
  PropertyColor as PropertyColorEnum,
  isPlayerWaitingForAction,
  isSetComplete,
  getCardTypeLabel,
  getPropertyColorLabel,
  getPropertyName,
} from "../../types/game";
import { useSoundSettings, useSoundManager } from "../../hooks/useSoundManager";
import { useTurnTimer } from "../../hooks/useTurnTimer";
import { useGameStore } from "../../hooks/useGameStore";
import { useI18n } from "../../i18n";
import { fmt } from "../../i18n/format";
import { getTheme } from "../../theme/colors";
import { validateActionCard } from "../../utils/card-validation";
import { PlayerTurnBar } from "./PlayerTurnBar";
import { CardActionDialog } from "./CardActionDialog";
import { ActionPrompt } from "./ActionPrompt";
import { EndGameSummary } from "./EndGameSummary";
import { WildcardFlipDialog } from "./WildcardFlipDialog";
import { RainbowGroupDialog } from "./RainbowGroupDialog";
import { WildcardAssignmentPrompt } from "./WildcardAssignmentPrompt";
import { DevTools } from "../dev/DevTools";
import { SettingsPanel } from "./SettingsPanel";
import { CreditsModal } from "../common/CreditsModal";
import { ShareModal } from "./ShareModal";
import { useModalParam } from "../../hooks/useModalParam";
import { TableFeedback } from "./TableFeedback";
import { TopBar } from "./layout/Chrome";
import { GameTableDesktop } from "./layout/GameTableDesktop";
import { GameTableCompact } from "./layout/GameTableCompact";
import { useLayout } from "../../hooks/useLayout";

interface GameTableProps {
  alerts?: TurnAlerts;
  gameState: ClientGameState;
  /** Empty for spectators — they match no player, so no hand is shown. */
  playerId: string;
  isSpectating?: boolean;
  sessionStats?: {
    wins: number;
    losses: number;
    streak: number;
    gamesPlayed: number;
  };
  onPlayToBank: (cardId: string) => void;
  onPlayToProperty: (
    cardId: string,
    color: PropertyColor,
    groupWithUnassigned?: boolean,
    createNewSet?: boolean,
  ) => void;
  onPlayAction: (payload: Record<string, unknown>) => void;
  onRearrangeProperty?: (
    cardId: string,
    toColor: PropertyColor,
    createNewSet?: boolean,
  ) => void;
  onAssignReceivedWildcard?: (cardId: string, color: PropertyColor) => void;
  onEndTurn: () => void;
  onDiscardCards: (cardIds: string[]) => void;
  onPayWithCards: (cardIds: string[]) => void;
  onJustSayNo: () => void;
  onAcceptAction: () => void;
  onRematch?: () => void;
  onReturnToLobby?: () => void;
  onNudge?: () => void;
  onSendChat?: (text: string) => void;
  onGoHome?: () => void;
  onResign?: () => void;
  musicControls?: {
    isPlaying: boolean;
    onToggle: () => void;
    onNext: () => void;
  };
  onDevInjectCard?: (
    cardType: CardType,
    targetPlayerId: string,
    colors?: PropertyColor[],
  ) => void;
  onDevGiveCompleteSet?: (color: PropertyColor, targetPlayerId: string) => void;
  onDevSetMoney?: (amount: number, targetPlayerId: string) => void;
}

export function GameTable({
  alerts,
  gameState,
  playerId,
  isSpectating = false,
  sessionStats,
  onPlayToBank,
  onPlayToProperty,
  onPlayAction,
  onRearrangeProperty,
  onAssignReceivedWildcard,
  onEndTurn,
  onDiscardCards,
  onPayWithCards,
  onJustSayNo,
  onAcceptAction,
  onRematch,
  onReturnToLobby,
  onNudge,
  onSendChat,
  onGoHome,
  onResign,
  musicControls,
  onDevInjectCard,
  onDevGiveCompleteSet,
  onDevSetMoney,
}: GameTableProps) {
  const { t } = useI18n();
  const [selectedCard, setSelectedCard] = useState<Card | null>(null);
  // Compact forwards only the card, so remember the input before its click.
  const compactMouseDown = useRef(false);
  const [armedCardId, setArmedCardId] = useState<string | null>(null);
  const { modal, open: openModal, close: closeModal } = useModalParam();
  const showSettings = modal === "settings";
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [oppExpanded, setOppExpanded] = useState(false);
  const [dismissedWaitKey, setDismissedWaitKey] = useState<string | null>(null);
  const [showDevTools, setShowDevTools] = useState(false);
  const [shakingCardId, setShakingCardId] = useState<string | null>(null);
  const [wildcardFlipData, setWildcardFlipData] = useState<{
    card: Card;
    currentColor: PropertyColor;
  } | null>(null);
  const [rainbowDropData, setRainbowDropData] = useState<{ card: Card } | null>(
    null,
  );
  const [draggingCard, setDraggingCard] = useState<Card | null>(null);
  const { sfxEnabled, toggleSfx } = useSoundSettings();
  const { play } = useSoundManager();
  const { theme, useSocialistTheme, setToast, tapToConfirm } = useGameStore();
  const themeData = getTheme(theme);
  const layoutMode = useLayout();
  const [handMode, setHandMode] = useState<"auto" | "floating" | "docked">(() => {
    try {
      const saved = localStorage.getItem("deal-hand-mode");
      if (saved === "floating" || saved === "docked") return saved;
    } catch { /* Storage may be disabled. */ }
    return "auto";
  });
  function changeHandMode(mode: "floating" | "docked") {
    setHandMode(mode);
    try {
      localStorage.setItem("deal-hand-mode", mode);
    } catch { /* Keep the preference for this session. */ }
  }
  const playerRefs = useRef<(HTMLDivElement | null)[]>([]);
  const headerRef = useRef<HTMLDivElement>(null);
  const turnControlsRef = useRef<HTMLDivElement>(null);
  const cardHandRef = useRef<HTMLDivElement>(null);
  const [highlightedCardIds, setHighlightedCardIds] = useState<string[]>(() => {
    const initialMe = gameState.players.find((p) => p.id === playerId);
    const initialHand = initialMe?.hand ?? [];
    if (
      gameState.turn?.playerId === playerId &&
      (gameState.turn?.cardsPlayed ?? 0) === 0 &&
      initialHand.length > 0
    ) {
      const count = Math.min(initialHand.length, gameState.settings.drawCardsPerTurn);
      return initialHand.slice(-count).map((c) => c.id);
    }
    return [];
  });
  const [drawTracker, setDrawTracker] = useState<{
    turnMarker: string;
    handIds: string[];
  }>(() => ({
    turnMarker: `${gameState.startedAt ?? ""}:${gameState.turnHistory?.length ?? 0}:${gameState.turn?.playerId ?? ""}`,
    handIds: (gameState.players.find((p) => p.id === playerId)?.hand ?? []).map((c) => c.id),
  }));

  const me = gameState.players.find((p) => p.id === playerId);

  // Recalculate layout on window resize
  useEffect(() => {
    const calculateHeight = () => {
      // Trigger re-render on resize
    };

    calculateHeight();
    window.addEventListener("resize", calculateHeight);

    const resizeObserver = new ResizeObserver(calculateHeight);
    if (headerRef.current) resizeObserver.observe(headerRef.current);
    if (turnControlsRef.current)
      resizeObserver.observe(turnControlsRef.current);
    if (cardHandRef.current) resizeObserver.observe(cardHandRef.current);

    return () => {
      window.removeEventListener("resize", calculateHeight);
      resizeObserver.disconnect();
    };
  }, []);

  // Check if selected card is still in hand
  const isCardStillInHand =
    selectedCard && me?.hand?.some((c) => c.id === selectedCard.id);

  // Auto-close dialog if card is no longer in hand
  useEffect(() => {
    if (selectedCard && !isCardStillInHand) {
      console.log("[GameTable] Card no longer in hand, closing dialog");
       
      setSelectedCard(null);
    }
  }, [selectedCard, isCardStillInHand]);
  const orderedPlayers = turnOrder(gameState.players, gameState.turn?.playerId);
  const waitingIds = orderedPlayers.filter(p => isPlayerWaitingForAction(gameState, p.id)).map(p => p.id);
  const opponents = orderedPlayers.filter((p) => p.id !== playerId);
  const isMyTurn = gameState.turn?.playerId === playerId;
  const turnMarker = `${gameState.startedAt ?? ""}:${gameState.turnHistory?.length ?? 0}:${gameState.turn?.playerId ?? ""}`;
  const currentHandIds = (me?.hand ?? []).map((c) => c.id);
  const handChanged =
    currentHandIds.length !== drawTracker.handIds.length ||
    currentHandIds.some((id, index) => drawTracker.handIds[index] !== id);
  if (drawTracker.turnMarker !== turnMarker || handChanged) {
    const prevSet = new Set(drawTracker.handIds);
    const currentSet = new Set(currentHandIds);
    const added = currentHandIds.filter((id) => !prevSet.has(id));
    if (!isMyTurn) {
      setHighlightedCardIds([]);
    } else if (drawTracker.turnMarker !== turnMarker) {
      const turnDraws =
        added.length > 0
          ? added
          : (gameState.turn?.cardsPlayed ?? 0) === 0
            ? currentHandIds.slice(-Math.min(currentHandIds.length, gameState.settings.drawCardsPerTurn))
            : [];
      setHighlightedCardIds(turnDraws);
    } else {
      const kept = highlightedCardIds.filter((id) => currentSet.has(id));
      setHighlightedCardIds(added.length > 0 ? [...kept, ...added] : kept);
    }
    setDrawTracker({ turnMarker, handIds: currentHandIds });
  }
  const prevToastHandRef = useRef<Set<string> | null>(null);
  const prevToastTurnRef = useRef<string>("");
  useEffect(() => {
    const hand = me?.hand;
    if (!hand) return;
    const nextIds = new Set(hand.map((c) => c.id));
    if (
      isMyTurn &&
      prevToastHandRef.current &&
      prevToastTurnRef.current === turnMarker
    ) {
      const drawn = hand.filter((c) => !prevToastHandRef.current!.has(c.id));
      if (drawn.length > 0) {
        const names = drawn.map((card) => {
          if (card.type === CardType.Money) return `$${card.value}M`;
          if (card.type === CardType.Property && card.name) {
            return getPropertyName(card.name, !!useSocialistTheme);
          }
          return getCardTypeLabel(t, card.type, !!useSocialistTheme);
        });
        setToast(`Drew ${drawn.length} ${drawn.length === 1 ? "card" : "cards"}: ${names.join(", ")}`);
      }
    }
    prevToastHandRef.current = nextIds;
    prevToastTurnRef.current = turnMarker;
  }, [me?.hand, isMyTurn, turnMarker, t, useSocialistTheme, setToast]);
  // If the turn ends while a dialog/prompt is open (e.g. the player
  // started picking targets for a Force Deal but ran out the clock),
  // close the dialog and toast a clear message instead of leaving an
  // orphaned prompt over a turn that's no longer ours.
  useEffect(() => {
    // A card picked last turn must not play on the first tap of the next.
     
    setArmedCardId(null);
    if (selectedCard && !isMyTurn) {
      console.log("[GameTable] Turn ended while dialog open, closing");
       
      setSelectedCard(null);
      setToast(t.game.timesUp);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMyTurn]);
  const turnPhase = gameState.turn?.phase;
  const cardsPlayed = gameState.turn?.cardsPlayed ?? 0;
  const { timeLeft, resumeIn } = useTurnTimer(
    gameState.phase === GamePhase.Finished
      ? null
      : (gameState.turn?.expiresAt ?? null),
    gameState.phase === GamePhase.Finished
      ? null
      : (gameState.turn?.pausedTimeLeft ?? null),
    gameState.serverNow,
    play,
    gameState.turn?.resumesAt,
  );
  const pendingAction = gameState.turn?.pendingAction;
  const pendingWildcardAssignment =
    gameState.turn?.pendingWildcardAssignments?.[0] ||
    gameState.turn?.pendingWildcardAssignment;
  const hasResigned = me?.resigned ?? (!gameState.settings.asyncMode && me?.connected === false);
  const myPendingWildcard = Boolean(
    pendingWildcardAssignment && pendingWildcardAssignment.playerId === playerId,
  );
  const asyncWaitKey = gameState.settings.asyncMode
    ? `${gameState.turn?.playerId ?? ""}:${gameState.turn?.phase ?? ""}:${waitingIds.join(",")}:${gameState.turnHistory?.length ?? 0}`
    : "";
  const showAsyncWaitPopup = Boolean(
    gameState.settings.asyncMode &&
      gameState.phase === GamePhase.Playing &&
      !isSpectating &&
      !hasResigned &&
      !isMyTurn &&
      !pendingAction &&
      !myPendingWildcard &&
      !selectedCard &&
      !modal &&
      dismissedWaitKey !== asyncWaitKey,
  );
  const activeAlerts = hasResigned || isSpectating ? undefined : alerts;
  const waitingOnOthers = waitingIds.length ? waitingIds.some(id => id !== playerId) : !isMyTurn;
  const [chatOpen, setChatOpen] = useState(false);
  const messages = gameState.chatMessages ?? [];
  const [seenMessages, setSeenMessages] = useState(messages);
  const lastSeenId = seenMessages[seenMessages.length - 1]?.id;
  const unreadChatCount = chatOpen
    ? 0
    : messages
        .slice(messages.findIndex((message) => message.id === lastSeenId) + 1)
        .filter((message) => message.playerId !== playerId).length;
  function toggleChat(open: boolean) {
    setSeenMessages(messages);
    setChatOpen(open);
  }
  const showNudge = Boolean(activeAlerts && waitingOnOthers && onNudge);
  const compactTopActions = (
    <div className="flex items-center gap-1.5">
      {showNudge && (
        <button
          type="button"
          onClick={onNudge}
          className="flex h-8 cursor-pointer items-center gap-1 rounded-full border border-(--surface-hairline) bg-(--surface-inset) px-2.5 text-xs font-bold text-(--accent)"
        >
          <BellRing size={13} />
          Nudge
        </button>
      )}
      <RoomChatButton onOpen={() => toggleChat(true)} unread={unreadChatCount} />
      {opponents.length > 0 && (
        <button
          type="button"
          aria-label={t.game.table}
          aria-pressed={oppExpanded}
          onClick={() => setOppExpanded((v) => !v)}
          className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg border border-(--surface-hairline) bg-black/40 text-(--ink-secondary) hover:border-(--accent) hover:text-(--accent)"
        >
          {oppExpanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
        </button>
      )}
    </div>
  );
  const roomActions = (
    <div className="flex items-center gap-1 sm:gap-2">
      {showNudge && (
        <button onClick={onNudge} className="flex items-center gap-1 rounded-full border border-(--surface-hairline) bg-(--surface-inset) px-2 py-2 text-xs font-bold text-(--accent) sm:px-3">
          <BellRing size={14} /> Nudge
        </button>
      )}
      <RoomChatButton onOpen={() => toggleChat(true)} unread={unreadChatCount} />
      {showNudge && (
        <div className="max-sm:[&>button]:text-[0px]! max-sm:[&>button]:gap-0! max-sm:[&>button]:px-2!">
          <CopyRoomLinkButton roomCode={gameState.id} />
        </div>
      )}
    </div>
  );

  const [isDiscarding, setIsDiscarding] = useState(false);

  useEffect(() => {
    if (!isMyTurn) {
       
      setIsDiscarding(false);
    }
  }, [isMyTurn]);

  const hasTooManyCards =
    isMyTurn &&
    me &&
    me.hand &&
    gameState.settings.maxHandSize !== 999 &&
    me.hand.length > gameState.settings.maxHandSize;

  const needsDiscard = hasTooManyCards && (cardsPlayed >= gameState.settings.movesPerTurn || isDiscarding);

  const handleEndTurn = useCallback(() => {
    if (hasTooManyCards) {
      setIsDiscarding(true);
    } else {
      onEndTurn();
    }
  }, [hasTooManyCards, onEndTurn]);

  const handleCardClick = (card: Card) => {
    console.log("[GameTable] handleCardClick", {
      cardType: card.type,
      cardId: card.id,
      isMyTurn,
      turnPhase,
      needsDiscard,
    });

    if (!isMyTurn) return;
    if (turnPhase === TurnPhase.ActionPending) return;

    if (needsDiscard) {
      onDiscardCards([card.id]);
      if (
        me &&
        me.hand &&
        me.hand.length - 1 <= gameState.settings.maxHandSize
      ) {
        if (cardsPlayed >= gameState.settings.movesPerTurn || isDiscarding) {
          onEndTurn();
        }
      }
      return;
    }

    // Only pure money cards can be clicked to bank
    // Action cards need to show the dialog even if they CAN be banked
    const isPureMoneyCard = card.type === CardType.Money;

    if (isPureMoneyCard) {
      onPlayToBank(card.id);
      return;
    }

    // For property cards with single color, auto-play to property
    if (
      card.type === CardType.Property &&
      card.colors &&
      card.colors.length === 1
    ) {
      onPlayToProperty(card.id, card.colors[0]);
      return;
    }

    // Just Say No cannot be played as an action on your turn, only banked
    // We don't want to show the action dialog for it, just shake it to indicate
    // it should be dragged to the bank if they want to bank it.
    if (card.type === CardType.JustSayNo) {
      setToast(
        fmt(t.cardActions.justSayNoOnlyInResponse, {
          card: useSocialistTheme
            ? t.socialist.counterIntelligence.replace("!", "")
            : t.actions.justSayNo,
          action: useSocialistTheme
            ? t.socialist.action
            : t.cardFaces.action.toLowerCase(),
        }),
      );
      setShakingCardId(card.id);
      play("error");
      setTimeout(() => setShakingCardId(null), 300);
      return;
    }

    // Validate action cards before opening dialog
    const validatableCardTypes = [
      CardType.DealBreaker,
      CardType.SlyDeal,
      CardType.ForceDeal,
      CardType.RentDual,
      CardType.RentWild,
      CardType.House,
      CardType.Hotel,
      CardType.DoubleTheRent,
    ];
    const isActionCard = validatableCardTypes.some(
      (type) => type === card.type,
    );

    if (isActionCard) {
      const validation = validateActionCard(
        card,
        gameState,
        playerId,
        useSocialistTheme,
      );
      if (!validation.valid) {
        // Show error feedback
        setToast(validation.reason || t.game.cannotPlay);
        setShakingCardId(card.id);
        play("error");
        setTimeout(() => setShakingCardId(null), 300);
        return;
      }
    }

    // For all other cards (action cards, wildcards), show dialog for selection
    console.log("[GameTable] Opening dialog for card", card.id);
    setSelectedCard(card);
  };

  const handleHandCardTap = (card: Card) => {
    const compactTap = layoutMode === "compact" && !compactMouseDown.current;
    if (compactTap) {
      if (!isMyTurn || turnPhase === TurnPhase.ActionPending) return;
      setArmedCardId((prev) => (prev === card.id ? null : card.id));
      return;
    }
    if (tapToConfirm && armedCardId !== card.id) {
      if (isMyTurn && turnPhase !== TurnPhase.ActionPending) {
        setArmedCardId(card.id);
      }
      return;
    }
    setArmedCardId(null);
    handleCardClick(card);
  };

  // Only while it's still in the hand — a card played by dragging leaves
  // its id behind.
  const armedCard = armedCardId
    ? (me?.hand?.find((c) => c.id === armedCardId) ?? null)
    : null;

  const handlePlayToProperty = useCallback(
    (
      cardId: string,
      color: PropertyColor,
      groupWithUnassigned?: boolean,
      createNewSet?: boolean,
    ) => {
      onPlayToProperty(cardId, color, groupWithUnassigned, createNewSet);
      setSelectedCard(null);
    },
    [onPlayToProperty],
  );

  const handlePlayAction = useCallback(
    (payload: Record<string, unknown>) => {
      console.log("[GameTable] handlePlayAction called", payload);
      onPlayAction(payload);
      console.log("[GameTable] Setting selectedCard to null");
      setSelectedCard(null);
    },
    [onPlayAction],
  );

  const handleWildcardClick = useCallback(
    (card: Card, currentColor: PropertyColor) => {
      if (!isMyTurn) return;
      setWildcardFlipData({ card, currentColor });
    },
    [isMyTurn],
  );

  const handleWildcardFlip = useCallback(
    (newColor: PropertyColor) => {
      if (!wildcardFlipData || !onRearrangeProperty) return;
      // Send REARRANGE_PROPERTY message
      onRearrangeProperty(wildcardFlipData.card.id, newColor);
      setWildcardFlipData(null);
    },
    [wildcardFlipData, onRearrangeProperty],
  );

  const handleRainbowDropConfirm = useCallback(
    (color: PropertyColor, createNewSet: boolean, wildcardIds: string[]) => {
      if (!rainbowDropData) return;
      const cardId = rainbowDropData.card.id;

      // Play the card
      onPlayToProperty(cardId, color, false, createNewSet);

      // Move the wildcards
      if (onRearrangeProperty) {
        wildcardIds.forEach((id) => {
          onRearrangeProperty(id, color, false);
        });
      }

      setRainbowDropData(null);
    },
    [rainbowDropData, onPlayToProperty, onRearrangeProperty],
  );

  // ── Unified drop callbacks for pointer-drag (used by CardHand) ──
  // These must be defined before the early return for GamePhase.Finished
  // so the hook count is stable across renders (Rules of Hooks).
  const handleDropToProperty = useCallback(
    (card: Card, color: PropertyColor) => {
      if (card.type === CardType.House || card.type === CardType.Hotel) {
        const isHouse = card.type === CardType.House;
        const label = isHouse ? "House" : "Hotel";
        if (
          color === PropertyColorEnum.Railroad ||
          color === PropertyColorEnum.Utility
        ) {
          const targetName =
            color === PropertyColorEnum.Utility ? "Utilities" : "Railroads";
          setToast(
            `Can't place a ${label} on ${targetName} — only complete color sets`,
          );
          setShakingCardId(card.id);
          play("error");
          setTimeout(() => setShakingCardId(null), 300);
          return;
        }
        const matchingSets = (me?.properties ?? []).filter(
          (s) => s.color === color && isSetComplete(s),
        );
        if (matchingSets.length === 0) {
          setToast(`Complete this set first before adding a ${label}`);
          setShakingCardId(card.id);
          play("error");
          setTimeout(() => setShakingCardId(null), 300);
          return;
        }
        const eligible = isHouse
          ? matchingSets.some((s) => !s.house)
          : matchingSets.some(
              (s) =>
                (!gameState.settings.requireHouseBeforeHotel || s.house) &&
                !s.hotel,
            );
        if (!eligible) {
          setToast(
            isHouse
              ? "This set already has a House"
              : gameState.settings.requireHouseBeforeHotel &&
                  matchingSets.every((s) => !s.house)
                ? "Add a House to this set before placing a Hotel"
                : "This set already has a Hotel",
          );
          setShakingCardId(card.id);
          play("error");
          setTimeout(() => setShakingCardId(null), 300);
          return;
        }
        handlePlayAction({
          action: isHouse ? "house" : "hotel",
          cardId: card.id,
          setColor: color,
        });
        return;
      }
      if (
        card.type !== CardType.Property &&
        card.type !== CardType.PropertyWildcard
      ) {
        setToast(
          fmt(t.cardActions.onlyPropertyCards, {
            property: useSocialistTheme
              ? t.socialist.property
              : t.cardTypes.property.toLowerCase(),
          }),
        );
        return;
      }
      onPlayToProperty(card.id, color);
    },
    [
      gameState.settings.requireHouseBeforeHotel,
      handlePlayAction,
      me?.properties,
      onPlayToProperty,
      play,
      setToast,
      t,
      useSocialistTheme,
    ],
  );

  const handleCreateNewSet = (card: Card) => {
      // Wildcards / rainbow cards have no inherent single color — defer
      // to the tap-to-play dialog (CardActionDialog) which lets the
      // player pick a color.
      if (card.type !== CardType.Property) {
        handleCardClick(card);
        return;
      }
      const color = card.colors?.[0];
      if (!color || color === PropertyColorEnum.Unassigned) return;
      // Block creating a new set if there's already an incomplete
      // same-color set on the table.
      const existing = me?.properties.find(
        (s) => s.color === color && !isSetComplete(s),
      );
      if (existing) {
        const label = getPropertyColorLabel(t, color, !!useSocialistTheme);
        setToast(fmt(t.cardActions.incompleteSetDropHint, { color: label }));
        return;
      }
      onPlayToProperty(card.id, color);
    };

  if (gameState.phase === GamePhase.Finished) {
    return (
      <>
        <EndGameSummary
          turnHistory={gameState.turnHistory}
          players={gameState.players}
          winnerId={gameState.winner}
          currentPlayerId={playerId}
          settings={gameState.settings}
          gameSeed={gameState.startedAt ?? gameState.id}
          gameStartedAt={gameState.startedAt}
          sessionStats={sessionStats}
          onRematch={onRematch}
          onReturnToLobby={onReturnToLobby}
          onGoHome={onGoHome}
          onShare={() => openModal("share")}
        />
        <ShareModal
          isOpen={modal === "share"}
          onClose={closeModal}
          gameState={gameState}
          playerId={playerId}
          sessionStats={sessionStats}
        />
      </>
    );
  }

  // Hand peek reset signal — encodes "an event happened that should clear
  // any current peek state on the hand". Bumps when:
  //   - a dialog opens (CardActionDialog, ActionPrompt, WildcardFlip,
  //     RainbowGroup, Settings, DevTools)
  //   - the hand size changes (a card just got played or drawn)
  // Encoding all signals as one string keeps the prop stable when nothing
  // is happening so the hand doesn't re-mount.
  const peekResetSignal = [
    selectedCard?.id ?? "",
    pendingAction?.type ?? "",
    wildcardFlipData ? "wf" : "",
    rainbowDropData ? "rd" : "",
    showSettings ? "s" : "",
    showDevTools ? "d" : "",
    me?.hand?.length ?? 0,
  ].join("|");

  const isHandFloating = layoutMode === "table" && (
    handMode === "floating" || (handMode === "auto" && (me?.properties.length ?? 0) >= 4)
  );
  const docked = layoutMode === "table" && !!me;
  const summary = (
    <TurnSummary
      game={gameState}
      docked={docked}
      hideTrigger={layoutMode === "compact"}
      rolls={gameState.openingRolls}
      history={gameState.turnHistory}
      open={summaryOpen}
      onToggle={() => setSummaryOpen((v) => !v)}
    />
  );

  // Bottom bar (turn pill + end turn + hand) — shared across both layouts.
  const bottomBar = me ? (
    <div ref={turnControlsRef}>
      <PlayerTurnBar
        gameState={gameState}
        playerId={playerId}
        playerRefs={playerRefs}
        cardHandRef={cardHandRef}
        needsDiscard={needsDiscard ?? false}
        paused={resumeIn > 0 || gameState.turn?.pausedTimeLeft != null}
        timeLeft={timeLeft}
        selectedCard={selectedCard ?? armedCard}
        highlightedCardIds={highlightedCardIds}
        shakingCardId={shakingCardId}
        onEndTurn={handleEndTurn}
        onCardClick={handleHandCardTap}
        onPlayToBank={onPlayToBank}
        onDropToProperty={handleDropToProperty}
        onCreateNewSet={handleCreateNewSet}
        setDraggingCard={setDraggingCard}
        isHandFloating={isHandFloating}
        onHandModeChange={changeHandMode}
        hideRedundantChrome={layoutMode === "table"}
        summary={docked ? summary : undefined}
        peekResetSignal={peekResetSignal}
      />
    </div>
  ) : null;

  return (
    <div
      ref={headerRef}
      data-your-turn={isMyTurn && gameState.phase === GamePhase.Playing ? "true" : undefined}
      className={`h-dynamic-screen no-text-select ${themeData.feltClass} felt-surface flex flex-col overflow-hidden relative`}
      style={{ overscrollBehavior: "none" }}
    >
      {isMyTurn && resumeIn > 0 && (
        <div role="status" className="pointer-events-none absolute top-16 left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded-full border border-amber-300/40 bg-[#191613] px-4 py-2 text-sm font-semibold text-amber-100 shadow-lg">
          Timer resumes in <b className="text-lg tabular-nums">{resumeIn}s</b>
        </div>
      )}
      <TableFeedback gameState={gameState} playerId={playerId} />
      <OpeningRoll key={gameState.startedAt} game={gameState} playerId={playerId} />
      {showAsyncWaitPopup && (
        <AsyncWaitingPopup
          gameState={gameState}
          playerId={playerId}
          alerts={activeAlerts}
          onNudge={onNudge}
          onOpenChat={() => toggleChat(true)}
          unreadChatCount={unreadChatCount}
          onDismiss={() => setDismissedWaitKey(asyncWaitKey)}
        />
      )}
      <TopBar
        alerts={activeAlerts}
        nudge={roomActions}
        compactActions={compactTopActions}
        summary={docked ? null : summary}
        roomCode={gameState.id}
        compact={layoutMode === "compact"}
        useSocialistTheme={!!useSocialistTheme}
        onRules={() => openModal("rules")}
        onSettings={() => openModal("settings")}
        onToggleHistory={() => setSummaryOpen((v) => !v)}
        onResign={onResign}
        onLeave={onGoHome}
        onDevTools={() => setShowDevTools(true)}
        isSpectating={isSpectating}
        showResign={
          !isSpectating &&
          gameState.phase === GamePhase.Playing &&
          !hasResigned &&
          !!onResign
        }
        showLeave={(hasResigned || isSpectating) && !!onGoHome}
        showDevTools={
          import.meta.env.MODE === "development" && !!onDevInjectCard
        }
      />

      {layoutMode === "table" && !activeAlerts && (
        <div className="absolute top-14 right-3 z-30 flex h-10 items-center">
          {roomActions}
        </div>
      )}
      {chatOpen && (
        <RoomChatDrawer
          gameState={gameState}
          playerId={playerId}
          isSpectating={isSpectating}
          onSend={onSendChat}
          onClose={() => toggleChat(false)}
        />
      )}
      {layoutMode === "table" && <div className="h-10 shrink-0" />}
      {/* Game area — branches on layout mode */}
      {layoutMode === "table" ? (
        <GameTableDesktop
          floatingHand={isHandFloating}
          onToggleFloatingHand={() => setHandMode(isHandFloating ? "docked" : "floating")}
          summary={summary}
          waitingIds={waitingIds}
          gameState={gameState}
          playerId={playerId}
          draggingCard={draggingCard}
          onPlayToBank={onPlayToBank}
          onPlayToProperty={onPlayToProperty}
          onPlayAction={handlePlayAction}
          onRainbowDrop={(card) => setRainbowDropData({ card })}
          onWildcardClick={handleWildcardClick}
          onRearrangeProperty={onRearrangeProperty}
          setDraggingCard={setDraggingCard}
          bottomBar={bottomBar}
        />
      ) : (
        <>
          <div
            className="contents"
            onPointerDownCapture={(event) => {
              compactMouseDown.current = event.pointerType === "mouse";
            }}
          >
          <GameTableCompact
            oppExpanded={oppExpanded}
            onToggleOppExpanded={() => setOppExpanded((v) => !v)}
            onCancelSelection={() => setArmedCardId(null)}
            onConfirmCard={(card) => {
              setArmedCardId(null);
              handleCardClick(card);
            }}
            waitingIds={waitingIds}
            paused={resumeIn > 0 || gameState.turn?.pausedTimeLeft != null}
            timeLeft={timeLeft}
            gameState={gameState}
            playerId={playerId}
            draggingCard={draggingCard}
            selectedCard={selectedCard ?? armedCard}
            highlightedCardIds={highlightedCardIds}
            shakingCardId={shakingCardId}
            needsDiscard={needsDiscard ?? false}
            onPlayToBank={onPlayToBank}
            onPlayToProperty={onPlayToProperty}
            onRainbowDrop={(card) => setRainbowDropData({ card })}
            onWildcardClick={handleWildcardClick}
            onRearrangeProperty={onRearrangeProperty}
            onCardClick={handleHandCardTap}
            onPlayAction={handlePlayAction}
            onEndTurn={handleEndTurn}
            setDraggingCard={setDraggingCard}
            onDropToProperty={handleDropToProperty}
            onCreateNewSet={handleCreateNewSet}
            peekResetSignal={peekResetSignal}
          />
          </div>
          {gameState.turn && gameState.turn.rentMultiplier > 1 && (
            <div className="absolute top-32 left-1/2 transform -translate-x-1/2 z-10">
              <div
                style={{
                  background: "linear-gradient(180deg, rgba(28,22,20,0.92) 0%, rgba(16,10,8,0.96) 100%)",
                  border: "1px solid color-mix(in oklab, var(--accent, #f0c14a) 30%, transparent)",
                  boxShadow: "0 0 24px -4px color-mix(in oklab, var(--accent, #f0c14a) 35%, transparent), 0 8px 16px -4px rgba(0,0,0,0.5)",
                  borderRadius: 10,
                  padding: "8px 16px",
                  fontFamily: "var(--font-display)",
                  fontSize: 13,
                  fontWeight: 700,
                  letterSpacing: "0.04em",
                  color: "var(--accent, #f0c14a)",
                  whiteSpace: "nowrap",
                }}
              >
                {useSocialistTheme ? t.socialist.rent : t.actions.rent}{" "}
                {gameState.turn.rentMultiplier}×
              </div>
            </div>
          )}
        </>
      )}


      {/* Card action dialog - only show if card is still in hand */}
      {selectedCard && me && isCardStillInHand && (
        <CardActionDialog
          card={selectedCard}
          player={me}
          opponents={opponents}
          settings={gameState.settings}
          rentMultiplier={gameState.turn?.rentMultiplier ?? 1}
          cardsPlayed={gameState.turn?.cardsPlayed ?? 0}
          onClose={() => {
            console.log("[GameTable] Dialog onClose called (user canceled)");
            setSelectedCard(null);
          }}
          onPlayToProperty={handlePlayToProperty}
          onPlayAction={handlePlayAction}
        />
      )}

      {/* Pending action prompt */}
      {pendingAction && me && (
        <ActionPrompt
          key={`${pendingAction.sourcePlayerId}:${pendingAction.type}:${pendingAction.amount ?? ""}:${pendingAction.justSayNoChain?.depth ?? 0}`}
          waitingIds={waitingIds}
          onRules={() => openModal("rules")}
          summary={<TurnSummary game={gameState} inline rolls={gameState.openingRolls} history={gameState.turnHistory} open={summaryOpen} onToggle={() => setSummaryOpen(!summaryOpen)} />}
          action={pendingAction}
          playerId={playerId}
          players={orderedPlayers}
          settings={gameState.settings}
          onPayWithCards={onPayWithCards}
          onJustSayNo={onJustSayNo}
          onAccept={onAcceptAction}
        />
      )}

      {/* Wildcard Flip Dialog */}
      {wildcardFlipData && me && (
        <WildcardFlipDialog
          card={wildcardFlipData.card}
          player={me}
          settings={gameState.settings}
          currentColor={wildcardFlipData.currentColor}
          onFlip={handleWildcardFlip}
          onClose={() => setWildcardFlipData(null)}
        />
      )}

      {/* Wildcard Assignment Prompt (when receiving wildcard via steal/swap) */}
      {pendingWildcardAssignment &&
        pendingWildcardAssignment.playerId === playerId &&
        me &&
        onAssignReceivedWildcard && (
          <WildcardAssignmentPrompt
            assignment={pendingWildcardAssignment}
            card={
              me.properties
                .flatMap((s) => s.cards)
                .find((c) => c.id === pendingWildcardAssignment.cardId)!
            }
            player={me}
            settings={gameState.settings}
            onAssign={onAssignReceivedWildcard}
          />
        )}

      {/* Settings Panel */}
      <GameRulesModal isOpen={modal === "rules"} settings={gameState.settings} onClose={closeModal} />
      <CreditsModal isOpen={modal === "credits"} onClose={closeModal} />

      <SettingsPanel
        alerts={activeAlerts}
        isOpen={showSettings}
        onClose={closeModal}
        currentHandLimit={gameState.settings?.maxHandSize ?? 7}
        canEdit={false}
        sfxEnabled={sfxEnabled}
        onToggleSfx={toggleSfx}
        musicControls={musicControls}
      />

      {/* Rainbow Drop Dialog */}
      {rainbowDropData && me && (
        <RainbowGroupDialog
          card={rainbowDropData.card}
          player={me}
          settings={gameState.settings}
          onClose={() => setRainbowDropData(null)}
          onConfirm={handleRainbowDropConfirm}
        />
      )}

      {/* Developer Tools Modal (only in development mode) */}
      {import.meta.env.MODE === "development" &&
        onDevInjectCard &&
        onDevGiveCompleteSet &&
        onDevSetMoney && (
          <DevTools
            isOpen={showDevTools}
            onClose={() => setShowDevTools(false)}
            players={gameState.players}
            currentPlayerId={playerId}
            onInjectCard={onDevInjectCard}
            onGiveCompleteSet={onDevGiveCompleteSet}
            onSetMoney={onDevSetMoney}
          />
        )}
    </div>
  );
}
