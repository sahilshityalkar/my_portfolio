import { rng } from "@/lab/kit";

/**
 * Karplus and Strong: fill a delay line N samples long with a burst of
 * noise, then keep reading it out, replacing each sample with the average of
 * it and its neighbour, times a loss factor rho. The loop repeats every
 * N + 1/2 samples (the average adds half a sample of delay), so it rings at
 * rate / (N + 1/2); the average is a gentle low-pass, so high harmonics die
 * first, which is what makes it sound like a string.
 */

export type Pluck = {
  rate: number;
  /** The pitch asked for, and the one an integer delay line can play. */
  target: number;
  freq: number;
  n: number;
  rho: number;
  bright: number;
  /** Every output sample, from the first pass of the noise burst onward. */
  y: Float32Array<ArrayBuffer>;
  /** The burst's peak, so drawings share one scale. */
  peak: number;
  /** RMS of each pass through the line, in dB relative to the first. */
  passDb: Float32Array;
};

export const MAX_SECONDS = 4;

/** Loop gain at frequency f: rho times the two-point average's response, |cos(pi f / rate)|. */
export const loopGain = (rho: number, f: number, rate: number) => rho * Math.abs(Math.cos((Math.PI * f) / rate));

/** Seconds for a partial at f to fall 60 dB, when it goes round the loop f0 times a second. */
export function t60(rho: number, f: number, f0: number, rate: number) {
  const g = loopGain(rho, f, rate);
  if (g >= 1) return Infinity;
  return -3 / Math.log10(g) / f0;
}

/** The loss factor that makes the fundamental fall 60 dB in `decay` seconds (capped at 1, no gain). */
export function rhoFor(decay: number, f0: number, rate: number) {
  return Math.min(1, 10 ** (-3 / (decay * f0)) / Math.cos((Math.PI * f0) / rate));
}

export function pluck(opts: { rate: number; target: number; decay: number; bright: number; seed: number }): Pluck {
  const { rate, target, decay, bright, seed } = opts;
  const n = Math.max(2, Math.round(rate / target - 0.5));
  const freq = rate / (n + 0.5);
  const rho = rhoFor(decay, freq, rate);
  const seconds = Math.min(MAX_SECONDS, Math.max(0.6, t60(rho, freq, freq, rate) + 0.1));
  const len = Math.ceil(seconds * rate);
  const y = new Float32Array(len);

  // the pluck: white noise through a one-pole low-pass (brightness is its coefficient), DC removed
  const r = rng(seed);
  let s = 0;
  let mean = 0;
  for (let i = 0; i < n; i++) {
    s += bright * (r() * 2 - 1 - s);
    y[i] = s;
    mean += s;
  }
  mean /= n;
  let peak = 0;
  for (let i = 0; i < n; i++) {
    y[i] = y[i]! - mean;
    peak = Math.max(peak, Math.abs(y[i]!));
  }
  const norm = 0.9 / (peak || 1);
  for (let i = 0; i < n; i++) y[i] = y[i]! * norm;

  // the loop
  for (let i = n; i < len; i++) y[i] = rho * 0.5 * (y[i - n]! + (i - n - 1 >= 0 ? y[i - n - 1]! : 0));

  // fade the last 30 ms so a note cut at MAX_SECONDS does not click
  const fade = Math.min(len, Math.round(0.03 * rate));
  for (let i = 0; i < fade; i++) y[len - 1 - i] = y[len - 1 - i]! * (i / fade);

  // passes measured up to the fade, which is not part of the loop's decay
  const passes = Math.max(1, Math.floor((len - fade) / n));
  const passDb = new Float32Array(passes);
  let first = 0;
  for (let p = 0; p < passes; p++) {
    let sum = 0;
    for (let i = p * n; i < (p + 1) * n; i++) sum += y[i]! * y[i]!;
    const rms = Math.sqrt(sum / n);
    if (p === 0) first = rms;
    passDb[p] = 20 * Math.log10(rms / first + 1e-9);
  }
  return { rate, target, freq, n, rho, bright, y, peak: 0.9, passDb };
}

/** Equal-tempered pitch of a MIDI note number. */
export const midiHz = (m: number) => 440 * 2 ** ((m - 69) / 12);
const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
export const midiName = (m: number) => `${NAMES[m % 12]}${Math.floor(m / 12) - 1}`;
export const isBlack = (m: number) => [1, 3, 6, 8, 10].includes(m % 12);
