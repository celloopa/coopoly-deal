import type { ClientPlayer } from "../../../types/game";

// Preserve the server's seat indexes. Away players keep their tables but
// the engine skips their turns, so they belong at the end of the gallery.
export function turnOrder(players: ClientPlayer[], currentId?: string) {
  const start = Math.max(
    0,
    players.findIndex((p) => p.id === currentId),
  );
  const seats = [...players.slice(start), ...players.slice(0, start)];
  return [
    ...seats.filter((p) => p.connected),
    ...seats.filter((p) => !p.connected),
  ];
}
