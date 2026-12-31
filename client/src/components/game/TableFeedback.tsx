import { useEffect, useRef } from "react";
import { useHaptics } from "../../hooks/useHaptics";
import {
  scoreEvent,
  setBoardTension,
  type TableCue,
  type TensionLevel,
} from "../../hooks/tableScore";
import { useSoundManager, type SoundEffect } from "../../hooks/useSoundManager";
import {
  CardType,
  GamePhase,
  SET_SIZE,
  PropertyColor,
  isSetComplete,
  type ClientGameState,
  type ClientPlayer,
} from "../../types/game";
import "./TableFeedback.css";

function threats(player: ClientPlayer) {
  return player.properties.filter(
    (set) =>
      set.color !== PropertyColor.Unassigned &&
      set.cards.length === SET_SIZE[set.color] - 1,
  );
}

function tensionLevel(game: ClientGameState): TensionLevel {
  if (game.winner) return 0;
  let level: TensionLevel = 0;
  for (const p of game.players) {
    const near = threats(p);
    if (!near.length) continue;
    level = 1;
    const complete = p.properties.filter(isSetComplete);
    const colors = new Set(complete.map((s) => s.color));
    const duplicates = game.settings.allowDuplicateSets;
    if (
      (duplicates ? complete.length : colors.size) ===
        game.settings.setsToWin - 1 &&
      near.some((s) => duplicates || !colors.has(s.color))
    )
      return 2;
  }
  return level;
}

const balance = (p: ClientPlayer) => p.bank.reduce((n, c) => n + c.value, 0);
const owned = (p: ClientPlayer) =>
  [
    ...p.bank,
    ...p.properties.flatMap((s) => [...s.cards, s.house, s.hotel]),
  ].flatMap((c) => (c ? [c.id] : []));

type Anchor = { el: HTMLElement; rect: DOMRect; x: number; y: number };
type Active = Map<Animation, HTMLElement | undefined>;

function finish(active: Active, animation: Animation) {
  animation.onfinish = animation.oncancel = null;
  active.get(animation)?.remove();
  active.delete(animation);
  animation.cancel();
}

function clear(active: Active) {
  for (const animation of active.keys()) finish(active, animation);
}

