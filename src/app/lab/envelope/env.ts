/**
 * The envelope as numbers, as a list of AudioParam calls, and as the samples
 * the browser renders from that list. One function, `plan`, writes the calls;
 * the same list is applied to a live GainNode, to an offline one, and printed
 * on the page, so the code you read is the code that ran.
 */

export type Env = {
  /** Attack: seconds from 0 to full gain. */
  a: number;
  /** Decay: seconds from full gain to the sustain level. */
  d: number;
  /** Sustain level, 0 to 1. */
  s: number;
  /** Note off: seconds after note on. */
  g: number;
  /** Release: seconds from note off to silence. */
  r: number;
};

/** How decay and release move: straight ramps in gain, or exponential approach. */
export type Shape = "linear" | "target";

/** Seconds drawn. The limits below keep every handle inside it. */
export const SPAN = 3;
export const LIMITS = {
  a: [0.002, 1],
  d: [0.005, 1.5],
  s: [0, 1],
  g: [0.02, 1.8],
  r: [0.01, 1.2],
} as const satisfies Record<keyof Env, readonly [number, number]>;

/** The quietest level drawn: 60 dB under full scale, gain 0.001. */
export const FLOOR_DB = -60;
/**
 * setTargetAtTime never arrives, so its time constant is chosen from the time
 * the phase should take: after T = tau * ln(1000) it has covered 99.9 percent
 * of the way, which for a release is 60 dB down (the RT60 of acoustics).
 */
export const LN1000 = Math.log(1000);

export const toDb = (v: number) => (v > 0 ? 20 * Math.log10(v) : -Infinity);

/** The gain at time t after note on, from the formulas the spec gives for each event. */
export function level(e: Env, shape: Shape, t: number, noteOff = true): number {
  if (t <= 0) return 0;
  const g = noteOff ? e.g : Infinity;
  if (t > g) {
    const v0 = level(e, shape, g, false);
    const x = t - g;
    return shape === "linear" ? Math.max(0, v0 * (1 - x / e.r)) : v0 * Math.exp((-x * LN1000) / e.r);
  }
  if (t <= e.a) return t / e.a;
  const x = t - e.a;
  if (shape === "linear") return x >= e.d ? e.s : 1 + ((e.s - 1) * x) / e.d;
  return e.s + (1 - e.s) * Math.exp((-x * LN1000) / e.d);
}

export type Method =
  | "setValueAtTime"
  | "linearRampToValueAtTime"
  | "setTargetAtTime"
  | "cancelAndHoldAtTime"
  | "cancelScheduledValues";

/** One AudioParam call; `at` is seconds after note on (the time argument). */
export type Call = { method: Method; value?: number; at: number; tau?: number; noteOff?: boolean; comment?: string };

/** Whether this browser has cancelAndHoldAtTime (Firefox does not, at the time of writing). */
export const canHold = () => typeof AudioParam !== "undefined" && "cancelAndHoldAtTime" in AudioParam.prototype;

/**
 * The calls for one note. Note on schedules attack and decay in full; note off
 * cuts them where they are. With cancelAndHoldAtTime the browser holds the
 * value it has reached. Without it, the plan is cut short by hand: a ramp in
 * flight is replaced by a ramp to the value the model says it would have
 * reached, so nothing jumps.
 */
