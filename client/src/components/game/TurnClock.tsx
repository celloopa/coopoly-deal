import { Pause, Timer } from "lucide-react";
import { useI18n } from "../../i18n";

export function TurnClock({
  seconds,
  paused,
}: {
  seconds: number | null;
  paused: boolean;
}) {
  const { t } = useI18n();
  if (seconds == null) return null;
  const Icon = paused ? Pause : Timer;
  const time =
    Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  return (
    <span
      role="timer"
      aria-label={t.gameSettings.turnTimer}
      className={`inline-flex shrink-0 items-center gap-1 font-bold leading-none tabular-nums tracking-tight text-[clamp(26px,3vw,34px)] ${paused ? "text-amber-200" : seconds <= 10 ? "text-red-300" : "text-white"}`}
    >
      <Icon size={18} aria-hidden />
      {time}
    </span>
  );
}
