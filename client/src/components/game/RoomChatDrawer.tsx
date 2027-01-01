import { useLayoutEffect, useRef, useState } from "react";
import { MessageCircle, Send, X } from "lucide-react";
import type { ClientGameState } from "../../types/game";
import { AVATAR_COLORS } from "./layout/OpponentCarousel";

export function RoomChatButton({ onOpen, unread }: { onOpen: () => void; unread: number }) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onOpen}
      className="flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-(--surface-hairline) bg-(--surface-inset) px-2.5 text-xs font-bold text-(--ink-primary) transition hover:border-(--accent) sm:px-3"
    >
      <MessageCircle size={14} className="text-(--accent)" />
      Chat
      {unread > 0 && (
        <span className="min-w-4 rounded-full bg-emerald-300 px-1 text-[10px] tabular-nums text-emerald-950">
          {unread}
        </span>
      )}
    </button>
  );
}

interface RoomChatDrawerProps {
  gameState: ClientGameState;
  playerId: string;
  isSpectating: boolean;
  onSend?: (text: string) => void;
  onClose: () => void;
}

const timeFormat = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function RoomChatDrawer({
  gameState, playerId, isSpectating, onSend, onClose,
}: RoomChatDrawerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState("");
  const messages = gameState.chatMessages ?? [];
  const newestId = messages.at(-1)?.id;
  const online = gameState.players.filter((player) => player.connected && !player.isBot).length;
  const readOnly = isSpectating || !onSend;

  useLayoutEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    const viewport = window.visualViewport;
    function fitViewport() {
      if (!viewport) return;
      modal.style.top = `${viewport.offsetTop}px`;
      modal.style.height = `${viewport.height}px`;
    }
    fitViewport();
    viewport?.addEventListener("resize", fitViewport);
    viewport?.addEventListener("scroll", fitViewport);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const desktop = window.matchMedia("(min-width: 640px)").matches;
      panel.current?.animate(
        [{ transform: desktop ? "translateX(105%)" : "translateY(100%)" }, { transform: "none" }],
        { duration: 230, easing: "cubic-bezier(.2,.8,.2,1)" },
      );
    }
    return () => {
      viewport?.removeEventListener("resize", fitViewport);
      viewport?.removeEventListener("scroll", fitViewport);
      modal.close();
    };
  }, []);

  useLayoutEffect(() => {
    const log = list.current!;
    log.scrollTop = log.scrollHeight;
  }, [newestId]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="room-chat-title"
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden border-0 bg-transparent p-0 backdrop:bg-black/50"
      style={{ animation: "none" }}
    >
      <section
        ref={panel}
        className="deal-surface-popover absolute inset-0 flex w-full flex-col overflow-hidden pt-[env(safe-area-inset-top)] backdrop-blur-xl sm:inset-y-3 sm:right-3 sm:left-auto sm:max-w-md sm:rounded-2xl sm:pt-0"
      >
        <header className="flex items-center gap-3 border-b border-(--surface-hairline) p-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 id="room-chat-title" className="text-lg font-bold text-(--ink-primary)">Room Chat</h2>
              <span className="truncate rounded-md bg-(--surface-inset) px-2 py-1 font-mono text-xs text-(--accent)">#{gameState.id}</span>
            </div>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-(--ink-secondary)">
              <span className="size-2 rounded-full bg-emerald-400" />{online} online
            </p>
          </div>
          <button type="button" aria-label="Close chat" onClick={onClose} className="grid size-10 place-items-center rounded-full bg-(--surface-inset) text-(--ink-secondary) hover:text-(--ink-primary)">
            <X size={19} />
          </button>
        </header>
        <div ref={list} role="log" aria-label="Room messages" className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-4 select-text">
          {!messages.length && (
            <p className="grid h-full place-items-center text-center text-sm text-(--ink-muted)">No messages yet — say hi to the table.</p>
          )}
          {messages.map((message) => {
            const own = message.playerId === playerId;
            const index = gameState.players.findIndex((player) => player.id === message.playerId);
            const color = AVATAR_COLORS[Math.max(0, index) % AVATAR_COLORS.length];
            return (
              <div key={message.id} className={`flex flex-col gap-1 ${own ? "items-end" : "items-start"}`}>
                <div className="flex max-w-full items-baseline gap-2 px-1 text-xs">
                  {!own && <strong className="truncate" style={{ color }}>{message.playerName}</strong>}
                  <time className="text-[11px] tabular-nums text-(--ink-muted)">{timeFormat.format(message.createdAt)}</time>
                </div>
                <p className={`max-w-[86%] rounded-2xl px-3.5 py-2 text-sm whitespace-pre-wrap text-(--ink-primary) [overflow-wrap:anywhere] ${own ? "rounded-br-sm bg-amber-400/20" : "rounded-bl-sm bg-(--surface-inset)"}`}>
                  {message.text}
                </p>
              </div>
            );
          })}
        </div>
        <form
          className="border-t border-(--surface-hairline) p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
          onSubmit={(event) => {
            event.preventDefault();
            const text = draft.trim();
            if (!text || readOnly) return;
            onSend(text);
            setDraft("");
          }}
        >
          {isSpectating && <p className="mb-2 text-center text-xs text-(--ink-muted)">Spectators can read chat only.</p>}
          <div className="flex gap-2">
            <input
              aria-label="Message the table"
              placeholder="Message the table..."
              maxLength={400}
              disabled={readOnly}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              className="min-w-0 flex-1 rounded-xl border border-(--surface-hairline) bg-(--surface-inset) px-3 text-base text-(--ink-primary) placeholder:text-(--ink-muted) focus:border-(--accent) disabled:opacity-50"
            />
            <button type="submit" aria-label="Send message" disabled={readOnly || !draft.trim()} className="grid size-11 place-items-center rounded-xl bg-(--accent) text-black disabled:opacity-40">
              <Send size={18} />
            </button>
          </div>
        </form>
      </section>
    </dialog>
  );
}
