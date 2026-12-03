import { rng } from "@/lab/kit";

/**
 * The four sequences, each as its first NMAX terms reduced to what the page
 * needs: the leading digit and the mantissa (the number scaled into 1 to 10).
 * The three exact sequences are computed with BigInt, so the digits are the
 * digits of the real numbers, not of rounded floats.
 */

export const NMAX = 1000;
export const RANDOM_MAX = 999999;

export type SeqId = "pow2" | "fib" | "fact" | "random";
export type Seq = { id: SeqId; name: string; terms: string; digits: Uint8Array; mantissas: Float64Array };

/** Leading digit and mantissa from a positive integer's decimal string. */
function lead(s: string): [number, number] {
  const m = Number(`${s[0]}.${s.slice(1, 16) || "0"}`);
  return [s.charCodeAt(0) - 48, m];
}

function build(id: SeqId, name: string, terms: string, next: () => string): Seq {
  const digits = new Uint8Array(NMAX);
  const mantissas = new Float64Array(NMAX);
  for (let i = 0; i < NMAX; i++) {
    const [d, m] = lead(next());
    digits[i] = d;
    mantissas[i] = m;
  }
  return { id, name, terms, digits, mantissas };
}

let cache: Seq[] | null = null;

export function sequences(): Seq[] {
  if (cache) return cache;
  let p = 1n;
  let a = 0n;
  let b = 1n;
  let f = 1n;
  let k = 0n;
  const r = rng(58);
  cache = [
    build("pow2", "Powers of two", "2¹, 2², 2³ and on", () => (p *= 2n).toString()),
    build("fib", "Fibonacci numbers", "1, 1, 2, 3, 5 and on", () => {
      [a, b] = [b, a + b];
      return a.toString();
    }),
    build("fact", "Factorials", "1!, 2!, 3! and on", () => (f *= ++k).toString()),
    build("random", "Uniform random", `whole numbers from 1 to ${RANDOM_MAX.toLocaleString("en-US")}`, () => String(1 + Math.floor(r() * RANDOM_MAX))),
  ];
  return cache;
}

/** Benford's share for a leading digit: the width of its stretch of a log ruler from 1 to 10. */
export const benford = (d: number) => Math.log10(1 + 1 / d);

export type Fit = {
  share: number[]; // index 1 to 9
  /** Mean absolute deviation from Benford over the nine digits, as a fraction. */
  mad: number;
  worst: { d: number; diff: number };
  verdict: string;
};

/** Nigrini's first-digit thresholds for the mean absolute deviation. */
export function verdict(mad: number) {
  return mad < 0.006 ? "Close conformity" : mad < 0.012 ? "Acceptable" : mad < 0.015 ? "Marginal" : "Nonconformity";
}

export function fit(seq: Seq, n: number): Fit {
  const count = new Array<number>(10).fill(0);
  for (let i = 0; i < n; i++) count[seq.digits[i]!]!++;
  const share = count.map((c) => c / n);
  let mad = 0;
  let worst = { d: 1, diff: 0 };
  for (let d = 1; d <= 9; d++) {
    const diff = share[d]! - benford(d);
    mad += Math.abs(diff) / 9;
    if (Math.abs(diff) > Math.abs(worst.diff)) worst = { d, diff };
  }
  return { share, mad, worst, verdict: verdict(mad) };
}

const MINUS = "−";
export const pc = (v: number, d = 1) => `${(v * 100).toFixed(d)}%`;
export const pp = (v: number) => `${v < 0 ? MINUS : "+"}${Math.abs(v * 100).toFixed(1)} pp`;
