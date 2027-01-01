import type { TurnAlerts } from "../../../hooks/usePushNotifications";
import { ResponseBadge, BankTotal } from "./TableIndicators";
// Chrome — TopBar, PlayerCrest, TurnPill, OpponentSeat, OpponentRail.
// Decorative chrome that sits over the felt surface.

import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  ArrowLeft,
  Bell,
  BookOpen,
  Check,
  Copy,
  Eye,
  Flag,
  History,
  Menu,
  Settings,
  X,
} from "lucide-react";
import { useI18n } from "../../../i18n";
import { GoldStar } from "../../ui/GoldStar";
import { copyToClipboard, getJoinUrl } from "../../../utils/room-link";

// ────────────────────────────────────────────────────────────────────
// IconButton — small dark glass button (Music / Settings / nav arrows).
// ────────────────────────────────────────────────────────────────────

interface IconButtonProps {
  children: ReactNode;
  onClick?: () => void;
  title?: string;
}

export function IconButton({ children, onClick, title }: IconButtonProps) {
  return (
    <button
      onClick={onClick}
      title={title}
      style={{
        width: 32,
        height: 32,
        borderRadius: 8,
        background: "rgba(0,0,0,0.35)",
        border: "1px solid rgba(255,255,255,0.06)",
        color: "rgba(255,255,255,0.85)",
        cursor: "pointer",
        fontSize: 15,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        boxShadow: "inset 0 1px 0 rgba(255,255,255,0.06)",
      }}
    >
      {children}
    </button>
  );
}

// ────────────────────────────────────────────────────────────────────
// TopBar — title + room code + (optional) actions.
// Resign now requires a confirm step (popover below the button).
// ────────────────────────────────────────────────────────────────────

interface TopBarProps {
  alerts?: TurnAlerts;
  nudge?: ReactNode;
  compactActions?: ReactNode;
  summary?: ReactNode;
  roomCode: string;
  compact?: boolean;
  useSocialistTheme?: boolean;
  onRules?: () => void;
  onSettings?: () => void;
  onToggleHistory?: () => void;
  onResign?: () => void;
  onLeave?: () => void;
  onDevTools?: () => void;
  showResign?: boolean;
  showLeave?: boolean;
  showDevTools?: boolean;
  isSpectating?: boolean;
}

