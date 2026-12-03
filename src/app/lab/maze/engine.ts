import { rng } from "@/lab/kit";

/**
 * Three ways to carve a perfect maze (exactly one route between any two
 * cells) out of a grid of walls, each written down event by event so the
 * page can replay it, and a breadth-first solve of the finished maze.
 */

export type Algo = "backtracker" | "prim" | "kruskal";

export const algos: { key: Algo; name: string; short: string }[] = [
  { key: "backtracker", name: "Recursive backtracker", short: "Backtracker" },
  { key: "prim", name: "Prim", short: "Prim" },
  { key: "kruskal", name: "Kruskal", short: "Kruskal" },
];

// openings, one bit per side
export const N = 1;
export const E = 2;
export const S = 4;
export const W = 8;

/** What one event did. Carve: knock down the wall between a and b. */
export const CARVE = 0;
/** Backtracker: the walk is stuck at a and steps back to b. */
export const BACK = 1;
/** Kruskal: a and b are already joined, so the wall stays. */
export const KEEP = 2;

export type Maze = {
  algo: Algo;
  cols: number;
  rows: number;
  /** The cell the walk or the growth started from (Kruskal: -1). */
  start: number;
  kind: Uint8Array;
  a: Int32Array;
  b: Int32Array;
  /** Openings of the finished maze. */
  open: Uint8Array;
};

/** The wall bit on a's side between neighbouring cells a and b, and its opposite. */
export function sides(a: number, b: number, cols: number): [number, number] {
  if (b === a - cols) return [N, S];
  if (b === a + cols) return [S, N];
  if (b === a + 1) return [E, W];
  return [W, E];
}

function neighbours(c: number, cols: number, rows: number) {
  const x = c % cols;
  const y = (c / cols) | 0;
  const out: number[] = [];
  if (y > 0) out.push(c - cols);
  if (x < cols - 1) out.push(c + 1);
  if (y < rows - 1) out.push(c + cols);
  if (x > 0) out.push(c - 1);
  return out;
}

export function generate(algo: Algo, cols: number, rows: number, seed: number): Maze {
  const r = rng(seed * 2654435761 + 1);
  const n = cols * rows;
  const kind: number[] = [];
  const as: number[] = [];
  const bs: number[] = [];
  const open = new Uint8Array(n);
  const carve = (a: number, b: number) => {
    const [sa, sb] = sides(a, b, cols);
    open[a]! |= sa;
    open[b]! |= sb;
    kind.push(CARVE);
    as.push(a);
    bs.push(b);
  };
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)]!;
  let start = Math.floor(r() * n);

  if (algo === "backtracker") {
    // a random walk that never revisits a cell; when stuck, back up until it can move
    const seen = new Uint8Array(n);
    const stack = [start];
    seen[start] = 1;
    while (stack.length) {
      const c = stack[stack.length - 1]!;
      const free = neighbours(c, cols, rows).filter((m) => !seen[m]);
      if (free.length) {
        const m = pick(free);
        seen[m] = 1;
        carve(c, m);
        stack.push(m);
      } else {
        stack.pop();
        if (stack.length) {
          kind.push(BACK);
          as.push(c);
          bs.push(stack[stack.length - 1]!);
        }
      }
    }
  } else if (algo === "prim") {
    // grow one tree: take a random frontier cell and join it to a random neighbour already inside
    const inside = new Uint8Array(n);
    const onFrontier = new Uint8Array(n);
    const frontier: number[] = [];
    const add = (c: number) => {
      inside[c] = 1;
      for (const m of neighbours(c, cols, rows))
        if (!inside[m] && !onFrontier[m]) {
          onFrontier[m] = 1;
          frontier.push(m);
        }
    };
    add(start);
    while (frontier.length) {
      const i = Math.floor(r() * frontier.length);
      const c = frontier[i]!;
      frontier[i] = frontier[frontier.length - 1]!;
      frontier.pop();
      const into = pick(neighbours(c, cols, rows).filter((m) => inside[m]));
      carve(into, c);
      add(c);
    }
  } else {
    // every wall in random order; knock it down only if it joins two separate trees
    start = -1;
    const parent = Int32Array.from({ length: n }, (_, i) => i);
    const size = new Int32Array(n).fill(1);
    const find = (c: number): number => {
      while (parent[c] !== c) {
        parent[c] = parent[parent[c]!]!;
        c = parent[c]!;
      }
      return c;
    };
    const edges: [number, number][] = [];
    for (let c = 0; c < n; c++) {
      if (c % cols < cols - 1) edges.push([c, c + 1]);
      if (c + cols < n) edges.push([c, c + cols]);
    }
    for (let i = edges.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [edges[i], edges[j]] = [edges[j]!, edges[i]!];
    }
    let joined = 0;
    for (const [a, b] of edges) {
      if (joined === n - 1) break;
      const ra = find(a);
      const rb = find(b);
      if (ra === rb) {
        kind.push(KEEP);
        as.push(a);
        bs.push(b);
      } else {
        // the smaller tree hangs under the larger, which keeps every find short
        const [small, big] = size[ra]! < size[rb]! ? [ra, rb] : [rb, ra];
        parent[small] = big;
        size[big]! += size[small]!;
        carve(a, b);
        joined++;
      }
    }
  }
  return { algo, cols, rows, start, kind: Uint8Array.from(kind), a: Int32Array.from(as), b: Int32Array.from(bs), open };
}

