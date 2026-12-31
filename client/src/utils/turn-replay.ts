import type { Translations } from "../i18n";
import {
  CardType, PropertyColor, PROPERTY_COLOR_HEX, SET_SIZE, calculateRent,
  getCardTypeLabel, getPropertyColorLabel, isSetComplete,
  type ClientGameState, type TurnEvent,
} from "../types/game.ts";

export interface TurnReplayPlayerSummary {
  name: string;
  bankTotal: number;
  sets: { color: PropertyColor; count: number; complete: boolean; rent: number }[];
}

export interface TurnReplayPayload {
  v: 1;
  turn: number;
  player: string;
  theme: "classic" | "socialist";
  headline: string;
  events: TurnEvent[];
  players: TurnReplayPlayerSummary[];
}

export function replayAction(e: TurnEvent) {
  return e.kind === "play" ? e.card : e.kind;
}

export function replayTone(e: TurnEvent) {
  switch (replayAction(e)) {
    case "dealBreaker": case "slyDeal": case "forceDeal": return "steal";
    case "justSayNo": case "no": case "counter": case "blocked": return "clash";
    case "rent": case "rentDual": case "rentWild": case "doubleTheRent":
    case "debtCollector": case "birthday": return "charge";
    default: return "normal";
  }
}

export function scoreTurnDrama(events: TurnEvent[]): number {
  return events.reduce((score, e) => {
    switch (replayTone(e)) {
      case "steal": return score + (replayAction(e) === "dealBreaker" ? 100 : 40);
      case "clash": return score + 45;
      case "charge": return score + (replayAction(e) === "doubleTheRent" ? 20 : 0)
        + 4 * (("amount" in e && e.amount) || 1);
      default: return score;
    }
  }, 0);
}

export function isBetrayalTurn(events: TurnEvent[]): boolean {
  return events.some(e => {
    const tone = replayTone(e);
    return tone === "steal" || tone === "clash" ||
      (tone === "charge" && replayAction(e) !== "birthday" && "amount" in e && (e.amount ?? 0) >= 5);
  });
}

const headline = (events: TurnEvent[]) => isBetrayalTurn(events) ? "BETRAYAL RECEIPT" : "TURN RECEIPT";

// Project public fields even when runtime objects carry extra game data.
function publicEvent(e: TurnEvent): TurnEvent {
  const { actor } = e;
  switch (e.kind) {
    case "play": return { actor, kind: e.kind, card: e.card, targets: e.targets, amount: e.amount, color: e.color };
    case "bank": return { actor, kind: e.kind, amount: e.amount, card: e.card };
    case "paid": return { actor, kind: e.kind, amount: e.amount, cards: e.cards };
    case "property": return { actor, kind: e.kind, color: e.color };
    case "rent": return { actor, kind: e.kind, color: e.color, targets: e.targets, amount: e.amount };
    default: return { actor, kind: e.kind };
  }
}

export function buildTurnReplayPayload(
  turnNumber: number, turn: { player: string; events: TurnEvent[] },
  game?: Pick<ClientGameState, "players">, useSocialistTheme = false,
): TurnReplayPayload {
  return {
    v: 1, turn: turnNumber, player: turn.player,
    theme: useSocialistTheme ? "socialist" : "classic",
    headline: headline(turn.events), events: turn.events.map(publicEvent),
    players: game?.players.map(p => ({
      name: p.name, bankTotal: p.bank.reduce((sum, c) => sum + c.value, 0),
      sets: p.properties.map(s => ({
        color: s.color, count: s.cards.length, complete: isSetComplete(s), rent: calculateRent(s),
      })),
    })) ?? [],
  };
}

const maxBytes = 65536;
const name = (value: unknown) => typeof value === "string" && !!value.trim() && value.length <= 128;
const amount = (value: number) => Number.isSafeInteger(value) && value >= 0;
const color = (value: PropertyColor) => Object.values(PropertyColor).includes(value);
const card = (value: CardType) => Object.values(CardType).includes(value);
const targets = (values: string[]) => Array.isArray(values) && values.length <= 32 && values.every(name);

function validEvent(e: TurnEvent) {
  if (!e || !name(e.actor)) return false;
  switch (e.kind) {
    case "play": return card(e.card) && (e.targets === undefined || targets(e.targets))
      && (e.color === undefined || color(e.color)) && (e.amount === undefined || amount(e.amount));
    case "bank": return amount(e.amount) && (e.card === undefined || card(e.card));
    case "paid": return amount(e.amount) && (e.cards === undefined ||
      (Array.isArray(e.cards) && e.cards.length <= 256 && e.cards.every(card)));
    case "property": return color(e.color);
    case "rent": return color(e.color) && amount(e.amount) && targets(e.targets);
    case "no": case "counter": case "blocked": case "accepted": return true;
    default: return false;
  }
}