export function TopBar({
  alerts,
  nudge,
  compactActions,
  summary,
  roomCode,
  compact = false,
  useSocialistTheme = false,
  onRules,
  onSettings,
  onToggleHistory,
  onResign,
  onLeave,
  onDevTools,
  showResign = false,
  showLeave = false,
  showDevTools = false,
  isSpectating = false,
}: TopBarProps) {
  const { t } = useI18n();
  const [confirmResign, setConfirmResign] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
        setConfirmResign(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        setConfirmResign(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const asyncControls = alerts && (
    <div className="flex items-center gap-2">
      <IconButton title="Home" onClick={onLeave}><ArrowLeft size={16} aria-label="Home" /></IconButton>
      <button title="Turn Notifications" aria-label="Turn Notifications" aria-pressed={alerts.status === "subscribed"}
        disabled={alerts.status === "loading"} onClick={alerts.toggle}
        className="grid size-8 place-items-center rounded-lg border border-[var(--surface-hairline)] bg-[var(--surface-inset)] text-[var(--ink-muted)] aria-pressed:border-[var(--accent)] aria-pressed:text-[var(--accent)]">
        <Bell size={15} />
      </button>
    </div>
  );

  return (
    <div
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        height: compact ? 48 : 56,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: compact ? 6 : 12,
        padding: compact ? "0 10px" : "0 22px",
        zIndex: 30,
        background:
          "linear-gradient(180deg, rgba(0,0,0,0.5) 0%, rgba(0,0,0,0.0) 100%)",
      }}
    >
      {!compact && alerts && nudge && (
        <div className="absolute inset-x-3 top-full flex h-10 items-center justify-between">
          <div className="ml-auto">{nudge}</div>
        </div>
      )}
      <div style={{ display: "flex", alignItems: "center", gap: compact ? 6 : alerts ? 6 : 12, minWidth: 0, overflow: "hidden" }}>
        {!compact && !alerts && <div
          style={{
            fontFamily: "var(--font-display)",
            fontWeight: 800,
            fontSize: 19,
            letterSpacing: "-0.02em",
            color: "#f5ead0",
            textShadow: "0 1px 0 rgba(0,0,0,0.5)",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {useSocialistTheme ? <><GoldStar size={19} /> {t.socialist.title}</> : t.lobby.title}
        </div>}
        <div
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: 11,
            padding: "3px 8px",
            borderRadius: 6,
            background: "rgba(0,0,0,0.4)",
            color: "rgba(255,255,255,0.75)",
            border: "1px solid rgba(255,255,255,0.06)",
            letterSpacing: "0.12em",
            flexShrink: 0,
          }}
        >
          {roomCode}
        </div>
        {!compact && alerts && <span className="rounded-full bg-[var(--surface-inset)] px-2 py-1 text-[10px] font-semibold text-[var(--ink-muted)]">Async</span>}
        {!compact && asyncControls}
        {isSpectating && (
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              fontFamily: "var(--font-mono)",
              fontSize: 10,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              padding: "3px 8px",
              borderRadius: 6,
              background: "rgba(0,0,0,0.4)",
              border:
                "1px solid color-mix(in oklab, var(--accent, #f0c14a) 35%, transparent)",
              color: "var(--accent, #f0c14a)",
            }}
          >
            <Eye className="w-3 h-3" />
            {t.spectate.badge}
          </div>
        )}
      </div>
      <div
        ref={menuRef}
        style={{
          display: "flex",
          alignItems: "center",
          gap: compact ? 6 : 8,
          position: "relative",
          flexShrink: 0,
        }}
      >
        {compact ? (
          <>
            {compactActions}
            {summary}
            <button
              type="button"
              aria-label="Game menu"
              aria-expanded={menuOpen}
              onClick={() => {
                setMenuOpen((prev) => !prev);
                setConfirmResign(false);
              }}
              className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg border border-(--surface-hairline) bg-black/40 text-(--ink-primary) hover:border-(--accent)"
            >
              {menuOpen ? <X size={16} /> : <Menu size={16} />}
            </button>
            {menuOpen && (
              <div
                role="menu"
                className="deal-surface-popover absolute top-full right-0 z-50 mt-2 w-56 rounded-xl border border-(--surface-hairline-strong) p-1.5 shadow-2xl"
              >
                {(alerts || showLeave) && onLeave && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onLeave();
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-(--ink-primary) hover:bg-white/8"
                  >
                    <ArrowLeft size={15} className="text-(--ink-secondary)" />
                    <span>{alerts ? "Home · Your Games" : t.game.leave}</span>
                  </button>
                )}
                {alerts && (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={alerts.status === "loading"}
                    onClick={() => alerts.toggle()}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-(--ink-primary) hover:bg-white/8 disabled:opacity-50"
                  >
                    <Bell size={15} className={alerts.status === "subscribed" ? "text-(--accent)" : "text-(--ink-secondary)"} />
                    <span className="flex-1">Turn Alerts</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        alerts.status === "subscribed"
                          ? "bg-amber-400/20 text-(--accent)"
                          : "bg-white/8 text-(--ink-muted)"
                      }`}
                    >
                      {alerts.status === "subscribed" ? "On" : "Off"}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    void copyToClipboard(getJoinUrl(roomCode)).then((ok) => {
                      if (!ok) return;
                      setLinkCopied(true);
                      window.setTimeout(() => setLinkCopied(false), 1600);
                    });
                  }}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-(--ink-primary) hover:bg-white/8"
                >
                  {linkCopied ? (
                    <Check size={15} className="text-emerald-300" />
                  ) : (
                    <Copy size={15} className="text-(--ink-secondary)" />
                  )}
                  <span>{linkCopied ? "Link copied!" : "Copy room link"}</span>
                </button>
                {onToggleHistory && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onToggleHistory();
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-(--ink-primary) hover:bg-white/8"
                  >
                    <History size={15} className="text-(--ink-secondary)" />
                    <span>Turn history</span>
                  </button>
                )}
                {onRules && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onRules();
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-(--ink-primary) hover:bg-white/8"
                  >
                    <BookOpen size={15} className="text-(--accent)" />
                    <span>{t.common.gameRules}</span>
                  </button>
                )}
                {onSettings && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onSettings();
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-(--ink-primary) hover:bg-white/8"
                  >
                    <Settings size={15} className="text-(--ink-secondary)" />
                    <span>{t.game.settings}</span>
                  </button>
                )}
                {showDevTools && onDevTools && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onDevTools();
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-purple-200 hover:bg-white/8"
                  >
                    <span>{t.game.dev}</span>
                  </button>
                )}
                {showResign && onResign && (
                  <>
                    <div className="my-1 h-px bg-(--surface-hairline)" />
                    {!confirmResign ? (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => setConfirmResign(true)}
                        className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-bold text-red-300 hover:bg-red-500/15"
                      >
                        <Flag size={15} />
                        <span>{t.game.resign}</span>
                      </button>
                    ) : (
                      <div className="rounded-lg border border-red-400/25 bg-red-950/60 p-2.5">
                        <div className="text-xs font-bold text-red-200">{t.game.resignConfirm}</div>
                        <div className="mt-0.5 text-[11px] text-red-200/75">{t.game.resignDescription}</div>
                        <div className="mt-2 flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmResign(false)}
                            className="flex-1 cursor-pointer rounded-md bg-white/10 py-1.5 text-xs font-semibold text-white"
                          >
                            {t.common.cancel}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmResign(false);
                              setMenuOpen(false);
                              onResign();
                            }}
                            className="flex-1 cursor-pointer rounded-md bg-red-600 py-1.5 text-xs font-bold text-white"
                          >
                            {t.game.resign}
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </>
        ) : (
          <>
            {showDevTools && onDevTools && (
              <button
                onClick={onDevTools}
                style={{
                  fontFamily: "var(--font-display)",
                  fontSize: 12,
                  fontWeight: 700,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  padding: "6px 10px",
                  background: "linear-gradient(180deg, #4a2a6a 0%, #2a1a3a 100%)",
                  color: "#f0d8ff",
                  border: "none",
                  borderRadius: 8,
                  boxShadow:
                    "inset 0 1px 0 rgba(255,200,255,0.18), 0 1px 0 rgba(0,0,0,0.5)",
                  cursor: "pointer",
                }}
              >
                {t.game.dev}
              </button>
            )}
            {onRules && <IconButton title={t.common.gameRules} onClick={onRules}>
              <BookOpen size={16} />
            </IconButton>}
            {summary}
            {onSettings && <IconButton title={t.game.settings} onClick={onSettings}>
              <Settings size={14} />
            </IconButton>}
            {showResign && onResign && (
              <button
                onClick={() => setConfirmResign(true)}
                style={{
                  fontFamily: "var(--font-display)",
                  fontSize: 12,
                  fontWeight: 700,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  padding: "7px 14px",
                  whiteSpace: "nowrap",
                  flexShrink: 0,
                  background: "linear-gradient(180deg, #4a1a1a 0%, #2a0e0e 100%)",
                  color: "#f0c8c8",
                  border: "none",
                  borderRadius: 8,
                  boxShadow:
                    "inset 0 1px 0 rgba(255,200,200,0.18), 0 1px 0 rgba(0,0,0,0.5), 0 4px 8px -2px rgba(0,0,0,0.5)",
                  cursor: "pointer",
                }}
              >
                {t.game.resign}
              </button>
            )}
            {showLeave && onLeave && (
              <button
                onClick={onLeave}
                style={{
                  fontFamily: "var(--font-display)",
                  fontSize: 12,
                  fontWeight: 700,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  padding: "7px 14px",
                  background: "linear-gradient(180deg, #2a1a4a 0%, #160a2a 100%)",
                  color: "#e0d0ff",
                  border: "none",
                  borderRadius: 8,
                  boxShadow:
                    "inset 0 1px 0 rgba(255,255,255,0.18), 0 1px 0 rgba(0,0,0,0.5)",
                  cursor: "pointer",
                }}
              >
                {t.game.leave}
              </button>
            )}
            {confirmResign && onResign && (
          <div
            style={{
              position: "absolute",
              top: "100%",
              right: 0,
              marginTop: 6,
              background:
                "linear-gradient(180deg, #2a1414 0%, #160808 100%)",
              padding: 14,
              borderRadius: 10,
              boxShadow: "var(--sh-panel)",
              border: "1px solid rgba(255,180,180,0.15)",
              minWidth: 240,
              zIndex: 40,
            }}
          >
            <div
              style={{
                color: "#f0c8c8",
                fontFamily: "var(--font-display)",
                fontSize: 14,
                fontWeight: 700,
                marginBottom: 4,
              }}
            >
              {t.game.resignConfirm}
            </div>
            <div
              style={{
                color: "rgba(240,200,200,0.7)",
                fontSize: 11,
                marginBottom: 10,
              }}
            >
              {t.game.resignDescription}
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <button
                onClick={() => setConfirmResign(false)}
                style={{
                  flex: 1,
                  padding: "6px 10px",
                  borderRadius: 6,
                  background: "rgba(255,255,255,0.06)",
                  color: "#fff",
                  border: "none",
                  fontFamily: "var(--font-ui)",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {t.common.cancel}
              </button>
              <button
                onClick={() => {
                  setConfirmResign(false);
                  onResign();
                }}
                style={{
                  flex: 1,
                  padding: "6px 10px",
                  borderRadius: 6,
                  background: "#8a2020",
                  color: "#fff",
                  border: "none",
                  fontFamily: "var(--font-ui)",
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {t.game.resign}
              </button>
            </div>
          </div>
        )}
          </>
        )}
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────
// PlayerCrest — name + initial + stats pill. The "you" version with extra
// info; opponents use the smaller OpponentSeat below.
// ────────────────────────────────────────────────────────────────────

interface PlayerCrestProps {
  name: string;
  initial: string;
  color?: string;
  sets?: number;
  totalSetsNeeded?: number;
  money?: number;
  handCount?: number;
  isYou?: boolean;
  active?: boolean;
  compact?: boolean;
}

export function PlayerCrest({
  name,
  initial,
  color = "var(--accent, #f0c14a)",
  sets = 0,
  totalSetsNeeded = 3,
  money = 0,
  handCount = 0,
  isYou = false,
  active = false,
  compact = false,
}: PlayerCrestProps) {
  const { t } = useI18n();
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: compact ? 8 : 10,
        padding: compact ? "6px 10px" : "8px 14px",
        borderRadius: 999,
        background: active
          ? "linear-gradient(180deg, rgba(0,0,0,0.5), rgba(0,0,0,0.7))"
          : "linear-gradient(180deg, rgba(0,0,0,0.32), rgba(0,0,0,0.5))",
        boxShadow: active
          ? "inset 0 1px 0 rgba(255,255,255,0.08), inset 0 0 0 1px rgba(255,255,255,0.06), 0 2px 8px rgba(0,0,0,0.4)"
          : "inset 0 1px 0 rgba(255,255,255,0.06), inset 0 0 0 1px rgba(255,255,255,0.04)",
        transition: "box-shadow var(--d-base) var(--ease-out-soft)",
      }}
    >
      <div
        style={{
          width: compact ? 26 : 30,
          height: compact ? 26 : 30,
          borderRadius: "50%",
          background: `linear-gradient(180deg, ${color} 0%, color-mix(in oklab, ${color} 65%, #000) 100%)`,
          color: "#1a1208",
          fontFamily: "var(--font-display)",
          fontWeight: 800,
          fontSize: compact ? 13 : 14,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow:
            "inset 0 1px 0 rgba(255,255,255,0.4), inset 0 -1px 0 rgba(0,0,0,0.2), 0 1px 2px rgba(0,0,0,0.4)",
        }}
      >
        {initial}
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          minWidth: 0,
        }}
      >
        <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
          <span
            style={{
              fontFamily: "var(--font-display)",
              fontWeight: 700,
              fontSize: compact ? 12 : 13.5,
              color: "#f5ead0",
              letterSpacing: "-0.01em",
              whiteSpace: "nowrap",
            }}
          >
            {name}
          </span>
          {isYou && (
            <span
              style={{
                fontSize: 9,
                fontFamily: "var(--font-mono)",
                letterSpacing: "0.12em",
                color,
              }}
            >
              ({t.common.you.toUpperCase()})
            </span>
          )}
        </div>
        <div
          style={{
            display: "flex",
            gap: compact ? 8 : 10,
            fontFamily: "var(--font-mono)",
            fontSize: 10,
            color: "rgba(255,255,255,0.7)",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          <BankTotal amount={money} />
          <span>
            <span style={{ color }}>
              {sets}/{totalSetsNeeded}
            </span>{" "}
            {t.common.sets}
          </span>
          <span>{handCount}c</span>
        </div>
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────
// TurnPill — "Your Turn / 3 moves left" or "Waiting" indicator.
// ────────────────────────────────────────────────────────────────────

interface TurnPillProps {
  status?: "your" | "waiting";
  label: string;
  sub?: ReactNode;
}

export function TurnPill({ status = "your", label, sub }: TurnPillProps) {
  const colors = {
    your: {
      bg: "color-mix(in oklab, var(--accent, #f0c14a) 15%, transparent)",
      text: "var(--accent, #f5d883)",
    },
    waiting: {
      bg: "rgba(255,255,255,0.06)",
      text: "rgba(255,255,255,0.85)",
    },
  };
  const c = colors[status];
  const isYour = status === "your";
  return (
    <div
      className={isYour ? "turn-pill-pulse" : undefined}
      style={{
        display: "inline-flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "6px 18px",
        borderRadius: 999,
        background: c.bg,
        boxShadow: isYour
          ? "inset 0 1px 0 rgba(255,255,255,0.05), 0 0 0 1px color-mix(in oklab, var(--accent, #f0c14a) 35%, transparent)"
          : "inset 0 1px 0 rgba(255,255,255,0.05)",
      }}
    >
      <div
        style={{
          fontFamily: "var(--font-display)",
          fontWeight: 700,
          fontSize: 13,
          letterSpacing: "0.04em",
          color: c.text,
        }}
      >
        {label}
      </div>
      {sub && (
        <div
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: 10,
            color: "rgba(255,255,255,0.55)",
            letterSpacing: "0.05em",
          }}
        >
          {sub}
        </div>
      )}
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────
// OpponentSeat — one opponent's chip in the rail. Toggle to filter tables.
// ────────────────────────────────────────────────────────────────────

export interface OpponentSeatPlayer {
  id: string;
  name: string;
  initial: string;
  color: string;
  sets: number;
  totalSetsNeeded: number;
  money: number;
  handCount: number;
  isCurrentTurn?: boolean;
  isWaitingForAction?: boolean;
  connected?: boolean;
  online?: boolean;
  resigned?: boolean;
}

interface OpponentSeatProps {
  player: OpponentSeatPlayer;
  isSelected: boolean;
  isAllSelected: boolean;
  compact?: boolean;
  asyncMode?: boolean;
  onClick: () => void;
}

export function OpponentSeat({
  player,
  isSelected,
  isAllSelected,
  compact = false,
  asyncMode = false,
  onClick,
}: OpponentSeatProps) {
  const away = asyncMode ? Boolean(player.resigned) : player.connected === false;
  const activeOnline = Boolean(
    asyncMode && player.online && (player.isCurrentTurn || player.isWaitingForAction),
  );
  const size = compact ? 22 : 25;
  return (
    <button
      type="button"
      data-opp-id={player.id}
      aria-pressed={isSelected}
      disabled={away}
      title={
        activeOnline
          ? `${player.name} — online & actively moving`
          : asyncMode && player.online
            ? `${player.name} — online`
            : undefined
      }
      onClick={onClick}
      className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full whitespace-nowrap transition-colors disabled:cursor-default"
      style={{
        width: "auto",
        padding: compact ? "4px 8px 4px 4px" : "4px 10px 4px 5px",
        background: isSelected ? "var(--surface-tray-elevated)" : "var(--surface-inset)",
        border: "1px solid " + (player.isCurrentTurn
          ? "var(--accent)"
          : isSelected ? "var(--ink-primary)" : "var(--surface-hairline)"),
        color: "var(--ink-primary)",
        opacity: away || (!isAllSelected && !isSelected) ? 0.52 : 1,
      }}
    >
      <span
        className="relative grid shrink-0 place-items-center rounded-full font-extrabold"
        style={{
          width: size,
          height: size,
          background: `linear-gradient(180deg, ${player.color}, color-mix(in oklab, ${player.color} 55%, #000))`,
          color: "#1a1208",
          fontFamily: "var(--font-display)",
          fontSize: compact ? 11 : 14,
          boxShadow: "inset 0 1px 0 rgba(255,255,255,0.4)",
        }}
      >
        {player.initial}
        {player.isWaitingForAction && (
          <span className="absolute inset-0 grid place-items-center"><ResponseBadge /></span>
        )}
        {asyncMode && player.online && (
          <span
            aria-label={activeOnline ? "Online and moving" : "Online"}
            className={`absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border border-[#0b1912] bg-emerald-400 ${
              activeOnline ? "motion-safe:animate-pulse" : ""
            }`}
          />
        )}
      </span>
      <span className={compact ? "max-w-14 truncate text-[11px] font-semibold" : "max-w-28 truncate text-[13px] font-bold"}>
        {player.name}
      </span>
      <span className="font-mono text-[11px] text-(--ink-muted)">{player.handCount}c</span>
    </button>
  );
}

interface OpponentRailProps {
  myPosition: number;
  players: OpponentSeatPlayer[];
  selectedOppIds: string[];
  isAllSelected: boolean;
  onSelectAll: () => void;
  onSelect: (id: string) => void;
  leadingAction?: ReactNode;
  compact?: boolean;
  asyncMode?: boolean;
}

export function OpponentRail({
  myPosition,
  players,
  selectedOppIds,
  isAllSelected,
  onSelectAll,
  onSelect,
  leadingAction,
  compact = false,
  asyncMode = false,
}: OpponentRailProps) {
  const { t } = useI18n();
  const rail = useRef<HTMLDivElement>(null);
  const seatsRef = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(false);
  useEffect(() => {
    const container = rail.current;
    const content = seatsRef.current;
    if (!container || !content) return;
    // Measure the seats without the arrow gutters so resizing can hide both arrows.
    const measure = () => setOverflow(content.scrollWidth > container.clientWidth + 2);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    function switchSeat(e: KeyboardEvent) {
      if (e.defaultPrevented || e.repeat || e.ctrlKey || e.altKey || e.metaKey ||
          !/^[0-9]$/.test(e.key) || (e.target instanceof HTMLElement &&
          (e.target.isContentEditable || e.target.closest("input,textarea,select,[role=textbox]"))) ||
          document.querySelector("dialog[open],[aria-modal=true]")) return;
      if (e.key === "0") {
        onSelectAll();
      } else {
        const seat = players[Number(e.key) - 1];
        if (seat) onSelect(seat.id);
      }
    }
    window.addEventListener("keydown", switchSeat);
    return () => window.removeEventListener("keydown", switchSeat);
  }, [players, onSelect, onSelectAll]);

  const isMyTurn = myPosition === 0;
  const seats = players.map(p => (
    <OpponentSeat
      key={p.id}
      player={p}
      isSelected={selectedOppIds.includes(p.id)}
      isAllSelected={isAllSelected}
      compact={compact}
      asyncMode={asyncMode}
      onClick={() => onSelect(p.id)}
    />
  ));
  if (myPosition >= 0) {
    seats.splice(myPosition, 0,
      <span
        key="self"
        role="img"
        aria-label={isMyTurn ? t.game.yourTurn : t.common.you}
        className="grid shrink-0 place-items-center rounded-full border font-bold"
        style={{
          width: compact ? 24 : 28,
          height: compact ? 24 : 28,
          fontSize: compact ? 9 : 10,
          borderColor: isMyTurn ? "var(--accent)" : "var(--surface-hairline-strong)",
          background: isMyTurn ? "var(--accent)" : "var(--surface-inset)",
          color: isMyTurn ? "#281900" : "var(--ink-muted)",
        }}
      >
        You
      </span>
    );
  }

  function arrow(direction: -1 | 1) {
    if (compact || !overflow) return null;
    return (
      <button
        type="button"
        aria-label={direction < 0 ? t.ui.previousOpponent : t.ui.nextOpponent}
        className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-full bg-(--surface-tray-elevated) text-lg text-(--ink-primary) shadow-md"
        onClick={() => rail.current?.scrollBy({
          left: direction * Math.max(100, rail.current.clientWidth * 0.7),
          behavior: "smooth",
        })}
      >
        {direction < 0 ? "‹" : "›"}
      </button>
    );
  }

  return (
    <div className="flex min-w-0 shrink-0 items-center justify-center gap-2 px-1" style={{ height: compact ? 40 : 56 }}>
      {leadingAction}
      <button
        type="button"
        title={t.ui.allOpponents}
        aria-pressed={isAllSelected}
        onClick={onSelectAll}
        className="shrink-0 cursor-pointer rounded-full border border-(--surface-hairline) px-2.5 py-1 text-xs font-bold text-(--ink-secondary) aria-pressed:border-(--accent) aria-pressed:bg-(--surface-tray-elevated) aria-pressed:text-(--accent)"
      >
        All
      </button>
      <span className="h-5 w-px shrink-0 bg-(--surface-hairline-strong)" />
      <div className="flex min-w-0 items-center gap-1">
        {arrow(-1)}
        <div ref={rail} className="scrollbar-hide min-w-0 overflow-x-auto">
          <div ref={seatsRef} className="flex w-max items-center gap-1.5">
            {seats}
          </div>
        </div>
        {arrow(1)}
      </div>
    </div>
  );
}
