import { rng } from "@/lab/kit";

/**
 * Sample data: daily visits to eight pages of an imaginary product site over
 * 60 days, generated from a seed so every visit sees the same lines. Each
 * series has one character worth spotting: growth, a weekly rhythm, a spike,
 * a step, a slow decline, or almost nothing at all.
 */

export const DAYS = 60;

export type Series = { name: string; values: number[] };

function make(seed: number, f: (d: number, r: () => number) => number): number[] {
  const r = rng(seed);
  return Array.from({ length: DAYS }, (_, d) => Math.max(1, Math.round(f(d, r))));
}

// day 0 is a Monday; weekends are quieter on a work tool
const weekday = (d: number) => (d % 7 >= 5 ? 0 : 1);
const noise = (r: () => number, amount: number) => 1 + (r() * 2 - 1) * amount;

export const SERIES: Series[] = [
  { name: "Home", values: make(11, (d, r) => (1900 + 9 * d) * (0.82 + 0.25 * weekday(d)) * noise(r, 0.05)) },
  { name: "Pricing", values: make(12, (d, r) => 420 * (1 + 0.45 * (d / DAYS)) * noise(r, 0.08)) },
  { name: "Docs", values: make(13, (d, r) => 880 * (0.45 + 0.7 * weekday(d)) * noise(r, 0.06)) },
  { name: "Blog post", values: make(14, (d, r) => (d < 18 ? 40 * noise(r, 0.3) : 60 + 2900 * Math.exp(-(d - 18) / 3.2)) * noise(r, 0.06)) },
  { name: "Changelog", values: make(15, (d, r) => (d < 35 ? 120 : 255) * noise(r, 0.1)) },
  { name: "Careers", values: make(16, (d, r) => 310 * Math.exp(-d / 110) * noise(r, 0.07)) },
  { name: "Status", values: make(17, (d, r) => (d === 44 ? 1400 : d === 45 ? 420 : 150) * noise(r, 0.04)) },
  { name: "Login", values: make(18, (_, r) => 1000 * noise(r, 0.025)) },
];

export type Stats = {
  first: number;
  last: number;
  min: number;
  max: number;
  minDay: number;
  maxDay: number;
  mean: number;
  /** Mean of the last week over the mean of the first week, minus one. */
  trend: number;
  /** Autocorrelation at a lag of seven days. */
  weekly: number;
};

export function stats(v: number[]): Stats {
  let min = Infinity;
  let max = -Infinity;
  let minDay = 0;
  let maxDay = 0;
  v.forEach((x, i) => {
    if (x < min) [min, minDay] = [x, i];
    if (x > max) [max, maxDay] = [x, i];
  });
  const mean = v.reduce((a, b) => a + b, 0) / v.length;
  const avg = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
  const trend = avg(v.slice(-7)) / avg(v.slice(0, 7)) - 1;
  // the weekly rhythm: take out the slow movement with a centred 7-day average, then
  // correlate what is left with itself a week later
  const rest = v.map((_, i) => {
    const a = v.slice(Math.max(0, i - 3), Math.min(v.length, i + 4));
    return v[i]! - avg(a);
  });
  let num = 0;
  let den = 0;
  for (let i = 0; i < rest.length; i++) {
    den += rest[i]! ** 2;
    if (i >= 7) num += rest[i]! * rest[i - 7]!;
  }
  return { first: v[0]!, last: v[v.length - 1]!, min, max, minDay, maxDay, mean, trend, weekly: den ? num / den : 0 };
}

export const fmt = (v: number) => Math.round(v).toLocaleString("en-US");
export const pct = (v: number) => `${v < 0 ? "−" : v > 0 ? "+" : ""}${Math.abs(Math.round(v * 100))}%`;

/** The sentence a screen reader is given in place of the line: built from the same numbers as the marks. */
export function describe(name: string, s: Stats) {
  const t = s.trend;
  const direction = Math.abs(t) < 0.05 ? "roughly level" : `${t > 0 ? "up" : "down"} ${Math.abs(Math.round(t * 100))}%`;
  const rhythm = s.weekly > 0.4 ? " It rises and falls on a weekly rhythm." : "";
  const peaked = s.max > 3 * s.mean ? ` The high is ${(s.max / s.mean).toFixed(1)} times the average, a spike.` : "";
  return (
    `${name}, ${DAYS} days of sample visits. Started at ${fmt(s.first)} and ended at ${fmt(s.last)}; the last week against the first is ${direction}. ` +
    `Low ${fmt(s.min)} on day ${s.minDay + 1}, high ${fmt(s.max)} on day ${s.maxDay + 1}.${peaked}${rhythm}`
  );
}