function valid(p: TurnReplayPayload) {
  return p?.v === 1 && amount(p.turn) && p.turn > 0 && name(p.player)
    && (p.theme === "classic" || p.theme === "socialist")
    && Array.isArray(p.events) && p.events.length > 0 && p.events.length <= 512
    && p.events.every(validEvent) && p.headline === headline(p.events)
    && Array.isArray(p.players) && p.players.length <= 32
    && p.players.every(player => player && name(player.name) && amount(player.bankTotal)
      && Array.isArray(player.sets) && player.sets.every(s => s && color(s.color)
        && amount(s.count) && amount(s.rent) && typeof s.complete === "boolean"));
}

function base64url(bytes: Uint8Array) {
  return btoa(Array.from(bytes, b => String.fromCharCode(b)).join(""))
    .replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export async function encodeTurnReplay(payload: TurnReplayPayload): Promise<string> {
  const raw = new TextEncoder().encode(JSON.stringify(payload, [
    "v", "turn", "player", "theme", "headline", "events", "players", "name", "bankTotal",
    "sets", "color", "count", "complete", "rent", "actor", "kind", "amount", "targets", "card", "cards",
  ]));
  if (raw.length > maxBytes) throw new Error("Replay too large");
  try {
    const stream = new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    return "z." + base64url(new Uint8Array(await new Response(stream).arrayBuffer()));
  } catch {
    return "u." + base64url(raw);
  }
}

export async function decodeTurnReplay(hash: string): Promise<TurnReplayPayload | null> {
  try {
    if (hash.length > maxBytes * 1.4) return null;
    const match = /^#?([zu])\.([\w-]+)$/.exec(hash);
    if (!match) return null;
    const bytes = Uint8Array.from(atob(match[2].replaceAll("-", "+").replaceAll("_", "/")), c => c.charCodeAt(0));
    if (base64url(bytes) !== match[2]) return null;
    const stream = new Blob([bytes]).stream();
    const reader = (match[1] === "z"
      ? stream.pipeThrough(new DecompressionStream("deflate-raw"))
      : stream).getReader();
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let json = "", size = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxBytes) {
        await reader.cancel();
        return null;
      }
      json += decoder.decode(value, { stream: true });
    }
    const payload = JSON.parse(json + decoder.decode());
    return valid(payload) ? payload : null;
  } catch {
    return null;
  }
}

export function describeReplayEvent(e: TurnEvent, t: Translations, theme: boolean): string {
  const color = (c: PropertyColor) => getPropertyColorLabel(t, c, theme);
  switch (e.kind) {
    case "rent":
      return `charged ${e.targets.join(", ")} $${e.amount}M rent on ${color(e.color)}${e.targets.length > 1 ? " (each)" : ""}`;
    case "paid":
      return e.amount
        ? `paid $${e.amount}M${e.cards?.length ? ` (${e.cards.map((c) => getCardTypeLabel(t, c, theme)).join(", ")})` : ""}`
        : "had nothing to pay";
    case "no":
      return "said no";
    case "counter":
      return "countered with Just Say No";
    case "blocked":
      return "blocked the action";
    case "accepted":
      return "accepted";
    case "bank":
      return e.card && e.card !== CardType.Money
        ? `banked ${getCardTypeLabel(t, e.card, theme)} · $${e.amount}M`
        : `banked $${e.amount}M`;
    case "property":
      return `played a property · ${color(e.color)}`;
    case "play":
      return [
        `played ${getCardTypeLabel(t, e.card, theme)}`,
        e.color ? color(e.color) : "",
        e.targets?.length ? `on ${e.targets.join(", ")}` : "",
        e.amount ? `$${e.amount}M` : "",
      ].filter(Boolean).join(" · ");
  }
}

