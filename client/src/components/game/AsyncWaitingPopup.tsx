import { useEffect, useState } from "react";
import { Bell, BellOff, BellRing, CheckCircle2, Clock, Radio, X } from "lucide-react";
import type { TurnAlerts } from "../../hooks/usePushNotifications";
import type { AsyncWaitEntry, ClientGameState } from "../../types/game";
import { CopyRoomLinkButton } from "../lobby/CopyRoomLinkButton";
import { RoomChatButton } from "./RoomChatDrawer";

const NUDGE_COOLDOWN_MS = 15 * 60 * 1000;

interface AsyncWaitingPopupProps {
  gameState: ClientGameState;
  playerId: string;
  alerts?: TurnAlerts;
  onOpenChat?: () => void;
  unreadChatCount?: number;
  onNudge?: () => void;
  onDismiss: () => void;
}

function formatAgo(timestamp: number, now: number): string {
  const sec = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (sec < 45) return "just now";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}

export function AsyncWaitingPopup({
  gameState,
  playerId,
  alerts,
  onOpenChat,
  unreadChatCount = 0,
  onNudge,
  onDismiss,
}: AsyncWaitingPopupProps) {
  const [clock, setClock] = useState(() => gameState.serverNow ?? Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setClock(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);
  const now = Math.max(clock, gameState.serverNow ?? 0);
  const rawEntries: AsyncWaitEntry[] =
    gameState.asyncWaitStatus && gameState.asyncWaitStatus.length > 0
      ? gameState.asyncWaitStatus.filter((e) => e.playerId !== playerId)
      : (() => {
          const turnOwner = gameState.players.find(
            (p) => p.id === gameState.turn?.playerId && p.id !== playerId,
          );
          if (!turnOwner) return [];
          return [
            {
              playerId: turnOwner.id,
              playerName: turnOwner.name,
              reason: "turn" as const,
              subscribed: false,
              notifiedAt: null,
              nudgedAt: null,
            },
          ];
        })();

  if (rawEntries.length === 0) return null;

  const entries = rawEntries.map((entry) => {
    const player = gameState.players.find((p) => p.id === entry.playerId);
    return {
      ...entry,
      online: Boolean(player && !player.isBot && player.connected),
    };
  });

  const names =
    entries.length === 1
      ? entries[0].playerName
      : entries.length === 2
        ? `${entries[0].playerName} & ${entries[1].playerName}`
        : `${entries[0].playerName} + ${entries.length - 1} others`;

  const anyOnline = entries.some((e) => e.online);
  const isActionWait = entries.some((e) => e.reason === "action");
  const cardsPlayed = gameState.turn?.cardsPlayed ?? 0;
  const movesPerTurn = gameState.settings.movesPerTurn;
  const latestNudge = entries.reduce<number | null>(
    (latest, e) => (e.nudgedAt && (!latest || e.nudgedAt > latest) ? e.nudgedAt : latest),
    null,
  );
  const recentlyNudged = Boolean(latestNudge && now - latestNudge < NUDGE_COOLDOWN_MS);
  const nudgeRemainingMin = latestNudge
    ? Math.max(1, Math.ceil((NUDGE_COOLDOWN_MS - (now - latestNudge)) / 60000))
    : 0;

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label={`Waiting on ${names}`}
      className="pointer-events-none fixed inset-x-3 top-28 z-30 flex justify-center sm:top-24"
    >
      <div className="deal-surface-popover pointer-events-auto w-full max-w-sm rounded-2xl border border-(--surface-hairline-strong) p-4 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            {anyOnline ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                <span className="size-2 rounded-full bg-emerald-400 motion-safe:animate-pulse" />
                Online · actively moving
                {cardsPlayed > 0 && !isActionWait ? ` · ${cardsPlayed}/${movesPerTurn}` : ""}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-(--surface-hairline) bg-(--surface-inset) px-2.5 py-0.5 text-[11px] font-semibold text-(--ink-muted)">
                <Clock size={12} />
                {isActionWait ? "Async · waiting on response" : "Async · waiting on turn"}
              </span>
            )}
            <h2 className="mt-2 truncate font-(--font-display) text-lg font-extrabold text-(--ink-primary)">
              Waiting on {names}
            </h2>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="View table"
            className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-lg border border-(--surface-hairline) bg-(--surface-inset) text-(--ink-muted) hover:text-(--ink-primary)"
          >
            <X size={15} />
          </button>
        </div>

        <p className="mt-1 text-xs leading-relaxed text-(--ink-secondary)">
          {anyOnline
            ? "They're at the table right now taking their move."
            : isActionWait
              ? "They need to respond before the turn can continue."
              : "No turn timer in async mode — you can close the app and come back when it's your turn."}
        </p>

        <div className="mt-3 space-y-1.5 rounded-xl border border-(--surface-hairline) bg-black/25 px-3 py-2.5">
          {entries.map((entry) => (
            <div key={entry.playerId} className="flex items-start gap-2 text-xs">
              {entry.online ? (
                <Radio size={14} className="mt-0.5 shrink-0 text-emerald-400" />
              ) : entry.notifiedAt ? (
                <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-400" />
              ) : entry.subscribed ? (
                <Bell size={14} className="mt-0.5 shrink-0 text-amber-300" />
              ) : (
                <BellOff size={14} className="mt-0.5 shrink-0 text-amber-300/85" />
              )}
              <div className="min-w-0 leading-snug">
                {entry.online ? (
                  <span className="text-emerald-200">
                    <strong className="font-semibold text-(--ink-primary)">{entry.playerName}</strong> is online now
                    {entry.notifiedAt
                      ? ` · notified ${formatAgo(entry.notifiedAt, now)}`
                      : entry.subscribed
                        ? " · turn alerts on"
                        : ""}
                  </span>
                ) : entry.notifiedAt ? (
                  <span className="text-emerald-200">
                    <strong className="font-semibold text-(--ink-primary)">{entry.playerName}</strong> was notified{" "}
                    <span className="text-emerald-300/80">({formatAgo(entry.notifiedAt, now)})</span>
                  </span>
                ) : entry.subscribed ? (
                  <span className="text-(--ink-secondary)">
                    <strong className="font-semibold text-(--ink-primary)">{entry.playerName}</strong> has turn alerts on — tap Nudge to ping them
                  </span>
                ) : (
                  <span className="text-amber-200/90">
                    <strong className="font-semibold text-(--ink-primary)">{entry.playerName}</strong> hasn&apos;t turned on alerts — share the link to remind them
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {onNudge && (
            <button
              type="button"
              onClick={onNudge}
              disabled={recentlyNudged}
              className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-amber-300/40 bg-amber-400/15 px-3 py-2 text-xs font-bold text-(--accent) transition hover:bg-amber-400/25 disabled:cursor-default disabled:opacity-60"
            >
              <BellRing size={14} />
              {recentlyNudged ? `Nudged (${nudgeRemainingMin}m)` : "Nudge"}
            </button>
          )}
          {onOpenChat && <RoomChatButton onOpen={onOpenChat} unread={unreadChatCount} />}
          <CopyRoomLinkButton roomCode={gameState.id} />
          <button
            type="button"
            onClick={onDismiss}
            className="cursor-pointer rounded-xl border border-(--surface-hairline) bg-(--surface-inset) px-3 py-2 text-xs font-semibold text-(--ink-secondary) hover:text-(--ink-primary)"
          >
            View table
          </button>
        </div>

        {alerts && alerts.status === "prompt" && (
          <button
            type="button"
            onClick={alerts.toggle}
            className="mt-2.5 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-(--surface-hairline) bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-white/10"
          >
            <Bell size={12} />
            Turn on alerts so you get pinged on your turn
          </button>
        )}
      </div>
    </div>
  );
}
