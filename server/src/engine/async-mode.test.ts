import { afterEach, expect, it } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { GameEngine } from "./game-engine.ts";
import { CardType, GamePhase, PropertyColor, TurnPhase, sanitizeSettings, toClientState } from "../models/types.ts";
import { ASYNC_LOBBY_TIMEOUT_MS, ASYNC_ROOM_TIMEOUT_MS, RoomManager } from "../rooms/room-manager.ts";
import { FileRoomStore } from "../rooms/room-store.ts";
import { NUDGE_COOLDOWN_MS, PushService, getWaitingTargets } from "../push/web-push.ts";
import { createApiRoutes } from "../routes/api.ts";
import { NoticeService } from "../notice.ts";
import { createWebSocketHandlers } from "../ws/websocket-handler.ts";

const cleanup: (() => void)[] = [];
afterEach(() => {
  while (cleanup.length) cleanup.pop()!();
});

function temp() {
  const dir = mkdtempSync("./.async-test-");
  cleanup.push(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function manager(store?: FileRoomStore) {
  const rooms = new RoomManager(store, 0);
  cleanup.push(() => rooms.destroy());
  return rooms;
}

function fixture(rooms = manager()) {
  const engine = new GameEngine(i => 6 - i);
  const game = rooms.createRoom({ settings: { asyncMode: true, turnTimer: 90 } });
  const a = engine.addPlayer(game, "A");
  const b = engine.addPlayer(game, "B");
  const c = engine.addPlayer(game, "C");
  b.connected = c.connected = false;
  engine.startGame(game);
  const debt = () => {
    a.hand = [{ id: "debt", value: 3, type: CardType.DebtCollector }];
    engine.playActionCard(game, a.id, { action: "debtCollector", cardId: "debt", targetPlayerId: b.id });
  };
  return { rooms, engine, game, a, b, c, debt };
}

it("enables async only on true and forces a zero timer", () => {
  expect(sanitizeSettings({ asyncMode: true, turnTimer: 60 })).toMatchObject({ asyncMode: true, turnTimer: 0 });
  expect(sanitizeSettings({ asyncMode: "true", turnTimer: 60 })).toMatchObject({ asyncMode: false, turnTimer: 60 });
});

it("rolls for offline seats and gives them untimed turns even when everyone leaves", () => {
  const { game, engine, a, b } = fixture();
  expect(game.openingRolls![0]).toHaveLength(3);
  expect(game.settings.turnTimer).toBe(0);
  game.settings.turnTimer = 30;
  engine.endTurn(game, a.id);
  expect(game.turn).toMatchObject({ playerId: b.id, expiresAt: null });
  a.connected = false;
  expect(engine.updateTurnForPresence(game)).toBe(false);
  expect(game.turn?.playerId).toBe(b.id);
});

it("leaves offline debt unpaid through the bot watchdog, then settles and skips a resignation", () => {
  const { rooms, game, engine, a, b, c, debt } = fixture();
  a.isBot = true;
  b.bank.push({ id: "cash", type: CardType.Money, value: 5 });
  debt();
  game.lastActivityAt -= 60_000;
  expect(engine.handleTurnTimeout(game)).toBe(false);
  expect(b.bank).toHaveLength(1);
  expect(game.turn?.pendingAction?.respondedPlayerIds).toEqual([]);
  engine.resignPlayer(game, b.id);
  expect(toClientState(game, a.id).players[1]?.resigned).toBe(true);
  expect(game.phase).toBe(GamePhase.Playing);
  expect(game.turn?.pendingAction).toBeNull();
  expect(() => rooms.joinRoom(game.id, "b")).toThrow("already resigned");
  expect(() => rooms.joinRoom(game.id, "B", b.id)).toThrow("already resigned");
  engine.endTurn(game, a.id);
  expect(game.turn?.playerId).toBe(c.id);
  engine.resignPlayer(game, a.id);
  expect(game.winner).toBe(c.id);
});

it("drops forfeited wildcard prompts without blocking the next move", () => {
  const { engine, game, a, b, c } = fixture();
  const assignment = { playerId: b.id, cardId: "wild", availableColors: [PropertyColor.Red] };
  game.turn!.pendingWildcardAssignments = [assignment];
  game.turn!.pendingWildcardAssignment = assignment;
  game.turn!.phase = TurnPhase.ActionPending;
  engine.resignPlayer(game, b.id);
  expect(game.turn?.pendingWildcardAssignment).toBeNull();
  engine.endTurn(game, a.id);
  expect(game.turn?.playerId).toBe(c.id);
});

it("includes all offline opponents in Birthday", () => {
  const { game, engine, a, b, c } = fixture();
  a.hand = [{ id: "cake", type: CardType.Birthday, value: 2 }];
  engine.playActionCard(game, a.id, { action: "birthday", cardId: "cake" });
  expect(game.turn?.pendingAction?.targetPlayerIds).toEqual([b.id, c.id]);
});

it("restores seated lobbies and games without reclaim deadlines and expires each on its own schedule", () => {
  const store = new FileRoomStore(temp() + "/rooms.json");
  const { rooms, game, b } = fixture(manager(store));
  const lobby = rooms.createRoom({ settings: { asyncMode: true } });
  rooms.joinRoom(lobby.id, "Host");
  game.lastActivityAt -= 13 * 86400000;
  lobby.lastActivityAt -= 23 * 3600000;
  rooms.persistRoomIfAsync(game.id);
  const restored = manager(store);
  expect(restored.restore()).toEqual([game.id, lobby.id]);
  restored.sweepUnclaimedSeats();
  expect(restored.getRoom(game.id)?.players).toHaveLength(3);
  expect(restored.getRoom(lobby.id)?.players[0]?.connected).toBe(false);
  expect(restored.joinRoom(game.id, "b").player.id).toBe(b.id);
  expect(restored.joinRoom(game.id, "other", b.id).player.id).toBe(b.id);
  restored.getRoom(game.id)!.lastActivityAt = Date.now() - ASYNC_ROOM_TIMEOUT_MS - 1;
  restored.getRoom(lobby.id)!.lastActivityAt = Date.now() - ASYNC_LOBBY_TIMEOUT_MS - 1;
  restored.persist();
  expect(manager(store).restore()).toEqual([]);
  restored["cleanupInactiveRooms"]();
  expect(restored.getRoomCount()).toBe(0);
});

it("lists current prompts by seat and name, sorted by urgency then activity", () => {
  const { rooms, game, a, b, c, debt } = fixture();
  const lobby = rooms.createRoom();
  rooms.joinRoom(lobby.id, "B");
  lobby.lastActivityAt += 100;
  const list = () => rooms.listGamesForPlayer([
    { roomCode: lobby.id, playerName: "B" }, { roomCode: "missing", playerId: a.id },
    { roomCode: game.id, playerName: "b" }, { roomCode: game.id, playerId: a.id },
    { roomCode: game.id, playerId: c.id },
  ]);
  c.resigned = true;
  expect(list().map(g => g.playerName)).toEqual(["A", "B", "B"]);
  expect(list()[0]).toMatchObject({ waitingOnMe: true, waitingReason: "turn", waitingOnNames: ["A"] });
  expect(list()[1]?.roomCode).toBe(lobby.id);
  debt();
  expect(list()[0]).toMatchObject({ playerId: b.id, waitingReason: "action", waitingOnNames: ["B"] });
  game.turn!.pendingAction = null;
  game.turn!.pendingWildcardAssignment = { playerId: b.id, cardId: "wild", availableColors: [PropertyColor.Red] };
  expect(list()[0]?.waitingReason).toBe("wildcard");
});

const subscription = (id: string) => ({
  endpoint: "https://push.example/" + id, keys: { p256dh: "test", auth: "test" },
});

it("deduplicates per seat across reconnects and notifies on turns, actions, counters and wildcards", async () => {
  const { game, a, b, c, debt } = fixture();
  const titles: string[] = [];
  const push = new PushService(async (_, payload) => { titles.push(JSON.parse(payload).title); }, temp());
  for (const p of game.players) push.subscribe(game.id, p.id, subscription(p.id));
  const notify = () => push.notifyStateTransition(game);
  await notify();
  a.connected = false;
  await notify();
  expect(titles).toEqual([]);
  debt();
  await Promise.all([notify(), notify()]);
  b.connected = true;
  game.lastActivityAt++;
  await notify();
  b.connected = false;
  await notify();
  expect(titles).toEqual(["Debt Collector · $5M"]);
  game.turn!.pendingAction!.justSayNoChain = { targetPlayerId: b.id, initiatorTargetId: b.id, depth: 1 };
  expect(getWaitingTargets(game)[0]?.playerId).toBe(a.id);
  await notify();
  game.turn!.pendingAction = null;
  game.turn!.pendingWildcardAssignments = [{ playerId: c.id, cardId: "wild", availableColors: [] }];
  await notify();
  game.turn!.pendingWildcardAssignments = [];
  game.turn!.phase = TurnPhase.Play;
  await notify();
  expect(titles).toEqual(["Debt Collector · $5M", "Just Say No!", "Wildcard ready", "Your turn in Deal"]);
});

it("does not replay restored prompts or notify bots or resigned players", async () => {
  const { game, a, b, debt } = fixture();
  let count = 0;
  const push = new PushService(async () => { count++; }, temp());
  push.subscribe(game.id, a.id, subscription("restored"));
  a.connected = false;
  await push.notifyStateTransition(game, push.waitingKey(game));
  await push.notifyStateTransition(game);
  expect(count).toBe(0);
  a.isBot = true;
  expect(getWaitingTargets(game)).toEqual([]);
  debt();
  b.resigned = true;
  expect(getWaitingTargets(game)).toEqual([]);
});

it("nudges connected seats, enforces a room cooldown and prunes expired endpoints across restarts", async () => {
  const { game, a, b, c } = fixture();
  const dir = temp();
  const sent: string[] = [];
  const sender = async (sub: { endpoint: string }) => {
    sent.push(sub.endpoint);
    if (sub.endpoint.endsWith("gone")) throw { statusCode: 410 };
  };
  const push = new PushService(sender, dir);
  for (const key of ["gone", "live", "live"]) push.subscribe(game.id, a.id, subscription(key));
  expect(await push.nudge(game, b.id)).toEqual({ targets: ["A"], notified: 1 });
  await expect(push.nudge(game, c.id)).rejects.toThrow("15 minutes");
  push["nudgedAt"].set(game.id, Date.now() - NUDGE_COOLDOWN_MS);
  await push.nudge(game, c.id);
  const restored = new PushService(sender, dir);
  await restored.nudge(game, b.id);
  expect(sent.map(s => s.split("/").at(-1))).toEqual(["gone", "live", "live", "live"]);
  restored.pruneRoom(game.id);
  expect((await restored.nudge(game, b.id)).notified).toBe(0);
});

it("validates the API and supports subscription, My Games and unsubscribe", async () => {
  const { rooms, game, a, b } = fixture();
  const dir = temp();
  const push = new PushService(async () => {}, dir);
  const api = createApiRoutes(rooms, new NoticeService(null), push);
  const post = (url: string, body: unknown) => api.request(url, { method: "POST", body: JSON.stringify(body) });
  const entry = { roomCode: game.id, playerId: a.id };
  const sub = subscription("api");
  expect((await post("/push/subscribe", entry)).status).toBe(400);
  expect((await post("/push/subscribe", { ...entry, playerId: "bad", subscription: sub })).status).toBe(404);
  expect(await (await post("/push/subscribe", { ...entry, subscription: sub })).json()).toEqual({ ok: true });
  expect((await push.nudge(game, b.id)).notified).toBe(1);
  expect(await (await post("/rooms/my-games", { entries: [entry] })).json()).toEqual({
    games: rooms.listGamesForPlayer([entry]),
  });
  expect(await (await post("/push/unsubscribe", { endpoint: sub.endpoint })).json()).toEqual({ ok: true });
  a.connected = false;
  let count = 0;
  const check = new PushService(async () => { count++; }, dir);
  await check.notifyStateTransition(game);
  expect(count).toBe(0);
});

it("preserves async seats on socket close and explicit Home during play", () => {
  const rooms = manager();
  const game = rooms.createRoom({ settings: { asyncMode: true } });
  const { handlers, stopBroadcasting } = createWebSocketHandlers(rooms, undefined, new PushService(undefined, temp()));
  cleanup.push(stopBroadcasting);
  const ws = { data: {}, send() { return 1; } } as unknown as Parameters<typeof handlers.open>[0];
  const join = () => {
    handlers.open(ws);
    handlers.message(ws, JSON.stringify({ type: "JOIN_ROOM", payload: { roomCode: game.id, playerName: "A" } }));
  };
  join();
  handlers.close(ws);
  expect(game.players[0]?.connected).toBe(false);
  join();
  rooms.joinRoom(game.id, "B");
  rooms.startGame(game.id);
  handlers.message(ws, JSON.stringify({ type: "LEAVE_ROOM" }));
  handlers.close(ws);
  expect(game.players).toHaveLength(2);
  expect(game.players[0]?.connected).toBe(false);
  expect(game.phase).toBe(GamePhase.Playing);
});
