import { useCallback, useEffect, useRef, useState } from "react";
import type { MyGameSummary } from "../types/game";

const key = "deal-my-games";
interface Seat {
  roomCode: string;
  playerId: string;
  playerName: string;
  savedAt: number;
}

function seats(): Seat[] {
  try {
    const stored = JSON.parse(localStorage.getItem(key) || "[]");
    return stored.filter((s: Seat) => typeof s?.roomCode === "string" &&
      typeof s.playerId === "string" && typeof s.playerName === "string" &&
      Number.isFinite(s.savedAt)).slice(0, 12);
  } catch {
    return [];
  }
}

function save(entries: Seat[]) {
  try {
    localStorage.setItem(key, JSON.stringify(entries.slice(0, 12)));
  } catch {
    // Storage may be unavailable in private browsing.
  }
}

export function rememberSeat(roomCode: string, playerId: string, playerName: string) {
  save([{ roomCode, playerId, playerName, savedAt: Date.now() },
    ...seats().filter(s => s.roomCode !== roomCode)]);
}

export function getSeatForRoom(roomCode: string) {
  return seats().find(s => s.roomCode === roomCode);
}

export function forgetRoom(roomCode: string) {
  save(seats().filter(s => s.roomCode !== roomCode));
}

export function useMyGames(playerName?: string) {
  const [games, setGames] = useState<MyGameSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const pending = useRef<AbortController | null>(null);
  const trimmedName = playerName?.trim() || "";
  const refresh = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const saved = seats();
    setLoading(true);
    try {
      if (!saved.length && !trimmedName) {
        setGames([]);
        return;
      }
      const response = await fetch("/api/rooms/my-games", {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entries: saved.map(({ roomCode, playerId, playerName: pn }) =>
            ({ roomCode, playerId, playerName: pn })),
          playerName: trimmedName || undefined,
        }),
      });
      if (!response.ok) return;
      const { games: nextGames }: { games: MyGameSummary[] } = await response.json();
      if (controller.signal.aborted || !Array.isArray(nextGames)) return;
      const current = seats();
      const retained = current.filter(s => Date.now() - s.savedAt < 120_000 ||
        !saved.some(old => old.roomCode === s.roomCode && old.savedAt === s.savedAt) ||
        nextGames.some(game => game.roomCode === s.roomCode));
      if (retained.length !== current.length) save(retained);
      setGames(nextGames);
    } catch {
      setLoading(false);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [trimmedName]);

  useEffect(() => {
    const update = () => {
      if (!document.hidden) void refresh();
    };
    const timer = window.setTimeout(update, 180);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearTimeout(timer);
      pending.current?.abort();
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [refresh]);

  return { games, loading, refresh, forgetRoom(roomCode: string) {
    forgetRoom(roomCode);
    setGames(list => list.filter(game => game.roomCode !== roomCode));
  } };
}
