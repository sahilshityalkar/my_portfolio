import { rng } from "@/lab/kit";

export const COLS = 11;
export const ROWS = 7;
export const N = COLS * ROWS;

export type Order = "linear" | "radial" | "random";

export const colOf = (i: number) => i % COLS;
export const rowOf = (i: number) => Math.floor(i / COLS);

/** Straight-line distance between two cells, in cells. */
export const distance = (a: number, b: number) => Math.hypot(colOf(a) - colOf(b), rowOf(a) - rowOf(b));

/**
 * The measure each order staggers by, for every cell, from the origin `o`:
 * linear, the gap in reading order (what `index * step` gives a list);
 * radial, the straight-line distance; random, a seeded shuffle of ranks with
 * the origin first.
 */
export function keys(order: Order, o: number, seed: number): number[] {
  if (order === "linear") return Array.from({ length: N }, (_, i) => Math.abs(i - o));
  if (order === "radial") return Array.from({ length: N }, (_, i) => distance(i, o));
  const r = rng(seed);
  const ranks = Array.from({ length: N - 1 }, (_, i) => i + 1);
  for (let i = ranks.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [ranks[i], ranks[j]] = [ranks[j]!, ranks[i]!];
  }
  let k = 0;
  return Array.from({ length: N }, (_, i) => (i === o ? 0 : ranks[k++]!));
}

/** Delays in ms: the spread shared out in proportion to the key, so every order takes the same total time. */
export function delays(order: Order, o: number, seed: number, spread: number): number[] {
  const k = keys(order, o, seed);
  const max = Math.max(...k) || 1;
  return k.map((v) => Math.round((spread * v) / max));
}

/** Pearson correlation of two equal-length series. */
export function correlation(a: number[], b: number[]) {
  const n = a.length;
  const ma = a.reduce((s, v) => s + v, 0) / n;
  const mb = b.reduce((s, v) => s + v, 0) / n;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i++) {
    num += (a[i]! - ma) * (b[i]! - mb);
    da += (a[i]! - ma) ** 2;
    db += (b[i]! - mb) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : 0;
}