// Read all anchors before committing any DOM or animation writes.
function motionBatch(layer: HTMLElement | null, active: Active) {
  const writes: (() => void)[] = [];
  const cache = new Map<string, Anchor | undefined>();
  function anchor(id: string, selector = "", index = 0): Anchor | undefined {
    if (!layer?.animate) return;
    const key = JSON.stringify([id, selector, index]);
    if (cache.has(key)) return cache.get(key);
    const escaped = CSS.escape(id);
    const root = selector ? anchor(id)?.el : document;
    const nodes = root?.querySelectorAll<HTMLElement>(
      selector || `[data-deal-player="${escaped}"],[data-opp-id="${escaped}"]`,
    );
    const candidates = Array.from(nodes ?? []);
    if (selector) candidates.splice(0, index);
    else candidates.reverse();
    for (const el of candidates) {
      const rect = el.getBoundingClientRect();
      const x = rect.left + rect.width / 2,
        y = rect.top + rect.height / 2;
      if (
        !rect.width ||
        !rect.height ||
        x < 0 ||
        y < 0 ||
        x > innerWidth ||
        y > innerHeight
      )
        continue;
      const result = { el, rect, x, y };
      cache.set(key, result);
      return result;
    }
    cache.set(key, undefined);
  }
  const bank = (id: string) => anchor(id, "[data-deal-bank]") ?? anchor(id);
  function group(p: ClientPlayer, color: PropertyColor, index = 0) {
    return (
      anchor(p.id, `[data-deal-color="${CSS.escape(color)}"]`, index) ??
      anchor(p.id)
    );
  }
  function animate(
    el: HTMLElement,
    frames: Keyframe[],
    duration: number,
    floating = false,
  ) {
    writes.push(() => {
      if (floating && layer) {
        if (layer.childElementCount >= 12) {
          for (const [animation, node] of active) {
            if (node) {
              finish(active, animation);
              break;
            }
          }
        }
        layer.append(el);
      }
      const animation = el.animate(frames, { duration, easing: "ease-out" });
      active.set(animation, floating ? el : undefined);
      animation.onfinish = animation.oncancel = () => finish(active, animation);
    });
  }
  function token(a: Anchor, style: string, text = "") {
    const el = document.createElement("span");
    el.className = style;
    el.textContent = text;
    el.style.left = a.x + "px";
    el.style.top = a.y + "px";
    return el;
  }
  function glow(a: Anchor | undefined, style = "gold") {
    if (!a) return;
    const el = token(a, "halo " + style);
    el.style.width = a.rect.width + "px";
    el.style.height = a.rect.height + "px";
    animate(
      el,
      [
        { opacity: 0, scale: 0.98 },
        { opacity: 1, scale: 1, offset: 0.18 },
        { opacity: 0, scale: 1.05 },
      ],
      560,
      true,
    );
  }
  function bounce(a: Anchor | undefined, peak: number, lift = 0) {
    if (!a?.el.matches("[data-deal-bank],[data-deal-color]")) return;
    animate(
      a.el,
      [
        { scale: 1, translate: "0 0" },
        { scale: peak, translate: `0 -${lift}px`, offset: 0.25 },
        { scale: 0.985, translate: "0 0", offset: 0.6 },
        { scale: 1.015, offset: 0.8 },
        { scale: 1, translate: "0 0" },
      ],
      440,
    );
  }
  function pop(a: Anchor | undefined, text: string, style = "gold") {
    if (!a) return;
    const el = token(a, "badge " + style, text);
    el.style.left = Math.max(56, Math.min(innerWidth - 56, a.x)) + "px";
    if (style === "gold") el.style.top = Math.max(46, a.rect.top - 10) + "px";
    animate(
      el,
      [
        { opacity: 0, scale: 0.55, translate: "0 8px" },
        { opacity: 1, scale: 1.16, translate: "0 0", offset: 0.2 },
        { opacity: 1, scale: 1, translate: "0 -5px", offset: 0.62 },
        { opacity: 0, scale: 0.95, translate: "0 -25px" },
      ],
      650,
      true,
    );
  }
  function fly(
    from: Anchor | undefined,
    to: Anchor | undefined,
    text: string,
    reverse = false,
  ) {
    if (!from || !to) return;
    const dx = to.x - from.x,
      dy = to.y - from.y;
    const el = token(
      from,
      text.startsWith("$") ? "receipt" : "receipt stolen",
      text,
    );
    const height = Math.min(105, Math.hypot(dx, dy) * 0.25);
    const frames = Array.from({ length: 17 }, (_, i) => {
      const t = i / 16,
        arc = 4 * t * (1 - t);
      return {
        transform: `translate(-50%, -50%) translate3d(${dx * t}px,${dy * t - height * arc * (reverse ? -0.55 : 1)}px,0) rotate(${(t - 0.5) * 30}deg) scale(${0.8 + 0.32 * arc})`,
        opacity: Math.min(1, arc * 3),
      };
    });
    animate(el, frames, 540, true);
  }
  return {
    anchor,
    bank,
    group,
    glow,
    bounce,
    pop,
    fly,
    commit: () => writes.forEach((write) => write()),
  };
}

const reducedMotion = "(prefers-reduced-motion: reduce)";
function steal(card: string) {
  return (
    card === CardType.SlyDeal ||
    card === CardType.ForceDeal ||
    card === CardType.DealBreaker
  );
}

