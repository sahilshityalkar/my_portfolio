/**
 * Voronoi cells by half-plane clipping. A seed's cell is the set of points
 * closer to it than to any other seed: start from a box and, for every other
 * seed, cut away the half beyond the perpendicular bisector between the two.
 * Each polygon vertex carries the tag of the edge that leaves it: the index of
 * the seed whose bisector made that edge, or -1 for the bounding box.
 */

export type Pt = { x: number; y: number };
export type Vertex = Pt & { tag: number };
export type Poly = Vertex[];

export type Step = {
  /** The other seed whose bisector was applied. */
  j: number;
  /** The cell after this clip. */
  poly: Poly;
  /** False when the bisector missed the cell and changed nothing. */
  cut: boolean;
};

export type Cell = {
  /** The cell in the big box: its topology (neighbours, vertices) is exact. */
  poly: Poly;
  /** Every clip applied, nearest seed first. */
  steps: Step[];
  /** Seeds whose bisectors were tested; the rest were skipped as too far away. */
  tested: number;
  /** The farthest vertex from the seed when the search stopped. */
  reach: number;
};

const EPS = 1e-9;

/** Keep the side of the line through `m` with normal `n` where (p - m) . n <= 0, tagging the new edge `tag`. */
export function clip(poly: Poly, m: Pt, n: Pt, tag: number): Poly {
  const out: Poly = [];
  const side = (p: Pt) => (p.x - m.x) * n.x + (p.y - m.y) * n.y;
  for (let k = 0; k < poly.length; k++) {
    const a = poly[k]!;
    const b = poly[(k + 1) % poly.length]!;
    const sa = side(a);
    const sb = side(b);
    const ina = sa <= EPS;
    const inb = sb <= EPS;
    if (ina) out.push(a);
    if (ina !== inb) {
      const t = sa / (sa - sb);
      const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      // leaving the half-plane the new edge runs along the bisector; entering it the old edge resumes
      out.push({ ...p, tag: ina ? tag : a.tag });
    }
  }
  return out;
}

export const rect = (x0: number, y0: number, x1: number, y1: number, tag = -1): Poly => [
  { x: x0, y: y0, tag },
  { x: x1, y: y0, tag },
  { x: x1, y: y1, tag },
  { x: x0, y: y1, tag },
];

/** Clip to the stage rectangle, for drawing. */
export function toStage(poly: Poly, w: number, h: number): Poly {
  let p = poly;
  p = clip(p, { x: 0, y: 0 }, { x: -1, y: 0 }, -2);
  p = clip(p, { x: w, y: 0 }, { x: 1, y: 0 }, -2);
  p = clip(p, { x: 0, y: 0 }, { x: 0, y: -1 }, -2);
  p = clip(p, { x: 0, y: h }, { x: 0, y: 1 }, -2);
  return p;
}

/**
 * The cell of seed i. Other seeds are tried nearest first; once every vertex
 * of the cell is within R of the seed, a seed farther than 2R has its bisector
 * beyond R and cannot cut, so the search stops there.
 */
export function cellOf(i: number, seeds: Pt[], box: Poly): Cell {
  const s = seeds[i]!;
  const order = seeds
    .map((p, j) => ({ j, d: Math.hypot(p.x - s.x, p.y - s.y) }))
    .filter((o) => o.j !== i)
    .sort((a, b) => a.d - b.d);
  let poly = box;
  const steps: Step[] = [];
  const reachOf = (p: Poly) => p.reduce((r, v) => Math.max(r, Math.hypot(v.x - s.x, v.y - s.y)), 0);
  let reach = reachOf(poly);
  for (const { j, d } of order) {
    if (d > 2 * reach) break;
    const o = seeds[j]!;
    if (d < EPS) continue; // two seeds on one spot share a cell
    const m = { x: (s.x + o.x) / 2, y: (s.y + o.y) / 2 };
    const next = clip(poly, m, { x: o.x - s.x, y: o.y - s.y }, j);
    const cut = next.length !== poly.length || next.some((v, k) => v.x !== poly[k]!.x || v.y !== poly[k]!.y);
    poly = next;
    steps.push({ j, poly, cut });
    reach = reachOf(poly);
  }
  return { poly, steps, tested: steps.length, reach };
}

