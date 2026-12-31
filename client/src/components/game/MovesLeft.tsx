import { useI18n } from "../../i18n";
import { fmt } from "../../i18n/format";

export function MovesLeft({ limit, played }: { limit: number; played: number }) {
  const { t } = useI18n();
  const left = Math.max(0, limit - played);
  const label = fmt(t.game.movesRemaining, {
    n: left,
    moves: left === 1 ? t.common.move : t.common.moves,
  });
  const [before, after] = label.split(String(left));
  return (
    <span
      role="status"
      aria-label={label}
      title={label}
      className="inline-flex items-center gap-1.5 align-middle text-xs font-bold tracking-normal text-amber-200"
    >
      {before?.trim()}
      <strong className="text-[28px] leading-none tabular-nums">{left}</strong>
      {after?.trim()}
    </span>
  );
}
