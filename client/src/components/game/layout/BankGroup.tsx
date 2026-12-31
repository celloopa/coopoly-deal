import {
  ArrowLeftRight, BadgeDollarSign, Cake, Crown, FastForward, Hand, HandCoins,
  Hotel, House, ShieldBan, Sparkles, Zap, type LucideIcon,
} from "lucide-react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useTableScale } from "../../../hooks/useLayout";
import { useI18n } from "../../../i18n";
import { useGameStore } from "../../../hooks/useGameStore";
import { CardType, getCardTypeLabel, type Card, type PropertyColor } from "../../../types/game";
import { GameCard } from "../../cards/GameCard";

// Use the browser's top layer so neither the gallery nor a payment sheet clips the bank.
export function BankGroup({ owner, cards, children }: {
  owner: string;
  cards: Card[];
  children?: ReactNode;
}) {
  const { t } = useI18n();
  const soc = useGameStore((s) => s.useSocialistTheme);
  const total = cards.reduce((sum, card) => sum + card.value, 0);
  const label = (soc ? t.socialist.bank : t.common.bank) + " $" + total + "M";
  const pill = (
    <span className="inline-flex rounded-md border border-(--surface-hairline) bg-(--surface-inset) px-1.5 py-1 text-sm font-bold text-(--ink-money) tabular-nums">
      ${total}M
    </span>
  );
  // Keep the player stack and feedback anchor, showing only its amount.
  const summary = children ? (
    <span className="block [&_svg]:hidden [&_span:has(>[data-deal-bank])>span]:hidden">
      {children}
    </span>
  ) : pill;
  if (!cards.length) return summary;
  return (
    <CardPreview
      owner={owner}
      cards={cards}
      label={label}
      heading={pill}
      bills
      fullWidth={!!children}
    >
      {summary}
    </CardPreview>
  );
}