export type Diagram = {
  cells: Cell[];
  /** Delaunay edges: seed pairs whose cells share an edge of positive length. */
  edges: [number, number][];
  /** Voronoi vertices: points where three or more cells meet, away from the box. */
  vertices: Pt[];
  /** Seeds on the convex hull, in order. */
  hull: number[];
};

export function diagram(seeds: Pt[], w: number, h: number): Diagram {
  // a box ten thousand stages wide, so the cells of hull seeds (which are unbounded) keep their
  // true neighbours even when three hull seeds are nearly in line and meet very far away
  const B = 1e4;
  const big = rect(-B * w, -B * h, (B + 1) * w, (B + 1) * h);
  const cells = seeds.map((_, i) => cellOf(i, seeds, big));
  const edges = new Map<string, [number, number]>();
  const verts = new Map<string, Pt>();
  cells.forEach((c, i) => {
    const p = c.poly;
    p.forEach((v, k) => {
      const nx = p[(k + 1) % p.length]!;
      const prev = p[(k + p.length - 1) % p.length]!;
      if (v.tag >= 0 && Math.hypot(nx.x - v.x, nx.y - v.y) > 1e-6) {
        const a = Math.min(i, v.tag);
        const b = Math.max(i, v.tag);
        edges.set(`${a},${b}`, [a, b]);
      }
      if (v.tag >= 0 && prev.tag >= 0) verts.set(`${Math.round(v.x * 100)},${Math.round(v.y * 100)}`, { x: v.x, y: v.y });
    });
  });
  return { cells, edges: [...edges.values()], vertices: [...verts.values()], hull: hullOf(seeds) };
}

/**
 * Seeds on the convex hull's boundary, in order: Andrew's monotone chain for
 * the corners, then any seed lying exactly on an edge between two corners.
 * Those count for Euler's formula too (a seed dragged to the stage's edge,
 * beside others already there, sits on the hull without being a corner).
 */
export function hullOf(pts: Pt[]): number[] {
  const idx = pts.map((_, i) => i).sort((a, b) => pts[a]!.x - pts[b]!.x || pts[a]!.y - pts[b]!.y);
  if (idx.length < 3) return idx;
  const cross = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (list: number[]) => {
    const out: number[] = [];
    for (const i of list) {
      while (out.length >= 2 && cross(pts[out[out.length - 2]!]!, pts[out[out.length - 1]!]!, pts[i]!) <= 0) out.pop();
      out.push(i);
    }
    out.pop();
    return out;
  };
  const corners = [...half(idx), ...half([...idx].reverse())];
  const onHull = new Set(corners);
  const out: number[] = [];
  corners.forEach((a, k) => {
    out.push(a);
    const A = pts[a]!;
    const B = pts[corners[(k + 1) % corners.length]!]!;
    const len2 = (B.x - A.x) ** 2 + (B.y - A.y) ** 2;
    const between = idx
      .filter((i) => !onHull.has(i))
      .map((i) => ({ i, t: ((pts[i]!.x - A.x) * (B.x - A.x) + (pts[i]!.y - A.y) * (B.y - A.y)) / len2 }))
      .filter(({ i, t }) => t > 0 && t < 1 && Math.abs(cross(A, B, pts[i]!)) <= 1e-9 * len2)
      .sort((p, q) => p.t - q.t);
    for (const { i } of between) {
      out.push(i);
      onHull.add(i);
    }
  });
  return out;
}

export const area = (p: Pt[]) => Math.abs(p.reduce((s, v, k) => {
  const n = p[(k + 1) % p.length]!;
  return s + v.x * n.y - n.x * v.y;
}, 0)) / 2;
