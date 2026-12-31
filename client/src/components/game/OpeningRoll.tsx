import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { Crown, Dice1, Dice2, Dice3, Dice4, Dice5, Dice6 } from "lucide-react";
import { useSoundManager, useSoundSettings } from "../../hooks/useSoundManager";
import type { ClientGameState } from "../../types/game";

const faces = [Dice1, Dice2, Dice3, Dice4, Dice5, Dice6];
const ticks = [0, 80, 160, 245, 340, 450, 580, 730, 930];
const tumbleMs = 1050;
const tieMs = 2400;
const winMs = 3400;
type Rolls = NonNullable<ClientGameState["openingRolls"]>;

function Round({
  rolls, banner = false, myName, frame,
}: {
  rolls: Rolls[number];
  banner?: boolean;
  myName?: string;
  frame?: number;
}) {
  const high = Math.max(...rolls.map((r) => r.value));
  return (
    <span className="flex flex-wrap justify-center gap-2 text-xs">
      {rolls.map(({ player, value }, i) => {
        const mine = player === myName;
        const leading = frame === undefined && value === high;
        const shown = frame === undefined ? value : 1 + ((frame * 5 + i * 2 + value) % 6);
        const Face = faces[shown - 1]!;
        return (
          <span
            key={player}
            className={`flex min-w-0 items-center gap-1.5 ${
              banner ? "rounded-lg border border-white/15 bg-white/5 px-2 py-1.5" : ""
            } ${mine ? "outline-2 outline-offset-1 outline-white" : ""}
              ${leading ? "font-bold text-amber-200" : "text-white/85"}`}
            style={banner && leading ? {
              borderColor: "var(--accent)",
              background: "color-mix(in srgb, var(--accent) 18%, transparent)",
            } : undefined}
          >
            <Face
              aria-hidden="true"
              size={banner ? 28 : 16}
              className={frame === undefined ? "shrink-0" :
                `shrink-0 motion-safe:transition-transform motion-safe:duration-75 ${
                  frame % 2 ? "motion-safe:rotate-12" : "motion-safe:-rotate-12"
                }`}
            />
            <strong className={`tabular-nums ${banner ? "rounded bg-black/25 px-1.5 text-lg" : ""}`}>
              {shown}
            </strong>
            <span className="break-all">{player}</span>
            {mine && <span className="rounded-full bg-white px-1.5 py-0.5 text-[10px] font-bold text-slate-950">You</span>}
          </span>
        );
      })}
    </span>
  );
}

export function RollHistory({ rounds }: { rounds: Rolls }) {
  return (
    <div className="border-b border-white/15 pb-2">
      {rounds.map((round, i) => (
        <div key={i}>
          <h3 className="py-2 text-xs font-semibold text-amber-200">
            {i ? "Tie-break " + i : "Opening roll"}
          </h3>
          <Round rolls={round} />
        </div>
      ))}
    </div>
  );
}

// GameTable keys this component by startedAt. Snapshot updates must not restart it.
export function OpeningRoll({ game, playerId }: { game: ClientGameState; playerId: string }) {
  const rounds = game.openingRolls;
  const count = rounds?.length ?? 0;
  const tumble = useReducedMotion() ? 0 : tumbleMs;
  const tieDuration = tumble + tieMs;
  const total = (count - 1) * tieDuration + tumble + winMs;
  const [elapsed, setElapsed] = useState(() => {
    const initialElapsed = Math.max(0, (game.serverNow ?? Date.now()) - (game.startedAt ?? 0));
    return initialElapsed < 1500 ? 0 : initialElapsed;
  });
  const [dismissed, setDismissed] = useState(false);
  const active = !dismissed && count > 0 && elapsed < total;
  const index = Math.min(Math.floor(elapsed / tieDuration), count - 1);
  const final = index === count - 1;
  const local = elapsed - index * tieDuration;
  const rolling = local < tumble;
  const nextTick = ticks.findIndex((time) => time > local);
  const frame = nextTick < 0 ? ticks.length - 1 : nextTick - 1;
  const next = rolling ? (ticks[frame + 1] ?? tumble) : tumble + (final ? winMs : tieMs);

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDismissed(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);

  useEffect(() => {
    if (!active) return;
    const start = performance.now();
    const delay = next - local;
    const timer = setTimeout(() => {
      // Catch up after throttling in a background tab.
      setElapsed((prev) => prev + Math.max(delay, Math.round(performance.now() - start)));
    }, delay);
    return () => clearTimeout(timer);
  }, [active, local, next, index]);

  const { play } = useSoundManager();
  const enabled = useSoundSettings((s) => s.sfxEnabled);
  const played = useRef(new Set<number>());
  useEffect(() => {
    const phase = index * 2 + (rolling ? 0 : 1);
    if (!active || played.current.has(phase)) return;
    played.current.add(phase);
    if (enabled && !document.hidden) play(rolling ? "diceRoll" : final ? "rollWin" : "rollTie");
  }, [active, enabled, final, index, play, rolling]);

  const round = rounds?.[index];
  if (!active || !round) return null;
  const myName = game.players.find((p) => p.id === playerId)?.name;
  const high = Math.max(...round.map((r) => r.value));
  const leaders = round.filter((r) => r.value === high);
  const winner = leaders.length === 1 ? leaders[0]!.player : game.turnHistory?.[0]?.player;
  return (
    <div role="status" className="pointer-events-none absolute top-24 left-1/2 z-40 w-max max-w-[94vw] -translate-x-1/2 sm:top-16">
      <button
        type="button"
        title="Dismiss opening roll (Esc)"
        onClick={() => setDismissed(true)}
        className="deal-surface-popover pointer-events-auto block max-w-full cursor-pointer rounded-xl px-3 py-2.5 text-center sm:px-4 sm:py-3"
        style={{ borderColor: rolling ? undefined : "var(--accent)" }}
      >
        <span className="mb-3 flex items-center justify-center gap-2 text-lg font-bold">
          {rolling ? (
            <>
              <span className="size-2 rounded-full bg-[var(--accent)] motion-safe:animate-pulse" />
              {index ? "Tie-break roll" : "Opening roll"}
            </>
          ) : !final ? (
            `Tied at ${high} · rolling again`
          ) : (
            <>
              <Crown size={22} aria-hidden="true" className="shrink-0 text-amber-300" />
              <span className="break-words">{winner && winner === myName ? "You go first!" : `${winner ?? "Highest roller"} goes first`}</span>
            </>
          )}
        </span>
        <span aria-hidden={rolling}>
          <Round rolls={round} banner myName={myName} frame={rolling ? frame : undefined} />
        </span>
      </button>
    </div>
  );
}
