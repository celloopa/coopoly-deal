import { OpponentTables } from "./layout/OpponentTables";
import { useRef, useState } from "react";
import { Eye, Maximize2 } from "lucide-react";
import type {
  PendingAction,
  ClientPlayer,
  Card,
  GameSettings,
} from "../../types/game";
import { CardType } from "../../types/game";
import { GameCard } from "../cards/GameCard";
import { BottomSheet } from "../common/BottomSheet";
import { PrimaryButton, DangerButton } from "../ui/Button";
import { useLayout, useViewportPosture } from "../../hooks/useLayout";
import { useHaptics } from "../../hooks/useHaptics";
import { useGameStore } from "../../hooks/useGameStore";
import { useI18n } from "../../i18n";
import { fmt } from "../../i18n/format";

interface ActionPromptProps {
  waitingIds: string[];
  onRules?: () => void;
  summary?: React.ReactNode;
  action: PendingAction;
  playerId: string;
  players: ClientPlayer[];
  settings: GameSettings;
  onPayWithCards: (cardIds: string[]) => void;
  onJustSayNo: () => void;
  onAccept: () => void;
}

function pickDefaultPayment(me: ClientPlayer | undefined, amountDue: number): string[] {
  if (!me || amountDue <= 0) return [];
  const bank = me.bank.filter((c) => c.value > 0);
  const props = me.properties.flatMap((s) => [
    ...s.cards.filter((c) => c.value > 0),
    ...(s.house && s.house.value > 0 ? [s.house] : []),
    ...(s.hotel && s.hotel.value > 0 ? [s.hotel] : []),
  ]);
  const all = [...bank, ...props];
  const totalValue = all.reduce((sum, c) => sum + c.value, 0);
  if (totalValue === 0) return [];
  // Must surrender everything on the table — pre-select all for 1-click Pay.
  if (totalValue <= amountDue) return all.map((c) => c.id);

  // If cash in the bank alone covers the amount, pre-select the cleanest bank combo
  // (smallest total >= amountDue, preferring fewer cards and pure Money bills).
  const bankTotal = bank.reduce((sum, c) => sum + c.value, 0);
  if (bankTotal < amountDue) return [];

  const sorted = [...bank].sort((a, b) => {
    const aMoney = a.type === CardType.Money ? 0 : 1;
    const bMoney = b.type === CardType.Money ? 0 : 1;
    return aMoney - bMoney || b.value - a.value;
  });
  let bestIds: string[] = [];
  let bestSum = Infinity;
  let bestActions = Infinity;

  function search(i: number, sum: number, actions: number, picked: string[]) {
    if (sum >= amountDue) {
      if (
        sum < bestSum ||
        (sum === bestSum && actions < bestActions) ||
        (sum === bestSum && actions === bestActions && picked.length < bestIds.length)
      ) {
        bestSum = sum;
        bestActions = actions;
        bestIds = [...picked];
      }
      return;
    }
    if (i >= sorted.length || sum >= bestSum) return;
    const card = sorted[i]!;
    picked.push(card.id);
    search(i + 1, sum + card.value, actions + (card.type === CardType.Money ? 0 : 1), picked);
    picked.pop();
    search(i + 1, sum, actions, picked);
  }

  // Cap exponential search for unusually huge banks; greedy fallback handles 15+ bills.
  if (sorted.length <= 14) {
    search(0, 0, 0, []);
  } else {
    let sum = 0;
    for (const c of sorted) {
      if (sum >= amountDue) break;
      bestIds.push(c.id);
      sum += c.value;
    }
  }
  return bestIds;
}

