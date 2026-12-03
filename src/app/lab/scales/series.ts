import { rng } from "@/lab/kit";

/** Sixty days of sample data in four shapes, with a little seeded noise. */
export const DAYS = 60;

export type Shape = "two-rates" | "constant" | "slowing" | "adds";

export const shapeOptions = [
  { value: "two-rates", label: "Two rates: 16% a day, then 5%" },
  { value: "constant", label: "One rate: 12% a day" },
  { value: "slowing", label: "Slowing: logistic, to 6000" },
  { value: "adds", label: "Adds 60 a day" },
] as const satisfies readonly { value: Shape; label: string }[];

function clean(shape: Shape, d: number) {
  switch (shape) {
    case "two-rates":
      return d <= 30 ? 12 * 1.16 ** d : 12 * 1.16 ** 30 * 1.05 ** (d - 30);
    case "constant":
      return 12 * 1.12 ** d;
    case "slowing": {
      const K = 6000;
      return K / (1 + ((K - 12) / 12) * Math.exp(-0.22 * d));
    }
    case "adds":
      return 40 + 60 * d;
  }
}

/** The series: the clean shape times noise of up to 3% either way. */
export function series(shape: Shape): number[] {
  const r = rng(50);
  return Array.from({ length: DAYS }, (_, d) => clean(shape, d) * (1 + (r() - 0.5) * 0.06));
}

/** Average daily growth over the seven days that end at `d` (the first seven days for d below 7). */
export function weeklyRate(v: number[], d: number) {
  const a = Math.max(0, d - 7);
  const b = a + 7;
  return (v[b]! / v[a]!) ** (1 / (b - a)) - 1;
}

export type Kind = "linear" | "log" | "sqrt";

export type Scale = {
  kind: Kind;
  /** The value domain. */
  lo: number;
  hi: number;
  /** Map a value to 0 (bottom) to 1 (top). */
  t: (v: number) => number;
  /** Labelled ticks, and unlabelled minor ticks. */
  ticks: number[];
  minor: number[];
};

const nice = (x: number) => {
  const p = 10 ** Math.floor(Math.log10(x));
  const m = x / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
};

/** The three scales for one series. Linear and square root share the domain 0 to a round top. */
export function scales(v: number[]): Record<Kind, Scale> {
  const max = Math.max(...v);
  const min = Math.min(...v);
  const step = nice(max / 5);
  const top = Math.ceil(max / step) * step;
  const linTicks: number[] = [];
  for (let x = 0; x <= top + 1e-9; x += step) linTicks.push(x);

  const llo = 10 ** Math.floor(Math.log10(min));
  const lhi = 10 ** Math.ceil(Math.log10(max));
  const logTicks: number[] = [];
  const logMinor: number[] = [];
  for (let p = llo; p <= lhi * 1.0001; p *= 10) {
    logTicks.push(p);
    if (p < lhi) for (let k = 2; k <= 9; k++) logMinor.push(k * p);
  }

  // square root: round values (1, 2, 5 times a power of ten, and the linear steps), thinned later by pixel gap
  const sq = new Set<number>([0, ...linTicks]);
  for (let p = 1; p <= top; p *= 10) for (const k of [1, 2, 5]) if (k * p <= top) sq.add(k * p);

  return {
    linear: { kind: "linear", lo: 0, hi: top, t: (x) => x / top, ticks: linTicks, minor: [] },
    log: {
      kind: "log",
      lo: llo,
      hi: lhi,
      t: (x) => (Math.log10(x) - Math.log10(llo)) / (Math.log10(lhi) - Math.log10(llo)),
      ticks: logTicks,
      minor: logMinor,
    },
    sqrt: { kind: "sqrt", lo: 0, hi: top, t: (x) => Math.sqrt(Math.max(0, x) / top), ticks: [...sq].sort((a, b) => a - b), minor: [] },
  };
}

/** The decades the series runs through, as [from, to] pairs (the log axis's whole span). */
export function decades(s: Scale) {
  const out: [number, number][] = [];
  for (let p = s.lo; p < s.hi * 0.9999; p *= 10) out.push([p, p * 10]);
  return out;
}

/** The share of an axis's height that the values from a to b take, clipped to its domain. */
export function share(s: Scale, a: number, b: number) {
  const lo = Math.max(a, s.lo);
  const hi = Math.min(b, s.hi);
  if (hi <= lo) return 0;
  return s.t(hi) - s.t(lo === 0 && s.kind === "log" ? s.lo : lo);
}

export const fmt = (x: number) => {
  if (x >= 1000) return `${+(x / 1000).toFixed(x % 1000 ? 1 : 0)}k`;
  return String(+x.toFixed(x < 10 && x % 1 ? 1 : 0));
};

export const whole = (x: number) => Math.round(x).toLocaleString("en-US");
