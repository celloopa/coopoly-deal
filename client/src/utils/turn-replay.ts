import type { Translations } from "../i18n";
import {
  CardType, PropertyColor, calculateRent,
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

export interface DramaVerdict {
  badge: string;
  quip: string;
  detail: string;
  accent: "steal" | "clash" | "charge" | "normal";
}

function colorName(c?: PropertyColor): string {
  if (!c || c === PropertyColor.Unassigned) return "";
  return c.replace(/([A-Z])/g, " $1").replace(/^./, s => s.toUpperCase());
}

export function buildDramaVerdict(payload: TurnReplayPayload): DramaVerdict {
  const { events, player, turn } = payload;
  const blocked = events.find(e => e.kind === "blocked");
  const counter = events.find(e => e.kind === "counter");
  const totalPaid = events.reduce((sum, e) => sum + (e.kind === "paid" ? e.amount : 0), 0);

  const dealBreaker = events.find(e => e.kind === "play" && e.card === CardType.DealBreaker);
  if (dealBreaker && dealBreaker.kind === "play") {
    const target = dealBreaker.targets?.[0] ?? "the table";
    const col = colorName(dealBreaker.color);
    if (blocked) {
      return {
        badge: "DENIED",
        quip: `${blocked.actor} shut down ${dealBreaker.actor}'s Deal Breaker`,
        detail: `${blocked.actor} played Just Say No and saved their ${col ? col + " " : ""}set`,
        accent: "clash",
      };
    }
    return {
      badge: "DEAL BREAKER",
      quip: `${dealBreaker.actor} financially stabbed ${target} in the back... that's rough dude`,
      detail: `Stole ${target}'s complete ${col ? col + " " : ""}set${counter ? " after winning a Just Say No war" : ""}`,
      accent: "steal",
    };
  }

  const slyDeal = events.find(e => e.kind === "play" && e.card === CardType.SlyDeal);
  if (slyDeal && slyDeal.kind === "play") {
    const target = slyDeal.targets?.[0] ?? "someone";
    if (blocked) {
      return {
        badge: "DENIED",
        quip: `${blocked.actor} caught ${slyDeal.actor} trying a Sly Deal`,
        detail: `${blocked.actor} blocked the steal with Just Say No`,
        accent: "clash",
      };
    }
    return {
      badge: "SLY DEAL",
      quip: `${slyDeal.actor} financially stabbed ${target} in the back... watch your cards`,
      detail: `Snatched a property straight off ${target}'s board${counter ? " through a Just Say No counter" : ""}`,
      accent: "steal",
    };
  }

  const forceDeal = events.find(e => e.kind === "play" && e.card === CardType.ForceDeal);
  if (forceDeal && forceDeal.kind === "play") {
    const target = forceDeal.targets?.[0] ?? "someone";
    if (blocked) {
      return {
        badge: "DENIED",
        quip: `${blocked.actor} rejected ${forceDeal.actor}'s shady Force Deal`,
        detail: `Shut down the forced swap with Just Say No`,
        accent: "clash",
      };
    }
    return {
      badge: "FORCE DEAL",
      quip: `${forceDeal.actor} forced a shady trade on ${target}... never trust them`,
      detail: `Swapped properties against ${target}'s will${counter ? " after countering Just Say No" : ""}`,
      accent: "steal",
    };
  }

  if (counter) {
    return {
      badge: "COLD BLOODED",
      quip: `${counter.actor} hit the table with a Just Say No counter... brutal`,
      detail: totalPaid ? `Still walked away with $${totalPaid}M` : "Pushed the play right through the defense",
      accent: "clash",
    };
  }

  const rent = events.find(e => e.kind === "rent");
  if (rent && rent.kind === "rent" && (rent.amount >= 5 || totalPaid >= 5)) {
    const targetLabel = rent.targets.length === 1 ? rent.targets[0] : "the whole table";
    const col = colorName(rent.color);
    return {
      badge: "RENT TAX",
      quip: `${rent.actor} just drained ${targetLabel} for $${totalPaid || rent.amount}M... that's rough dude`,
      detail: `Charged $${rent.amount}M rent on ${col || "properties"}${rent.targets.length > 1 ? " each" : ""}`,
      accent: "charge",
    };
  }

  const debt = events.find(e => e.kind === "play" && e.card === CardType.DebtCollector);
  if (debt && debt.kind === "play") {
    const target = debt.targets?.[0] ?? "someone";
    return {
      badge: "DEBT COLLECTOR",
      quip: blocked
        ? `${blocked.actor} refused ${debt.actor}'s $5M Debt Collector`
        : `${debt.actor} shook down ${target} for $5M... brutal`,
      detail: blocked ? "Blocked with Just Say No" : `Collected $${totalPaid || 5}M straight from ${target}`,
      accent: blocked ? "clash" : "charge",
    };
  }

  if (blocked) {
    return {
      badge: "DENIED",
      quip: `${blocked.actor} shut ${player} down with Just Say No`,
      detail: `Blocked the play cold on Turn ${turn}`,
      accent: "clash",
    };
  }

  return {
    badge: `TURN ${turn}`,
    quip: `${player} quietly cooked on Turn ${turn}`,
    detail: totalPaid ? `Collected $${totalPaid}M on the turn` : `${events.length} move${events.length === 1 ? "" : "s"} played`,
    accent: "normal",
  };
}

export async function renderTurnReceiptPng(
  payload: TurnReplayPayload, describe: (e: TurnEvent) => string,
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas unavailable");
  const ctx = context;
  const gold = "#f0c14a", ivory = "#fff7dd", coral = "#ff8985";
  const verdict = buildDramaVerdict(payload);
  const badgeBg = verdict.accent === "steal" ? coral : gold;
  const font = (size: number, weight = 600) => `${weight} ${size}px system-ui, sans-serif`;

  function wrap(text: string, width: number, size: number, weight = 600): string[] {
    ctx.font = font(size, weight);
    const lines: string[] = [];
    let line = "";
    for (const word of text.split(/\s+/)) {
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
    if (line) lines.push(line);
    return lines;
  }

  const quipLines = wrap(verdict.quip, 628, 30, 800);
  const detailLines = verdict.detail ? wrap(verdict.detail, 596, 20, 600) : [];

  const rows = payload.events.map(e => {
    const indent = ["paid", "no", "counter", "blocked", "accepted"].includes(e.kind);
    const tone = replayTone(e);
    const routine = tone === "normal" && !indent;
    return {
      text: `${e.actor} ${describe(e)}`,
      x: indent ? 82 : 46,
      ink: tone === "steal" ? coral : tone !== "normal" ? gold : routine ? "rgba(255,247,221,0.58)" : ivory,
      weight: routine ? 500 : 700,
    };
  });

  let eventSize = 21;
  let laidOut = rows.map(r => ({ ...r, lines: wrap(r.text, 674 - r.x, eventSize, r.weight) }));
  const quipBlockH = quipLines.length * 38;
  const calloutH = detailLines.length ? detailLines.length * 28 + 26 : 0;
  const standingsLines = payload.players.length
    ? wrap(
        payload.players.map(p => {
          const done = p.sets.filter(s => s.complete).length;
          return `${p.name} $${p.bankTotal}M · ${done} ${done === 1 ? "set" : "sets"}`;
        }).join("   |   "),
        628,
        17,
        600,
      )
    : [];
  const standingsH = standingsLines.length ? standingsLines.length * 24 + 44 : 0;

  const totalHeight = () => {
    const eventsH = laidOut.reduce((sum, e) => sum + e.lines.length * (eventSize + 8) + 10, 0);
    return 112 + quipBlockH + (calloutH ? calloutH + 18 : 0) + 54 + eventsH + standingsH + 74;
  };
  while (eventSize > 13 && totalHeight() > 1600) {
    eventSize -= 2;
    laidOut = rows.map(r => ({ ...r, lines: wrap(r.text, 674 - r.x, eventSize, r.weight) }));
  }

  const h = Math.min(1600, totalHeight());
  canvas.width = 720 * 2;
  canvas.height = h * 2;
  ctx.scale(2, 2);

  const felt = ctx.createRadialGradient(360, h / 3, 0, 360, h / 3, h + 180);
  felt.addColorStop(0, "#183529");
  felt.addColorStop(0.65, "#0d1b13");
  felt.addColorStop(1, "#060f0b");
  ctx.fillStyle = felt;
  ctx.fillRect(0, 0, 720, h);
  ctx.strokeStyle = "rgba(240,193,74,0.6)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(14, 14, 692, h - 28);

  function tear(y: number) {
    ctx.strokeStyle = "rgba(240,193,74,0.35)";
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.moveTo(44, y);
    ctx.lineTo(676, y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.font = font(18, 900);
  const badgeW = ctx.measureText(verdict.badge).width + 26;
  ctx.fillStyle = badgeBg;
  ctx.fillRect(46, 38, badgeW, 34);
  ctx.fillStyle = "#0d1b13";
  ctx.fillText(verdict.badge, 59, 61);

  ctx.font = font(17, 700);
  ctx.fillStyle = "rgba(255,247,221,0.58)";
  const meta = `TURN ${payload.turn} · ${payload.player.toUpperCase()}`;
  const metaW = ctx.measureText(meta).width;
  ctx.fillText(meta, Math.max(46 + badgeW + 16, 674 - metaW), 61);

  let y = 104;
  ctx.font = font(30, 800);
  ctx.fillStyle = ivory;
  for (const line of quipLines) {
    ctx.fillText(line, 46, y);
    y += 38;
  }

  if (detailLines.length) {
    y += 4;
    ctx.fillStyle = verdict.accent === "steal" ? "rgba(255,137,133,0.12)" : "rgba(240,193,74,0.11)";
    ctx.fillRect(46, y, 628, calloutH);
    ctx.fillStyle = badgeBg;
    ctx.fillRect(46, y, 5, calloutH);
    ctx.font = font(20, 600);
    ctx.fillStyle = verdict.accent === "steal" ? "#ffd5d2" : "#ffebb3";
    let cy = y + 30;
    for (const line of detailLines) {
      ctx.fillText(line, 64, cy);
      cy += 28;
    }
    y += calloutH + 18;
  }

  tear(y);
  y += 28;
  ctx.font = font(14, 800);
  ctx.fillStyle = "rgba(240,193,74,0.75)";
  ctx.fillText("PLAY BY PLAY", 46, y);
  y += 14;

  const limit = h - 68 - standingsH;
  outer: for (const row of laidOut) {
    ctx.font = font(eventSize, row.weight);
    ctx.fillStyle = row.ink;
    for (const line of row.lines) {
      if (y + eventSize + 8 > limit) {
        ctx.fillText("…", 46, y + eventSize);
        break outer;
      }
      if (row.x > 46) ctx.fillRect(58, y + 4, 2, eventSize);
      ctx.fillText(line, row.x, y + eventSize);
      y += eventSize + 8;
    }
    y += 10;
  }

  if (standingsLines.length) {
    y = limit + 6;
    tear(y);
    y += 26;
    ctx.font = font(14, 800);
    ctx.fillStyle = "rgba(240,193,74,0.75)";
    ctx.fillText("TABLE AFTER", 46, y);
    y += 24;
    ctx.font = font(17, 600);
    ctx.fillStyle = "rgba(255,247,221,0.82)";
    for (const line of standingsLines) {
      ctx.fillText(line, 46, y);
      y += 24;
    }
  }

  ctx.font = font(17, 700);
  ctx.fillStyle = gold;
  ctx.fillText("Don't trust them next game. · deal.cello.design", 46, h - 28, 628);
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
