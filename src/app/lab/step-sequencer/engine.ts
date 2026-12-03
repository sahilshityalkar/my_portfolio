/**
 * The sequencer's two clocks. A JavaScript timer wakes every INTERVAL and
 * hands every step that falls inside the lookahead window to the Web Audio
 * clock, with its exact start time. The timer may be late; the notes are not,
 * as long as no timer gap is longer than the window.
 */

export const LANES = ["Kick", "Snare", "Hat"] as const;
export const STEPS = 16;
/** How often the timer asks to wake, in seconds. */
export const INTERVAL = 0.025;

export type Pattern = boolean[][];

/** One step handed to the audio clock. Times are on the AudioContext clock, in seconds. */
export type Note = {
  step: number;
  /** Where the step sits on the straight grid. */
  straight: number;
  /** When it was asked to sound: straight, plus the swing delay on odd steps. */
  at: number;
  /** The audio clock when the timer scheduled it. */
  scheduledAt: number;
  /** The lanes that were on when it was scheduled. */
  lanes: number[];
  /** Seconds it sounded after its time (0 when on time). */
  late: number;
};

export type Stats = { worstGap: number; leastHeadroom: number; late: number; notes: number };

/** Seconds per sixteenth note at a tempo in beats per minute. */
export const stepSeconds = (bpm: number) => 60 / bpm / 4;
/** How far an odd sixteenth is pushed back: swing 0.5 is straight, 0.667 is a triplet feel. */
export const swingDelay = (bpm: number, swing: number) => (2 * swing - 1) * stepSeconds(bpm);