export type Solution = {
  /** Cells in the order breadth-first search took them off the queue, ending at the exit. */
  order: Int32Array;
  /** Entrance to exit, inclusive. */
  path: Int32Array;
};

/** Breadth-first search from the top-left cell to the bottom-right one. */
export function solve(m: Maze): Solution {
  const n = m.cols * m.rows;
  const from = new Int32Array(n).fill(-1);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  queue[tail++] = 0;
  from[0] = 0;
  const exit = n - 1;
  while (head < tail) {
    const c = queue[head++]!;
    if (c === exit) break;
    for (const d of [N, E, S, W]) {
      if (!(m.open[c]! & d)) continue;
      const nb = d === N ? c - m.cols : d === S ? c + m.cols : d === E ? c + 1 : c - 1;
      if (from[nb] !== -1) continue;
      from[nb] = c;
      queue[tail++] = nb;
    }
  }
  const path: number[] = [];
  for (let c = exit; ; c = from[c]!) {
    path.push(c);
    if (c === 0) break;
  }
  return { order: queue.slice(0, head), path: Int32Array.from(path.reverse()) };
}

const degree = (o: number) => (o & 1) + ((o >> 1) & 1) + ((o >> 2) & 1) + ((o >> 3) & 1);

export type Stats = { deadEnds: number; junctions: number; path: number; searched: number; cells: number };

export function stats(m: Maze, s: Solution): Stats {
  let deadEnds = 0;
  let junctions = 0;
  for (const o of m.open) {
    const d = degree(o);
    if (d === 1) deadEnds++;
    else if (d >= 3) junctions++;
  }
  return { deadEnds, junctions, path: s.path.length, searched: s.order.length, cells: m.cols * m.rows };
}

const textures = new Map<string, { algo: Algo; deadShare: number; path: number }[]>();

/** Mean dead-end share and solution length over seeds 1 to `seeds`, for each generator. Kept once worked out. */
export function texture(cols: number, rows: number, seeds = 100) {
  const id = `${cols}x${rows}x${seeds}`;
  const known = textures.get(id);
  if (known) return known;
  const out = algos.map(({ key }) => {
    let dead = 0;
    let path = 0;
    for (let s = 1; s <= seeds; s++) {
      const m = generate(key, cols, rows, s);
      const st = stats(m, solve(m));
      dead += st.deadEnds / st.cells;
      path += st.path;
    }
    return { algo: key, deadShare: dead / seeds, path: path / seeds };
  });
  textures.set(id, out);
  return out;
}
