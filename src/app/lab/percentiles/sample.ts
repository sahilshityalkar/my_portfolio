import { rng } from "@/lab/kit";

/**
 * A simulated latency sample: most requests take the fast path (a log-normal
 * around FAST_MEDIAN), a share of them take a slow path (a cache miss, a
 * retry, a pause) that is log-normal around a much larger median.
 */

export const N = 20000;
export const FAST_MEDIAN = 48; // ms
export const FAST_SIGMA = 0.45;
export const SLOW_SIGMA = 0.35;

/** The random draws, fixed per seed: one uniform to pick the path, one standard normal for the spread. */
export function draws(seed: number) {
  const r = rng(seed);
  const pick = new Float64Array(N);
  const z = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    pick[i] = r();
    // Box and Muller: two uniforms to one standard normal
    const u = Math.max(1e-12, r());
    const v = r();
    z[i] = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  return { pick, z };
}

/**
 * The latencies for a slow share and a slow median, sorted. The same draws
 * are reused, so moving a slider moves requests rather than reshuffling them.
 */
export function latencies({ pick, z }: ReturnType<typeof draws>, slowShare: number, slowMedian: number) {
  const out = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const slow = pick[i]! < slowShare;
    out[i] = slow ? slowMedian * Math.exp(SLOW_SIGMA * z[i]!) : FAST_MEDIAN * Math.exp(FAST_SIGMA * z[i]!);
  }
  return out.sort();
}

/** Nearest-rank percentile: the smallest value with at least p of the sample at or below it. */
export function percentile(sorted: Float64Array, p: number) {
  const k = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1));
  return sorted[k]!;
}

/** The share of the sample strictly below v (binary search on the sorted sample). */
export function shareBelow(sorted: Float64Array, v: number) {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (sorted[m]! < v) lo = m + 1;
    else hi = m;
  }
  return lo / sorted.length;
}

export function stats(sorted: Float64Array) {
  let sum = 0;
  for (let i = 0; i < sorted.length; i++) sum += sorted[i]!;
  const mean = sum / sorted.length;
  // the time spent by the slowest 1% of requests, as a share of all the time spent
  let tail = 0;
  const from = sorted.length - Math.ceil(sorted.length * 0.01);
  for (let i = from; i < sorted.length; i++) tail += sorted[i]!;
  return {
    mean,
    p50: percentile(sorted, 0.5),
    p95: percentile(sorted, 0.95),
    p99: percentile(sorted, 0.99),
    p999: percentile(sorted, 0.999),
    max: sorted[sorted.length - 1]!,
    belowMean: shareBelow(sorted, mean),
    tailShare: tail / sum,
  };
}

/** Milliseconds as the page prints them: whole ms below a second, seconds with two places above. */
export function ms(v: number) {
  return v < 1000 ? `${Math.round(v)} ms` : `${(v / 1000).toFixed(2)} s`;
}
