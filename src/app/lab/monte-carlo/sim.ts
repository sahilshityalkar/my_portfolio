/**
 * The sampler, as plain immutable values: every step returns a new state, so
 * React can hold it and the first render on the server and in the browser
 * agree. The random generator is mulberry32 (the kit's), written out here
 * because the state has to carry the generator's position, not a closure.
 */

export const MAX = 1_000_000;
/** One standard deviation of a single sample's estimate of pi: 4 × √(p(1 − p)), p = π ÷ 4. */
export const SIGMA = 4 * Math.sqrt((Math.PI / 4) * (1 - Math.PI / 4));
/** The two-sided 95% normal quantile. */
export const Z95 = 1.959964;

export type Sim = {
  seed: number;
  /** mulberry32's state after the last draw. */
  a: number;
  n: number;
  k: number;
  /** Checkpoints of the run so far, flat: n, estimate, n, estimate... */
  trace: number[];
  nextCheck: number;
};

function draw(a: number): [number, number] {
  a = (a + 0x6d2b79f5) >>> 0;
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, a];
}

export const start = (seed: number): Sim => ({ seed, a: seed >>> 0, n: 0, k: 0, trace: [], nextCheck: 1 });

/** Draw `count` more points (up to MAX) and record checkpoints about 2% apart in n. */
export function advance(sim: Sim, count: number): Sim {
  let { a, n, k, nextCheck } = sim;
  const add: number[] = [];
  const end = Math.min(MAX, n + count);
  while (n < end) {
    let x: number;
    let y: number;
    [x, a] = draw(a);
    [y, a] = draw(a);
    n++;
    if (x * x + y * y <= 1) k++;
    if (n >= nextCheck) {
      nextCheck = Math.max(n + 1, Math.ceil(n * 1.02));
      add.push(n, (4 * k) / n);
    }
  }
  // the plot joins the last checkpoint to the current n itself, so nothing provisional is stored
  return { seed: sim.seed, a, n, k, trace: add.length ? sim.trace.concat(add) : sim.trace, nextCheck };
}

/** The first `count` points of a seed, as x, y pairs: the same draws the run used. */
export function points(seed: number, count: number): Float32Array {
  const out = new Float32Array(count * 2);
  let a = seed >>> 0;
  for (let i = 0; i < count * 2; i++) [out[i], a] = draw(a);
  return out;
}

/** Half the width of the 95% band around pi after n points. */
export const band = (n: number) => (Z95 * SIGMA) / Math.sqrt(n);
