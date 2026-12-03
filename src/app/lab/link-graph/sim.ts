/**
 * A small force simulation in the manner of d3-force: link springs, a
 * many-body repulsion between every pair, and a pull to the centre, cooled
 * by an `alpha` that decays toward zero over about 300 ticks.
 */

export type Body = { x: number; y: number; vx: number; vy: number; fx: number | null; fy: number | null };
export type Spring = { s: number; t: number; strength: number; bias: number };

/** Rest length of a link, strength of the repulsion (negative pushes apart), and a weak pull toward the centre on each axis. */
export type Params = { distance: number; charge: number; gx: number; gy: number };

export const ALPHA_MIN = 0.001;
const ALPHA_DECAY = 1 - ALPHA_MIN ** (1 / 300);
const VELOCITY_DECAY = 0.4;

/** Start on a phyllotaxis spiral (as d3 does): spread out, deterministic, no two bodies on one spot. */
export function seed(n: number): Body[] {
  const angle = Math.PI * (3 - Math.sqrt(5));
  return Array.from({ length: n }, (_, i) => {
    const r = 10 * Math.sqrt(0.5 + i);
    return { x: r * Math.cos(i * angle), y: r * Math.sin(i * angle), vx: 0, vy: 0, fx: null, fy: null };
  });
}

/** Springs for undirected pairs. A spring between busy bodies is weaker, so hubs do not dominate. */
export function springs(n: number, pairs: [number, number][]): Spring[] {
  const count = new Array<number>(n).fill(0);
  for (const [a, b] of pairs) {
    count[a]!++;
    count[b]!++;
  }
  return pairs.map(([s, t]) => ({
    s,
    t,
    strength: 1 / Math.min(count[s]!, count[t]!),
    bias: count[s]! / (count[s]! + count[t]!),
  }));
}

export function tick(bodies: Body[], links: Spring[], p: Params, alpha: number) {
  const n = bodies.length;
  // links: pull each pair toward the rest length, the busier end moving less
  for (const l of links) {
    const s = bodies[l.s]!;
    const t = bodies[l.t]!;
    let dx = t.x + t.vx - s.x - s.vx || 1e-6;
    let dy = t.y + t.vy - s.y - s.vy || 1e-6;
    const d = Math.sqrt(dx * dx + dy * dy);
    const k = ((d - p.distance) / d) * alpha * l.strength;
    dx *= k;
    dy *= k;
    t.vx -= dx * l.bias;
    t.vy -= dy * l.bias;
    s.vx += dx * (1 - l.bias);
    s.vy += dy * (1 - l.bias);
  }
  // many-body: every pair pushes apart with a force that falls with distance (exact, n is small)
  for (let i = 0; i < n; i++) {
    const a = bodies[i]!;
    for (let j = i + 1; j < n; j++) {
      const b = bodies[j]!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = Math.max(dx * dx + dy * dy, 1);
      const w = (p.charge * alpha) / d2;
      a.vx += dx * w;
      a.vy += dy * w;
      b.vx -= dx * w;
      b.vy -= dy * w;
    }
  }
  // a weak pull toward the centre, stronger on the canvas's short axis, so the drawing takes the canvas's shape
  for (const b of bodies) {
    b.vx -= b.x * p.gx * alpha;
    b.vy -= b.y * p.gy * alpha;
  }
  let cx = 0;
  let cy = 0;
  for (const b of bodies) {
    if (b.fx !== null && b.fy !== null) {
      b.x = b.fx;
      b.y = b.fy;
      b.vx = b.vy = 0;
    } else {
      b.vx *= 1 - VELOCITY_DECAY;
      b.vy *= 1 - VELOCITY_DECAY;
      b.x += b.vx;
      b.y += b.vy;
    }
    cx += b.x;
    cy += b.y;
  }
  // centring moves everyone by the same amount, so it never changes the shape; skipped while a body is held
  if (!bodies.some((b) => b.fx !== null)) {
    cx /= n;
    cy /= n;
    for (const b of bodies) {
      b.x -= cx;
      b.y -= cy;
    }
  }
}

export const cool = (alpha: number, target: number) => alpha + (target - alpha) * ALPHA_DECAY;

/** Hold a body at a point; the simulation leaves it there until it is released. */
export function pin(b: Body, x: number, y: number) {
  b.fx = b.x = x;
  b.fy = b.y = y;
  b.vx = b.vy = 0;
}

export function unpin(b: Body) {
  b.fx = null;
  b.fy = null;
}
