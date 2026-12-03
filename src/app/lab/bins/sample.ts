import { rng } from "@/lab/kit";

/**
 * The sample data for the histogram: four seeded shapes of 240 values each,
 * and the statistics the bin rules are made of. Everything here is pure, so
 * the first render on the server and in the browser agree.
 */

export const N = 240;

export type Shape = "two-peaks" | "long-tail" | "bell" | "whole";

export const shapeOptions = [
  { value: "two-peaks", label: "Two peaks" },
  { value: "long-tail", label: "Long tail" },
  { value: "bell", label: "Bell" },
  { value: "whole", label: "Whole numbers" },
] as const satisfies readonly { value: Shape; label: string }[];

/** A standard normal draw from two uniform ones (Box and Muller). */
function gauss(r: () => number) {
  const u = 1 - r();
  const v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** 240 values of the chosen shape, sorted ascending. */
export function sample(shape: Shape, seed: number): Float64Array {
  const r = rng(seed * 7919 + shape.length * 104729);
  const out = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    let v: number;
    if (shape === "two-peaks") v = r() < 0.55 ? 2.1 + 0.42 * gauss(r) : 4.5 + 0.55 * gauss(r);
    else if (shape === "long-tail") v = Math.exp(0.25 + 0.55 * gauss(r));
    else if (shape === "bell") v = 4.5 + 1.1 * gauss(r);
    else v = Math.min(9, Math.max(0, Math.round(4 + 1.6 * gauss(r))));
    // keep every shape on the same 0 to 10 sheet
    out[i] = shape === "whole" ? v : Math.min(9.95, Math.max(0.05, v));
  }
  return out.sort();
}

/** The p quantile of sorted values, interpolating between neighbours. */
export function quantile(sorted: Float64Array, p: number) {
  const at = (sorted.length - 1) * p;
  const lo = Math.floor(at);
  const hi = Math.min(sorted.length - 1, lo + 1);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (at - lo);
}

export function summary(sorted: Float64Array) {
  const q1 = quantile(sorted, 0.25);
  const q3 = quantile(sorted, 0.75);
  const iqr = q3 - q1;
  const cube = Math.cbrt(sorted.length);
  return { q1, q3, median: quantile(sorted, 0.5), iqr, cube, fd: (2 * iqr) / cube, min: sorted[0]!, max: sorted[sorted.length - 1]! };
}

/**
 * Count the values into bins of width h whose edges sit at (k + offset) * h.
 * A bin holds its left edge and not its right: [a, b).
 */
export function binCounts(sorted: Float64Array, h: number, offset: number) {
  const index = (v: number) => Math.floor(v / h - offset + 1e-9);
  const first = index(sorted[0]!);
  const last = index(sorted[sorted.length - 1]!);
  const counts = new Array<number>(last - first + 1).fill(0);
  for (const v of sorted) counts[index(v) - first]!++;
  const left = (first + offset) * h;
  return { counts, left, empty: counts.filter((c) => c === 0).length, tallest: Math.max(...counts) };
}
