/**
 * cubic-bezier(x1, y1, x2, y2) as a browser evaluates it. The curve runs from
 * (0, 0) to (1, 1); x and y are both cubics in a hidden parameter s. To get
 * the progress at time x, solve x(s) = x for s (Newton, then bisection), then
 * read y(s).
 */

export type Curve = readonly [x1: number, y1: number, x2: number, y2: number];

type Poly = { a: number; b: number; c: number };

/** Coefficients of 3p1 s (1 - s)^2 + 3p2 s^2 (1 - s) + s^3, as a s^3 + b s^2 + c s. */
function poly(p1: number, p2: number): Poly {
  const c = 3 * p1;
  const b = 3 * (p2 - p1) - c;
  return { a: 1 - c - b, b, c };
}

const at = ({ a, b, c }: Poly, s: number) => ((a * s + b) * s + c) * s;
const slope = ({ a, b, c }: Poly, s: number) => (3 * a * s + 2 * b) * s + c;

export function bezier(curve: Curve) {
  const [x1, y1, x2, y2] = curve;
  const px = poly(x1, x2);
  const py = poly(y1, y2);

  /** The parameter s at which the curve reaches time x. */
  const solve = (x: number) => {
    let s = x;
    for (let i = 0; i < 8; i++) {
      const err = at(px, s) - x;
      if (Math.abs(err) < 1e-7 && s >= 0 && s <= 1) return s;
      const d = slope(px, s);
      if (Math.abs(d) < 1e-6) break;
      s -= err / d;
    }
    // Newton stalled on a flat stretch: bisect, which always converges
    let lo = 0;
    let hi = 1;
    s = x;
    if (s <= lo) return lo;
    if (s >= hi) return hi;
    while (hi - lo > 1e-7) {
      const v = at(px, s);
      if (Math.abs(v - x) < 1e-7) return s;
      if (x > v) lo = s;
      else hi = s;
      s = (lo + hi) / 2;
    }
    return s;
  };

  return {
    /** Point on the curve at parameter s. */
    point: (s: number) => ({ x: at(px, s), y: at(py, s) }),
    /** Progress at time x (0 to 1). */
    progress: (x: number) => at(py, solve(Math.min(1, Math.max(0, x)))),
    /** Speed at time x, as a multiple of linear (dy/dx). Infinity where the curve is vertical. */
    speed: (x: number) => {
      const s = solve(Math.min(1, Math.max(0, x)));
      const dx = slope(px, s);
      const dy = slope(py, s);
      if (Math.abs(dx) < 1e-9) return dy === 0 ? 0 : Math.sign(dy) * Infinity;
      return dy / dx;
    },
  };
}

export type Character = {
  /** Progress at half the duration. */
  half: number;
  /** Highest speed, a multiple of linear, and the time it happens. */
  peak: number;
  peakAt: number;
  /** How far past 1 and below 0 the progress goes. */
  over: number;
  under: number;
};

/** Measured by sampling the curve, not looked up. */
export function character(curve: Curve): Character {
  const b = bezier(curve);
  let peak = -Infinity;
  let peakAt = 0;
  const N = 1000;
  for (let i = 0; i <= N; i++) {
    // the end points can be 0/0; step just inside them
    const x = Math.min(1 - 1e-4, Math.max(1e-4, i / N));
    const v = Math.abs(b.speed(x));
    if (v > peak) {
      peak = v;
      peakAt = x;
    }
  }
  let hi = 1;
  let lo = 0;
  for (let i = 0; i <= N; i++) {
    const { y } = b.point(i / N);
    hi = Math.max(hi, y);
    lo = Math.min(lo, y);
  }
  return { half: b.progress(0.5), peak, peakAt, over: hi - 1, under: -lo };
}
