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

export function useMyGames() {
  const [games, setGames] = useState<MyGameSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const pending = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const saved = seats();
    setLoading(true);
    try {
      if (!saved.length) {
        setGames([]);
        return;
      }
      const response = await fetch("/api/rooms/my-games", {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entries: saved.map(({ roomCode, playerId, playerName }) =>
          ({ roomCode, playerId, playerName })) }),
      });
      if (!response.ok) return;
      const { games }: { games: MyGameSummary[] } = await response.json();
      if (controller.signal.aborted || !Array.isArray(games)) return;
      const current = seats();
      const retained = current.filter(s => Date.now() - s.savedAt < 120_000 ||
        !saved.some(old => old.roomCode === s.roomCode && old.savedAt === s.savedAt) ||
        games.some(game => game.roomCode === s.roomCode));
      if (retained.length !== current.length) save(retained);
      setGames(games.filter(game => retained.some(s => s.roomCode === game.roomCode)));
    } catch {
      // Keep the last successful list while offline.
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const update = () => {
      if (!document.hidden) void refresh();
    };
    update();
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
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
