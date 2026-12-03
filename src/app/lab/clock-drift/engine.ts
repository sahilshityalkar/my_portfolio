import { rng } from "@/lab/kit";

/**
 * Two metronomes on one beat grid, both driven by JavaScript timers.
 *
 * A: setInterval fires once a beat and starts a click "now", at whatever the
 * audio clock reads when the callback runs. Its error is that reading minus
 * the beat's place on the grid: every millisecond the timer is late, and the
 * step the audio clock last moved by, reaches the sound.
 *
 * B: a 25 ms setInterval looks 100 ms ahead on the audio clock and schedules
 * each click with start(time) at its exact place on the grid. Its timer is
 * just as late, but the lateness only matters if a gap outlasts the
 * lookahead; then the click starts as soon as it can, and that is its error.
 */

export const LOOKAHEAD = 0.1;
export const TICK_MS = 25;

export type Load = "none" | "light" | "heavy";
/** Main-thread work injected at random moments: [shortest, longest] task in ms. */
export const LOADS: Record<Load, [number, number] | null> = { none: null, light: [2, 12], heavy: [10, 60] };

export type Run = {
  period: number;
  /** Seconds each click started after its beat, in beat order. */
  a: number[];
  b: number[];
  /** Worst lateness of B's scheduler timer, in seconds. */
  schedWorst: number;
  /** Beats A's timer never woke for. */
  dropped: number;
};

export const audioSupported = () => typeof window !== "undefined" && ("AudioContext" in window || "webkitAudioContext" in window);

export function makeAudioContext(): AudioContext | null {
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return AC ? new AC() : null;
}

/** A run ends by itself after this many beats, on screen or not. */
export const MAX_BEATS = 1200;

export class Metronomes {
  readonly ctx: AudioContext;
  private out: GainNode;
  private panA: StereoPannerNode;
  private panB: StereoPannerNode;
  run: Run = { period: 0.25, a: [], b: [], schedWorst: 0, dropped: 0 };
  hear = { a: true, b: true };
  load: Load = "none";
  private beatTimer = 0;
  private schedTimer = 0;
  private loadTimer = 0;
  private running = false;
  get isRunning() {
    return this.running;
  }

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.out = new GainNode(ctx, { gain: 0.35 });
    this.out.connect(ctx.destination);
    this.panA = new StereoPannerNode(ctx, { pan: -0.7 });
    this.panB = new StereoPannerNode(ctx, { pan: 0.7 });
    this.panA.connect(this.out);
    this.panB.connect(this.out);
  }

  private click(at: number, which: "a" | "b") {
    if (!this.hear[which]) return;
    const osc = new OscillatorNode(this.ctx, { frequency: which === "a" ? 880 : 1320 });
    const env = new GainNode(this.ctx, { gain: 0 });
    env.gain.setValueAtTime(1, at);
    env.gain.exponentialRampToValueAtTime(0.001, at + 0.03);
    osc.connect(env).connect(which === "a" ? this.panA : this.panB);
    osc.start(at);
    osc.stop(at + 0.04);
  }

  start(period: number) {
    this.stop();
    this.running = true;
    this.run = { period, a: [], b: [], schedWorst: 0, dropped: 0 };
    const run = this.run;
    const t0 = this.ctx.currentTime;

    // A: one timer per beat, sound now. Each wake counts as the nearest beat
    // after the last one it played; a beat it never woke for is dropped.
    let ka = 0;
    this.beatTimer = window.setInterval(() => {
      const now = this.ctx.currentTime;
      const k = Math.max(ka + 1, Math.round((now - t0) / period));
      run.dropped += k - ka - 1;
      ka = k;
      run.a.push(now - (t0 + k * period));
      this.click(now, "a");
      if (run.a.length >= MAX_BEATS) this.stop();
    }, period * 1000);

    // B: a lookahead scheduler on the audio clock
    let kb = 1;
    let last = performance.now();
    const schedule = () => {
      // how much longer than TICK_MS since the previous wake
      const p = performance.now();
      run.schedWorst = Math.max(run.schedWorst, (p - last - TICK_MS) / 1000);
      last = p;
      const now = this.ctx.currentTime;
      while (t0 + kb * period < now + LOOKAHEAD) {
        const due = t0 + kb * period;
        const at = Math.max(due, now);
        if (run.b.length < MAX_BEATS) run.b.push(at - due);
        this.click(at, "b");
        kb += 1;
      }
    };
    this.schedTimer = window.setInterval(schedule, TICK_MS);
    last -= TICK_MS;
    schedule();
    this.scheduleLoad();
  }

  /** Busy-wait for a random few milliseconds at random moments, as a busy page would. */
  private scheduleLoad() {
    const range = LOADS[this.load];
    window.clearTimeout(this.loadTimer);
    if (!range || !this.running) return;
    const r = rng(Math.floor(performance.now()));
    const next = () => {
      const lo = LOADS[this.load];
      if (!lo || !this.running) return;
      this.loadTimer = window.setTimeout(() => {
        const until = performance.now() + lo[0] + r() * (lo[1] - lo[0]);
        while (performance.now() < until) {
          // the work: nothing, on the main thread
        }
        next();
      }, 40 + r() * 200);
    };
    next();
  }

  setHear(a: boolean, b: boolean) {
    this.hear = { a, b };
  }

  setLoad(load: Load) {
    this.load = load;
    this.scheduleLoad();
  }

  stop() {
    this.running = false;
    window.clearInterval(this.beatTimer);
    window.clearInterval(this.schedTimer);
    window.clearTimeout(this.loadTimer);
    // let the clicks already scheduled play out, then let the audio thread sleep
    const ctx = this.ctx;
    window.setTimeout(() => {
      if (!this.running && ctx.state === "running") void ctx.suspend();
    }, (LOOKAHEAD + 0.1) * 1000);
  }

  dispose() {
    this.stop();
    void this.ctx.close();
  }
}

/** Seconds left out of the drift at the start of a run, and the run it needs after that. */
export const WARM_UP = 5;
export const MIN_DRIFT_RUN = 30;

export type Stats = { n: number; mean: number; sd: number; p95: number; worst: number; drift: number };

/** Summary of one metronome's errors: mean, spread, the 95th percentile, the worst, and the drift in seconds per minute. */
export function stats(errs: number[], period: number): Stats | null {
  const n = errs.length;
  if (!n) return null;
  const mean = errs.reduce((s, v) => s + v, 0) / n;
  const sd = Math.sqrt(errs.reduce((s, v) => s + (v - mean) ** 2, 0) / n);
  const sorted = [...errs].sort((x, y) => x - y);
  const p95 = sorted[Math.min(n - 1, Math.floor(0.95 * n))]!;
  const worst = sorted[n - 1]!;
  // the slope, robustly: skip a warm-up, then compare the median error of the
  // first third with that of the last. Medians ignore bursts of late beats and
  // average over the block-sized sawtooth; NaN until there is enough run.
  let drift = NaN;
  const rest = errs.slice(Math.ceil(WARM_UP / period));
  if (rest.length * period >= MIN_DRIFT_RUN) {
    const third = Math.floor(rest.length / 3);
    const med = (a: number[]) => {
      const s = [...a].sort((x, y) => x - y);
      return s[Math.floor(s.length / 2)]!;
    };
    const early = med(rest.slice(0, third));
    const late = med(rest.slice(rest.length - third));
    drift = ((late - early) / ((rest.length - third) * period)) * 60;
  }
  return { n, mean, sd, p95, worst, drift };
}
