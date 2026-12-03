/**
 * Two gratings and the fringes between them. A grating is a phase function:
 * its dark lines sit where the phase is a whole number, each half a period
 * wide. Where the phases of A and B differ by a whole number their lines
 * coincide and half the sheet is covered; where they differ by a half, the
 * lines of B fill the gaps of A and the sheet is covered completely. So the
 * fringes are the level lines of the phase difference, and their frequency is
 * the difference of the two gratings' frequencies.
 */

export type Kind = "lines" | "circles";

export type Pt = { x: number; y: number };

export type Setup = {
  kind: Kind;
  /** Period of A and of B, in px. */
  p1: number;
  p2: number;
  /** Rotation of B against A, radians (lines only). */
  alpha: number;
  /** Shift of B from A, px. */
  o: Pt;
  /** A's origin: the stage centre. */
  c: Pt;
};

/** Phase of A and of B at (x, y), in periods. */
export function phases(s: Setup, x: number, y: number): [number, number] {
  const ax = x - s.c.x;
  const ay = y - s.c.y;
  const bx = ax - s.o.x;
  const by = ay - s.o.y;
  if (s.kind === "lines") return [ax / s.p1, (bx * Math.cos(s.alpha) + by * Math.sin(s.alpha)) / s.p2];
  return [Math.hypot(ax, ay) / s.p1, Math.hypot(bx, by) / s.p2];
}

/** Frequency vectors (cycles per px) of A and B, and the beat between them, with the fringe period. */
export function beat(s: Setup) {
  // lines: the normals. circles: radial frequencies along the ray from A's centre away from B,
  // where both radii grow together and the local frequencies are exactly 1/p1 and 1/p2
  const dir = s.kind === "lines" ? { x: 1, y: 0 } : rayDir(s);
  const k1 = { x: dir.x / s.p1, y: dir.y / s.p1 };
  const k2 = s.kind === "lines" ? { x: Math.cos(s.alpha) / s.p2, y: Math.sin(s.alpha) / s.p2 } : { x: dir.x / s.p2, y: dir.y / s.p2 };
  const g = { x: k1.x - k2.x, y: k1.y - k2.y };
  const m = Math.hypot(g.x, g.y);
  return { k1, k2, g, m, P: m > 1e-7 ? 1 / m : Infinity, dir };
}

/** The ray from A's centre pointing away from B's centre (or to the right when they coincide). */
export function rayDir(s: Setup): Pt {
  const d = Math.hypot(s.o.x, s.o.y);
  return d < 1e-6 ? { x: 1, y: 0 } : { x: -s.o.x / d, y: -s.o.y / d };
}

/** Add a grating's dark lines to a path, for a stroke of width p / 2. */
export function gratingPath(s: Setup, which: "A" | "B", w: number, h: number) {
  const path = new Path2D();
  const p = which === "A" ? s.p1 : s.p2;
  const q = which === "A" ? s.c : { x: s.c.x + s.o.x, y: s.c.y + s.o.y };
  const reach = Math.hypot(w, h);
  if (s.kind === "lines") {
    const a = which === "A" ? 0 : s.alpha;
    const nx = Math.cos(a);
    const ny = Math.sin(a);
    // the stage corners' distances along the normal from q
    const ds = [
      [0, 0],
      [w, 0],
      [0, h],
      [w, h],
    ].map(([x, y]) => (x! - q.x) * nx + (y! - q.y) * ny);
    const n0 = Math.floor(Math.min(...ds) / p) - 1;
    const n1 = Math.ceil(Math.max(...ds) / p) + 1;
    for (let n = n0; n <= n1; n++) {
      const x = q.x + n * p * nx;
      const y = q.y + n * p * ny;
      path.moveTo(x - reach * ny, y + reach * nx);
      path.lineTo(x + reach * ny, y - reach * nx);
    }
    return path;
  }
  // rings: the farthest corner bounds the count, the nearest edge the first ring that shows
  const far = Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => Math.hypot(x! - q.x, y! - q.y)));
  const n1 = Math.ceil(far / p) + 1;
  // ring 0 is the centre dot: a stroke of width p / 2 round a point of radius almost 0 covers radius p / 4
  path.moveTo(q.x + 0.01, q.y);
  path.arc(q.x, q.y, 0.01, 0, Math.PI * 2);
  for (let n = 1; n <= n1; n++) {
    path.moveTo(q.x + n * p, q.y);
    path.arc(q.x, q.y, n * p, 0, Math.PI * 2);
  }
  return path;
}