export function CardPreview({
  owner,
  cards,
  label,
  color,
  bills = false,
  fullWidth = false,
  children,
}: {
  owner: string;
  cards: Card[];
  label: string;
  heading?: ReactNode;
  color?: PropertyColor;
  bills?: boolean;
  fullWidth?: boolean;
  children: ReactNode;
}) {
  const soc = useGameStore((s) => s.useSocialistTheme);
  const tableScale = useTableScale();
  const previewCardWidth = Math.round(80 * tableScale);
  const panelId = useId();
  const popup = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  const dismiss = useRef<number | undefined>(undefined);
  const [mode, setMode] = useState<"closed" | "hover" | "pinned">("closed");
  const visible = mode !== "closed";

  useEffect(() => {
    const panel = popup.current;
    return () => {
      window.clearTimeout(dismiss.current);
      if (panel?.matches(":popover-open")) panel.hidePopover();
    };
  }, []);

  useEffect(() => {
    if (!visible) return;
    const hide = () => popup.current?.hidePopover();
    window.addEventListener("resize", hide);
    window.addEventListener("blur", hide);
    return () => {
      window.removeEventListener("resize", hide);
      window.removeEventListener("blur", hide);
    };
  }, [visible]);

  function show(pin = false) {
    clearTimeout(dismiss.current);
    const panel = popup.current;
    const rect = trigger.current?.getBoundingClientRect();
    if (!panel || !rect) return;
    const open = panel.matches(":popover-open");
    if (open && !pin) return;
    // Six cards per row, with 8px gaps and 8px padding inside a 1px border.
    const cardsWidth = 10 + Math.min(6, cards.length) * (previewCardWidth + 8);
    const bankWidth = pin
      ? cardsWidth
      : Math.min(320, cards.reduce((w, card) => w + (card.type === CardType.Money ? 50 : 70), 14));
    const width = Math.min(
      window.innerWidth - 24,
      bills ? bankWidth : cardsWidth,
    );
    const below = rect.bottom < window.innerHeight / 2;
    const room = below ? window.innerHeight - rect.bottom : rect.top;
    Object.assign(panel.style, {
      width: width + "px",
      maxHeight: Math.max(80, room - 16) + "px",
      left:
        Math.max(
          12,
          Math.min(window.innerWidth - width - 12, rect.left + (rect.width - width) / 2),
        ) + "px",
      top: below ? rect.bottom + 4 + "px" : "auto",
      bottom: below ? "auto" : window.innerHeight - rect.top + 4 + "px",
    });
    // Mount the card rows before the browser positions the bottom-anchored panel.
    flushSync(() => setMode(pin ? "pinned" : "hover"));
    if (!open) panel.showPopover();
  }

  function leave() {
    clearTimeout(dismiss.current);
    if (mode === "pinned" || !popup.current?.matches(":popover-open")) return;
    dismiss.current = window.setTimeout(() => {
      popup.current?.hidePopover();
    }, 150);
  }

  return (
    <>
      <button
        type="button"
        ref={trigger}
        popoverTarget={panelId}
        aria-label={label}
        aria-expanded={visible}
        className={`min-w-0 max-w-full cursor-pointer rounded-md hover:bg-(--surface-hover) focus-visible:outline-emerald-300 ${fullWidth ? "block w-full" : ""}`}
        data-inspect-card
        onFocus={e => {if (e.currentTarget.matches(":focus-visible")) show()}}
        onBlur={leave}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") show();
        }}
        onPointerLeave={leave}
        onClick={(e) => {
          e.preventDefault(); // Keep native invoker association, handle pinning here.
          if (mode === "pinned" && popup.current?.matches(":popover-open"))
            popup.current.hidePopover();
          else show(true);
        }}
      >
        {children}
      </button>
      <div
        id={panelId}
        data-deal-preview
        style={{ scale: "none" }}
        ref={popup}
        popover="auto"
        role="region"
        aria-label={owner + " · " + label}
        onToggle={(e) => {
          if (!e.currentTarget.matches(":popover-open")) {
            clearTimeout(dismiss.current);
            setMode("closed");
          }
        }}
        onPointerEnter={() => clearTimeout(dismiss.current)}
        onPointerLeave={leave}
        className="fixed m-0 overflow-y-auto overscroll-contain rounded-xl deal-surface-popover p-2 motion-safe:transition-opacity motion-safe:duration-100 starting:opacity-0"
      >
        {visible && (
          <>
            {bills && mode === "hover" ? (
              <BankBreakdown cards={cards} soc={soc} />
            ) : (
              <div className="flex flex-wrap justify-center gap-2">
                {cards.map((card) => (
                  <div key={card.id} data-bank-card={bills || undefined} className="shrink-0">
                    <GameCard
                      card={card}
                      width={previewCardWidth}
                      orientation={
                        color && card.colors?.[1] === color ? "bottom" : "top"
                      }
                      useSocialistTheme={soc}
                      disableHover
                    />
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}

const bankIcons: Partial<Record<CardType, LucideIcon>> = {
  [CardType.RentDual]: HandCoins,
  [CardType.RentWild]: HandCoins,
  [CardType.House]: House,
  [CardType.Hotel]: Hotel,
  [CardType.PassGo]: FastForward,
  [CardType.SlyDeal]: Hand,
  [CardType.ForceDeal]: ArrowLeftRight,
  [CardType.DealBreaker]: Crown,
  [CardType.DebtCollector]: BadgeDollarSign,
  [CardType.Birthday]: Cake,
  [CardType.JustSayNo]: ShieldBan,
  [CardType.DoubleTheRent]: Zap,
};

function BankBreakdown({ cards, soc }: { cards: Card[]; soc: boolean }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-wrap justify-center gap-1">
      {[...cards].sort((a, b) => b.value - a.value).map((card) => {
        const money = card.type === CardType.Money;
        const Icon = bankIcons[card.type] ?? Sparkles;
        const amount = `$${card.value}M`;
        const fullLabel = money ? undefined : `${getCardTypeLabel(t, card.type, soc)} · ${amount}`;
        const tint = `var(--m-${card.value}, var(--ink-money))`;
        return (
          <span
            key={card.id}
            role={money ? undefined : "img"}
            title={fullLabel}
            aria-label={fullLabel}
            className={`inline-flex min-h-8 max-w-full items-center justify-center rounded-md border font-bold text-(--ink-primary) tabular-nums ${
              money ? "w-[46px] text-sm" : "w-[66px] gap-1 border-l-[3px] py-1 text-xs"
            }`}
            style={{
              borderColor: tint,
              background: `color-mix(in oklab, ${tint} 25%, var(--surface-popover))`,
            }}
          >
            {!money && <Icon size={14} aria-hidden="true" />}
            <span className="shrink-0">{amount}</span>
          </span>
        );
      })}
    </div>
  );
}
