/**
 * Three searches over one grid, each run to the end once and recorded: the
 * order cells were expanded in and the step at which each was first seen.
 * The page replays those records, so the three share one clock.
 */

export const COLS = 24;
export const ROWS = 15;
/** What it costs to step onto a mud cell; an open cell costs 1. */
export const MUD = 5;

export const EMPTY = 0;
export const WALL = 1;
export const MUDDY = 2;

export type Algo = "bfs" | "dijkstra" | "astar";

export type Result = {
  algo: Algo;
  /** Cells in the order they were expanded (taken off the frontier). */
  order: number[];
  /** The step from which each cell is on the frontier, or -1 if never seen. */
  opened: Int32Array;
  /** The step at which each cell was expanded, or -1. */
  closed: Int32Array;
  /** Start to goal, or empty when the goal cannot be reached. */
  path: number[];
  cost: number;
};

export const algos: { key: Algo; name: string; how: string }[] = [
  { key: "bfs", name: "Breadth-first search", how: "a queue: fewest steps, cost ignored" },
  { key: "dijkstra", name: "Dijkstra", how: "a heap on cost so far" },
  { key: "astar", name: "A*", how: "a heap on cost so far plus distance left" },
];

export const enter = (grid: Uint8Array, c: number) => (grid[c] === MUDDY ? MUD : 1);
const col = (c: number) => c % COLS;
const row = (c: number) => Math.floor(c / COLS);

function neighbours(grid: Uint8Array, c: number) {
  const x = col(c);
  const y = row(c);
  const out: number[] = [];
  // right, down, left, up
  if (x < COLS - 1) out.push(c + 1);
  if (y < ROWS - 1) out.push(c + COLS);
  if (x > 0) out.push(c - 1);
  if (y > 0) out.push(c - COLS);
  return out.filter((n) => grid[n] !== WALL);
}

/** A binary min heap on [key, tie, seq]; seq keeps equal entries first in, first out. */
class Heap {
  private items: [number, number, number, number][] = [];
  private seq = 0;
  get size() {
    return this.items.length;
  }
  private less(a: number, b: number) {
    const p = this.items[a]!;
    const q = this.items[b]!;
    return p[0] !== q[0] ? p[0] < q[0] : p[1] !== q[1] ? p[1] < q[1] : p[2] < q[2];
  }
  private swap(a: number, b: number) {
    [this.items[a], this.items[b]] = [this.items[b]!, this.items[a]!];
  }
  push(key: number, tie: number, value: number) {
    this.items.push([key, tie, this.seq++, value]);
    let i = this.items.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.less(i, p)) break;
      this.swap(i, p);
      i = p;
    }
  }
  pop() {
    const top = this.items[0]!;
    const last = this.items.pop()!;
    if (this.items.length) {
      this.items[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < this.items.length && this.less(l, m)) m = l;
        if (r < this.items.length && this.less(r, m)) m = r;
        if (m === i) break;
        this.swap(i, m);
        i = m;
      }
    }
    return top[3];
  }
}

export function search(algo: Algo, grid: Uint8Array, start: number, goal: number): Result {
  const n = COLS * ROWS;
  const opened = new Int32Array(n).fill(-1);
  const closed = new Int32Array(n).fill(-1);
  const parent = new Int32Array(n).fill(-1);
  const order: number[] = [];
  const h = (c: number) => Math.abs(col(c) - col(goal)) + Math.abs(row(c) - row(goal));
  opened[start] = 0;

  if (algo === "bfs") {
    const queue = [start];
    for (let head = 0; head < queue.length; head++) {
      const c = queue[head]!;
      closed[c] = order.length;
      order.push(c);
      if (c === goal) break;
      for (const nb of neighbours(grid, c)) {
        if (opened[nb]! >= 0) continue;
        opened[nb] = order.length;
        parent[nb] = c;
        queue.push(nb);
      }
    }
  } else {
    const dist = new Float64Array(n).fill(Infinity);
    dist[start] = 0;
    const heap = new Heap();
    heap.push(algo === "astar" ? h(start) : 0, algo === "astar" ? h(start) : 0, start);
    while (heap.size) {
      const c = heap.pop();
      // a cell can sit in the heap more than once; only its first, cheapest pop counts
      if (closed[c]! >= 0) continue;
      closed[c] = order.length;
      order.push(c);
      if (c === goal) break;
      for (const nb of neighbours(grid, c)) {
        if (closed[nb]! >= 0) continue;
        const g = dist[c]! + enter(grid, nb);
        if (g >= dist[nb]!) continue;
        dist[nb] = g;
        parent[nb] = c;
        if (opened[nb]! < 0) opened[nb] = order.length;
        // A* breaks ties on f by the smaller distance left, which keeps it heading for the goal
        if (algo === "astar") heap.push(g + h(nb), h(nb), nb);
        else heap.push(g, 0, nb);
      }
    }
  }

  const path: number[] = [];
  let cost = 0;
  if (closed[goal]! >= 0) {
    for (let c = goal; c !== -1; c = parent[c]!) path.push(c);
    path.reverse();
    for (const c of path.slice(1)) cost += enter(grid, c);
  }
  return { algo, order, opened, closed, path, cost };
}

/**
 * The sample map: a wall between start and goal whose only short way through
 * is a mud bog. Breadth-first search, counting steps, wades through it;
 * Dijkstra and A*, counting cost, walk around the end of the wall.
 */
export function sampleMap() {
  const grid = new Uint8Array(COLS * ROWS);
  const set = (x: number, y: number, v: number) => (grid[y * COLS + x] = v);
  for (let y = 3; y <= 11; y++) set(12, y, WALL);
  for (let x = 10; x <= 14; x++) for (let y = 6; y <= 8; y++) set(x, y, MUDDY);
  // a few short walls near the ends, so the frontiers have something to flow around
  for (let y = 4; y <= 7; y++) set(6, y, WALL);
  for (let x = 3; x <= 6; x++) set(x, 10, WALL);
  for (let y = 9; y <= 12; y++) set(18, y, WALL);
  for (let x = 17; x <= 20; x++) set(x, 4, WALL);
  return { grid, start: 7 * COLS + 3, goal: 7 * COLS + 20 };
}