export function makeAudioContext(): AudioContext | null {
  const Ctor =
    typeof window === "undefined"
      ? undefined
      : (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
  return Ctor ? new Ctor() : null;
}

export const audioSupported = () => typeof window !== "undefined" && ("AudioContext" in window || "webkitAudioContext" in window);

export class Sequencer {
  readonly ctx: AudioContext;
  private out: AudioNode;
  private bus: GainNode;
  private noise: AudioBuffer;
  tempo = 92;
  swing = 0.58;
  lookahead = 0.1;
  pattern: Pattern = [];
  /** Recent and upcoming steps, oldest first. */
  queue: Note[] = [];
  /** The audio clock at each timer wake, recent ones only. */
  wakes: number[] = [];
  /** Main-thread stalls on the audio clock, for the drawing. */
  stalls: { from: number; to: number }[] = [];
  stats: Stats = { worstGap: 0, leastHeadroom: Infinity, late: 0, notes: 0 };
  /** A stall asked for and not yet run, in milliseconds. */
  private stallMs = 0;
  private step = 0;
  private next = 0;
  private timer = 0;
  private lastWake = 0;
  /** False on the wake that starts a run: its first notes were placed 60 ms out by start(), not by the lookahead. */
  private warm = false;
  running = false;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.connect(ctx.destination);
    this.out = comp;
    this.bus = ctx.createGain();
    // one second of white noise, shared by the snare and the hat
    const n = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, n, n);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  }

  /** Settings: tempo in BPM, swing as a share (0.5 to 0.75), lookahead in seconds. Read on the next wake. */
  set(o: { tempo: number; swing: number; lookahead: number; pattern: Pattern }) {
    this.tempo = o.tempo;
    this.swing = o.swing;
    this.lookahead = o.lookahead;
    this.pattern = o.pattern;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.step = 0;
    this.next = this.ctx.currentTime + 0.06;
    this.queue = [];
    this.wakes = [];
    this.stalls = [];
    this.stallMs = 0;
    this.stats = { worstGap: 0, leastHeadroom: Infinity, late: 0, notes: 0 };
    this.lastWake = 0;
    this.warm = false;
    // a fresh bus for every run, so notes left over from the last one stay silent
    this.bus = this.ctx.createGain();
    this.bus.gain.value = 0.8;
    this.bus.connect(this.out);
    this.wake();
  }

  stop() {
    this.running = false;
    clearTimeout(this.timer);
    // silence what was already handed over, without a click
    const t = this.ctx.currentTime;
    const bus = this.bus;
    bus.gain.cancelScheduledValues(t);
    bus.gain.setValueAtTime(bus.gain.value, t);
    bus.gain.linearRampToValueAtTime(0, t + 0.02);
    setTimeout(() => bus.disconnect(), 60);
  }

  /** The timer's job: schedule every step that starts before now + lookahead, then sleep. */
  private wake = () => {
    if (!this.running) return;
    const wall = performance.now();
    if (this.lastWake) this.stats.worstGap = Math.max(this.stats.worstGap, (wall - this.lastWake) / 1000);
    this.lastWake = wall;
    const now = this.ctx.currentTime;
    this.wakes.push(now);
    if (this.wakes.length > 400) this.wakes.splice(0, 100);

    // after a long stall (a hidden tab, a debugger) start again from now rather than play a burst
    if (this.next < now - 0.5) this.next = now + 0.02;

    while (this.next < now + this.lookahead) {
      const sixteenth = stepSeconds(this.tempo);
      const straight = this.next;
      const at = straight + (this.step % 2 ? swingDelay(this.tempo, this.swing) : 0);
      const lanes: number[] = [];
      this.pattern.forEach((row, lane) => row[this.step] && lanes.push(lane));
      const late = Math.max(0, now - at);
      const note: Note = { step: this.step, straight, at, scheduledAt: now, lanes, late };
      if (lanes.length && this.warm) {
        this.stats.leastHeadroom = Math.min(this.stats.leastHeadroom, at - now);
        this.stats.notes++;
        if (late > 0) this.stats.late++;
      }
      for (const lane of lanes) this.voice(lane, Math.max(at, now));
      this.queue.push(note);
      this.next += sixteenth;
      this.step = (this.step + 1) % STEPS;
    }
    this.warm = true;
    // keep two bars of history for the drawing
    const keep = now - 2 * STEPS * stepSeconds(this.tempo);
    while (this.queue.length && this.queue[0]!.at < keep) this.queue.shift();
    while (this.stalls.length && this.stalls[0]!.to < keep) this.stalls.shift();

    if (this.stallMs && this.lastChanceBeforeNote(now)) {
      // a long task on the main thread, timed for the worst moment: the last
      // wake before the next note enters the window. No timer can fire until it ends.
      const end = performance.now() + this.stallMs;
      let spins = 0;
      while (performance.now() < end) spins++;
      this.stalls.push({ from: now, to: this.ctx.currentTime });
      void spins;
      this.stallMs = 0;
    }

    this.timer = window.setTimeout(this.wake, INTERVAL * 1000);
  };

  /** Block the main thread for `ms` milliseconds, just before the next note is due to be scheduled. */
  stall(ms: number) {
    this.stallMs = ms;
  }

  /** True when the next sounding step will enter the window before the timer's next wake. */
  private lastChanceBeforeNote(now: number) {
    const sixteenth = stepSeconds(this.tempo);
    for (let k = 0; k < STEPS; k++) {
      const step = (this.step + k) % STEPS;
      if (!this.pattern.some((row) => row[step])) continue;
      const straight = this.next + k * sixteenth;
      return straight - now <= this.lookahead + INTERVAL;
    }
    return true; // nothing sounds: stall now
  }

  private voice(lane: number, t: number) {
    const { ctx } = this;
    if (lane === 0) {
      // kick: a sine that falls from 150 to 45 Hz, under a fast decay
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.setValueAtTime(150, t);
      o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      g.gain.setValueAtTime(0.95, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      o.connect(g).connect(this.bus);
      o.start(t);
      o.stop(t + 0.45);
    } else if (lane === 1) {
      // snare: high-passed noise for the wires, a short triangle for the shell
      const n = this.noiseAt(t, 0.22);
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 1400;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.5, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      n.connect(hp).connect(g).connect(this.bus);
      const o = ctx.createOscillator();
      o.type = "triangle";
      o.frequency.setValueAtTime(190, t);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.4, t);
      og.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      o.connect(og).connect(this.bus);
      o.start(t);
      o.stop(t + 0.12);
    } else {
      // hat: only the top of the noise, gone in 50 ms
      const n = this.noiseAt(t, 0.06);
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 7500;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.28, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      n.connect(hp).connect(g).connect(this.bus);
    }
  }

  private noiseAt(t: number, dur: number) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.start(t, Math.random() * 0.7, dur);
    return src;
  }

  dispose() {
    this.stop();
    void this.ctx.close();
  }
}