export function ActionPrompt({
  waitingIds,
  onRules,
  summary,
  action,
  playerId,
  players,

  onPayWithCards,
  onJustSayNo,
  onAccept,
}: ActionPromptProps) {
  const layout = useLayout();
  const { wideCompact, tallEnoughForHand } = useViewportPosture();
  const me = players.find((p) => p.id === playerId);
  const needsPaymentOnOpen =
    !action.justSayNoChain &&
    (action.type === "rent" ||
      action.type === "debtCollector" ||
      action.type === "birthday");
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>(() =>
    needsPaymentOnOpen ? pickDefaultPayment(me, action.amount ?? 0) : [],
  );
  const [minimized, setMinimized] = useState(false);
  const useSocialistTheme = useGameStore((s) => s.useSocialistTheme);
  const { t, locale } = useI18n();
  const { haptic } = useHaptics();
  const responseStart = useRef<HTMLParagraphElement>(null);
  const isSource = action.sourcePlayerId === playerId;
  const isTarget = action.targetPlayerIds.includes(playerId);
  const hasResponded = action.respondedPlayerIds.includes(playerId);
  const sourcePlayer = players.find((p) => p.id === action.sourcePlayerId);


  const isJSNChain = action.justSayNoChain;
  if (isJSNChain) {
    const shouldRespond = isJSNChain.targetPlayerId !== playerId;
    const isChainParticipant =
      isSource || playerId === isJSNChain.initiatorTargetId;
    if (!shouldRespond || !isChainParticipant) {
      return null;
    }
  } else {
    // Don't show prompt to the person who initiated the action
    if (isSource) {
      return null;
    }
    if (!isTarget || hasResponded) {
      return null;
    }
  }


  const hasJustSayNo =
    me?.hand?.some((c) => c.type === CardType.JustSayNo) ?? false;

  const toggleCard = (cardId: string) => {
    haptic("micro");
    setSelectedCardIds((prev) =>
      prev.includes(cardId)
        ? prev.filter((id) => id !== cardId)
        : [...prev, cardId],
    );
  };

  const selectedTotal = selectedCardIds.reduce((sum, id) => {
    const bankCard = me?.bank.find((c) => c.id === id);
    if (bankCard) return sum + bankCard.value;
    for (const set of me?.properties ?? []) {
      const propCard = set.cards.find((c) => c.id === id);
      if (propCard) return sum + propCard.value;
      if (set.house?.id === id) return sum + set.house.value;
      if (set.hotel?.id === id) return sum + set.hotel.value;
    }
    return sum;
  }, 0);

  // In a JSN chain, the responding player only gets Accept/JSN — never payment
  const needsPayment =
    !isJSNChain &&
    (action.type === "rent" ||
      action.type === "debtCollector" ||
      action.type === "birthday");
  const amountDue = action.amount ?? 0;

  const totalTableValue = (() => {
    if (!me) return 0;
    let total = 0;
    for (const c of me.bank) total += c.value;
    for (const s of me.properties) {
      for (const c of s.cards) total += c.value;
      if (s.house) total += s.house.value;
      if (s.hotel) total += s.hotel.value;
    }
    return total;
  })();

  const allPayableCardIds = me
    ? [
        ...me.bank.filter((c) => c.value > 0).map((c) => c.id),
        ...me.properties.flatMap((s) => [
          ...s.cards.filter((c) => c.value > 0).map((c) => c.id),
          ...(s.house && s.house.value > 0 ? [s.house.id] : []),
          ...(s.hotel && s.hotel.value > 0 ? [s.hotel.id] : []),
        ]),
      ]
    : [];
  const mustPayAll = totalTableValue <= amountDue;
  const hasPaidEnough = selectedTotal >= amountDue;
  const hasSelectedAll = allPayableCardIds.every((id) =>
    selectedCardIds.includes(id),
  );
  const canSubmitPayment =
    totalTableValue === 0 || (mustPayAll ? hasSelectedAll : hasPaidEnough);

  const labels = useSocialistTheme ? t.socialist.cardTypes : t.cardTypes;

  function getActionTitle(): string {
    if (isJSNChain) return `${labels.justSayNo}!`;
    switch (action.type) {
      case "rent":
      case "debtCollector":
      case "birthday":
      case "slyDeal":
      case "forceDeal":
      case "dealBreaker":
        return labels[action.type];
      default:
        return useSocialistTheme ? t.socialist.directive : t.prompts.action;
    }
  }

  function getActionDescription(): string {
    // If in JSN chain, clarify what's happening
    if (isJSNChain) {
      const jsnPlayerName =
        players.find((p) => p.id === isJSNChain.targetPlayerId)?.name ??
        t.prompts.someone;
      const jsnLabel = useSocialistTheme ? t.socialist.counterIntelligence : t.actions.justSayNo;

      // If the current player is the source, they see that opponent countered
      if (isSource) {
        return fmt(t.prompts.jsnCounterYours, {
          name: jsnPlayerName,
          card: jsnLabel,
          accept: useSocialistTheme ? t.socialist.comply : t.prompts.accept,
          action: useSocialistTheme ? t.socialist.action : t.cardFaces.action.toLowerCase(),
        });
      }

      // If the current player is the target, they see that opponent countered the JSN
      if (isTarget) {
        return fmt(t.prompts.jsnCounter, {
          name: sourcePlayer?.name ?? t.prompts.someone,
          card: jsnLabel,
          accept: useSocialistTheme ? t.socialist.comply : t.prompts.accept,
        });
      }
    }

    // Regular action descriptions
    switch (action.type) {
      case "rent":
      case "debtCollector":
      case "birthday":
        return sourcePlayer?.name ?? t.prompts.someone;
      case "slyDeal":
        return fmt(
          useSocialistTheme ? t.socialist.stealProperty : t.prompts.stealProperty,
          {
            name: sourcePlayer?.name ?? t.prompts.someone,
            property: useSocialistTheme
              ? t.socialist.property
              : t.cardTypes.property.toLowerCase(),
          },
        );
      case "forceDeal":
        return fmt(
          useSocialistTheme ? t.socialist.swapProperty : t.prompts.swapProperty,
          {
            name: sourcePlayer?.name ?? t.prompts.someone,
            properties: useSocialistTheme
              ? t.socialist.properties
              : t.common.properties.toLowerCase(),
          },
        );
      case "dealBreaker":
        return fmt(t.prompts.stealSet, {
          name: sourcePlayer?.name ?? t.prompts.someone,
        });
      default:
        return useSocialistTheme ? t.socialist.actionPlayedAgainstYou : t.prompts.actionPlayedAgainstYou;
    }
  }

  // Get the cards involved in the trade/steal
  function getTargetCard(): Card | null {
    // For deal breaker, return first card of the target set
    if (action.type === "dealBreaker" && action.selectedCards?.targetSetColor) {
      const set = me?.properties.find(
        (s) => s.color === action.selectedCards!.targetSetColor,
      );
      return set?.cards[0] ?? null;
    }
    // For sly deal and force deal, find the specific card
    if (!action.selectedCards?.targetCardId) return null;
    for (const set of me?.properties ?? []) {
      const card = set.cards.find(
        (c) => c.id === action.selectedCards!.targetCardId,
      );
      if (card) return card;
    }
    return null;
  }

  function getSourceCard(): Card | null {
    if (!action.selectedCards?.sourceCardId) return null;
    for (const set of sourcePlayer?.properties ?? []) {
      const card = set.cards.find(
        (c) => c.id === action.selectedCards!.sourceCardId,
      );
      if (card) return card;
    }
    return null;
  }

  function getTargetSet() {
    if (action.type === "dealBreaker" && action.selectedCards?.targetSetColor) {
      return me?.properties.find(
        (s) => s.color === action.selectedCards!.targetSetColor,
      );
    }
    return null;
  }

  const targetCard = getTargetCard();
  const sourceCard = getSourceCard();
  const targetSet = getTargetSet();
  const showTradePreview =
    (action.type === "slyDeal" || action.type === "forceDeal") && targetCard;
  const showDealBreakerPreview = action.type === "dealBreaker" && targetSet;

  const soc = useSocialistTheme;

  const excess = selectedTotal - amountDue;
  const paymentReadout = needsPayment && (
    <span
      role="status"
      aria-atomic="true"
      className="inline-flex items-center gap-1 rounded-lg border border-[var(--surface-hairline-strong)] bg-[var(--surface-inset)] px-2.5 py-1 text-base font-bold leading-none tabular-nums"
    >
      <span className={canSubmitPayment ? "text-[var(--ink-money)]" : "text-[var(--ink-primary)]"}>
        ${selectedTotal}M
      </span>
      <span className="text-[var(--ink-muted)]">/</span>
      <span className="text-[var(--ink-rent)]">${amountDue}M</span>
    </span>
  );

  const footerButtons = (
    <div className="flex gap-2 [&>button]:min-w-0 [&>button]:wrap-anywhere max-sm:[&>button]:px-2!">
      {needsPayment && (
        <PrimaryButton
          onClick={() => onPayWithCards(selectedCardIds)}
          disabled={!canSubmitPayment}
          fullWidth
          size="lg"
        >
          {totalTableValue === 0
            ? soc ? t.socialist.nothingToContribute : t.prompts.cantPay
            : selectedCardIds.length > 0
              ? soc ? t.socialist.contribute : t.prompts.pay
              : soc ? t.socialist.selectResources : t.prompts.selectCards}
        </PrimaryButton>
      )}

      {!needsPayment && (
        <PrimaryButton onClick={onAccept} fullWidth size="lg">
          {soc ? t.socialist.comply : t.prompts.accept}
        </PrimaryButton>
      )}

      {hasJustSayNo && (
        <DangerButton onClick={onJustSayNo} fullWidth size="lg">
          {soc ? `${t.socialist.counterIntelligence}!` : `${t.actions.justSayNo}!`}
        </DangerButton>
      )}
    </div>
  );

  const actionTitle = getActionTitle();

  if (minimized) {
    return (
      <button
        type="button"
        onClick={() => setMinimized(false)}
        className="fixed top-14 sm:top-16 left-1/2 z-[110] flex -translate-x-1/2 cursor-pointer items-center gap-2 rounded-full border border-amber-300/70 bg-[#14171c]/95 px-4 py-2 text-sm font-bold text-amber-100 shadow-2xl hover:bg-[#1e232c]"
      >
        <span className="size-2 rounded-full bg-amber-300 shadow-[0_0_8px_#fcd34d]" />
        <span>
          Return to {actionTitle}
          {needsPayment ? ` · $${amountDue}M` : ""}
        </span>
        <Maximize2 size={14} aria-hidden className="text-amber-200" />
      </button>
    );
  }

  const handLabel = `${locale === "en" ? "Your hand" : t.common.cards} (${me?.hand?.length ?? 0})`;
  const handCards = me?.hand && me.hand.length > 0 && (
    <div className="deal-surface-inset flex flex-wrap gap-1.5 p-2">
      {me.hand.map((card) => (
        <GameCard
          key={card.id}
          card={card}
          width={needsPayment ? 68 : 74}
          disableHover
          useSocialistTheme={useSocialistTheme}
        />
      ))}
    </div>
  );

  return (
    <BottomSheet
      isOpen={true}
      onClose={() => {}}
      closable={false}
      title={actionTitle}
      headerAction={
        <>
          {paymentReadout}
          <button
            type="button"
            onClick={() => setMinimized(true)}
            aria-label="Peek table"
            title="Peek table (game stays paused)"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg border border-[var(--surface-hairline-strong)] text-[var(--ink-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)]"
          >
            <Eye size={16} aria-hidden />
          </button>
        </>
      }
      height="h-auto"
      reference={{
        title: t.ui.allOpponents,
        content: <OpponentTables waitingIds={waitingIds} players={players.filter(p => p.id !== playerId)} highlight={action.sourcePlayerId} />,
      }}
      footer={footerButtons}
      playSound={true}
    >
      <p ref={responseStart} className="mb-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm text-[var(--ink-secondary)]">
        {needsPayment && !isJSNChain ? (
          <>
            <span>{locale === "en" ? "From" : ""}</span>
            <strong className="text-base font-bold text-[var(--ink-primary)]">
              {sourcePlayer?.name ?? t.prompts.someone}
            </strong>
            {excess > 0 && !mustPayAll && (
              <span className="rounded-full bg-[color-mix(in_oklab,var(--ink-rent)_12%,transparent)] px-2 py-0.5 text-xs font-semibold text-[var(--ink-rent)]">
                +${excess}M · {locale === "en" ? "No change" : t.rulesBody.payNoChange.replace(/<\/?b>/g, "")}
              </span>
            )}
          </>
        ) : (
          getActionDescription()
        )}
      </p>
      {onRules && <button type="button" onClick={onRules} className="float-right cursor-pointer px-2 py-1 text-sm font-semibold text-[var(--accent)] underline">{t.common.rules}</button>}
      {summary}
      {/* Show Deal Breaker preview - complete set being stolen */}
      {!isJSNChain && showDealBreakerPreview && (
        <div className="mb-4 deal-surface-card p-3">
          <div className="flex items-center justify-center gap-4">
            {/* Target complete set */}
            <div className="flex flex-col items-center">
              <p className="text-[var(--ink-secondary)] text-xs mb-1">
                {soc ? t.socialist.yourCompleteSet : t.prompts.yourCompleteSet}
              </p>
              <div className="flex flex-wrap gap-2 justify-center max-w-[200px]">
                {targetSet.cards.map((card) => (
                  <GameCard
                    key={card.id}
                    card={card}
                    width={84}
                    useSocialistTheme={useSocialistTheme}
                  />
                ))}
                {targetSet.house && (
                  <GameCard
                    key={targetSet.house.id}
                    card={targetSet.house}
                    width={84}
                    useSocialistTheme={useSocialistTheme}
                  />
                )}
                {targetSet.hotel && (
                  <GameCard
                    key={targetSet.hotel.id}
                    card={targetSet.hotel}
                    width={84}
                    useSocialistTheme={useSocialistTheme}
                  />
                )}
              </div>
            </div>

            {/* Arrow for steal */}
            <div className="flex flex-col items-center">
              <svg
                className="w-6 h-6 text-red-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M13 7l5 5m0 0l-5 5m5-5H6"
                />
              </svg>
              <p className="text-red-400 text-xs mt-1">{soc ? t.socialist.stolen : t.common.stolen}</p>
            </div>
          </div>
        </div>
      )}

      {/* Show trade/steal preview for Sly Deal and Force Deal */}
      {!isJSNChain && showTradePreview && (
        <div className="mb-4 deal-surface-card p-3">
          <div className="flex flex-row-reverse items-center justify-center gap-4">
            {/* Source card (for force deal) */}
            {action.type === "forceDeal" && sourceCard && (
              <>
                <div className="flex flex-col items-center">
                  <p className="text-[var(--ink-secondary)] text-xs mb-1">
                    {locale === "en" ? "Get" : sourcePlayer?.name}
                  </p>
                  <GameCard
                    card={sourceCard}
                    width={84}
                    useSocialistTheme={useSocialistTheme}
                  />
                </div>
                {/* Swap icon */}
                <div className="flex flex-col items-center">
                  <svg
                    className="w-6 h-6 text-[var(--accent)]"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"
                    />
                  </svg>
                </div>
              </>
            )}

            {/* Target card */}
            <div className="flex flex-col items-center">
              <p className="text-[var(--ink-secondary)] text-xs mb-1">{locale === "en" && action.type === "forceDeal" ? "Give" : t.prompts.yourCard}</p>
              {targetCard && (
                <GameCard
                  card={targetCard}
                  width={84}
                  useSocialistTheme={useSocialistTheme}
                />
              )}
            </div>

            {/* Arrow for steal */}
            {action.type === "slyDeal" && (
              <div className="flex flex-col items-center">
                <svg
                  className="w-6 h-6 text-red-400"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M13 7l5 5m0 0l-5 5m5-5H6"
                  />
                </svg>
                <p className="text-red-400 text-xs mt-1">{soc ? t.socialist.stolen : t.common.stolen}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {needsPayment && me && (
        <>
          {me.bank.filter((c) => c.value > 0).length > 0 && (
            <div className="mb-2">
              <p className="text-[var(--ink-secondary)] text-xs mb-1">{soc ? t.socialist.bank : t.common.bank}</p>
              <div className="deal-surface-inset flex flex-wrap gap-2 p-2">
                {[...me.bank]
                  .filter((c) => c.value > 0)
                  .sort((a, b) => a.value - b.value)
                  .map((card) => (
                    <GameCard
                      key={card.id}
                      card={card}
                      width={84}
                      disableHover
                      selected={selectedCardIds.includes(card.id)}
                      onClick={() => toggleCard(card.id)}
                      useSocialistTheme={useSocialistTheme}
                    />
                  ))}
              </div>
            </div>
          )}

          {me.properties.some(s => s.cards.some(c => c.value > 0) || s.house?.value || s.hotel?.value) && (
            <div className="mb-3">
              <p className="text-[var(--ink-secondary)] text-xs mb-1">{soc ? t.socialist.properties : t.common.properties}</p>
              <div className="deal-surface-inset flex flex-wrap gap-2 p-2">
                {me.properties
                  .flatMap((set) => [
                    ...set.cards.filter((c) => c.value > 0),
                    ...(set.house && set.house.value > 0 ? [set.house] : []),
                    ...(set.hotel && set.hotel.value > 0 ? [set.hotel] : []),
                  ])
                  .map((card) => {
                    const isSelected = selectedCardIds.includes(card.id);
                    return (
                      <button
                        key={card.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => toggleCard(card.id)}
                        className="flex cursor-pointer flex-col items-center gap-1"
                      >
                        <span
                          className={`rounded-full border px-1.5 py-0.5 text-[11px] font-black leading-none tabular-nums shadow-md ${
                            isSelected
                              ? "border-emerald-200 bg-emerald-400 text-emerald-950"
                              : "border-amber-200/70 bg-amber-950 text-amber-200"
                          }`}
                        >
                          ${card.value}M
                        </span>
                        <GameCard
                          card={card}
                          width={84}
                          disableHover
                          selected={isSelected}
                          useSocialistTheme={useSocialistTheme}
                        />
                      </button>
                    );
                  })}
              </div>
            </div>
          )}
        </>
      )}

      {!needsPayment && me && (
        <div className="mb-3">
          <OpponentTables players={[me]} />
        </div>
      )}

      {handCards && (
        layout === "compact" && needsPayment ? (
          <details
            open={wideCompact && tallEnoughForHand}
            onToggle={(e) => {
              if (e.currentTarget.open) {
                e.currentTarget.scrollIntoView({ behavior: "smooth", block: "end" });
              }
            }}
            className="mb-2 deal-surface-inset px-3 open:pb-3"
          >
            <summary className="cursor-pointer py-3 text-sm font-semibold text-[var(--accent)]">
              {handLabel}
            </summary>
            {handCards}
          </details>
        ) : (
          <div className="mb-2">
            <p className="text-[var(--ink-secondary)] text-xs mb-1">{handLabel}</p>
            {handCards}
          </div>
        )
      )}
    </BottomSheet>
  );
}
