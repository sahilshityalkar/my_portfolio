import { rng } from "@/lab/kit";

/**
 * The sample series and the two filters. The series is a known signal plus
 * seeded noise, so the page can say exactly how much of each line is lag
 * and how much is leftover noise. Everything here is pure.
 */

export const LEN = 300;
export const STEP_AT = 90;
const WAVE_AT = 170;

/** The signal under the noise: a flat start, a step up, then a slow wave. */
export function signal(): Float64Array {
  const out = new Float64Array(LEN);
  for (let t = 0; t < LEN; t++) {
    out[t] = t < STEP_AT ? 30 : t < WAVE_AT ? 60 : 60 + 16 * Math.sin((2 * Math.PI * (t - WAVE_AT)) / 80);
  }
  return out;
}

/** Unit normal noise, one draw per sample, fixed by the seed. */
export function unitNoise(seed: number): Float64Array {
  const r = rng(seed * 2654435761);
  const out = new Float64Array(LEN);
  for (let t = 0; t < LEN; t++) {
    const u = 1 - r();
    const v = r();
    out[t] = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  return out;
}

/** The trailing simple moving average: the mean of the last n samples. NaN until n samples exist. */
export function sma(x: ArrayLike<number>, n: number): Float64Array {
  const out = new Float64Array(x.length).fill(NaN);
  let sum = 0;
  for (let t = 0; t < x.length; t++) {
    sum += x[t]!;
    if (t >= n) sum -= x[t - n]!;
    if (t >= n - 1) out[t] = sum / n;
  }
  return out;
}

/** The exponential moving average with weight alpha, started on the first sample. */
export function ema(x: ArrayLike<number>, alpha: number): Float64Array {
  const out = new Float64Array(x.length);
  let e = x[0]!;
  for (let t = 0; t < x.length; t++) {
    e = t ? alpha * x[t]! + (1 - alpha) * e : e;
    out[t] = e;
  }
  return out;
}

/** The weight that gives an EMA the same mean delay as an n-sample SMA. */
export const alphaFor = (n: number) => 2 / (n + 1);

/** Each filter's response to a clean step from 0 to 1 at sample 0, for samples -pre to len. */
export function stepResponse(n: number, len: number, pre = 4) {
  const x = Array.from({ length: pre + len + 1 }, (_, i) => (i >= pre ? 1 : 0));
  // the SMA starts from a settled 0, as if the flat part ran forever
  const padded = [...new Array<number>(n).fill(0), ...x];
  const s = Array.from(sma(padded, n).subarray(n));
  const e = Array.from(ema(x, alphaFor(n)));
  return { pre, s, e };
}

/** The first sample after the step at which a response reaches the share p of it. */
export function reach(resp: number[], pre: number, p: number) {
  for (let i = pre; i < resp.length; i++) if (resp[i]! >= p - 1e-12) return i - pre;
  return Infinity;
}

/** Standard deviation over the samples that are numbers. */
export function sd(x: ArrayLike<number>, from = 0) {
  let n = 0;
  let m = 0;
  let q = 0;
  for (let t = from; t < x.length; t++) {
    const v = x[t]!;
    if (Number.isNaN(v)) continue;
    n++;
    const d = v - m;
    m += d / n;
    q += d * (v - m);
  }
  return n > 1 ? Math.sqrt(q / (n - 1)) : 0;
}

/**
 * A filter's mean delay, measured rather than quoted: feed it one impulse
 * after n quiet samples and take the centroid of what comes out, in samples.
 */
export function meanDelay(filter: (x: Float64Array) => Float64Array, n: number, alpha: number) {
  // long enough for the exponential tail to fall below a billionth
  const tail = Math.ceil(Math.log(1e-9) / Math.log(1 - alpha)) + n;
  const x = new Float64Array(n + tail);
  x[n] = 1;
  const r = filter(x);
  let w = 0;
  let m = 0;
  for (let k = 0; n + k < r.length; k++) {
    const v = r[n + k]!;
    if (Number.isNaN(v)) continue;
    w += v;
    m += k * v;
  }
  return m / w;
}
