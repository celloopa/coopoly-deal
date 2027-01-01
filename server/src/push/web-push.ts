import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { GamePhase, TurnPhase, type AsyncWaitEntry, type GameState } from "../models/types.ts";

export const NUDGE_COOLDOWN_MS = 15 * 60 * 1000;
export interface PushSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}
interface Vapid { publicKey: string; privateKey: string; subject: string }
interface WaitingTarget {
  playerId: string;
  reason: "turn" | "action" | "wildcard";
  title: string;
  body: string;
  url?: string;
  tag?: string;
}
type Sender = (subscription: PushSubscription, payload: string) => Promise<unknown>;

export function getWaitingTargets(game: GameState): WaitingTarget[] {
  const turn = game.turn;
  if (game.phase !== GamePhase.Playing || !turn) return [];
  const player = (id: string) => game.players.find(p => p.id === id);
  const targets = new Map<string, WaitingTarget>();
  function add(id: string, reason: WaitingTarget["reason"], title: string, body: string) {
    const p = player(id);
    if (p && !p.isBot && !p.resigned && !targets.has(id)) {
      targets.set(id, { playerId: id, reason, title, body });
    }
  }
  const assignments = turn.pendingWildcardAssignments?.length
    ? turn.pendingWildcardAssignments
    : turn.pendingWildcardAssignment ? [turn.pendingWildcardAssignment] : [];
  for (const a of assignments) {
    add(a.playerId, "wildcard", "Wildcard ready", "Choose a color for your new wildcard in Deal");
  }
  const action = turn.pendingAction;
  if (action) {
    const chain = action.justSayNoChain;
    if (chain) {
      const id = chain.targetPlayerId === action.sourcePlayerId
        ? chain.initiatorTargetId : action.sourcePlayerId;
      add(id, "action", "Just Say No!", `${player(chain.targetPlayerId)?.name ?? "Someone"} countered — tap to respond`);
    } else {
      const source = player(action.sourcePlayerId)?.name ?? "Someone";
      const amount = `$${action.amount ?? 0}M`;
      const copy = {
        rent: [`Rent · ${amount}`, `${source} charged you ${amount} rent`],
        birthday: [`It's My Birthday · ${amount}`, `${source} asked for ${amount} for their birthday`],
        debtCollector: [`Debt Collector · ${amount}`, `${source} is collecting ${amount}`],
        slyDeal: ["Sly Deal", `${source} wants your property`],
        forceDeal: ["Force Deal", `${source} wants to swap properties`],
        dealBreaker: ["Deal Breaker", `${source} wants your complete set`],
      } as const;
      for (const id of action.targetPlayerIds) {
        if (!action.respondedPlayerIds.includes(id)) {
          const [title, body] = copy[action.type];
          add(id, "action", title, body);
        }
      }
    }
  } else if (!assignments.length && turn.phase === TurnPhase.Play) {
    const event = game.turnHistory?.at(-2)?.events.at(-1);
    const body = event?.kind === "paid" ? `${event.actor} paid $${event.amount}M`
      : event?.kind === "bank" ? `${event.actor} banked $${event.amount}M`
      : "Tap to take your turn";
    add(turn.playerId, "turn", "Your turn in Deal", body);
  }
  return [...targets.values()];
}

function readJson(path: string) {
  if (!existsSync(path)) return;
  try { return JSON.parse(readFileSync(path, "utf8")); }
  catch { console.error(`[push] Cannot read ${path}`); }
}

function loadVapid(dir: string): Vapid | undefined {
  const env = process.env;
  const keys = env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY
    ? { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY }
    : readJson(join(dir, "vapid.json"));
  if (!keys?.publicKey || !keys.privateKey) return;
  return { ...keys, subject: env.VAPID_SUBJECT || keys.subject || "mailto:deal@cello.design" };
}

// Never let a submitted endpoint turn the server into an arbitrary HTTP relay.
function isPushProvider(endpoint: string) {
  const url = new URL(endpoint);
  return url.protocol === "https:" && !url.port && !url.username && !url.password &&
    ["fcm.googleapis.com", "push.services.mozilla.com", "push.apple.com", "notify.windows.com"]
      .some(host => url.hostname === host || url.hostname.endsWith("." + host));
}

