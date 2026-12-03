import { rng } from "@/lab/kit";

/**
 * Truchet tiles as graphs. Every tile has two states, one the other turned a
 * quarter: arcs (two quarter circles around opposite corners, after Smith)
 * or diagonals (one corner to corner line). The drawing is nothing but those
 * edges, so the curves and walls are the connected components of a graph.
 */

export type TileSet = "arcs" | "diagonals";
export type Grid = { cols: number; rows: number; tiles: Uint8Array };

export const rowsFor = (cols: number) => Math.round(cols * 0.625);

/** The seeded fill: tile k is state 0 when the k-th random number is below `bias`. */
export function seeded(seed: number, bias: number, cols: number): Grid {
  const rows = rowsFor(cols);
  const r = rng(seed);
  const tiles = new Uint8Array(cols * rows);
  for (let k = 0; k < tiles.length; k++) tiles[k] = r() < bias ? 0 : 1;
  return { cols, rows, tiles };
}

/** Union-find with path halving. */
function dsu(n: number) {
  const parent = Int32Array.from({ length: n }, (_, i) => i);
  const find = (a: number) => {
    while (parent[a] !== a) {
      parent[a] = parent[parent[a]!]!;
      a = parent[a]!;
    }
    return a;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };
  return { find, union };
}

export type Curve = { id: number; edges: number; closed: boolean };

export type Analysis = {
  /** For each tile, the component of each of its (one or two) edges. */
  comp: Int32Array;
  curves: Curve[];
  closed: number;
  open: number;
  /** Diagonals only: regions cut off from the border, and which half-tiles they hold. */
  rooms: number;
  roomOf: Int32Array;
};

/**
 * Arcs: the nodes are edge midpoints. State 0 joins N to W and S to E (arcs
 * round the top left and bottom right corners), state 1 joins N to E and S to
 * W. Inside the grid every midpoint is shared by two tiles and meets exactly
 * two arcs, so each curve is a closed loop or a path from border to border.
 */
function analyseArcs({ cols, rows, tiles }: Grid): Analysis {
  const hId = (i: number, j: number) => i * cols + j; // top edge of row i
  const vBase = (rows + 1) * cols;
  const vId = (i: number, j: number) => vBase + i * (cols + 1) + j; // left edge of column j
  const nodes = vBase + rows * (cols + 1);
  const uf = dsu(nodes);
  const ends = new Int32Array(tiles.length * 4);
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const k = i * cols + j;
      const N = hId(i, j);
      const S = hId(i + 1, j);
      const W = vId(i, j);
      const E = vId(i, j + 1);
      const pairs = tiles[k] ? [N, E, S, W] : [N, W, S, E];
      ends.set(pairs, k * 4);
      uf.union(pairs[0]!, pairs[1]!);
      uf.union(pairs[2]!, pairs[3]!);
    }
  const border = new Uint8Array(nodes);
  for (let j = 0; j < cols; j++) border[hId(0, j)] = border[hId(rows, j)] = 1;
  for (let i = 0; i < rows; i++) border[vId(i, 0)] = border[vId(i, cols)] = 1;
  const byRoot = new Map<number, Curve>();
  const comp = new Int32Array(tiles.length * 2);
  for (let a = 0; a < tiles.length * 2; a++) {
    const from = ends[a * 2]!;
    const to = ends[a * 2 + 1]!;
    const root = uf.find(from);
    let c = byRoot.get(root);
    if (!c) {
      c = { id: byRoot.size, edges: 0, closed: true };
      byRoot.set(root, c);
    }
    c.edges++;
    if (border[from] || border[to]) c.closed = false;
    comp[a] = c.id;
  }
  const curves = [...byRoot.values()];
  const closed = curves.filter((c) => c.closed).length;
  return { comp, curves, closed, open: curves.length - closed, rooms: 0, roomOf: new Int32Array(0) };
}

/**
 * Diagonals: the nodes are tile corners, state 0 is "\" and state 1 is "/".
 * Walls are the components of that graph. Each tile is cut into two
 * triangles; triangles that share a tile edge are in the same region, since
 * only the diagonals are walls. A region that never reaches the border is a
 * closed room.
 */
function analyseDiagonals({ cols, rows, tiles }: Grid): Analysis {
  const cId = (i: number, j: number) => i * (cols + 1) + j;
  const uf = dsu((rows + 1) * (cols + 1));
  const ends: [number, number][] = [];
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const e: [number, number] = tiles[i * cols + j] ? [cId(i + 1, j), cId(i, j + 1)] : [cId(i, j), cId(i + 1, j + 1)];
      ends.push(e);
      uf.union(e[0], e[1]);
    }
  const byRoot = new Map<number, Curve>();
  const comp = new Int32Array(tiles.length);
  ends.forEach(([a], k) => {
    const root = uf.find(a);
    let c = byRoot.get(root);
    if (!c) {
      c = { id: byRoot.size, edges: 0, closed: false };
      byRoot.set(root, c);
    }
    c.edges++;
    comp[k] = c.id;
  });

  // regions: half-tile 2k is the triangle on the top edge, 2k + 1 the one on the bottom edge
  // state 0 "\": top half holds N and E, bottom half holds S and W
  // state 1 "/": top half holds N and W, bottom half holds S and E
  const half = (k: number, side: "N" | "E" | "S" | "W") => {
    if (side === "N") return 2 * k;
    if (side === "S") return 2 * k + 1;
    const top = tiles[k] ? side === "W" : side === "E";
    return 2 * k + (top ? 0 : 1);
  };
  const reg = dsu(tiles.length * 2 + 1);
  const OUT = tiles.length * 2;
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const k = i * cols + j;
      if (j + 1 < cols) reg.union(half(k, "E"), half(k + 1, "W"));
      else reg.union(half(k, "E"), OUT);
      if (i + 1 < rows) reg.union(half(k, "S"), half(k + cols, "N"));
      else reg.union(half(k, "S"), OUT);
      if (j === 0) reg.union(half(k, "W"), OUT);
      if (i === 0) reg.union(half(k, "N"), OUT);
    }
  const outside = reg.find(OUT);
  const roomIds = new Map<number, number>();
  const roomOf = new Int32Array(tiles.length * 2).fill(-1);
  for (let h = 0; h < tiles.length * 2; h++) {
    const r = reg.find(h);
    if (r === outside) continue;
    if (!roomIds.has(r)) roomIds.set(r, roomIds.size);
    roomOf[h] = roomIds.get(r)!;
  }
  const curves = [...byRoot.values()];
  return { comp, curves, closed: 0, open: curves.length, rooms: roomIds.size, roomOf };
}

export const analyse = (set: TileSet, g: Grid) => (set === "arcs" ? analyseArcs(g) : analyseDiagonals(g));

/** One arc, a quarter of a circle of radius 1/2, is pi/4 tile widths long; one diagonal sqrt 2. */
export const edgeLength = (set: TileSet) => (set === "arcs" ? Math.PI / 4 : Math.SQRT2);

/** A tile on the longest closed loop (arcs), or on the longest wall (diagonals): where the cursor starts. */
export function showcase(set: TileSet, g: Grid, a: Analysis) {
  const per = set === "arcs" ? 2 : 1;
  let best = -1;
  let tile = Math.floor(g.tiles.length / 2);
  for (let e = 0; e < a.comp.length; e++) {
    const c = a.curves[a.comp[e]!]!;
    const score = c.edges + (c.closed ? 1000 : 0);
    if (score > best) {
      best = score;
      tile = Math.floor(e / per);
    }
  }
  return tile;
}
