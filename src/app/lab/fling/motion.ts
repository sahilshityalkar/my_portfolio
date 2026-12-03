/**
 * A fling in three parts: a velocity estimated from the pointer's last
 * samples, a projected stop from exponential friction, and a glide that
 * lands on the chosen item. Positions in CSS pixels, time in seconds.
 */

export type PointerSample = { t: number; x: number };

/** How far back from the release the estimate looks. */
export const WINDOW = 0.1;

/** Least-squares slope of position over time for the samples in the last WINDOW before release. */
export function estimate(samples: PointerSample[], release: number) {
  const use = samples.filter((s) => s.t >= release - WINDOW && s.t <= release);
  if (use.length < 2) return { v: 0, n: use.length, span: 0 };
  const mt = use.reduce((a, s) => a + s.t, 0) / use.length;
  const mx = use.reduce((a, s) => a + s.x, 0) / use.length;
  let num = 0;
  let den = 0;
  for (const s of use) {
    num += (s.t - mt) * (s.x - mx);
    den += (s.t - mt) ** 2;
  }
  return { v: den > 0 ? num / den : 0, n: use.length, span: use.at(-1)!.t - use[0]!.t };
}

/** The time constant of a per-millisecond deceleration rate: v(t) = v0 · rate^(t in ms). */
export const tauOf = (rate: number) => -0.001 / Math.log(rate);

export type Glide = {
  x0: number;
  v0: number;
  /** Where free friction would stop. */
  free: number;
  /** Where it actually stops. */
  to: number;
  tau0: number;
  /** The decay used: tau0 rescaled so the stop lands on `to`. */
  tau: number;
  /** "friction": exponential decay; "spring": a slow or backward release, settled by a critically damped spring. */
  mode: "friction" | "spring" | "none";
  omega: number;
  end: number;
};

const OMEGA = 14;

export function at(g: Glide, t: number) {
  if (g.mode === "none" || t >= g.end) return { x: g.to, v: 0 };
  if (g.mode === "friction") {
    const e = Math.exp(-t / g.tau);
    return { x: g.to - (g.to - g.x0) * e, v: g.v0 * e };
  }
  const a = g.x0 - g.to;
  const b = g.v0 + g.omega * a;
  const e = Math.exp(-g.omega * t);
  return { x: g.to + (a + b * t) * e, v: (b - g.omega * (a + b * t)) * e };
}

/** Plan the glide from x0 at v0 to a stop chosen by `pick` from the free projection. */
export function plan(x0: number, v0: number, tau0: number, pick: (free: number) => number): Glide {
  const free = x0 + v0 * tau0;
  const to = pick(free);
  const d = to - x0;
  const base = { x0, v0, free, to, tau0, tau: tau0, omega: OMEGA };
  if (Math.abs(d) < 0.25 && Math.abs(v0) < 5) return { ...base, mode: "none", end: 0 };
  const tau = v0 !== 0 ? d / v0 : -1;
  if (tau >= 0.4 * tau0 && tau <= 2.5 * tau0) {
    // both the gap and the speed decay by e^(-t/tau): done when both are below a quarter pixel and 5px/s
    const end = tau * Math.log(Math.max(1, Math.abs(d) / 0.25, Math.abs(v0) / 5));
    return { ...base, tau, mode: "friction", end };
  }
  const g: Glide = { ...base, mode: "spring", end: 6 };
  for (let t = 0; t < 6; t += 1 / 240) {
    const s = at(g, t);
    if (Math.abs(s.x - to) < 0.25 && Math.abs(s.v) < 5) {
      g.end = t;
      break;
    }
  }
  return g;
}