export class PushService {
  private readonly subscriptions: Record<string, PushSubscription[]>;
  private readonly waiting = new Map<string, Map<string, string>>();
  private readonly nudgedAt = new Map<string, number>();
  private readonly lastNotifiedAt = new Map<string, number>();
  private readonly readyNotified = new Map<string, string>();
  private readonly vapid?: Vapid;
  private readonly path: string;

  constructor(private readonly sender?: Sender, private readonly dir = "./data") {
    this.vapid = loadVapid(dir);
    this.path = join(dir, "push-subs.json");
    this.subscriptions = readJson(this.path) ?? {};
  }

  isEnabled() { return !!this.sender || !!this.vapid; }
  getPublicKey() { return this.vapid?.publicKey ?? null; }

  private save() {
    mkdirSync(this.dir, { recursive: true });
    writeFileSync(this.path + ".tmp", JSON.stringify(this.subscriptions), { mode: 0o600 });
    renameSync(this.path + ".tmp", this.path);
  }

  subscribe(room: string, id: string, sub: PushSubscription) {
    const key = `${room}:${id}`;
    const list = this.subscriptions[key] ?? [];
    this.subscriptions[key] = [...list.filter(s => s.endpoint !== sub.endpoint), sub];
    this.save();
  }

  unsubscribe(endpoint: string, room?: string, id?: string) {
    let changed = false;
    for (const [key, list] of Object.entries(this.subscriptions)) {
      const [code, seat] = key.split(":");
      if ((room !== undefined && code !== room) || (id !== undefined && seat !== id)) continue;
      const kept = list.filter(s => s.endpoint !== endpoint);
      if (kept.length === list.length) continue;
      if (kept.length) this.subscriptions[key] = kept;
      else delete this.subscriptions[key];
      changed = true;
    }
    if (changed) this.save();
  }

  pruneRoom(room: string) {
    this.waiting.delete(room);
    this.nudgedAt.delete(room);
    this.readyNotified.delete(room);
    for (const key of this.lastNotifiedAt.keys()) {
      if (key.startsWith(room + ":")) this.lastNotifiedAt.delete(key);
    }
    let changed = false;
    for (const key of Object.keys(this.subscriptions)) {
      if (key.startsWith(room + ":")) {
        delete this.subscriptions[key];
        changed = true;
      }
    }
    if (changed) this.save();
  }

  private async deliver(roomCode: string, target: WaitingTarget) {
    if (!this.isEnabled()) return 0;
    const payload = JSON.stringify({
      roomCode,
      ...target,
      url: target.url ?? `/game/${roomCode}`,
      tag: target.tag ?? `deal-${roomCode}-${target.reason}`,
    });
    const subscriptions = this.subscriptions[`${roomCode}:${target.playerId}`] ?? [];
    const sent = await Promise.all(subscriptions.map(async sub => {
      try {
        if (this.sender) await this.sender(sub, payload);
        else {
          if (!isPushProvider(sub.endpoint)) return false;
          const webPush = require("web-push");
          await webPush.sendNotification(sub, payload, { vapidDetails: this.vapid, timeout: 10000 });
        }
        return true;
      } catch (err) {
        const status = (err as { statusCode?: number })?.statusCode;
        if (status === 404 || status === 410) this.unsubscribe(sub.endpoint);
        else console.warn("[push] Delivery failed", status ?? "without HTTP status");
        return false;
      }
    }));
    const count = sent.filter(Boolean).length;
    if (subscriptions.length > 0) {
      console.log(`[push] delivered ${count}/${subscriptions.length} (${target.reason}) room=${roomCode} player=${target.playerId}`);
    }
    if (count > 0) {
      this.lastNotifiedAt.set(`${roomCode}:${target.playerId}`, Date.now());
    }
    return count;
  }

