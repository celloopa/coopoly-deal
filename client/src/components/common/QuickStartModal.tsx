import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, Layers, ShieldAlert, Sparkles, Zap } from "lucide-react";
import { PrimaryButton, SecondaryButton } from "../ui/Button";

interface QuickStartModalProps {
  isOpen: boolean;
  onOpenRules: () => void;
  onSkip: () => void;
}

export function QuickStartModal({
  isOpen,
  onOpenRules,
  onSkip,
}: QuickStartModalProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="quickstart-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.22, 0.9, 0.32, 1] }}
            className="deal-surface-popover w-full max-w-md rounded-2xl border border-amber-300/25 p-6 shadow-2xl"
          >
            <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/30 bg-amber-400/12 px-2.5 py-1 font-mono text-[10px] font-bold tracking-widest text-(--accent) uppercase">
              <Sparkles size={11} />
              Quick Start
            </div>

            <h2
              id="quickstart-title"
              className="mt-3 font-(--font-display) text-2xl font-extrabold tracking-tight text-(--ink-primary)"
            >
              Played Monopoly Deal before?
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-(--ink-secondary)">
              Here&apos;s the 10-second version — or dive into the full manual before your first hand.
            </p>

            <div className="mt-4 space-y-2.5 rounded-xl border border-(--surface-hairline) bg-black/30 p-3.5">
              <div className="flex items-start gap-2.5 text-xs leading-relaxed text-(--ink-secondary)">
                <Layers size={15} className="mt-0.5 shrink-0 text-(--accent)" />
                <span>
                  <strong className="font-bold text-(--ink-primary)">3 full sets wins.</strong>{" "}
                  Stack matching colors on your board — wildcards fill any gap.
                </span>
              </div>
              <div className="flex items-start gap-2.5 text-xs leading-relaxed text-(--ink-secondary)">
                <Zap size={15} className="mt-0.5 shrink-0 text-(--accent)" />
                <span>
                  <strong className="font-bold text-(--ink-primary)">Up to 3 plays a turn.</strong>{" "}
                  Tap or drag cards to bank cash, build sets, or hit opponents with rent &amp; steals.
                </span>
              </div>
              <div className="flex items-start gap-2.5 text-xs leading-relaxed text-(--ink-secondary)">
                <ShieldAlert size={15} className="mt-0.5 shrink-0 text-(--accent)" />
                <span>
                  <strong className="font-bold text-(--ink-primary)">Pay from the table, never your hand.</strong>{" "}
                  Keep a <strong className="font-semibold text-(--ink-primary)">Just Say No</strong> in hand to block any move.
                </span>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <PrimaryButton
                onClick={onOpenRules}
                size="lg"
                fullWidth
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 7,
                }}
              >
                <BookOpen size={16} />
                The rules
              </PrimaryButton>
              <SecondaryButton
                onClick={onSkip}
                size="lg"
                fullWidth
                style={{
                  fontFamily: "var(--font-display)",
                  fontWeight: 800,
                }}
              >
                F the rules
              </SecondaryButton>
            </div>

            <p className="mt-3.5 text-center font-mono text-[10px] tracking-wide text-(--ink-muted)">
              Full game manual is always under <span className="text-(--accent)">Rules</span> in the top-left.
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
