import { rng } from "@/lab/kit";

export const LETTERS = ["A", "B", "C", "D", "E"] as const;

export type Round = {
  /** Each item's value as a percent of the largest, in drawing order (clockwise from twelve o'clock, left to right). */
  values: number[];
  /** Position of the largest item, the reference marked 100. */
  ref: number;
};

/**
 * Sample data for one round: five values, the largest set to 100 and the
 * other four between 14 and 94, at least 5 apart so every pair can be told
 * apart in principle. The largest lands in a seeded position.
 */
export function makeRound(seed: number): Round {
  const r = rng(seed * 7919 + 17);
  const others: number[] = [];
  let guard = 0;
  while (others.length < 4 && guard++ < 1000) {
    const v = 14 + Math.round(r() * 80);
    if (others.every((o) => Math.abs(o - v) >= 5) && 100 - v >= 6) others.push(v);
  }
  const ref = Math.floor(r() * 5);
  const values = [...others];
  values.splice(ref, 0, 100);
  return { values, ref };
}

/** Signed error of each guess in percentage points (guess minus truth); the reference is null. */
export function errors(round: Round, guesses: number[]) {
  return round.values.map((v, i) => (i === round.ref ? null : guesses[i]! - v));
}

/** Mean absolute error in points over the four judged items. */
export function meanAbs(errs: (number | null)[]) {
  const e = errs.filter((x): x is number => x !== null);
  return e.reduce((s, x) => s + Math.abs(x), 0) / e.length;
}

/** Cleveland and McGill's accuracy score: the mean of log2(|error| + 1/8). Lower is better; a perfect guess scores -3. */
export function logError(errs: (number | null)[]) {
  const e = errs.filter((x): x is number => x !== null);
  return e.reduce((s, x) => s + Math.log2(Math.abs(x) + 1 / 8), 0) / e.length;
}
