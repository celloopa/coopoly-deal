import { useEffect, useState } from "react";
import { Download, PlusSquare, Share, Smartphone, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "deal-install-card-dismissed";

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<() => void>();

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    promptListeners.forEach((fn) => fn());
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    promptListeners.forEach((fn) => fn());
  });
}

function getPlatform(): "ios-safari" | "ios-inapp" | "android" | null {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return null;
  }
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as { standalone?: boolean }).standalone === true;
  if (standalone) return null;

  const ua = navigator.userAgent || "";
  const isIOS =
    /iPhone|iPad|iPod/.test(ua) ||
    (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (isIOS) {
    // True iOS Safari includes "Safari/" and excludes third-party iOS browsers & in-app webviews.
    const isSafari =
      /Safari\//.test(ua) &&
      !/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|Discord|Instagram|FBAN|FBAV|Line|Snapchat|Twitter|GSA\//.test(
        ua,
      );
    return isSafari ? "ios-safari" : "ios-inapp";
  }

  if (/Android/i.test(ua)) return "android";
  return null;
}

function isDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

interface InstallAppCardProps {
  /** Tailor copy for async rooms (emphasizes turn alerts). */
  asyncMode?: boolean;
  className?: string;
}

export function InstallAppCard({
  asyncMode = false,
  className = "",
}: InstallAppCardProps) {
  const [platform] = useState(getPlatform);
  const [dismissed, setDismissed] = useState(isDismissed);
  const [canPrompt, setCanPrompt] = useState(() => deferredPrompt !== null);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    const sync = () => setCanPrompt(deferredPrompt !== null);
    promptListeners.add(sync);
    return () => {
      promptListeners.delete(sync);
    };
  }, []);

  if (!platform || dismissed) return null;

  function dismiss() {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* Ignore unavailable storage. */
    }
  }

  async function triggerInstall() {
    if (!deferredPrompt || installing) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        deferredPrompt = null;
        setCanPrompt(false);
        dismiss();
      }
    } finally {
      setInstalling(false);
    }
  }

  const heading =
    platform === "android"
      ? asyncMode
        ? "Install app for fullscreen play"
        : "Install for fullscreen & quick access"
      : asyncMode
        ? "Add to Home Screen for turn alerts"
        : "Add to Home Screen for fullscreen & alerts";

  return (
    <aside
      aria-label="Install app"
      className={`relative rounded-2xl border border-[rgba(240,193,74,0.28)] bg-[linear-gradient(180deg,rgba(36,28,16,0.88)_0%,rgba(18,13,9,0.94)_100%)] px-3.5 py-3 text-left text-[var(--ink-primary)] shadow-lg ${className}`}
    >
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss install tip"
        className="absolute right-2 top-2 flex size-7 cursor-pointer items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-white/10 hover:text-[var(--ink-primary)]"
      >
        <X className="size-3.5" />
      </button>

      <div className="flex items-start gap-2.5 pr-6">
        <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-[rgba(240,193,74,0.14)] text-[var(--accent)]">
          <Smartphone className="size-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold leading-snug text-[#fff4d6]">
            {heading}
          </p>

          {platform === "ios-inapp" && (
            <p className="mt-1 text-[11px] leading-relaxed text-[var(--ink-secondary)]">
              Open this link in <strong className="text-[var(--ink-primary)]">Safari</strong> first, tap{" "}
              <strong className="text-[var(--ink-primary)]">Share → Add to Home Screen</strong>, then launch from the app icon for fullscreen play and iPhone turn notifications.
            </p>
          )}

          {platform === "ios-safari" && (
            <ol className="mt-1.5 space-y-1 text-[11px] leading-snug text-[var(--ink-secondary)]">
              <li className="flex items-center gap-1.5">
                <Share className="size-3.5 shrink-0 text-[var(--accent)]" aria-hidden />
                <span>
                  Tap <strong className="text-[var(--ink-primary)]">Share</strong> in Safari&apos;s bar
                </span>
              </li>
              <li className="flex items-center gap-1.5">
                <PlusSquare className="size-3.5 shrink-0 text-[var(--accent)]" aria-hidden />
                <span>
                  Tap <strong className="text-[var(--ink-primary)]">Add to Home Screen</strong>, then open the icon
                </span>
              </li>
            </ol>
          )}

          {platform === "android" && canPrompt && (
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-[11px] leading-snug text-[var(--ink-secondary)]">
                Hides the browser bar for extra table room.
              </span>
              <button
                type="button"
                disabled={installing}
                onClick={triggerInstall}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-bold text-[#1a1208] hover:brightness-110 disabled:opacity-60"
              >
                <Download className="size-3.5" aria-hidden />
                {installing ? "Installing…" : "Install"}
              </button>
            </div>
          )}

          {platform === "android" && !canPrompt && (
            <p className="mt-1 text-[11px] leading-relaxed text-[var(--ink-secondary)]">
              Tap your browser menu (<strong className="text-[var(--ink-primary)]">⋮</strong>) →{" "}
              <strong className="text-[var(--ink-primary)]">Install app</strong> or{" "}
              <strong className="text-[var(--ink-primary)]">Add to Home screen</strong> for fullscreen table space.
            </p>
          )}
        </div>
      </div>
    </aside>
  );
}
