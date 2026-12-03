/**
 * Two line breakers over the same words and the same widths.
 *
 * The model is the one Knuth and Plass describe for TeX, cut down to what a
 * paragraph without hyphenation needs: boxes (the words, at their measured
 * widths) and glue (the spaces, with a natural width that may stretch by
 * half of itself or shrink by a third). A line's adjustment ratio r says how
 * far its spaces had to move: (target - natural) / stretch, or / shrink
 * when the line is too long. Its badness is 100|r|^3, capped at 10000.
 * The last line ends in fill glue, so it can be any width short of full.
 */

export type Metrics = { words: number[]; space: number };
export type Line = { from: number; to: number; ratio: number; badness: number; natural: number };
export type Result = { lines: Line[]; demerits: number; worst: number; loose: number };

export const LINE_PENALTY = 10;
export const MAX_BADNESS = 10000;

const STRETCH = 1 / 2;
const SHRINK = 1 / 3;

/** Natural width of words [from, to), with single spaces between. */
function natural(m: Metrics, from: number, to: number) {
  let w = 0;
  for (let i = from; i < to; i++) w += m.words[i]!;
  return w + (to - from - 1) * m.space;
}

/** The line [from, to) set to `width`: its ratio and badness. Null when it cannot fit, even fully shrunk. */
export function fit(m: Metrics, from: number, to: number, width: number, last: boolean): Line | null {
  const nat = natural(m, from, to);
  const gaps = to - from - 1;
  if (nat > width) {
    const shrink = gaps * m.space * SHRINK;
    const ratio = shrink > 0 ? (width - nat) / shrink : -Infinity;
    if (ratio < -1) return null;
    return { from, to, ratio, badness: badness(ratio), natural: nat };
  }
  if (last) return { from, to, ratio: 0, badness: 0, natural: nat };
  const stretch = gaps * m.space * STRETCH;
  if (stretch <= 0) return { from, to, ratio: Infinity, badness: MAX_BADNESS, natural: nat };
  const ratio = (width - nat) / stretch;
  return { from, to, ratio, badness: badness(ratio), natural: nat };
}

export const badness = (r: number) => Math.min(MAX_BADNESS, Math.round(100 * Math.abs(r) ** 3));
export const demerits = (b: number) => (LINE_PENALTY + b) ** 2;

function summarise(lines: Line[]): Result {
  const body = lines.slice(0, -1);
  return {
    lines,
    demerits: lines.reduce((s, l) => s + demerits(l.badness), 0),
    worst: body.reduce((s, l) => Math.max(s, l.badness), 0),
    loose: body.filter((l) => l.badness >= 100).length,
  };
}

/** An overlong single word, set alone: the only way to place it. */
function forced(m: Metrics, i: number, last: boolean): Line {
  return { from: i, to: i + 1, ratio: 0, badness: last ? 0 : MAX_BADNESS, natural: m.words[i]! };
}

/**
 * First fit, what a browser does with text-align: justify: fill each line
 * with words at their natural spacing until the next one does not fit,
 * break, never look back. Spaces only ever stretch.
 */
export function greedy(m: Metrics, width: number): Result {
  const n = m.words.length;
  const lines: Line[] = [];
  let from = 0;
  while (from < n) {
    let to = from + 1;
    while (to < n && natural(m, from, to + 1) <= width) to++;
    const last = to === n;
    lines.push(natural(m, from, to) > width ? forced(m, from, last) : fit(m, from, to, width, last)!);
    from = to;
  }
  return summarise(lines);
}

/**
 * Total fit: the breaks that minimise the sum of (line penalty + badness)^2
 * over the whole paragraph, by dynamic programming over every feasible line.
 * Spaces may shrink as well as stretch.
 */
export function totalFit(m: Metrics, width: number): Result {
  const n = m.words.length;
  const best = new Array<number>(n + 1).fill(Infinity);
  const line = new Array<Line | null>(n + 1).fill(null);
  best[0] = 0;
  for (let to = 1; to <= n; to++) {
    const last = to === n;
    for (let from = to - 1; from >= 0; from--) {
      if (best[from] === Infinity) continue;
      const l = fit(m, from, to, width, last) ?? (to - from === 1 ? forced(m, from, last) : null);
      if (!l) break; // starting earlier only makes the line longer
      const d = best[from]! + demerits(l.badness);
      if (d < best[to]!) {
        best[to] = d;
        line[to] = l;
      }
    }
  }
  const lines: Line[] = [];
  for (let to = n; to > 0; ) {
    const l = line[to]!;
    lines.unshift(l);
    to = l.from;
  }
  return summarise(lines);
}
