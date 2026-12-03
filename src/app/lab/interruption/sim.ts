import { Spring, type SpringConfig } from "@/lib/spring";

/**
 * One tween and one spring chasing the same target, on one clock. Positions
 * are in percent of the track (0 to 100), velocities in percent per second.
 */

export type Ease = "ease-in-out" | "ease-out" | "linear";

export const EASES: Record<Ease, readonly [number, number, number, number]> = {
  "ease-in-out": [0.42, 0, 0.58, 1],
  "ease-out": [0, 0, 0.58, 1],
  linear: [0, 0, 1, 1],
};

/** A CSS cubic-bezier as a function of progress, solved for x by bisection. */
function bezier([x1, y1, x2, y2]: readonly [number, number, number, number]) {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const X = (s: number) => ((ax * s + bx) * s + cx) * s;
  const Y = (s: number) => ((ay * s + by) * s + cy) * s;
  return (u: number) => {
    if (u <= 0) return 0;
    if (u >= 1) return 1;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (X(mid) < u) lo = mid;
      else hi = mid;
    }
    return Y((lo + hi) / 2);
  };
}

const curves = Object.fromEntries(Object.entries(EASES).map(([k, v]) => [k, bezier(v)])) as Record<Ease, (u: number) => number>;

/** The easing's slope at progress u: one-sided at the ends, central inside. */
export function slope(ease: Ease, u: number) {
  const E = curves[ease];
  const h = 1e-4;
  if (u < h) return (E(h) - E(0)) / h;
  if (u > 1 - h) return (E(1) - E(1 - h)) / h;
  return (E(u + h) - E(u - h)) / (2 * h);
}

type Segment = { from: number; to: number; start: number; dur: number; ease: Ease };
export type Sample = { t: number; tv: number; sv: number };
export type Retarget = { t: number; target: number; from: number; tvBefore: number; tvAfter: number; svBefore: number; svAfter: number };

export class Sim {
  t = 0;
  seg: Segment;
  spring: Spring;
  springMoving = false;
  samples: Sample[] = [];
  events: Retarget[] = [];
  /** Scripted retargets (the example), consumed at their exact time. */
  queue: { at: number; target: number }[] = [];
  dur: number;
  ease: Ease;
  /** Where the episode started, so the same retargets can be run again with other settings. */
  origin: number;
  /** The worked example, or retargets made by the visitor. */
  script: "example" | "visitor" = "visitor";

  constructor(at: number, cfg: SpringConfig, dur: number, ease: Ease) {
    this.spring = new Spring(at, cfg);
    this.dur = dur;
    this.ease = ease;
    this.seg = { from: at, to: at, start: 0, dur, ease };
    this.origin = at;
  }

  /** The tween's position and velocity at time t. */
  tween(t = this.t) {
    const { from, to, start, dur, ease } = this.seg;
    const u = Math.min(1, Math.max(0, (t - start) / dur));
    const x = from + (to - from) * curves[ease](u);
    const v = u >= 1 ? 0 : ((to - from) * slope(ease, u)) / dur;
    return { x, v };
  }

  get tweenDone() {
    return this.t - this.seg.start >= this.seg.dur;
  }

  get atRest() {
    return this.tweenDone && !this.springMoving && !this.queue.length;
  }

  /** Clear the plot and start counting from zero, wherever the two are now. */
  newEpisode() {
    const x = this.tween().x;
    this.origin = x;
    this.script = "visitor";
    this.t = 0;
    this.seg = { from: x, to: x, start: 0, dur: this.dur, ease: this.ease };
    this.samples = [{ t: 0, tv: 0, sv: this.spring.velocity }];
    this.events = [];
  }

  /** The click: a new tween from where the old one is, a new target for the spring. */
  retarget(target: number) {
    const before = this.tween();
    const svBefore = this.spring.velocity;
    this.seg = { from: before.x, to: target, start: this.t, dur: this.dur, ease: this.ease };
    const after = this.tween();
    this.spring.target = target;
    this.springMoving = true;
    // the sample before was taken at this same instant: the jump is drawn vertical
    this.samples.push({ t: this.t, tv: after.v, sv: this.spring.velocity });
    this.events.push({ t: this.t, target, from: before.x, tvBefore: before.v, tvAfter: after.v, svBefore, svAfter: this.spring.velocity });
  }

  private advance(dt: number) {
    if (dt <= 0) return;
    this.t += dt;
    this.springMoving = this.spring.step(dt);
    const { v } = this.tween();
    this.samples.push({ t: this.t, tv: v, sv: this.spring.velocity });
  }

  /** Advance dt seconds; returns true if a scripted retarget fired. */
  step(dt: number) {
    let fired = false;
    let left = dt;
    while (this.queue.length && this.queue[0]!.at <= this.t + left) {
      const q = this.queue.shift()!;
      const d = Math.max(0, q.at - this.t);
      this.advance(d);
      left -= d;
      this.retarget(q.target);
      fired = true;
    }
    this.advance(left);
    return fired;
  }

  /** Run to rest at once (reduced motion, the first state). */
  finish() {
    for (let i = 0; i < 2400 && !this.atRest; i++) this.step(1 / 120);
  }

}

/** The worked example: off to 50, then sent on to 100 halfway through the tween, while both are moving fast. */
export const EXAMPLE = [
  { at: 0, target: 50 },
  { at: 0.3, target: 100 },
];

export function example(cfg: SpringConfig, dur: number, ease: Ease, run: boolean) {
  const sim = new Sim(0, cfg, dur, ease);
  sim.newEpisode();
  sim.queue = EXAMPLE.map((e) => ({ ...e, at: e.at * (dur / 0.6) }));
  sim.script = "example";
  sim.step(0);
  if (run) sim.finish();
  return sim;
}

/** The same episode, the same retargets at the same instants, with other settings: computed to rest at once. */
export function rerun(old: Sim, cfg: SpringConfig, dur: number, ease: Ease) {
  if (old.script === "example") return example(cfg, dur, ease, true);
  const sim = new Sim(old.origin, cfg, dur, ease);
  sim.newEpisode();
  sim.queue = old.events.map((e) => ({ at: e.t, target: e.target }));
  sim.step(0);
  sim.finish();
  return sim;
}
