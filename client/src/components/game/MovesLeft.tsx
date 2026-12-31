import { useI18n } from "../../i18n";
import { fmt } from "../../i18n/format";

export function MovesLeft({ limit, played }: { limit: number; played: number }) {
  const { t } = useI18n();
  const left = Math.max(0, limit - played);
  return (
    <span role="status" className="inline-flex items-center justify-center gap-1.5 text-xs font-bold tracking-normal text-amber-200">
      <span aria-hidden className="flex gap-0.5">
        {Array.from({ length: limit }, (_, i) => (
          <span key={i} className={`h-2 w-1.5 rounded-sm ${i < left ? "bg-amber-300" : "bg-white/20"}`} />
        ))}
      </span>
      {fmt(t.game.movesRemaining, {
        n: left,
        moves: left === 1 ? t.common.move : t.common.moves,
      })}
    </span>
  );
}
