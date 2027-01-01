import { afterEach, expect, it, spyOn } from "bun:test";
import { GamePhase, toClientState, type ServerMessage } from "../models/types.ts";
import { RoomManager } from "../rooms/room-manager.ts";
import { SNAPSHOT_VERSION, type RoomSnapshot, type RoomStore } from "../rooms/room-store.ts";
import { createWebSocketHandlers } from "./websocket-handler.ts";

const cleanup: (() => void)[] = [];

afterEach(() => {
  while (cleanup.length) cleanup.pop()!();
});

function setup(store?: RoomStore) {
  const rooms = new RoomManager(store, 0, 0);
  const { handlers, stopBroadcasting } = createWebSocketHandlers(rooms);
  cleanup.push(() => rooms.destroy(), stopBroadcasting);

  function connect(roomCode: string, playerName?: string) {
    const events: ServerMessage[] = [];
    const ws = {
      data: {},
      send(json: string) {
        events.push(JSON.parse(json));
        return json.length;
      },
    } as unknown as Parameters<typeof handlers.open>[0];
    handlers.open(ws);
    cleanup.push(() => handlers.close(ws));
    handlers.message(ws, JSON.stringify(playerName
      ? { type: "JOIN_ROOM", payload: { roomCode, playerName } }
      : { type: "SPECTATE_ROOM", payload: { roomCode } }));
    return {
      events,
      chat(text: string) {
        handlers.message(ws, JSON.stringify({ type: "SEND_CHAT", payload: { text } }));
      },
      messages: () => events.filter((event) => event.type === "CHAT_MESSAGE"),
    };
  }

  const game = rooms.createRoom({ isPublic: true, settings: { asyncMode: !!store } });
  const sender = connect(game.id, "Alex");
  return { rooms, game, sender, connect };
}

it("echoes trimmed chat to the sender and only their room's players and spectators", () => {
  const { rooms, game, sender, connect } = setup();
  const peer = connect(game.id, "Blair");
  const other = connect(rooms.createRoom().id, "Casey");
  rooms.startGame(game.id);
  const watcher = connect(game.id);
  sender.chat("  hello  ");
  const message = game.chatMessages![0]!;
  expect(message).toEqual({
    id: expect.any(String),
    text: "hello",
    playerId: game.players.find((p) => p.name === "Alex")!.id,
    playerName: "Alex",
    createdAt: game.lastActivityAt,
  });
  for (const client of [sender, peer, watcher]) {
    expect(client.messages()).toEqual([{ type: "CHAT_MESSAGE", payload: { message } }]);
  }
  expect(other.messages()).toHaveLength(0);
  watcher.chat("blocked");
  expect(watcher.events.at(-1)?.type).toBe("ERROR");
  game.phase = GamePhase.Finished;
  peer.chat("gg");
  game.players.find((p) => p.name === "Alex")!.resigned = true;
  sender.chat("blocked");
  expect(sender.events.at(-1)?.type).toBe("ERROR");
  expect(game.chatMessages?.map((m) => m.text)).toEqual(["hello", "gg"]);
});

it("checks the trimmed length in the waiting room", () => {
  const { sender } = setup();
  for (const text of ["  \n", "x".repeat(401)]) {
    sender.chat(text);
    expect(sender.events.at(-1)?.type).toBe("ERROR");
  }
  sender.chat(" " + "x".repeat(400) + " ");
  expect(sender.messages()).toHaveLength(1);
});

it("allows six messages per player in a rolling five-second window", () => {
  const { sender, connect, game } = setup();
  const peer = connect(game.id, "Blair");
  const now = Date.now();
  const clock = spyOn(Date, "now").mockReturnValue(now);
  try {
    for (let i = 0; i < 6; i++) sender.chat("hi");
    clock.mockReturnValue(now + 4999);
    sender.chat("blocked");
    expect(sender.events.at(-1)?.type).toBe("ERROR");
    peer.chat("ok");
    clock.mockReturnValue(now + 5000);
    sender.chat("again");
    expect(game.chatMessages?.map((m) => m.text)).toEqual([...Array(6).fill("hi"), "ok", "again"]);
  } finally {
    clock.mockRestore();
  }
});

it("keeps the latest 150 messages in client state and async snapshots", () => {
  let snapshot: RoomSnapshot | null = null;
  const store: RoomStore = {
    load: () => snapshot,
    save(rooms) {
      snapshot = { version: SNAPSHOT_VERSION, savedAt: Date.now(), rooms: structuredClone(rooms) };
    },
    clear() { snapshot = null; },
  };
  const { game, sender } = setup(store);
  sender.chat("first");
  const first = game.chatMessages![0]!;
  game.chatMessages = Array.from({ length: 150 }, (_, i) => ({
    ...first, id: String(i), text: String(i),
  }));
  sender.chat("last");
  const history = toClientState(game, first.playerId).chatMessages;
  expect(history).toHaveLength(150);
  expect(history?.[0]?.text).toBe("1");
  expect(history?.at(-1)?.text).toBe("last");
  const restored = new RoomManager(store, 0, 0);
  cleanup.push(() => restored.destroy());
  restored.restore();
  expect(restored.getRoom(game.id)?.chatMessages).toEqual(history);
});
