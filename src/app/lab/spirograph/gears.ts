/**
 * The arithmetic of a spirograph: a wheel of r teeth rolling inside a ring of
 * R teeth. Radii are proportional to tooth counts (the teeth share one pitch),
 * so every length here is in teeth, and the ring's radius is R.
 */

/** Euclid's algorithm, with every division kept so the page can show its working. */
export function euclid(a: number, b: number) {
  const steps: { a: number; b: number; q: number; r: number }[] = [];
  let x = Math.max(a, b);
  let y = Math.min(a, b);
  while (y > 0) {
    const q = Math.floor(x / y);
    const r = x - q * y;
    steps.push({ a: x, b: y, q, r });
    x = y;
    y = r;
  }
  return { gcd: x, steps };
}

export type Gears = {
  R: number;
  r: number;
  /** Pen hole distance from the wheel's centre, as a fraction of its radius. */
  d: number;
};

/** What the gcd decides: how many laps the wheel makes before the pen is back where it started, and more. */
export function counts({ R, r }: Gears) {
  const { gcd, steps } = euclid(R, r);
  return {
    gcd,
    steps,
    laps: r / gcd,
    points: R / gcd,
    /** Turns of the wheel about its own centre, measured against the page. */
    spins: (R - r) / gcd,
    teeth: (R * r) / gcd,
  };
}

/** The wheel's centre and its own rotation when its centre has gone `t` radians round the ring. */
export function wheelAt({ R, r }: Gears, t: number) {
  return { cx: (R - r) * Math.cos(t), cy: (R - r) * Math.sin(t), phi: (-(R - r) / r) * t };
}

/** The pen when the wheel's centre has gone `t` radians round the ring. */
export function penAt(g: Gears, t: number) {
  const { cx, cy, phi } = wheelAt(g, t);
  return { x: cx + g.d * g.r * Math.cos(phi), y: cy + g.d * g.r * Math.sin(phi) };
}

/** The whole curve, sampled finely enough that the fastest part still draws smooth. */
export function trace(g: Gears, laps: number) {
  const perLap = Math.ceil(360 * Math.max(1, (g.R - g.r) / g.r));
  const n = laps * perLap;
  const T = 2 * Math.PI * laps;
  const pts = new Float64Array((n + 1) * 2);
  for (let i = 0; i <= n; i++) {
    const p = penAt(g, (i / n) * T);
    pts[i * 2] = p.x;
    pts[i * 2 + 1] = p.y;
  }
  return { pts, n, T };
}