export async function renderTurnReceiptPng(
  payload: TurnReplayPayload, describe: (e: TurnEvent) => string,
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas unavailable");
  const ctx = context;
  const gold = "#f0c14a", ivory = "#fff7dd";
  const font = (size: number, weight = 600) => `${weight} ${size}px system-ui, sans-serif`;
  const rows = payload.events.map(e => {
    const indent = ["paid", "no", "counter", "blocked", "accepted"].includes(e.kind);
    const tone = replayTone(e);
    return {
      text: `${e.actor} ${describe(e)}`, x: indent ? 82 : 46,
      ink: tone === "steal" ? "#ff8985" : tone === "normal" ? ivory : gold,
    };
  });
  function layout(size: number) {
    ctx.font = font(size);
    return rows.map(row => {
      const lines: string[] = [];
      const width = 674 - row.x;
      let line = "";
      for (const word of row.text.split(/\s+/)) {
        if (line && ctx.measureText(line + " " + word).width > width) {
          lines.push(line);
          line = "";
        }
        if (line) line += " ";
        for (const char of word) {
          if (ctx.measureText(line + char).width > width) {
            lines.push(line);
            line = "";
          }
          line += char;
        }
      }
      lines.push(line);
      return { ...row, lines };
    });
  }
  const captionHeight = payload.players.length ? 32 : 0;
  const boardHeight = payload.players.reduce((sum, p) => sum + 40 +
    Math.max(0, Math.ceil(p.sets.length / 8) - 1) * 32, 0);
  let size = 24, events = layout(size);
  const height = () => events.reduce((sum, e) => sum + e.lines.length * (size + 8) + 12, 252 + boardHeight + captionHeight);
  while (size > 12 && height() > 1800) events = layout(size -= 2);
  const h = Math.min(1800, height());
  canvas.width = 720 * 2;
  canvas.height = h * 2;
  ctx.scale(2, 2);
  const felt = ctx.createRadialGradient(360, h / 3, 0, 360, h / 3, h + 180);
  felt.addColorStop(0, "#183529");
  felt.addColorStop(0.65, "#0d1b13");
  felt.addColorStop(1, "#060f0b");
  ctx.fillStyle = felt;
  ctx.fillRect(0, 0, 720, h);
  ctx.strokeStyle = gold;
  ctx.strokeRect(14, 14, 692, h - 28);
  function tear(y: number) {
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.moveTo(44, y);
    ctx.lineTo(676, y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.fillStyle = gold;
  ctx.font = font(23, 900);
  ctx.fillRect(46, 42, ctx.measureText(payload.headline).width + 28, 40);
  ctx.fillStyle = "#0d1b13";
  ctx.fillText(payload.headline, 60, 70);
  ctx.font = font(32, 800);
  ctx.fillStyle = ivory;
  ctx.fillText(`TURN ${payload.turn} · ${payload.player.toUpperCase()}`, 46, 126, 628);
  tear(149);
  let y = 164;
  ctx.font = font(size);
  const limit = h - 88 - captionHeight - Math.min(boardHeight, 720);
  outer: for (const row of events) {
    ctx.fillStyle = row.ink;
    for (const line of row.lines) {
      if (y + size + 8 > limit) {
        ctx.fillText("…", 46, y + size);
        break outer;
      }
      if (row.x > 46) ctx.fillRect(58, y + 5, 2, size);
      ctx.fillText(line, row.x, y + size);
      y += size + 8;
    }
    y += 12;
  }
  y = limit + 8;
  tear(y);
  y += 32;
  ctx.font = font(18, 700);
  if (captionHeight) {
    ctx.fillStyle = gold;
    ctx.fillText("BOARD WHEN SHARED", 46, y);
    y += captionHeight;
  }
  for (const p of payload.players) {
    if (y > h - 70) break;
    ctx.fillStyle = ivory;
    ctx.fillText(p.name, 46, y, 150);
    ctx.fillStyle = gold;
    ctx.fillText(`$${p.bankTotal}M`, 208, y, 60);
    for (const [i, set] of p.sets.entries()) {
      if (i && i % 8 === 0) y += 32;
      if (y > h - 70) break;
      const x = 280 + (i % 8) * 50;
      ctx.fillStyle = PROPERTY_COLOR_HEX[set.color];
      ctx.fillRect(x, y - 19, 42, 5);
      ctx.fillStyle = ivory;
      ctx.fillText(set.complete ? "✓" : set.color === PropertyColor.Unassigned ? String(set.count) : `${set.count}/${SET_SIZE[set.color]}`, x, y + 5, 42);
    }
    y += 40;
  }
  ctx.font = font(19);
  ctx.fillStyle = gold;
  ctx.fillText("Don't trust them next game. · deal.cello.design", 46, h - 36, 628);
  return new Promise((resolve, reject) => canvas.toBlob(
    blob => blob ? resolve(blob) : reject(new Error("PNG export failed")), "image/png",
  ));
}

export async function shareTurnReceiptPng(
  blob: Blob, filename: string, title: string, replayUrl?: string,
): Promise<"shared" | "copied" | "downloaded"> {
  if (navigator.maxTouchPoints > 0 || window.matchMedia?.("(pointer: coarse)").matches) {
    try {
      const files = [new File([blob], filename, { type: "image/png" })];
      if (navigator.canShare?.({ files })) {
        await navigator.share({ files, title, text: "Don't trust them next game.", url: replayUrl });
        return "shared";
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") throw err;
    }
  }
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    return "copied";
  } catch {
    const link = document.createElement("a");
    link.download = filename;
    link.href = URL.createObjectURL(blob);
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    return "downloaded";
  }
}
