import { type ReactNode, useEffect, useRef, useState } from "react";
import { useI18n } from "../../../i18n";
import { useGameStore } from "../../../hooks/useGameStore";
import type { Card, PropertyColor } from "../../../types/game";
import { GameCard } from "../../cards/GameCard";
import { BankTotal } from "./TableIndicators";

// Use the browser's top layer so neither the gallery nor a payment sheet clips the bank.
export function BankGroup({ owner, cards }: { owner: string; cards: Card[] }) {
  const { t } = useI18n();
  const soc = useGameStore((s) => s.useSocialistTheme);
  const total = cards.reduce((sum, card) => sum + card.value, 0);
  const label = (soc ? t.socialist.bank : t.common.bank) + " $" + total + "M";
  if (!cards.length) return <BankTotal amount={0} />;
  return (
    <CardPreview
      owner={owner}
      cards={cards}
      label={label}
      heading={<BankTotal amount={total} />}
    >
      <BankTotal amount={total} />
    </CardPreview>
  );
}

export function CardPreview({
  owner,
  cards,
  label,
  heading,
  color,
  children,
}: {
  owner: string;
  cards: Card[];
  label: string;
  heading: ReactNode;
  color?: PropertyColor;
  children: ReactNode;
}) {
  const soc = useGameStore((s) => s.useSocialistTheme);
  const popup = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const pinned = useRef(false);
  const dismiss = useRef<number | undefined>(undefined);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const hide = () => popup.current?.hidePopover();
    window.addEventListener("resize", hide);
    return () => {
      clearTimeout(dismiss.current);
      window.removeEventListener("resize", hide);
    };
  }, []);

  function show() {
    clearTimeout(dismiss.current);
    const panel = popup.current;
    const rect = trigger.current?.getBoundingClientRect();
    if (!panel || !rect) return;
    const width = Math.min(
      window.innerWidth - 24,
      548,
      Math.max(224, 24 + cards.length * 104),
    );
    const below = rect.bottom < window.innerHeight / 2;
    const room = below ? window.innerHeight - rect.bottom : rect.top;
    Object.assign(panel.style, {
      width: width + "px",
      maxHeight: Math.max(80, room - 16) + "px",
      left:
        Math.max(
          12,
          Math.min(window.innerWidth - width - 12, rect.right - width),
        ) + "px",
      top: below ? rect.bottom + 4 + "px" : "auto",
      bottom: below ? "auto" : window.innerHeight - rect.top + 4 + "px",
    });
    if (!panel.matches(":popover-open")) panel.showPopover();
  }

  function leave() {
    clearTimeout(dismiss.current);
    dismiss.current = window.setTimeout(() => {
      if (!pinned.current) popup.current?.hidePopover();
    }, 150);
  }

  return (
    <>
      <button
        type="button"
        ref={trigger}
        aria-label={label}
        aria-expanded={visible}
        className="min-w-0 max-w-full cursor-pointer rounded-md hover:bg-emerald-400/15 focus-visible:outline-emerald-300"
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") show();
        }}
        onPointerLeave={leave}
        onClick={() => {
          if (pinned.current && popup.current?.matches(":popover-open"))
            popup.current.hidePopover();
          else {
            pinned.current = true;
            show();
          }
        }}
      >
        {children}
      </button>
      <div
        ref={popup}
        popover="auto"
        role="region"
        aria-label={owner + " · " + label}
        onToggle={(e) => {
          const open = e.currentTarget.matches(":popover-open");
          setVisible(open);
          if (!open) pinned.current = false;
        }}
        onPointerEnter={() => clearTimeout(dismiss.current)}
        onPointerLeave={leave}
        className="fixed m-0 overflow-y-auto overscroll-contain rounded-xl border border-emerald-200/30 bg-[#14231f] p-3 text-white shadow-2xl"
      >
        <div className="mb-2 flex items-center justify-between gap-2 text-sm font-bold">
          <span className="truncate">{owner}</span>
          {heading}
        </div>
        {visible && (
          <div className="flex flex-wrap justify-center gap-2">
            {cards.map((card) => (
              <div key={card.id} className="shrink-0">
                <GameCard
                  card={card}
                  width={96}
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
      </div>
    </>
  );
}
