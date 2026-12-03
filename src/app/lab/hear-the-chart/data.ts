import { rng } from "@/lab/kit";

/** Sample series, generated from fixed seeds so every visit hears the same chart. */
export type Series = {
  id: SeriesId;
  /** Shown above the chart and in the select. */
  title: string;
  unit: string;
  /** What one step along x is called: "Week", "Day". */
  step: string;
  decimals: number;
  values: number[];
};
export type SeriesId = "temperature" | "latency" | "walk";

function gauss(r: () => number) {
  // Box and Muller: two uniforms to one standard normal
  const u = Math.max(1e-9, r());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}

function make(id: SeriesId): Series {
  if (id === "temperature") {
    const r = rng(46);
    const values = Array.from({ length: 52 }, (_, i) => +(15 + 9.5 * Math.sin((2 * Math.PI * (i - 13)) / 52) + gauss(r) * 1.1).toFixed(1));
    return { id, title: "Weekly mean temperature", unit: "°C", step: "Week", decimals: 1, values };
  }
  if (id === "latency") {
    const r = rng(4646);
    const values = Array.from({ length: 60 }, (_, i) => {
      const base = i < 38 ? 182 : 248;
      const spike = i === 21 ? 120 : 0;
      return Math.round(base + spike + gauss(r) * 9);
    });
    return { id, title: "Daily p95 latency", unit: "ms", step: "Day", decimals: 0, values };
  }
  const r = rng(460);
  let v = 100;
  const values = Array.from({ length: 80 }, () => {
    v += gauss(r) * 2.4;
    return +v.toFixed(1);
  });
  return { id, title: "Random walk", unit: "", step: "Step", decimals: 1, values };
}

export const SERIES: Record<SeriesId, Series> = {
  temperature: make("temperature"),
  latency: make("latency"),
  walk: make("walk"),
};

/** How a value becomes a frequency. */
export type Mapping = "pitch" | "hz" | "semitone";
export const LOW_HZ = 220; // A3
export const OCTAVES = 2; // to A5, 880 Hz
export const HIGH_HZ = LOW_HZ * 2 ** OCTAVES;

/** Value to frequency: u is the value's place between the series minimum (0) and maximum (1). */
export function freqOf(u: number, m: Mapping) {
  if (m === "hz") return LOW_HZ + (HIGH_HZ - LOW_HZ) * u;
  const semis = 12 * OCTAVES * u;
  return LOW_HZ * 2 ** ((m === "semitone" ? Math.round(semis) : semis) / 12);
}
/** Frequency back to its place on the value axis (for drawing the pitch axis). */
export function uOf(f: number, m: Mapping) {
  if (m === "hz") return (f - LOW_HZ) / (HIGH_HZ - LOW_HZ);
  return Math.log2(f / LOW_HZ) / OCTAVES;
}

const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
/** The nearest equal-tempered note and how far off it is, in cents. */
export function noteOf(f: number) {
  const midi = 69 + 12 * Math.log2(f / 440);
  const n = Math.round(midi);
  return { name: `${NAMES[((n % 12) + 12) % 12]}${Math.floor(n / 12) - 1}`, cents: Math.round((midi - n) * 100), midi };
}

/** Ticks at 1, 2 or 5 times a power of ten, about `count` of them across [lo, hi]. */
export function niceTicks(lo: number, hi: number, count = 5) {
  const raw = (hi - lo) / count;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((k) => k * p).find((s) => s >= raw) ?? 10 * p;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(10));
  return { ticks: out, step };
}

export function stats(values: number[]) {
  let lo = Infinity;
  let hi = -Infinity;
  let iLo = 0;
  let iHi = 0;
  let sum = 0;
  values.forEach((v, i) => {
    sum += v;
    if (v < lo) [lo, iLo] = [v, i];
    if (v > hi) [hi, iHi] = [v, i];
  });
  return { lo, hi, iLo, iHi, mean: sum / values.length };
}
