import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Check, Film, Pause, Play, ReceiptText, RotateCcw, StepBack, StepForward, Volume2, VolumeX } from "lucide-react";
import { useSoundManager, type SoundEffect } from "../../hooks/useSoundManager";
import { useI18n } from "../../i18n";
import { getCardTypeLabel, getPropertyColorLabel, PROPERTY_COLOR_HEX, SET_SIZE, type TurnEvent } from "../../types/game";
import {
  buildDramaVerdict, decodeTurnReplay, describeReplayEvent, encodeTurnReplay, renderTurnReceiptPng,
  replayAction, replayTone, shareTurnReceiptPng, type TurnReplayPayload,
} from "../../utils/turn-replay";

const button = "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-amber-200/25 bg-black/20 px-3 py-2 text-sm font-semibold text-amber-100 hover:bg-amber-200/15 disabled:opacity-40 disabled:cursor-default";

export function ReplayActions({ mode, turn, getPayload, receiptLabel = "Share Receipt PNG" }: {
  mode: "log" | "end" | "page";
  turn: number;
  getPayload: () => TurnReplayPayload;
  receiptLabel?: string;
}) {
  const { t } = useI18n();
  const [feedback, setFeedback] = useState<{ image: boolean; text: string }>();
  const compact = mode === "log";
  useEffect(() => {
    if (!feedback || feedback.text === "…") return;
    const timer = window.setTimeout(() => setFeedback(undefined), 1900);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  async function share(image: boolean) {
    setFeedback({ image, text: "…" });
    try {
      const p = getPayload();
      const url = encodeTurnReplay(p).then(hash => `${window.location.origin}/replay#${hash}`);
      let text = "Copied";
      if (image) {
        const [blob, link] = await Promise.all([
          renderTurnReceiptPng(p, e => describeReplayEvent(e, t, p.theme === "socialist")),
          url.catch(() => undefined),
        ]);
        const result = await shareTurnReceiptPng(blob, `turn-${turn}.png`, p.headline, link);
        text = { shared: "Shared", downloaded: "Saved", copied: "Copied" }[result];
      } else {
        await navigator.clipboard.writeText(await url);
      }
      setFeedback({ image, text });
      window.dispatchEvent(new CustomEvent("turn-replay-shared", { detail: { turn, image, text } }));
    } catch (error) {
      setFeedback(error instanceof DOMException && error.name === "AbortError" ? undefined : { image, text: "Failed" });
    }
  }

  return (
    <span className={compact ? "flex shrink-0 items-center" : "flex flex-wrap justify-center gap-2"} aria-live="polite">
      {[true, false].map(image => {
        const status = feedback?.image === image ? feedback.text : undefined;
        const Icon = status && status !== "Failed" && status !== "…" ? Check : image ? ReceiptText : Film;
        return (
          <button type="button" key={String(image)} onClick={() => share(image)}
            disabled={feedback?.text === "…"}
            title={image ? "Share turn receipt image" : "Copy animated replay link"}
            aria-label={compact ? image ? `Share turn ${turn} receipt image` : `Copy turn ${turn} replay link` : undefined}
            className={compact ? "flex items-center gap-1 cursor-pointer rounded-md p-1.5 text-xs text-amber-100 hover:bg-white/10" : button}>
            <Icon size={compact ? 15 : 17} />
            {status ?? (!compact && (image ? receiptLabel : "Copy Replay Link"))}
          </button>
        );
      })}
    </span>
  );
}

function soundFor(e: TurnEvent): SoundEffect {
  if (replayTone(e) === "steal") return "steal";
  if (replayTone(e) === "clash") return "justSayNo";
  switch (replayAction(e)) {
    case "paid": return "payment";
    case "birthday": return "birthday";
    case "debtCollector": return "debtCollector";
    case "doubleTheRent": return "doubleRent";
    case "rent": case "rentDual": case "rentWild": return "rent";
    default: return "cardPlay";
  }
}

function Theater({ payload: p }: { payload: TurnReplayPayload }) {
  const { t } = useI18n();
  const reduced = useReducedMotion();
  const last = p.events.length - 1;
  const [index, setIndex] = useState(reduced ? last : 0);
  const [running, setRunning] = useState(!reduced);
  const [sound, setSound] = useState(false);
  const { play } = useSoundManager();
  const playing = running && index < last && !reduced;
  const active = p.events[index];
  const socialist = p.theme === "socialist";
  const describe = (e: TurnEvent) => describeReplayEvent(e, t, socialist);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setIndex(i => i + 1), 1150);
    return () => window.clearTimeout(timer);
  }, [index, playing]);

  useEffect(() => {
    if (sound) play(soundFor(active));
  }, [sound, active, play]);

  function seek(next: number, resume = false) {
    setIndex(next);
    setRunning(resume);
  }

  const tone = replayTone(active);
  const verdict = buildDramaVerdict(p);
  const targets = "targets" in active ? active.targets : undefined;
  return (
    <div className="mx-auto max-w-2xl space-y-5 py-6 [overflow-wrap:anywhere]">
      <header className="text-center">
        <span className={`inline-block rounded border-2 px-3 py-1 text-xs font-black tracking-[0.18em] ${verdict.accent === "steal" ? "border-rose-300 text-rose-200" : "border-amber-300 text-amber-300"}`}>
          {verdict.badge}
        </span>
        <h1 className="mt-3 text-2xl font-extrabold leading-snug text-amber-50 sm:text-3xl">{verdict.quip}</h1>
        <p className="mt-1 text-xs font-semibold uppercase tracking-widest text-amber-200/70">Turn {p.turn} · {p.player}</p>
      </header>
      <section className="overflow-hidden rounded-2xl border border-amber-200/25 bg-black/20 shadow-xl">
        <div className="h-1 bg-black/30">
          <div className="h-full bg-amber-300 motion-safe:transition-all" style={{ width: `${100 * (index + 1) / p.events.length}%` }} />
        </div>
        <div aria-live="polite">
          <motion.div key={index} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            className={`flex min-h-48 flex-col items-center justify-center gap-3 p-6 text-center ${tone === "steal" ? "bg-rose-900/40 text-rose-100" : tone !== "normal" ? "bg-amber-500/15 text-amber-100" : "text-emerald-50"}`}>
            <div className="flex items-center gap-3 text-xs font-bold uppercase tracking-widest">
              <span className="rounded bg-black/35 px-2 py-1">{active.kind === "play" ? getCardTypeLabel(t, active.card, socialist) : active.kind}</span>
              {index + 1} / {p.events.length}
            </div>
            <h2 className="text-2xl font-black">{active.actor}{!!targets?.length && <span className="text-amber-300"> → {targets.join(", ")}</span>}</h2>
            <p className="text-lg">{describe(active)}</p>
          </motion.div>
        </div>
        <div className="flex flex-wrap justify-center gap-1.5 border-t border-white/10 p-3">
          <button className={button} title="Restart" aria-label="Restart" onClick={() => seek(0, !reduced)}><RotateCcw size={16} /></button>
          <button className={button} title="Step Back" aria-label="Step Back" disabled={!index} onClick={() => seek(index - 1)}><StepBack size={16} /></button>
          {!reduced && <button className={button} onClick={() => seek(index === last ? 0 : index, !playing)}>
            {playing ? <Pause size={16} /> : <Play size={16} />}{playing ? "Pause" : "Play"}
          </button>}
          <button className={button} title="Step Forward" aria-label="Step Forward" disabled={index === last} onClick={() => seek(index + 1)}><StepForward size={16} /></button>
          <button className={button} aria-pressed={sound} onClick={() => setSound(!sound)}>
            {sound ? <Volume2 size={16} /> : <VolumeX size={16} />} Sound {sound ? "On" : "Off"}
          </button>
        </div>
      </section>
      <ReplayActions mode="page" turn={p.turn} getPayload={() => p} />
      <ol className="divide-y divide-white/10 text-sm">
        {p.events.slice(0, reduced ? undefined : index + 1).map((e, i) => (
          <li key={i} className={i === index ? "text-amber-200" : "text-white/70"}>
            <button onClick={() => seek(i)} className="w-full cursor-pointer py-2 text-left hover:text-white">
              <b>{i + 1}. {e.actor}</b> {describe(e)}
            </button>
          </li>
        ))}
      </ol>
      {!!p.players.length && <section className="border-t border-dashed border-amber-200/30 pt-4">
        <h2 className="mb-3 text-xs font-bold uppercase tracking-widest text-amber-200">Board when shared</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {p.players.map((player, i) => (
            <div className="rounded-xl border border-white/10 bg-black/15 p-3" key={i}>
              <div className="flex justify-between gap-2 font-bold"><span>{player.name}</span><span className="text-emerald-200">${player.bankTotal}M</span></div>
              <div className="flex flex-wrap gap-1">
                {player.sets.map((s, j) => (
                  <span key={j} className="mt-2 rounded border-l-4 bg-white/10 px-2 py-1 text-xs"
                    style={{ borderColor: PROPERTY_COLOR_HEX[s.color] }} title={`Rent $${s.rent}M`}>
                    {getPropertyColorLabel(t, s.color, socialist)} {s.complete ? "✓" : s.color === "unassigned" ? s.count : `${s.count}/${SET_SIZE[s.color]}`}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>}
      <div className="text-center"><a className={button} href="/">Play on deal.cello.design</a></div>
    </div>
  );
}

export function TurnReplayPage() {
  const [replay, setReplay] = useState<{ hash: string; payload: TurnReplayPayload | null }>();
  const payload = replay?.payload;
  useEffect(() => {
    let version = 0;
    function load() {
      const current = ++version;
      const hash = window.location.hash;
      void decodeTurnReplay(hash).then(result => {
        if (current === version) setReplay({ hash, payload: result });
      });
    }
    load();
    window.addEventListener("hashchange", load);
    return () => {
      version++;
      window.removeEventListener("hashchange", load);
    };
  }, []);
  return (
    <main className="h-dynamic-screen overflow-y-auto bg-[#0d1b13] px-4 text-white"
      style={{ backgroundImage: "radial-gradient(ellipse at top, #204736, transparent 75%)" }}>
      {payload ? <Theater key={replay.hash} payload={payload} /> : (
        <div className="grid h-full place-content-center justify-items-center gap-5 text-center">
          {payload === undefined ? "Loading replay…" : <>
            <h1 className="text-2xl font-bold">This replay link is missing or invalid.</h1>
            <a href="/" className={button}>Play a Game</a>
          </>}
        </div>
      )}
    </main>
  );
}

export default TurnReplayPage;
