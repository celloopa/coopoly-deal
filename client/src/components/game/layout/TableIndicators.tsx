import { Hourglass, Landmark } from "lucide-react";
import { useI18n } from "../../../i18n";

export function ResponseBadge() {
  const { t } = useI18n();
  return (
    <span
      role="img"
      aria-label={t.game.waitingForResponses}
      className="relative inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-amber-300 text-[#291600] shadow-md"
    >
      <span
        aria-hidden
        className="absolute inset-0 rounded-full ring-2 ring-amber-300/75 motion-safe:animate-pulse"
      />
      <Hourglass aria-hidden size={16} strokeWidth={2.5} />
    </span>
  );
}

export function BankTotal({ amount }: { amount: number }) {
  const { t } = useI18n();
  return (
    <span
      aria-label={t.common.bank + " $" + amount + "M"}
      className="inline-flex shrink-0 items-center gap-1 rounded-md bg-emerald-400/10 px-1.5 py-1 text-sm font-bold tracking-normal text-emerald-200 tabular-nums"
    >
      <Landmark size={14} aria-hidden />${amount}M
    </span>
  );
}
