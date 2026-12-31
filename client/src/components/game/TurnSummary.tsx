import { RollHistory } from "./OpeningRoll";
import { useEffect, useRef, useState } from "react";
import { Check, Copy, History, X } from "lucide-react";
import { useGameStore } from "../../hooks/useGameStore";
import { useI18n } from "../../i18n";
import {
  CardType,
  SET_SIZE,
  calculateRent,
  getCardTypeLabel,
  getPropertyColorLabel,
  getPropertyName,
  isSetComplete,
  type ClientGameState,
  type TurnEvent,
  type PropertyColor,
} from "../../types/game";

interface Props {
  game?: ClientGameState;
  rolls?: ClientGameState["openingRolls"];
  history: ClientGameState["turnHistory"];
  open: boolean;
  onToggle: () => void;
  inline?: boolean;
  docked?: boolean;
}

export function TurnSummary({ game, rolls, history, open, onToggle, inline, docked }: Props) {
  const { t } = useI18n();
  const theme = !!useGameStore((s) => s.useSocialistTheme);
  const feed = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const [copied, setCopied] = useState(false);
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
  function describePlain(e: TurnEvent): string {
    switch (e.kind) {
      case "rent":
        return `charged ${e.targets.join(", ")} $${e.amount}M rent on ${color(e.color)}${e.targets.length > 1 ? " (each)" : ""}`;
      case "paid":
        return e.amount
          ? `paid $${e.amount}M${e.cards?.length ? ` (${e.cards.map((c) => getCardTypeLabel(t, c, theme)).join(", ")})` : ""}`
          : "had nothing to pay";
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
        return [
          `played ${getCardTypeLabel(t, e.card, theme)}`,
          e.color ? color(e.color) : "",
          e.targets?.length ? `on ${e.targets.join(", ")}` : "",
          e.amount ? `$${e.amount}M` : "",
        ].filter(Boolean).join(" · ");
    }
  }

  function buildReport(): string {
    const lines: string[] = [];
    if (game) {
      const turnOwner = game.players.find((p) => p.id === game.turn?.playerId)?.name ?? "—";
      lines.push(`Co-Opoly Deal Report · Room ${game.id} · Phase: ${game.phase} · Turn: ${turnOwner}`);
      if (game.turn?.pendingAction) {
        const pa = game.turn.pendingAction;
        const src = game.players.find((p) => p.id === pa.sourcePlayerId)?.name ?? pa.sourcePlayerId;
        lines.push(`Pending action: ${pa.type}${pa.amount ? ` ($${pa.amount}M)` : ""} from ${src}`);
      }
      lines.push("");
    }
    if (rolls?.length) {
      lines.push("Opening rolls:");
      rolls.forEach((round, i) => {
        const label = i ? `Tie-break ${i}` : "Round 1";
        lines.push(`  ${label}: ${round.map((r) => `${r.player} ${r.value}`).join(", ")}`);
      });
      lines.push("");
    }
    lines.push("Turn history:");
    if (history?.length) {
      history.forEach(({ player, events }, i) => {
        lines.push(`Turn ${i + 1} · ${player}:`);
        if (!events.length) lines.push("  (no moves)");
        events.forEach((e) => lines.push(`  - ${e.actor} ${describePlain(e)}`));
      });
    } else {
      lines.push("  (no moves yet)");
    }
    if (game?.players.length) {
      lines.push("");
      lines.push("Table state:");
      for (const p of game.players) {
        const bankTotal = p.bank.reduce((s, c) => s + c.value, 0);
        const bankList = p.bank.map((c) =>
          c.type === CardType.Money ? `$${c.value}M` : `${getCardTypeLabel(t, c.type, theme)} ($${c.value}M)`,
        );
        const sets = p.properties.map((s) => {
          const done = isSetComplete(s) ? "✓" : `${s.cards.length}/${SET_SIZE[s.color]}`;
          const cardNames = s.cards.map((c) =>
            c.type === CardType.Property && c.name ? getPropertyName(c.name, theme) : getCardTypeLabel(t, c.type, theme),
          );
          if (s.house) cardNames.push("House");
          if (s.hotel) cardNames.push("Hotel");
          return `${color(s.color)} ${done} [rent $${calculateRent(s)}M: ${cardNames.join(", ")}]`;
        });
        lines.push(`  ${p.name} (hand ${p.handCount ?? p.hand?.length ?? 0}, bank $${bankTotal}M${bankList.length ? `: ${bankList.join(", ")}` : ""}): ${sets.length ? sets.join(" | ") : "no properties"}`);
      }
    }
    return lines.join("\n");
  }

  function copyReport() {
    const text = buildReport();
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }).catch(() => {});
  }

  const copyBtn = (
    <button
      type="button"
      onClick={copyReport}
      title="Copy turn history & board report"
      aria-label="Copy turn history report"
      className="flex items-center gap-1 rounded-md border border-(--surface-hairline) px-2 py-1 text-xs font-semibold text-(--ink-secondary) hover:bg-(--surface-hover) hover:text-(--ink-primary) cursor-pointer"
    >
      {copied ? <Check size={13} className="text-emerald-300" /> : <Copy size={13} />}
      <span>{copied ? "Copied" : "Copy"}</span>
    </button>
  );

  return (
    <>
      <div className={inline ? "mb-2 flex items-center gap-1.5" : "contents"}>
        <button
          type="button"
          title="Turn summary"
          aria-label="Turn summary"
          aria-expanded={open}
          onClick={onToggle}
          className={`flex items-center justify-center rounded-lg border cursor-pointer text-xs font-semibold ${inline ? "px-3 h-8 gap-2" : docked ? "h-7 px-2.5 gap-1.5" : "size-8 shrink-0"} ${open ? "border-amber-300/50 text-amber-200 bg-amber-400/15" : "border-(--surface-hairline) text-(--ink-secondary) hover:bg-(--surface-hover)"}`}
        >
          <History size={16} />
          {docked ? "Last" : inline && "Turn summary"}
        </button>
        {inline && open && copyBtn}
      </div>
      {open && (
        <aside
          aria-label="Turn summary"
          className={`text-left rounded-xl deal-surface-popover ${inline ? "mb-3" : docked ? "absolute bottom-0 right-full mr-2 z-50" : "absolute top-full mt-2 right-0 z-50"}`}
          style={{ width: inline ? "100%" : "min(340px, calc(100vw - 44px))" }}
        >
          {!inline && (
            <div className="flex items-center justify-between gap-2 pl-3 pr-1 py-1 border-b border-(--surface-hairline) text-sm font-semibold">
              <span>Turn summary</span>
              <div className="flex items-center gap-1">
                {copyBtn}
                <button
                  type="button"
                  className="p-1.5 cursor-pointer"
                  aria-label="Close turn summary"
                  onClick={onToggle}
                >
                  <X size={16} />
                </button>
              </div>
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
