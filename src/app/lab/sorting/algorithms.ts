import { rng } from "@/lab/kit";

/**
 * Each sort runs once, to the end, on its own copy of the data, and records
 * every comparison, swap and write it makes. The page then replays those
 * records: step t of every algorithm is its t-th operation, so the four run
 * on one clock and any step can be shown without running anything again.
 */

export type Op = {
  k: "cmp" | "swap" | "write";
  /** cmp and swap: the two positions. write: the position written. */
  i: number;
  /** cmp and swap: the other position. write: the aux slot read from. */
  j: number;
  /** write: the value written. */
  v: number;
  /** The range being worked on when the operation happened. */
  lo: number;
  hi: number;
  /** Quick sort's pivot position, or -1. */
  p: number;
  /** Merge sort: which merge (and so which aux copy) this belongs to, or -1. */
  m: number;
};

export type Merge = { lo: number; mid: number; hi: number; aux: number[] };

export type Algo = "insertion" | "merge" | "quick" | "heap";

export type Trace = {
  algo: Algo;
  ops: Op[];
  merges: Merge[];
  /** comparisons and moves after each step, so step t reads in O(1) */
  cmpAt: Int32Array;
  moveAt: Int32Array;
};

export const algos: { key: Algo; name: string; how: string; moves: "Swaps" | "Writes"; range: string }[] = [
  { key: "insertion", name: "Insertion sort", how: "each value swapped left until it fits", moves: "Swaps", range: "inserting into" },
  { key: "merge", name: "Merge sort", how: "top down, merging through an aux array", moves: "Writes", range: "merging" },
  { key: "quick", name: "Quick sort", how: "Lomuto partition, last element as pivot", moves: "Swaps", range: "partition" },
  { key: "heap", name: "Heap sort", how: "max heap, then the root swapped to the end", moves: "Swaps", range: "heap" },
];

function recorder(data: number[]) {
  const a = [...data];
  const ops: Op[] = [];
  const merges: Merge[] = [];
  let lo = 0;
  let hi = a.length - 1;
  let p = -1;
  return {
    a,
    ops,
    merges,
    range(l: number, h: number, pivot = -1) {
      lo = l;
      hi = h;
      p = pivot;
    },
    cmp(i: number, j: number, m = -1, x = a[i]!, y = a[j]!) {
      ops.push({ k: "cmp", i, j, v: 0, lo, hi, p, m });
      return x - y;
    },
    swap(i: number, j: number) {
      ops.push({ k: "swap", i, j, v: 0, lo, hi, p, m: -1 });
      [a[i], a[j]] = [a[j]!, a[i]!];
    },
    write(i: number, v: number, from: number, m: number) {
      ops.push({ k: "write", i, j: from, v, lo, hi, p, m });
      a[i] = v;
    },
  };
}

type Rec = ReturnType<typeof recorder>;

function insertion(r: Rec) {
  const n = r.a.length;
  for (let i = 1; i < n; i++) {
    r.range(0, i);
    for (let j = i; j > 0 && r.cmp(j - 1, j) > 0; j--) r.swap(j - 1, j);
  }
}

function merge(r: Rec) {
  const sort = (lo: number, hi: number) => {
    if (lo >= hi) return;
    const mid = (lo + hi) >> 1;
    sort(lo, mid);
    sort(mid + 1, hi);
    const aux = r.a.slice(lo, hi + 1);
    const m = r.merges.push({ lo, mid, hi, aux }) - 1;
    r.range(lo, hi);
    let i = lo;
    let j = mid + 1;
    const at = (k: number) => aux[k - lo]!;
    for (let k = lo; k <= hi; k++) {
      if (i > mid) r.write(k, at(j), j++, m);
      else if (j > hi) r.write(k, at(i), i++, m);
      // ties take the left value, which keeps the sort stable
      else if (r.cmp(j, i, m, at(j), at(i)) < 0) r.write(k, at(j), j++, m);
      else r.write(k, at(i), i++, m);
    }
  };
  sort(0, r.a.length - 1);
}

function quick(r: Rec) {
  const sort = (lo: number, hi: number) => {
    if (lo >= hi) return;
    r.range(lo, hi, hi);
    let i = lo;
    for (let j = lo; j < hi; j++) {
      if (r.cmp(j, hi) < 0) {
        if (i !== j) r.swap(i, j);
        i++;
      }
    }
    if (i !== hi) r.swap(i, hi);
    sort(lo, i - 1);
    sort(i + 1, hi);
  };
  sort(0, r.a.length - 1);
}

function heap(r: Rec) {
  const n = r.a.length;
  const sift = (root: number, end: number) => {
    r.range(0, end - 1);
    let x = root;
    for (;;) {
      let c = 2 * x + 1;
      if (c >= end) return;
      if (c + 1 < end && r.cmp(c, c + 1) < 0) c++;
      if (r.cmp(x, c) < 0) {
        r.swap(x, c);
        x = c;
      } else return;
    }
  };
  for (let s = (n >> 1) - 1; s >= 0; s--) sift(s, n);
  for (let end = n - 1; end > 0; end--) {
    r.range(0, end);
    r.swap(0, end);
    sift(0, end);
  }
}

const run = { insertion, merge, quick, heap };

export function trace(algo: Algo, data: number[]): Trace {
  const r = recorder(data);
  run[algo](r);
  const cmpAt = new Int32Array(r.ops.length + 1);
  const moveAt = new Int32Array(r.ops.length + 1);
  r.ops.forEach((op, t) => {
    cmpAt[t + 1] = cmpAt[t]! + (op.k === "cmp" ? 1 : 0);
    moveAt[t + 1] = moveAt[t]! + (op.k === "cmp" ? 0 : 1);
  });
  return { algo, ops: r.ops, merges: r.merges, cmpAt, moveAt };
}

/** The array as it stands after the first t operations. */
export function replay(data: number[], tr: Trace, t: number) {
  const a = [...data];
  const end = Math.min(t, tr.ops.length);
  for (let s = 0; s < end; s++) {
    const op = tr.ops[s]!;
    if (op.k === "swap") [a[op.i], a[op.j]] = [a[op.j]!, a[op.i]!];
    else if (op.k === "write") a[op.i] = op.v;
  }
  return a;
}

export type Shape = "random" | "nearly" | "reversed" | "few";

/** Sample data: the values 1 to n in a seeded order of the chosen shape. */
export function sample(shape: Shape, n: number, seed: number) {
  const r = rng(seed);
  const a = Array.from({ length: n }, (_, i) => i + 1);
  const shuffle = () => {
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [a[i], a[j]] = [a[j]!, a[i]!];
    }
  };
  if (shape === "random") shuffle();
  else if (shape === "reversed") a.reverse();
  else if (shape === "nearly") {
    for (let s = 0; s < Math.max(1, Math.round(n / 12)); s++) {
      const i = Math.floor(r() * (n - 3));
      const j = i + 1 + Math.floor(r() * 3);
      [a[i], a[j]] = [a[j]!, a[i]!];
    }
  } else {
    shuffle();
    // four distinct heights only
    for (let i = 0; i < n; i++) a[i] = Math.ceil((a[i]! / n) * 4) * (n / 4);
  }
  return a;
}