export function TableFeedback({
  gameState,
  playerId,
}: {
  gameState: ClientGameState;
  playerId: string;
}) {
  const { play } = useSoundManager();
  const myTurn = gameState.phase === GamePhase.Playing && gameState.turn?.playerId === playerId;
  // undefined marks the first snapshot, null an observed opponent turn.
  const announced = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const key = myTurn ? JSON.stringify([gameState.id, gameState.startedAt, playerId]) : null;
    if (announced.current === key) return;
    const initial = announced.current === undefined;
    announced.current = key;
    if (!key || document.hidden) return;
    // Avoid queuing a stale chime before the browser unlocks audio.
    if (initial && !navigator.userActivation?.hasBeenActive) return;
    const rounds = gameState.openingRolls?.length ?? 0;
    if (
      rounds > 0 &&
      gameState.startedAt != null &&
      (gameState.turnHistory?.length ?? 0) <= 1 &&
      gameState.turn?.cardsPlayed === 0 &&
      (gameState.serverNow ?? Date.now()) - gameState.startedAt < rounds * 3600
    ) return;
    play("yourTurn");
  }, [myTurn, gameState, playerId, play]);

  const last = useRef(gameState);
  const layer = useRef<HTMLDivElement>(null);
  const active = useRef<Active>(new Map());
  const { haptic } = useHaptics();
  const tension = tensionLevel(gameState);
  useEffect(() => setBoardTension(tension), [tension]);
  useEffect(() => {
    const animations = active.current;
    const media = window.matchMedia(reducedMotion);
    function stop() {
      if (document.hidden || media.matches) clear(animations);
    }
    document.addEventListener("visibilitychange", stop);
    media.addEventListener("change", stop);
    return () => {
      document.removeEventListener("visibilitychange", stop);
      media.removeEventListener("change", stop);
      clear(animations);
      setBoardTension(0);
    };
  }, []);
  useEffect(() => {
    const prev = last.current;
    last.current = gameState;
    if (prev === gameState || document.hidden) return;
    if (prev.id !== gameState.id || prev.startedAt !== gameState.startedAt) {
      clear(active.current);
      return;
    }
    const history = gameState.turnHistory ?? [],
      old = prev.turnHistory ?? [];
    if (history.length < old.length || history.length > old.length + 1) return;
    const fx = motionBatch(
      window.matchMedia(reducedMotion).matches ? null : layer.current,
      active.current,
    );
    const players = gameState.players;
    const named = (name: string) => {
      const matching = players.filter((p) => p.name === name);
      return matching.length === 1 ? matching[0] : undefined;
    };
    const previous = (id: string) => prev.players.find((p) => p.id === id);
    function moved(from: string, to: ClientPlayer) {
      const before = previous(from);
      const received = new Set(owned(to));
      return before && owned(before).some((id) => received.has(id));
    }
    let cue: TableCue | undefined;
    let sfx: SoundEffect | undefined;
    let completed = false;
    for (const p of players) {
      const before = previous(p.id);
      if (!before) continue;
      if (balance(before) !== balance(p)) fx.bounce(fx.bank(p.id), 1.14);
      const oldThreats = threats(before).map((s) => s.color);
      const remaining = before.properties
        .filter(isSetComplete)
        .map((s) => s.color);
      for (const set of [
        ...threats(p),
        ...p.properties.filter(isSetComplete),
      ]) {
        const complete = isSetComplete(set);
        const prior = complete ? remaining : oldThreats;
        const i = prior.indexOf(set.color);
        if (i >= 0) {
          prior.splice(i, 1);
          continue;
        }
        if (
          !complete &&
          before.properties.some(
            (s) =>
              isSetComplete(s) &&
              s.cards.some((c) => set.cards.some((k) => k.id === c.id)),
          )
        )
          continue;
        const index = p.properties
          .filter((s) => s.color === set.color)
          .indexOf(set);
        const a = fx.group(p, set.color, index);
        fx.glow(a, complete ? "burst" : "amber");
        fx.bounce(a, complete ? 1.12 : 1.025, complete ? 7 : 3);
        if (complete) {
          cue = "setComplete";
          if (p.id === playerId) completed = true;
        } else cue ??= "near";
      }
    }
    if (completed) haptic("complete");

    function stolen(card: string, victim: string, actor: ClientPlayer) {
      if (!moved(victim, actor)) return;
      const from = fx.anchor(victim),
        to = fx.anchor(actor.id);
      fx.fly(from, to, card === CardType.DealBreaker ? "SET" : "◆");
      if (card === CardType.ForceDeal) fx.fly(to, from, "◆", true);
    }
    const pending = prev.turn?.pendingAction;
    if (pending && steal(pending.type)) {
      const actor = players.find((p) => p.id === pending.sourcePlayerId);
      if (actor)
        for (const id of pending.targetPlayerIds)
          stolen(pending.type, id, actor);
    }
    // The final payment can close a turn in the same snapshot.
    for (let i = Math.max(0, old.length - 1); i < history.length; i++) {
      const turn = history[i];
      for (const event of turn.events.slice(old[i]?.events.length ?? 0)) {
        const actor = named(event.actor);
        if (!actor) continue;
        const board = fx.anchor(actor.id);
        if (
          event.kind === "play" &&
          (event.card === CardType.Birthday || steal(event.card))
        ) {
          const birthday = event.card === CardType.Birthday;
          cue = birthday ? "birthday" : "steal";
          fx.glow(board, birthday ? "burst" : "crimson");
          if (birthday) fx.pop(board, "+$2M");
          const targets = event.targets?.length
            ? event.targets.map(named)
            : players.filter(
                (p) =>
                  p.id !== actor.id &&
                  (birthday ||
                    gameState.turn?.pendingAction?.targetPlayerIds.includes(
                      p.id,
                    ) ||
                    moved(p.id, actor)),
              );
          for (const p of targets) {
            if (!p) continue;
            if (birthday) fx.glow(fx.bank(p.id));
            else {
              fx.glow(fx.anchor(p.id), "crimson");
              stolen(event.card, p.id, actor);
            }
          }
        } else if (event.kind === "play" && event.card === CardType.PassGo) {
          sfx ??= "passGo";
          fx.pop(board, "+2");
        } else if (event.kind === "play" && event.card === CardType.DebtCollector) {
          sfx ??= "debtCollector";
          fx.glow(board, "crimson");
          fx.pop(board, "$5M");
          for (const name of event.targets ?? []) {
            const p = named(name);
            if (p) fx.glow(fx.bank(p.id));
          }
        } else if (event.kind === "play" && event.card === CardType.DoubleTheRent) {
          sfx ??= "doubleRent";
          fx.glow(board, "amber");
          fx.pop(board, "2× RENT");
        } else if (
          event.kind === "play" &&
          (event.card === CardType.House || event.card === CardType.Hotel)
        ) {
          sfx ??= "build";
          fx.glow(board, "burst");
          fx.pop(board, event.card === CardType.Hotel ? "+$4M" : "+$3M");
        } else if (event.kind === "rent") {
          cue = "rent";
          const a = fx.group(actor, event.color);
          fx.glow(a);
          fx.bounce(a, 1.03, 6);
          fx.pop(a, `$${event.amount}M RENT`);
          for (const name of event.targets) {
            const p = named(name);
            if (p) fx.glow(fx.bank(p.id));
          }
        } else if (
          event.kind === "no" ||
          event.kind === "blocked" ||
          event.kind === "counter"
        ) {
          cue = "blocked";
          fx.glow(board, "crimson");
          fx.pop(board, "NO", "shield");
        } else if (event.kind === "paid" && event.amount) {
          const receiver = named(turn.player);
          if (receiver && receiver.id !== actor.id && moved(actor.id, receiver))
            fx.fly(
              fx.bank(actor.id),
              fx.bank(receiver.id),
              `$${event.amount}M`,
            );
        }
      }
    }
    fx.commit();
    if (cue) {
      window.dispatchEvent(new CustomEvent(scoreEvent, { detail: cue }));
      play(cue);
    } else if (sfx) {
      play(sfx);
    }
  }, [gameState, playerId, haptic, play]);
  return (
    <>
      <div aria-hidden="true" className="deal-turn-glow" />
      <div aria-hidden="true" className="deal-feedback" ref={layer} />
    </>
  );
}
