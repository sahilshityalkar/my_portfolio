/**
 * A cubic Bézier curve by De Casteljau's construction: interpolate between
 * neighbouring control points at t, again between those, and again, until
 * one point is left. The same construction splits the curve in two, and
 * splitting is all the arc length needs.
 */

export type Pt = { x: number; y: number };
export type Cubic = [Pt, Pt, Pt, Pt];

const mix = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
export const dist = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y);

/** The construction at t: the three points of the first level, the two of the second, and the point on the curve. */
export function construct(P: Cubic, t: number) {
  const q: [Pt, Pt, Pt] = [mix(P[0], P[1], t), mix(P[1], P[2], t), mix(P[2], P[3], t)];
  const r: [Pt, Pt] = [mix(q[0], q[1], t), mix(q[1], q[2], t)];
  const b = mix(r[0], r[1], t);
  return { q, r, b };
}

export const point = (P: Cubic, t: number) => construct(P, t).b;

/** The two halves at t, read straight off the construction: P0 Q0 R0 B and B R1 Q2 P3. */
export function split(P: Cubic, t: number): [Cubic, Cubic] {
  const { q, r, b } = construct(P, t);
  return [
    [P[0], q[0], r[0], b],
    [b, r[1], q[2], P[3]],
  ];
}

/** The derivative at t is three times the last construction segment, R1 minus R0. */
export function velocity(P: Cubic, t: number): Pt {
  const { r } = construct(P, t);
  return { x: 3 * (r[1].x - r[0].x), y: 3 * (r[1].y - r[0].y) };
}

export const chord = (P: Cubic) => dist(P[0], P[3]);
export const polygon = (P: Cubic) => dist(P[0], P[1]) + dist(P[1], P[2]) + dist(P[2], P[3]);

/**
 * Arc length by Gravesen's method: the curve is never longer than its
 * control polygon nor shorter than its chord, and for a cubic the average of
 * the two is a close estimate. Split in half until the two agree within the
 * tolerance, then add up the pieces.
 */
export function arcLength(P: Cubic, tol = 0.005): { length: number; pieces: number } {
  let pieces = 0;
  const go = (C: Cubic, depth: number): number => {
    const c = chord(C);
    const p = polygon(C);
    if (p - c <= tol || depth >= 18) {
      pieces++;
      return (c + p) / 2;
    }
    const [a, b] = split(C, 0.5);
    return go(a, depth + 1) + go(b, depth + 1);
  };
  return { length: go(P, 0), pieces };
}

/** Length from the start to t: the length of the first half of the split at t. */
export const lengthTo = (P: Cubic, t: number) => (t <= 0 ? 0 : t >= 1 ? arcLength(P).length : arcLength(split(P, t)[0]).length);

/** The t at which the length from the start reaches s, by bisection (length grows with t). */
export function tAtLength(P: Cubic, s: number) {
  let lo = 0;
  let hi = 1;
  for (let k = 0; k < 40; k++) {
    const mid = (lo + hi) / 2;
    if (lengthTo(P, mid) < s) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** The t of the curve point nearest to q: a coarse scan, then a finer one around the best. */
export function nearestT(P: Cubic, q: Pt) {
  let best = 0;
  let bd = Infinity;
  for (let k = 0; k <= 200; k++) {
    const t = k / 200;
    const d = dist(point(P, t), q);
    if (d < bd) {
      bd = d;
      best = t;
    }
  }
  for (let k = -20; k <= 20; k++) {
    const t = Math.min(1, Math.max(0, best + k / 4000));
    const d = dist(point(P, t), q);
    if (d < bd) {
      bd = d;
      best = t;
    }
  }
  return { t: best, d: bd };
}
