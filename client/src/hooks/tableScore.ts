export type TableCue =
  "near" | "steal" | "birthday" | "rent" | "setComplete" | "blocked";
export type TensionLevel = 0 | 1 | 2;
export const scoreEvent = "deal:score";
export const tensionEvent = "deal:tension";

// The table can mount before the app's music listener or before the first gesture.
let currentTension: TensionLevel = 0;
export function setBoardTension(level: TensionLevel) {
  if (currentTension === level) return;
  currentTension = level;
  window.dispatchEvent(new CustomEvent(tensionEvent, { detail: level }));
}

function hold(param: AudioParam, now: number) {
  if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(now);
  else {
    const value = param.value;
    param.cancelScheduledValues(now);
    param.setValueAtTime(value, now);
  }
}

export function scoreBus(ctx: AudioContext, output: GainNode) {
  const open = ctx.sampleRate / 2;
  const warmth = ctx.createBiquadFilter();
  warmth.type = "lowshelf";
  warmth.frequency.value = 165;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = open;
  filter.Q.value = -3;
  const level = ctx.createGain();
  warmth.connect(filter).connect(level).connect(output);
  const voices = new Map<OscillatorNode, GainNode>();
  let disposed = false;
  let baseline = open;
  let release = 0;

  function disconnect(osc: OscillatorNode) {
    osc.onended = null;
    osc.disconnect();
    voices.get(osc)?.disconnect();
    voices.delete(osc);
  }

  function accent(
    delay: number,
    hz: number,
    end: number,
    peak: number,
    length: number,
  ) {
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    voices.set(osc, amp);
    osc.connect(amp).connect(output);
    osc.frequency.setValueAtTime(hz, start);
    osc.frequency.exponentialRampToValueAtTime(end, start + length);
    amp.gain.setValueAtTime(0, start);
    amp.gain.linearRampToValueAtTime(peak, start + length * 0.16);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.onended = () => disconnect(osc);
    osc.start(start);
    osc.stop(start + length);
  }

  function tension(value = currentTension) {
    if (disposed) return;
    const now = ctx.currentTime;
    baseline = Math.min(open, [open, 15500, 10500][value]);
    hold(warmth.gain, now);
    warmth.gain.linearRampToValueAtTime(value * 1.15, now + 0.8);
    // Preserve any in-flight cue, then glide to the new board state.
    const at = Math.max(now, release);
    hold(filter.frequency, at);
    filter.frequency.exponentialRampToValueAtTime(baseline, at + 0.8);
  }

  function cue(kind: TableCue) {
    if (disposed || ctx.state !== "running") return;
    const now = ctx.currentTime;
    const [cutoff, depth, attack, duration] = {
      near: [6800, 0.87, 0.18, 2.1],
      steal: [560, 0.46, 0.045, 1.1],
      rent: [3100, 0.55, 0.03, 0.95],
      birthday: [open, 1.06, 0.065, 0.72],
      setComplete: [open, 1.11, 0.15, 0.88],
      blocked: [350, 0.35, 0.018, 0.21],
    }[kind];
    release = now + duration;
    hold(filter.frequency, now);
    hold(level.gain, now);
    filter.frequency.exponentialRampToValueAtTime(
      Math.min(open, cutoff),
      now + attack,
    );
    filter.frequency.exponentialRampToValueAtTime(baseline, release);
    level.gain.linearRampToValueAtTime(depth, now + attack);
    switch (kind) {
      case "near":
        for (const beat of [0, 0.86]) {
          accent(beat, 86, 53, 0.046, 0.23);
          accent(beat + 0.2, 74, 51, 0.028, 0.18);
        }
        break;
      case "steal":
        accent(0, 107, 38, 0.085, 0.55);
        break;
      case "rent":
        accent(0.2, 660, 660, 0.019, 0.55);
        accent(0.24, 990, 990, 0.012, 0.6);
        level.gain.linearRampToValueAtTime(1.035, now + 0.48);
        break;
      case "birthday":
        level.gain.linearRampToValueAtTime(0.91, now + 0.22);
        level.gain.linearRampToValueAtTime(1.07, now + 0.34);
        break;
      case "setComplete":
        accent(0.03, 784, 784, 0.024, 0.72);
        break;
    }
    level.gain.linearRampToValueAtTime(1, release);
  }

  function reset() {
    for (const osc of voices.keys()) {
      osc.stop();
      disconnect(osc);
    }
    release = 0;
    baseline = open;
    for (const param of [filter.frequency, level.gain, warmth.gain])
      param.cancelScheduledValues(0);
    filter.frequency.value = open;
    level.gain.value = 1;
    warmth.gain.value = 0;
  }

  function dispose() {
    disposed = true;
    reset();
    warmth.disconnect();
    filter.disconnect();
    level.disconnect();
  }
  return { input: warmth, cue, tension, reset, dispose };
}