export function plan(e: Env, shape: Shape, hold: boolean): Call[] {
  const calls: Call[] = [{ method: "setValueAtTime", value: 0, at: 0 }];
  const tau = (T: number) => T / LN1000;
  if (hold) {
    calls.push({ method: "linearRampToValueAtTime", value: 1, at: e.a });
    if (shape === "linear") calls.push({ method: "linearRampToValueAtTime", value: e.s, at: e.a + e.d });
    else calls.push({ method: "setTargetAtTime", value: e.s, at: e.a, tau: tau(e.d) });
    calls.push({ method: "cancelAndHoldAtTime", at: e.g, noteOff: true });
    // a ramp starts at the previous event: past the last one there is nothing
    // to hold, so pin the value or the release would start at the decay's end
    if (shape === "linear" && e.g >= e.a + e.d)
      calls.push({ method: "setValueAtTime", value: e.s, at: e.g, comment: "pin it: a ramp starts at the last event" });
  } else {
    const v = level(e, shape, e.g, false);
    if (e.g <= e.a) calls.push({ method: "linearRampToValueAtTime", value: v, at: e.g, noteOff: true });
    else {
      calls.push({ method: "linearRampToValueAtTime", value: 1, at: e.a });
      if (shape === "linear") {
        if (e.g < e.a + e.d) calls.push({ method: "linearRampToValueAtTime", value: v, at: e.g, noteOff: true });
        else {
          calls.push({ method: "linearRampToValueAtTime", value: e.s, at: e.a + e.d });
          calls.push({ method: "setValueAtTime", value: v, at: e.g, noteOff: true });
        }
      } else {
        calls.push({ method: "setTargetAtTime", value: e.s, at: e.a, tau: tau(e.d) });
        calls.push({ method: "setValueAtTime", value: v, at: e.g, noteOff: true });
      }
    }
  }
  if (shape === "linear") calls.push({ method: "linearRampToValueAtTime", value: 0, at: e.g + e.r });
  else calls.push({ method: "setTargetAtTime", value: 0, at: e.g, tau: tau(e.r) });
  return calls;
}

/** Apply a plan to a real AudioParam, with note on at t0 on the context's clock. */
export function apply(p: AudioParam, calls: Call[], t0: number) {
  p.cancelScheduledValues(0);
  for (const c of calls) {
    const t = t0 + c.at;
    if (c.method === "setValueAtTime") p.setValueAtTime(c.value!, t);
    else if (c.method === "linearRampToValueAtTime") p.linearRampToValueAtTime(c.value!, t);
    else if (c.method === "setTargetAtTime") p.setTargetAtTime(c.value!, t, c.tau!);
    else if (c.method === "cancelAndHoldAtTime") p.cancelAndHoldAtTime(t);
    else p.cancelScheduledValues(t);
  }
}

const n3 = (v: number) => String(+v.toFixed(3));
const t3 = (v: number) => (v === 0 ? "t" : `t + ${v.toFixed(3)}`);

/** The plan as source lines, the same numbers the param received. */
export function source(calls: Call[]): { text: string; at: number }[] {
  const lines: { text: string; at: number }[] = [{ text: "const t = ctx.currentTime; // note on", at: -1 }];
  for (const c of calls) {
    if (c.noteOff) lines.push({ text: `// note off, ${c.at.toFixed(3)} s later`, at: c.at });
    if (c.comment) lines.push({ text: `// ${c.comment}`, at: c.at });
    const args =
      c.method === "cancelAndHoldAtTime" || c.method === "cancelScheduledValues"
        ? t3(c.at)
        : c.method === "setTargetAtTime"
          ? `${n3(c.value!)}, ${t3(c.at)}, ${n3(c.tau!)}`
          : `${n3(c.value!)}, ${t3(c.at)}`;
    lines.push({ text: `g.${c.method}(${args});`, at: c.at });
  }
  return lines;
}

export const RENDER_RATE = 8000;

/**
 * Render the plan in an OfflineAudioContext: a constant 1 through a GainNode
 * carrying the automation, so every output sample is the gain itself.
 */
export async function render(calls: Call[]): Promise<Float32Array | null> {
  if (typeof OfflineAudioContext === "undefined" || typeof ConstantSourceNode === "undefined") return null;
  try {
    const ctx = new OfflineAudioContext(1, Math.ceil(SPAN * RENDER_RATE), RENDER_RATE);
    const one = new ConstantSourceNode(ctx, { offset: 1 });
    const amp = new GainNode(ctx, { gain: 0 });
    one.connect(amp).connect(ctx.destination);
    apply(amp.gain, calls, 0);
    one.start(0);
    const buf = await ctx.startRendering();
    return buf.getChannelData(0);
  } catch {
    return null;
  }
}

/** Read a rendered buffer at time t (seconds), interpolating between samples. */
export function sample(data: Float32Array, t: number) {
  const x = t * RENDER_RATE;
  const i = Math.floor(x);
  if (i < 0) return 0;
  if (i >= data.length - 1) return data[data.length - 1] ?? 0;
  const f = x - i;
  return data[i]! * (1 - f) + data[i + 1]! * f;
}
