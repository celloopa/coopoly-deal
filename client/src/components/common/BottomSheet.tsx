// BottomSheet — layout-aware dialog shell.
//
// Despite the name (kept for backwards-compat with all the in-game dialogs
// that already import it), this renders the design's DialogShell:
//   - compact (<880px): bottom sheet that slides up from below — the
//     mobile thumb-zone pattern.
//   - table   (>=880px): centered modal — keeps decision focus without
//     scaling up a sheet that would dominate a desktop screen.
//
// Both variants share the same dark-glass + accent-dot + drag-handle chrome.
// Backdrop is clickable (close on outside-tap), and ESC closes too.

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useEffectEvent, useState } from "react";
import type { ReactNode } from "react";
import { useSoundManager } from "../../hooks/useSoundManager";
import { useLayout, useViewportPosture } from "../../hooks/useLayout";
import { ModalCloseButton } from "./ModalCloseButton";

// Only the foremost sheet handles Escape, including when it cannot close.
const openSheets = new Set<symbol>();

interface BottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  footer?: ReactNode;
  reference?: { title: string; content: ReactNode };
  /** Tailwind height class (e.g. "h-80"). Honored on compact (sheet) only. */
  height?: string;
  /** Tailwind max-width class (e.g. "max-w-lg"). Honored on both variants. */
  maxWidth?: string;
  playSound?: boolean;
  /** When false, hides the X button and disables ESC close. */
  closable?: boolean;
  /** Optional extra control placed in the header beside the reference toggle. */
  headerAction?: ReactNode;
}

export function BottomSheet({
  isOpen,
  onClose,
  title,
  children,
  footer,
  reference,
  height = "h-80",
  maxWidth = "max-w-lg",
  playSound = false,
  closable = true,
  headerAction,
}: BottomSheetProps) {
  const [showReference, setShowReference] = useState(true);
  const wide = reference && showReference;
  const { play } = useSoundManager();
  const layout = useLayout();
  const { wideCompact } = useViewportPosture();
  const isModal = layout === "table";

  useEffect(() => {
    if (isOpen && playSound) play("buttonClick");
  }, [isOpen, playSound, play]);

  const dismiss = useEffectEvent(() => {
    if (closable) onClose();
  });

  useEffect(() => {
    if (!isOpen) return;
    const id = Symbol();
    openSheets.add(id);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.repeat && !event.defaultPrevented &&
          Array.from(openSheets).at(-1) === id) {
        dismiss();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      openSheets.delete(id);
    };
  }, [isOpen]);

  // Shared header
  const header = (
    <div
      style={{
        padding: "14px 18px 12px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        borderBottom: "1px solid var(--surface-hairline)",
        flexShrink: 0,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        {title && (
          <>
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: 999,
                background: "var(--accent)",
                boxShadow: "0 0 8px var(--accent)",
              }}
            />
            <span
              style={{
                fontFamily: "var(--font-display)",
                fontSize: 16,
                fontWeight: 700,
                letterSpacing: "-0.01em",
                color: "var(--ink-primary)",
              }}
            >
              {title}
            </span>
          </>
        )}
      </div>
      <div className="flex items-center gap-1.5">
        {headerAction}
        {reference && isModal && (
          <button type="button" aria-pressed={showReference} onClick={() => setShowReference(!showReference)}
            aria-label={reference.title} title={reference.title}
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg border border-[var(--surface-hairline-strong)] aria-pressed:bg-[var(--surface-hover)] aria-pressed:text-[var(--accent)]">
            {showReference ? <PanelLeftClose size={17} aria-hidden /> : <PanelLeftOpen size={17} aria-hidden />}
          </button>
        )}
        {closable && <ModalCloseButton onClick={onClose} />}
      </div>
    </div>
  );

  const baseShellStyle: React.CSSProperties = {
    background: "var(--surface-popover)",
    color: "var(--ink-primary)",
    fontFamily: "var(--font-ui)",
    boxShadow: "var(--sh-panel)",
    border: "1px solid var(--surface-hairline-strong)",
    overflow: "hidden",
    display: "flex",
    flexDirection: "column",
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop — clicking it closes the dialog when closable.
              On mobile, a lighter dim keeps the table partially visible
              so the player can glance at their bank/sets. */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100]"
            style={{
              background: isModal
                ? "rgba(0,0,0,0.35)"
                : "rgba(0,0,0,0.20)",
              backdropFilter: isModal ? "blur(2px)" : "none",
              cursor: closable ? "pointer" : "default",
            }}
            onClick={closable ? onClose : undefined}
          />

          {isModal ? (
            // ───── Centered modal (desktop / tablet ≥880px) ─────
            <motion.div
              role="dialog"
              aria-label={title}
              aria-modal="true"
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: [0.22, 0.9, 0.32, 1] }}
              className={`fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-[110] w-full ${wide ? "max-w-[min(96vw,1500px)]" : maxWidth}`}
              style={{
                ...baseShellStyle,
                borderRadius: 16,
                maxHeight: "85vh",
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex min-h-0" style={{ height: wide ? "85dvh" : undefined }}>
                {wide && (
                  <aside className="min-w-0 flex-1 overflow-y-auto border-e border-[var(--surface-hairline)] bg-[var(--surface-tray)] p-4">
                    <h2 className="mb-3 font-semibold text-[var(--accent)]">{reference.title}</h2>
                    {reference.content}
                  </aside>
                )}
                <div className={wide ? "flex w-[min(46vw,512px)] flex-col" : "flex w-full flex-col"}>
                  {header}
                  <div
                    style={{
                      flex: 1,
                      overflowY: "auto",
                      padding: "14px 22px 18px",
                    }}
                  >
                    {children}
                  </div>
                  {footer && (
                    <div
                      style={{
                        padding: "14px 22px",
                        borderTop: "1px solid var(--surface-hairline)",
                        flexShrink: 0,
                      }}
                    >
                      {footer}
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          ) : (
            // ───── Bottom sheet (mobile / compact) ─────
            <motion.div
              role="dialog"
              aria-label={title}
              aria-modal="true"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 300 }}
              className={`fixed bottom-0 left-0 right-0 mx-auto z-[110] w-full ${wideCompact ? "max-w-xl" : maxWidth} ${height}`}
              style={{
                ...baseShellStyle,
                maxHeight: "88dvh",
                borderTopLeftRadius: 18,
                borderTopRightRadius: 18,
                borderBottomLeftRadius: wideCompact ? 18 : 0,
                borderBottomRightRadius: wideCompact ? 18 : 0,
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {header}
              <div
                style={{
                  flex: 1,
                  overflowY: "auto",
                  padding: "14px 18px 18px",
                }}
              >
                {reference && (
                  <details className="mb-3 deal-surface-inset px-3 open:pb-3">
                    <summary className="cursor-pointer py-3 text-sm font-semibold text-[var(--accent)]">{reference.title}</summary>
                    {reference.content}
                  </details>
                )}
                {children}
              </div>
              {footer && (
                <div
                  style={{
                    padding: "12px 18px",
                    paddingBottom: "max(12px, env(safe-area-inset-bottom))",
                    borderTop: "1px solid var(--surface-hairline)",
                    flexShrink: 0,
                  }}
                >
                  {footer}
                </div>
              )}
            </motion.div>
          )}
        </>
      )}
    </AnimatePresence>
  );
}
