/**
 * Two signed distance shapes and three ways to combine them. A signed
 * distance is negative inside a shape, zero on its edge and positive
 * outside; its size is how far the nearest edge is. All lengths in px.
 */

export type Op = "union" | "intersection" | "smooth";

export type Circle = { x: number; y: number; r: number };
export type Box = { x: number; y: number; hw: number; hh: number };

/** Exact distance to a circle. */
export const sdCircle = (c: Circle, x: number, y: number) => Math.hypot(x - c.x, y - c.y) - c.r;

/** Exact distance to an axis-aligned box: outside, the distance to the nearest corner or side; inside, to the nearest side. */
export function sdBox(b: Box, x: number, y: number) {
  const qx = Math.abs(x - b.x) - b.hw;
  const qy = Math.abs(y - b.y) - b.hh;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0);
}

/**
 * Smooth union (the polynomial smooth minimum): within k of each other the
 * two fields are blended and pulled down by up to k / 4, which rounds the
 * crease where they meet; farther apart it is exactly min(a, b).
 */
export function smin(a: number, b: number, k: number) {
  if (k <= 0) return Math.min(a, b);
  const h = Math.min(1, Math.max(0, 0.5 + (0.5 * (b - a)) / k));
  return b + (a - b) * h - k * h * (1 - h);
}

export function combine(op: Op, a: number, b: number, k: number) {
  if (op === "union") return Math.min(a, b);
  if (op === "intersection") return Math.max(a, b);
  return smin(a, b, k);
}

/** A field sampled on a grid of `step` px. */
export type Grid = { v: Float32Array; cols: number; rows: number; step: number; lo: number; hi: number };

export function sample(w: number, h: number, step: number, f: (x: number, y: number) => number): Grid {
  const cols = Math.ceil(w / step) + 1;
  const rows = Math.ceil(h / step) + 1;
  const v = new Float32Array(cols * rows);
  let lo = Infinity;
  let hi = -Infinity;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const d = f(i * step, j * step);
      v[j * cols + i] = d;
      if (d < lo) lo = d;
      if (d > hi) hi = d;
    }
  return { v, cols, rows, step, lo, hi };
}

export type Seg = [number, number, number, number];

/**
 * Marching squares for every level `base + n * spacing` the grid crosses
 * (or only `base` when spacing is 0). `emit(level, x0, y0, x1, y1)` gets each
 * segment. Saddles are split by the value at the cell's centre.
 */
export function contours(g: Grid, base: number, spacing: number, emit: (level: number, x0: number, y0: number, x1: number, y1: number) => void) {
  const { v, cols, rows, step } = g;
  for (let j = 0; j < rows - 1; j++)
    for (let i = 0; i < cols - 1; i++) {
      const v0 = v[j * cols + i]!;
      const v1 = v[j * cols + i + 1]!;
      const v2 = v[(j + 1) * cols + i + 1]!;
      const v3 = v[(j + 1) * cols + i]!;
      const mn = Math.min(v0, v1, v2, v3);
      const mx = Math.max(v0, v1, v2, v3);
      let n0: number;
      let n1: number;
      if (spacing > 0) {
        n0 = Math.ceil((mn - base) / spacing);
        n1 = Math.floor((mx - base) / spacing);
      } else {
        n0 = 0;
        n1 = mn <= base && mx >= base ? 0 : -1;
      }
      const x0 = i * step;
      const y0 = j * step;
      for (let n = n0; n <= n1; n++) {
        const L = base + n * spacing;
        const pts: number[] = [];
        const cross = (a: number, b: number, ax: number, ay: number, bx: number, by: number) => {
          if (a < L !== b < L) {
            const t = (L - a) / (b - a);
            pts.push(ax + (bx - ax) * t, ay + (by - ay) * t);
          } else pts.push(NaN, NaN);
        };
        cross(v0, v1, x0, y0, x0 + step, y0); // top
        cross(v1, v2, x0 + step, y0, x0 + step, y0 + step); // right
        cross(v2, v3, x0 + step, y0 + step, x0, y0 + step); // bottom
        cross(v3, v0, x0, y0 + step, x0, y0); // left
        const has = [0, 1, 2, 3].filter((e) => !Number.isNaN(pts[e * 2]!));
        const seg = (e0: number, e1: number) => emit(L, pts[e0 * 2]!, pts[e0 * 2 + 1]!, pts[e1 * 2]!, pts[e1 * 2 + 1]!);
        if (has.length === 2) seg(has[0]!, has[1]!);
        else if (has.length === 4) {
          const centre = (v0 + v1 + v2 + v3) / 4;
          if (centre < L === v0 < L) {
            // v0 and v2 join through the centre: cut off the corners v1 and v3
            seg(0, 1);
            seg(2, 3);
          } else {
            seg(3, 0);
            seg(1, 2);
          }
        }
      }
    }
}

/** The nearest point to (px, py) on a set of segments, and its distance. */
export function nearest(segs: Seg[], px: number, py: number) {
  let best = Infinity;
  let bx = px;
  let by = py;
  for (const [x0, y0, x1, y1] of segs) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = dx * dx + dy * dy;
    const t = len > 0 ? Math.min(1, Math.max(0, ((px - x0) * dx + (py - y0) * dy) / len)) : 0;
    const x = x0 + dx * t;
    const y = y0 + dy * t;
    const d = Math.hypot(px - x, py - y);
    if (d < best) {
      best = d;
      bx = x;
      by = y;
    }
  }
  return { d: best, x: bx, y: by };
}

/**
 * The nearest point of the zero level, measured rather than trusted. The
 * outline traced on the stage's grid cuts corners by up to a pixel, so the
 * closest stretches of it are traced again on a grid of `fine` px in a small
 * window around each, and the nearest point is taken from those.
 */
export function nearestEdge(segs: Seg[], f: (x: number, y: number) => number, px: number, py: number, coarse: number, fine = 0.25) {
  const first = nearest(segs, px, py);
  if (!Number.isFinite(first.d)) return first;
  // candidates: the closest points of distinct stretches within a grid step of the best
  const near: { d: number; x: number; y: number }[] = [];
  for (const s of segs) {
    const c = nearest([s], px, py);
    if (c.d <= first.d + 2 * coarse) near.push(c);
  }
  near.sort((p, q) => p.d - q.d);
  const reach = 2 * coarse;
  const picked: { x: number; y: number }[] = [];
  for (const c of near) {
    if (picked.length >= 8) break;
    if (picked.every((q) => Math.hypot(q.x - c.x, q.y - c.y) > reach)) picked.push(c);
  }
  let best = { d: Infinity, x: first.x, y: first.y };
  for (const c of picked) {
    const x0 = c.x - reach;
    const y0 = c.y - reach;
    const g = sample(2 * reach, 2 * reach, fine, (x, y) => f(x0 + x, y0 + y));
    const local: Seg[] = [];
    contours(g, 0, 0, (_L, ax, ay, bx, by) => local.push([x0 + ax, y0 + ay, x0 + bx, y0 + by]));
    const r = nearest(local, px, py);
    if (r.d < best.d) best = r;
  }
  return Number.isFinite(best.d) ? best : first;
}