/**
 * Dark fringe centres: the level lines where the phase difference is n + 1/2.
 * Straight and exact for lines; traced by marching squares for circles.
 */
export function fringePath(s: Setup, w: number, h: number, step = 3) {
  const path = new Path2D();
  const b = beat(s);
  if (s.kind === "lines") {
    if (!isFinite(b.P)) return path;
    const gx = b.g.x / b.m;
    const gy = b.g.y / b.m;
    // phase difference at A's origin
    const [pa, pb] = phases(s, s.c.x, s.c.y);
    const d0 = pa - pb;
    const reach = Math.hypot(w, h);
    const n0 = Math.floor(d0 - reach * b.m) - 1;
    const n1 = Math.ceil(d0 + reach * b.m) + 1;
    if (n1 - n0 > 400) return path;
    for (let n = n0; n <= n1; n++) {
      const t = (n + 0.5 - d0) * b.P;
      const x = s.c.x + t * gx;
      const y = s.c.y + t * gy;
      path.moveTo(x - reach * gy, y + reach * gx);
      path.lineTo(x + reach * gy, y - reach * gx);
    }
    return path;
  }
  const cols = Math.ceil(w / step) + 1;
  const rows = Math.ceil(h / step) + 1;
  const f = new Float64Array(cols * rows);
  let lo = Infinity;
  let hi = -Infinity;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const [pa, pb] = phases(s, i * step, j * step);
      const v = pa - pb;
      f[j * cols + i] = v;
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
  const first = Math.ceil(lo - 0.5);
  const last = Math.floor(hi - 0.5);
  if (last - first > 300) return path;
  for (let n = first; n <= last; n++) {
    const L = n + 0.5;
    for (let j = 0; j < rows - 1; j++)
      for (let i = 0; i < cols - 1; i++) {
        const v0 = f[j * cols + i]!;
        const v1 = f[j * cols + i + 1]!;
        const v2 = f[(j + 1) * cols + i + 1]!;
        const v3 = f[(j + 1) * cols + i]!;
        const x0 = i * step;
        const y0 = j * step;
        // crossings on the four edges, in order top, right, bottom, left
        const pts: [number, number][] = [];
        const edge = (a: number, bb: number, ax: number, ay: number, bx: number, by: number) => {
          if (a < L !== bb < L) {
            const t = (L - a) / (bb - a);
            pts.push([ax + (bx - ax) * t, ay + (by - ay) * t]);
          }
        };
        edge(v0, v1, x0, y0, x0 + step, y0);
        edge(v1, v2, x0 + step, y0, x0 + step, y0 + step);
        edge(v2, v3, x0 + step, y0 + step, x0, y0 + step);
        edge(v3, v0, x0, y0 + step, x0, y0);
        for (let k = 0; k + 1 < pts.length; k += 2) {
          path.moveTo(pts[k]![0], pts[k]![1]);
          path.lineTo(pts[k + 1]![0], pts[k + 1]![1]);
        }
      }
  }
  return path;
}

/**
 * Two neighbouring fringe centres on the arrow, for the dimension drawn on
 * the stage: positions from A's origin along `dir`, in px. Null without
 * fringes or when they fall outside `limit`.
 */
export function fringePair(s: Setup, limit: number): { dir: Pt; t0: number; t1: number } | null {
  const b = beat(s);
  if (!isFinite(b.P) || b.P > limit) return null;
  if (s.kind === "lines") {
    const dir = { x: b.g.x / b.m, y: b.g.y / b.m };
    const [pa, pb] = phases(s, s.c.x, s.c.y);
    const d0 = pa - pb;
    // the fringe just behind the centre, and the next
    const n = Math.floor(d0 - 0.5);
    let t0 = (n + 0.5 - d0) * b.P;
    if (t0 < -b.P / 2) t0 += b.P;
    return { dir, t0, t1: t0 + b.P };
  }
  // along the ray away from B: difference = r (1/p1 - 1/p2) - |o| / p2, linear in r
  const dir = b.dir;
  const d = Math.hypot(s.o.x, s.o.y);
  const rate = 1 / s.p1 - 1 / s.p2;
  const at0 = -d / s.p2;
  // first level n + 1/2 reached for r > 0
  const sgn = Math.sign(rate);
  let n = sgn > 0 ? Math.ceil(at0 - 0.5) : Math.floor(at0 - 0.5);
  let r0 = (n + 0.5 - at0) / rate;
  if (r0 < 1e-6) {
    n += sgn;
    r0 = (n + 0.5 - at0) / rate;
  }
  return { dir, t0: r0, t1: r0 + b.P };
}
