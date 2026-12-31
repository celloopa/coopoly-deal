import { RollHistory } from "./OpeningRoll";
import { useEffect, useRef } from "react";
import { History, X } from "lucide-react";
import { useGameStore } from "../../hooks/useGameStore";
import { useI18n } from "../../i18n";
import {
  CardType,
  getCardTypeLabel,
  getPropertyColorLabel,
  type ClientGameState,
  type TurnEvent,
  type PropertyColor,
} from "../../types/game";

interface Props {
  rolls?: ClientGameState["openingRolls"];
  history: ClientGameState["turnHistory"];
  open: boolean;
  onToggle: () => void;
  inline?: boolean;
  docked?: boolean;
}

export function TurnSummary({ rolls, history, open, onToggle, inline, docked }: Props) {
  const { t } = useI18n();
  const theme = !!useGameStore((s) => s.useSocialistTheme);
  const feed = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const current = history?.at(-1);
  useEffect(() => {
    if (!open) following.current = true;
    if (following.current && feed.current)
      feed.current.scrollTop = feed.current.scrollHeight;
  }, [open, history?.length, current?.events.length]);

  const color = (c: PropertyColor) => getPropertyColorLabel(t, c, theme);
  function describe(e: TurnEvent) {
    switch (e.kind) {
      case "rent":
        return (
          <>
            charged {e.targets.join(", ")} <strong>${e.amount}M</strong> rent on{" "}
            {color(e.color)}
            {e.targets.length > 1 ? " (each)" : ""}
          </>
        );
      case "paid":
        return e.amount ? (
          <>
            paid <strong>${e.amount}M</strong>
            {e.cards?.length
              ? ` (${e.cards.map((c) => getCardTypeLabel(t, c, theme)).join(", ")})`
              : ""}
          </>
        ) : (
          "had nothing to pay"
        );
      case "no":
        return "said no";
      case "counter":
        return "countered with Just Say No";
      case "blocked":
        return "blocked the action";
      case "accepted":
        return "accepted";
      case "bank":
        return e.card && e.card !== CardType.Money
          ? `banked ${getCardTypeLabel(t, e.card, theme)} · $${e.amount}M`
          : `banked $${e.amount}M`;
      case "property":
        return `played a property · ${color(e.color)}`;
      case "play":
        return (
          <>
            played {getCardTypeLabel(t, e.card, theme)}
            {e.color && " · " + color(e.color)}
            {e.targets?.length ? " on " + e.targets.join(", ") : ""}
            {e.amount ? ` · $${e.amount}M` : ""}
          </>
        );
    }
  }
  return (
    <>
      <button
        type="button"
        title="Turn summary"
        aria-label="Turn summary"
        aria-expanded={open}
        onClick={onToggle}
        className={`flex items-center justify-center rounded-lg border cursor-pointer text-xs font-semibold ${inline ? "mb-2 px-3 h-8 gap-2" : docked ? "h-7 px-2.5 gap-1.5" : "size-8 shrink-0"} ${open ? "border-amber-300/50 text-amber-200 bg-amber-400/15" : "border-(--surface-hairline) text-(--ink-secondary) hover:bg-(--surface-hover)"}`}
      >
        <History size={16} />
        {docked ? "Last" : inline && "Turn summary"}
      </button>
      {open && (
        <aside
          aria-label="Turn summary"
          className={`text-left rounded-xl deal-surface-popover ${inline ? "mb-3" : docked ? "absolute bottom-0 right-full mr-2 z-50" : "absolute top-full mt-2 right-0 z-50"}`}
          style={{ width: inline ? "100%" : "min(340px, calc(100vw - 44px))" }}
        >
          {!inline && (
            <div className="flex items-center justify-between pl-3 border-b border-(--surface-hairline) text-sm font-semibold">
              Turn summary
              <button
                type="button"
                className="p-2 cursor-pointer"
                aria-label="Close turn summary"
                onClick={onToggle}
              >
                <X size={16} />
              </button>
            </div>
          )}
          <div
            ref={feed}
            tabIndex={0}
            onScroll={({ currentTarget: el }) => {
              following.current =
                el.scrollHeight - el.clientHeight - el.scrollTop < 16;
            }}
            role="log"
            aria-label="Turn events"
            className="overflow-y-auto overscroll-contain px-3 pb-2 text-sm leading-5 font-normal normal-case tracking-normal"
            style={{
              maxHeight: inline ? "22dvh" : "38dvh",
              overflowWrap: "anywhere",
            }}
          >
            {!!rolls?.length && <RollHistory rounds={rolls} />}
            {history?.map(({ player, events }, i) => (
              <div key={i}>
                <h3 className="text-amber-200 text-xs font-bold py-2">
                  Turn {i + 1} · {player}
                  {i === history.length - 1 && " · Current"}
                </h3>
                {events.map((e, j) => (
                  <div
                    key={j}
                    className={`py-1 ${["paid", "no", "counter", "blocked", "accepted"].includes(e.kind) ? "ml-1 pl-3 border-l-2 border-amber-200/35 text-slate-300" : ""}`}
                  >
                    <b>{e.actor}</b> {describe(e)}
                  </div>
                ))}
                {!events.length && (
                  <p className="text-slate-400">
                    {i === history.length - 1 ? "No moves yet" : "No moves"}
                  </p>
                )}
              </div>
            ))}
            {!current && <p className="pt-2 text-slate-400">No moves yet</p>}
          </div>
        </aside>
      )}
    </>
  );
}
