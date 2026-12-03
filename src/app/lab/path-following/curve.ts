/**
 * A path of cubic Bézier segments joined end to end: points 0, 3, 6... are
 * anchors on the curve, the two between each pair are its handles. The
 * global parameter u runs from 0 to 1 and gives each segment an equal share,
 * which is what "by parameter" means for a path: segment floor(u * n) at
 * local t = u * n - floor(u * n).
 */
export type Pt = { x: number; y: number };

export const segments = (pts: Pt[]) => Math.max(0, Math.floor((pts.length - 1) / 3));

function local(pts: Pt[], u: number) {
  const n = segments(pts);
  const g = Math.min(Math.max(u, 0), 1) * n;
  const k = Math.min(n - 1, Math.floor(g));
  return { k, t: g - k, c: [pts[3 * k]!, pts[3 * k + 1]!, pts[3 * k + 2]!, pts[3 * k + 3]!] as const };
}

/** The point at global parameter u, from the Bernstein form. */
export function pointAt(pts: Pt[], u: number): Pt {
  const { t, c } = local(pts, u);
  const s = 1 - t;
  const a = s * s * s;
  const b = 3 * s * s * t;
  const d = 3 * s * t * t;
  const e = t * t * t;
  return { x: a * c[0].x + b * c[1].x + d * c[2].x + e * c[3].x, y: a * c[0].y + b * c[1].y + d * c[2].y + e * c[3].y };
}

/** dB/dt of the segment that holds u, in pixels per unit of local t. */
export function derivAt(pts: Pt[], u: number): Pt {
  const { t, c } = local(pts, u);
  const s = 1 - t;
  const a = 3 * s * s;
  const b = 6 * s * t;
  const d = 3 * t * t;
  return {
    x: a * (c[1].x - c[0].x) + b * (c[2].x - c[1].x) + d * (c[3].x - c[2].x),
    y: a * (c[1].y - c[0].y) + b * (c[2].y - c[1].y) + d * (c[3].y - c[2].y),
  };
}

/** The unit normal at u (the tangent turned a quarter clockwise on screen). */
export function normalAt(pts: Pt[], u: number): Pt {
  const d = derivAt(pts, u);
  const m = Math.hypot(d.x, d.y);
  if (m < 1e-9) {
    // a zero-length handle: take the direction toward the next point instead
    const a = pointAt(pts, Math.max(0, u - 1e-3));
    const b = pointAt(pts, Math.min(1, u + 1e-3));
    const mm = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: -(b.y - a.y) / mm, y: (b.x - a.x) / mm };
  }
  return { x: -d.y / m, y: d.x / m };
}

/**
 * Arc length against u, sampled: SAMPLES chords per segment, summed. With a
 * few hundred chords per segment the sum is within a hundredth of a pixel of
 * the true length for curves of this size.
 */
export type Table = { u: Float64Array; s: Float64Array; length: number; segLengths: number[] };
const SAMPLES = 400;

export function table(pts: Pt[]): Table {
  const n = segments(pts);
  const count = n * SAMPLES + 1;
  const u = new Float64Array(count);
  const s = new Float64Array(count);
  const segLengths: number[] = [];
  let prev = pts[0]!;
  let acc = 0;
  let segStart = 0;
  for (let i = 1; i < count; i++) {
    u[i] = i / (count - 1);
    // the last sample of each segment is its own end point, not the next segment's start
    const p = pointAt(pts, i % SAMPLES === 0 ? u[i]! - 1e-12 : u[i]!);
    acc += Math.hypot(p.x - prev.x, p.y - prev.y);
    s[i] = acc;
    prev = p;
    if (i % SAMPLES === 0) {
      segLengths.push(acc - segStart);
      segStart = acc;
    }
  }
  return { u, s, length: acc, segLengths };
}

/** Length along the path from the start to parameter u. */
export function lengthAt(tb: Table, u: number) {
  const f = Math.min(Math.max(u, 0), 1) * (tb.u.length - 1);
  const i = Math.min(tb.u.length - 2, Math.floor(f));
  return tb.s[i]! + (tb.s[i + 1]! - tb.s[i]!) * (f - i);
}

/** The parameter u at which the path has covered length s: bisection on the table. */
export function uAtLength(tb: Table, len: number) {
  const target = Math.min(Math.max(len, 0), tb.length);
  let lo = 0;
  let hi = tb.s.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (tb.s[mid]! < target) lo = mid;
    else hi = mid;
  }
  const span = tb.s[hi]! - tb.s[lo]!;
  const f = span > 0 ? (target - tb.s[lo]!) / span : 0;
  return tb.u[lo]! + (tb.u[hi]! - tb.u[lo]!) * f;
}

/** The d attribute for the path, rounded to hundredths of a pixel. */
export function pathD(pts: Pt[]) {
  const f = (v: number) => Math.round(v * 100) / 100;
  let d = `M${f(pts[0]!.x)},${f(pts[0]!.y)}`;
  for (let k = 0; k < segments(pts); k++) {
    const [a, b, c] = [pts[3 * k + 1]!, pts[3 * k + 2]!, pts[3 * k + 3]!];
    d += ` C${f(a.x)},${f(a.y)} ${f(b.x)},${f(b.y)} ${f(c.x)},${f(c.y)}`;
  }
  return d;
}
