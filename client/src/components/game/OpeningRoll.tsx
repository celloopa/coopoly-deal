import { useEffect, useState } from "react";
import { Dice1, Dice2, Dice3, Dice4, Dice5, Dice6 } from "lucide-react";
import type { ClientGameState } from "../../types/game";

const faces = [Dice1, Dice2, Dice3, Dice4, Dice5, Dice6];
type Rolls = NonNullable<ClientGameState["openingRolls"]>;

function Round({
  rolls,
  animate = false,
}: {
  rolls: Rolls[number];
  animate?: boolean;
}) {
  const high = Math.max(...rolls.map((r) => r.value));
  return (
    <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs">
      {rolls.map(({ player, value }, i) => {
        const Face = faces[value - 1]!;
        return (
          <span
            key={i}
            className={`flex min-w-0 items-center gap-1 ${value === high ? "font-bold text-amber-200" : "text-white/80"}`}
          >
            <Face
              size={animate ? 24 : 16}
              aria-label={String(value)}
              role="img"
              className={
                animate
                  ? "shrink-0 motion-safe:animate-[spin_450ms_ease-out_1]"
                  : "shrink-0"
              }
            />
            <span className="break-all">{player}</span>
          </span>
        );
      })}
    </div>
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

// Server time keeps late joiners from replaying the opening over a live turn.
export function OpeningRoll({ game }: { game: ClientGameState }) {
  const rounds = game.openingRolls;
  const count = rounds?.length ?? 0;
  const [elapsed, setElapsed] = useState(() =>
    Math.max(0, (game.serverNow ?? Date.now()) - (game.startedAt ?? 0)),
  );
  const index = Math.floor(elapsed / 2000);
  useEffect(() => {
    if (index >= count) return;
    const next = (index + 1) * 2000;
    const timer = setTimeout(() => setElapsed(next), next - elapsed);
    return () => clearTimeout(timer);
  }, [elapsed, index, count]);
  const round = rounds?.[index];
  if (!round) return null;
  return (
    <div
      role="status"
      className="pointer-events-none absolute top-16 left-1/2 z-20 w-max max-w-[92vw] -translate-x-1/2 rounded-xl border border-amber-200/35 bg-[#121a20]/95 px-4 py-3 text-center text-white shadow-xl"
    >
      <div className="mb-2 text-sm font-bold">
        {index + 1 < count
          ? "Tied · rolling again"
          : game.turnHistory?.[0]?.player + " goes first"}
      </div>
      <Round key={index} rolls={round} animate />
    </div>
  );
}
