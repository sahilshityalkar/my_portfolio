/**
 * Fuzzy scoring in the manner of fzf, cut down to four rules so that every
 * point can be shown. The query's letters must appear in the label in order;
 * among all the ways they can, the one with the highest score is kept
 * (dynamic programming over query letter and label position).
 */
export const SCORE = {
  /** every matched letter */
  match: 16,
  /** a matched letter that starts a word: the label's first letter, or one after a space or hyphen */
  wordStart: 8,
  /** a matched letter right after the previous matched letter */
  consecutive: 6,
  /** skipped letters between two matches: the first costs this... */
  gapOpen: -3,
  /** ...and each further one this */
  gapExtend: -1,
} as const;

/** What one character of the label contributed. */
export type Cell =
  | { kind: "match"; q: number; base: number; wordStart: number; consecutive: number }
  | { kind: "gap"; cost: number }
  | { kind: "none" };

export type Scored = { score: number; positions: number[]; cells: Cell[] };

const isWordStart = (s: string, i: number) => i === 0 || s[i - 1] === " " || s[i - 1] === "-";

export function score(label: string, query: string): Scored | null {
  const q = query.toLowerCase().replace(/\s+/g, "");
  const s = label.toLowerCase();
  const m = q.length;
  const n = s.length;
  if (!m) return { score: 0, positions: [], cells: [...label].map(() => ({ kind: "none" as const })) };
  if (m > n) return null;

  const NEG = -Infinity;
  const gapCost = (len: number) => (len ? SCORE.gapOpen + (len - 1) * SCORE.gapExtend : 0);
  // best[i][j]: the best score with query letter i matched at label position j
  const best: number[][] = Array.from({ length: m }, () => new Array<number>(n).fill(NEG));
  const from: number[][] = Array.from({ length: m }, () => new Array<number>(n).fill(-1));
  for (let i = 0; i < m; i++) {
    for (let j = i; j < n; j++) {
      if (s[j] !== q[i]) continue;
      const own = SCORE.match + (isWordStart(s, j) ? SCORE.wordStart : 0);
      if (i === 0) {
        best[0]![j] = own;
        continue;
      }
      let top = NEG;
      let arg = -1;
      for (let k = i - 1; k < j; k++) {
        const prev = best[i - 1]![k]!;
        if (prev === NEG) continue;
        const v = prev + (k === j - 1 ? SCORE.consecutive : gapCost(j - k - 1));
        if (v > top) {
          top = v;
          arg = k;
        }
      }
      if (arg >= 0) {
        best[i]![j] = top + own;
        from[i]![j] = arg;
      }
    }
  }

  let end = -1;
  let total = NEG;
  for (let j = 0; j < n; j++) {
    if (best[m - 1]![j]! > total) {
      total = best[m - 1]![j]!;
      end = j;
    }
  }
  if (end < 0) return null;
  const positions = new Array<number>(m);
  for (let i = m - 1, j = end; i >= 0; j = from[i]![j]!, i--) positions[i] = j;

  return { score: total, positions, cells: cellsFor(label, positions) };
}

/** A total spelled out per character of the label: each entry is what that character added or cost. */
function cellsFor(label: string, positions: number[]): Cell[] {
  const s = label.toLowerCase();
  const cells: Cell[] = [...label].map(() => ({ kind: "none" as const }));
  positions.forEach((p, i) => {
    const prev = i ? positions[i - 1]! : -1;
    cells[p] = {
      kind: "match",
      q: i,
      base: SCORE.match,
      wordStart: isWordStart(s, p) ? SCORE.wordStart : 0,
      consecutive: i && prev === p - 1 ? SCORE.consecutive : 0,
    };
    if (i) for (let g = prev + 1; g < p; g++) cells[g] = { kind: "gap", cost: g === prev + 1 ? SCORE.gapOpen : SCORE.gapExtend };
  });
  return cells;
}

/** What a naive matcher finds by taking each letter's first occurrence, left to right. */
export function greedy(label: string, query: string): Scored | null {
  const q = query.toLowerCase().replace(/\s+/g, "");
  const s = label.toLowerCase();
  const positions: number[] = [];
  for (let i = 0; i < q.length; i++) {
    const p = s.indexOf(q[i]!, i ? positions[i - 1]! + 1 : 0);
    if (p < 0) return null;
    positions.push(p);
  }
  const cells = cellsFor(label, positions);
  let total = 0;
  for (const c of cells) total += c.kind === "match" ? c.base + c.wordStart + c.consecutive : c.kind === "gap" ? c.cost : 0;
  return { score: total, positions, cells };
}