  getAsyncWaitStatus(game: GameState): AsyncWaitEntry[] {
    if (!game.settings.asyncMode || game.phase !== GamePhase.Playing) return [];
    const targets = getWaitingTargets(game);
    const nudgedAt = this.nudgedAt.get(game.id) ?? null;
    return targets.map((target) => {
      const player = game.players.find((p) => p.id === target.playerId);
      const key = `${game.id}:${target.playerId}`;
      return {
        playerId: target.playerId,
        playerName: player?.name ?? "Player",
        reason: target.reason,
        subscribed: (this.subscriptions[key]?.length ?? 0) > 0,
        notifiedAt: this.lastNotifiedAt.get(key) ?? null,
        nudgedAt,
      };
    });
  }

  waitingKey(game: GameState, targets = getWaitingTargets(game)) {
    const next = new Map<string, string>();
    const turn = game.turn;
    for (const target of targets) {
      const id = target.playerId;
      const action = turn?.pendingAction;
      // Presence, lastActivityAt and other players' payments are not new prompts.
      const signature = JSON.stringify([
        game.startedAt, game.turnHistory?.length, turn?.playerId, target.reason,
        target.reason === "action" && [turn?.cardsPlayed, action?.type, action?.sourcePlayerId,
          action?.amount, action?.justSayNoChain, game.lastCompletedAction?.sequence],
        target.reason === "wildcard" && (turn?.pendingWildcardAssignments?.find(a => a.playerId === id)
          ?? turn?.pendingWildcardAssignment)?.cardId,
      ]);
      next.set(id, signature);
    }
    return next;
  }

  async notifyStateTransition(game: GameState, prevKey = this.waiting.get(game.id)) {
    const targets = getWaitingTargets(game);
    const next = this.waitingKey(game, targets);
    this.waiting.set(game.id, next);
    const activeIds = new Set(targets.map((t) => t.playerId));
    for (const player of game.players) {
      const key = `${game.id}:${player.id}`;
      if (!activeIds.has(player.id) || prevKey?.get(player.id) !== next.get(player.id)) {
        this.lastNotifiedAt.delete(key);
      }
    }
    const changed = targets.filter(({ playerId }) =>
      prevKey?.get(playerId) !== next.get(playerId) &&
      !game.players.find(p => p.id === playerId)?.connected);
    const counts = await Promise.all(changed.map(target => this.deliver(game.id, target)));
    return counts.reduce((sum, n) => sum + n, 0);
  }

  async notifyHostAllReady(game: GameState) {
    if (!this.isEnabled() || game.phase !== GamePhase.Waiting) return;
    const host = game.players.find(p => !p.isBot);
    if (!host || host.ready) return;
    const needed = Math.max(2, game.settings.targetPlayers ?? 2);
    if (game.players.length < needed) return;
    const others = game.players.filter(p => p.id !== host.id);
    if (!others.length || !others.every(p => p.isBot || p.ready === true)) return;
    const sig = others.map(p => p.id).sort().join(",");
    if (this.readyNotified.get(game.id) === sig) return;
    this.readyNotified.set(game.id, sig);
    const names = others.map(p => p.name).join(", ");
    await this.deliver(game.id, {
      playerId: host.id,
      reason: "turn",
      title: `Everyone is ready · Room ${game.id}`,
      body: `${names} ${others.length === 1 ? "is" : "are"} ready to play. Tap to start!`,
      url: `/room/${game.id}`,
      tag: `deal-ready-${game.id}`,
    });
  }

  async nudge(game: GameState, byPlayerId: string) {
    const by = game.players.find(p => p.id === byPlayerId && !p.isBot && !p.resigned);
    if (!by) throw new Error("Not an active player");
    const now = Date.now();
    const last = this.nudgedAt.get(game.id);
    if (last !== undefined && now - last < NUDGE_COOLDOWN_MS) {
      throw new Error("Only one nudge per room every 15 minutes");
    }
    const waiting = getWaitingTargets(game);
    if (waiting.length) this.nudgedAt.set(game.id, now);
    const targets = waiting.map(t => game.players.find(p => p.id === t.playerId)!.name);
    const counts = await Promise.all(waiting.map(t => this.deliver(game.id, {
      ...t, title: `Nudge from ${by.name}`, body: "It's your turn in Deal!",
    })));
    return { targets, notified: counts.reduce((sum, count) => sum + count, 0) };
  }
}
