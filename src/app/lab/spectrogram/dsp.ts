/**
 * The signal side of the spectrogram: the sample clip (a sweep, two close
 * tones and three clicks), the AnalyserNode's own recipe for one spectrum
 * (Blackman window, FFT, magnitude over N in decibels), the mapping from FFT
 * bins to the rows of the picture, and the two blur widths of the window.
 */

export const RATE = 48000;
export const DURATION = 8; // seconds, the clip and the width of the picture
export const F_MAX = 12000;
export const F_MIN_LOG = 50;
export const DB_LO = -120;
export const DB_HI = -20;

export const SWEEP = { from: 0.5, to: 7.5, f0: 100, f1: 11000, amp: 0.25 };
export const TONES = { from: 0.5, to: 7.5, f: [3000, 3300] as const, amp: 0.05 };
export const CLICKS = [1.5, 3, 4.5] as const;
export const CLICK_AMP = 0.9;
const FADE = 0.02;

export const SIZES = [256, 512, 1024, 2048, 4096, 8192, 16384] as const;
export type Size = (typeof SIZES)[number];
export type Axis = "linear" | "log";

const ramp = (t: number, from: number, to: number) => Math.max(0, Math.min(1, (t - from) / FADE, (to - t) / FADE));

/** One sample of the clip, computed from its formula so any window can be built without the whole clip. */
export function sample(i: number): number {
  const t = i / RATE;
  let v = 0;
  if (t > SWEEP.from && t < SWEEP.to) {
    // exponential sweep: the frequency multiplies by the same factor every second
    const T = SWEEP.to - SWEEP.from;
    const k = Math.log(SWEEP.f1 / SWEEP.f0);
    const tau = t - SWEEP.from;
    const phase = ((2 * Math.PI * SWEEP.f0 * T) / k) * (Math.exp((k * tau) / T) - 1);
    v += SWEEP.amp * ramp(t, SWEEP.from, SWEEP.to) * Math.sin(phase);
  }
  if (t > TONES.from && t < TONES.to) {
    const g = TONES.amp * ramp(t, TONES.from, TONES.to);
    for (const f of TONES.f) v += g * Math.sin(2 * Math.PI * f * t);
  }
  for (const c of CLICKS) if (i === Math.round(c * RATE)) v += CLICK_AMP;
  return v;
}

/** The sweep's frequency at time t (seconds), or null outside it. */
export function sweepAt(t: number) {
  if (t < SWEEP.from || t > SWEEP.to) return null;
  return SWEEP.f0 * (SWEEP.f1 / SWEEP.f0) ** ((t - SWEEP.from) / (SWEEP.to - SWEEP.from));
}

let clip: Float32Array<ArrayBuffer> | null = null;
/** The whole clip, built once on first use. */
export function getClip() {
  if (!clip) {
    clip = new Float32Array(DURATION * RATE);
    for (let i = 0; i < clip.length; i++) clip[i] = sample(i);
  }
  return clip;
}

type Plan = { rev: Uint32Array; cos: Float64Array; sin: Float64Array; win: Float64Array };
const plans = new Map<number, Plan>();

/** The AnalyserNode's window: Blackman with alpha 0.16. */
export function blackman(i: number, n: number) {
  return 0.42 - 0.5 * Math.cos((2 * Math.PI * i) / n) + 0.08 * Math.cos((4 * Math.PI * i) / n);
}

function plan(n: number): Plan {
  let p = plans.get(n);
  if (p) return p;
  const bits = Math.log2(n);
  const rev = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
    rev[i] = r;
  }
  const cos = new Float64Array(n / 2);
  const sin = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / n);
    sin[i] = Math.sin((2 * Math.PI * i) / n);
  }
  const win = new Float64Array(n);
  for (let i = 0; i < n; i++) win[i] = blackman(i, n);
  p = { rev, cos, sin, win };
  plans.set(n, p);
  return p;
}

/** In-place radix-2 FFT of a complex signal held as two arrays. */
function fft(re: Float64Array, im: Float64Array, p: Plan) {
  const n = re.length;
  for (let i = 0; i < n; i++) {
    const j = p.rev[i]!;
    if (i < j) {
      const tr = re[i]!;
      re[i] = re[j]!;
      re[j] = tr;
      const ti = im[i]!;
      im[i] = im[j]!;
      im[j] = ti;
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const step = n / size;
    for (let i = 0; i < n; i += size) {
      for (let j = 0, k = 0; j < half; j++, k += step) {
        const wr = p.cos[k]!;
        const wi = -p.sin[k]!;
        const a = i + j;
        const b = a + half;
        const xr = re[b]! * wr - im[b]! * wi;
        const xi = re[b]! * wi + im[b]! * wr;
        re[b] = re[a]! - xr;
        im[b] = im[a]! - xi;
        re[a] = re[a]! + xr;
        im[a] = im[a]! + xi;
      }
    }
  }
}

/**
 * Spectra in dB of two windows of the clip at once (two real signals packed
 * into one complex FFT), each centred on a sample index. Writes N/2 + 1 values
 * into each output.
 */
export function spectraAt(signal: Float32Array, centres: [number, number | null], n: number, outA: Float32Array, outB: Float32Array | null) {
  const p = plan(n);
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  const fill = (arr: Float64Array, c: number) => {
    const start = c - n / 2;
    for (let i = 0; i < n; i++) {
      const s = start + i;
      arr[i] = s >= 0 && s < signal.length ? signal[s]! * p.win[i]! : 0;
    }
  };
  fill(re, centres[0]);
  if (centres[1] !== null) fill(im, centres[1]);
  fft(re, im, p);
  for (let k = 0; k <= n / 2; k++) {
    const k2 = (n - k) % n;
    // A = (X[k] + conj X[n-k]) / 2, B = (X[k] - conj X[n-k]) / 2i
    const ar = (re[k]! + re[k2]!) / 2;
    const ai = (im[k]! - im[k2]!) / 2;
    outA[k] = 20 * Math.log10(Math.hypot(ar, ai) / n + 1e-12);
    if (outB) {
      const br = (im[k]! + im[k2]!) / 2;
      const bi = (re[k2]! - re[k]!) / 2;
      outB[k] = 20 * Math.log10(Math.hypot(br, bi) / n + 1e-12);
    }
  }
}

/** Frequency at the top edge of row y (0 is the top of the picture). */
export function rowFreq(y: number, rows: number, axis: Axis) {
  const u = 1 - y / rows;
  return axis === "linear" ? F_MAX * u : F_MIN_LOG * (F_MAX / F_MIN_LOG) ** u;
}

/** Row position (0 top, rows bottom) of a frequency. */
export function freqRow(f: number, rows: number, axis: Axis) {
  const u = axis === "linear" ? f / F_MAX : Math.log(f / F_MIN_LOG) / Math.log(F_MAX / F_MIN_LOG);
  return (1 - u) * rows;
}

/**
 * For every row of the picture, the range of FFT bins it covers. A row
 * narrower than a bin takes the nearest bin, so coarse bins show as blocks.
 */
export function rowBins(rows: number, axis: Axis, n: number, rate: number) {
  const bin = rate / n;
  const lo = new Int32Array(rows);
  const hi = new Int32Array(rows);
  const last = n / 2;
  for (let r = 0; r < rows; r++) {
    const fTop = rowFreq(r, rows, axis);
    const fBot = rowFreq(r + 1, rows, axis);
    let a = Math.ceil(fBot / bin);
    let b = Math.floor(fTop / bin);
    if (a > b) a = b = Math.round(rowFreq(r + 0.5, rows, axis) / bin);
    lo[r] = Math.min(last, Math.max(0, a));
    hi[r] = Math.min(last, Math.max(0, b));
  }
  return { lo, hi };
}

/** Turn one spectrum into a column of levels 0 to 255, one per row. */
export function column(db: Float32Array, map: { lo: Int32Array; hi: Int32Array }, out: Uint8Array, offset: number) {
  const rows = map.lo.length;
  for (let r = 0; r < rows; r++) {
    let m = -Infinity;
    for (let k = map.lo[r]!; k <= map.hi[r]!; k++) if (db[k]! > m) m = db[k]!;
    const v = (m - DB_LO) / (DB_HI - DB_LO);
    out[offset + r] = v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255);
  }
}

/**
 * The two blurs of an N-sample Blackman window, both measured at half
 * amplitude (6 dB down): how long a click stays above half its peak level,
 * in seconds, and how wide a pure tone's peak is, in hertz.
 */
export function blur(n: number, rate: number) {
  let count = 0;
  for (let i = 0; i < n; i++) if (blackman(i, n) >= 0.5) count++;
  const time = count / rate;
  // the window's transform near 0, in bins: find where it falls to half by bisection
  const mag = (bins: number) => {
    let r = 0;
    let im = 0;
    for (let i = 0; i < n; i++) {
      const w = blackman(i, n);
      const a = (2 * Math.PI * bins * i) / n;
      r += w * Math.cos(a);
      im -= w * Math.sin(a);
    }
    return Math.hypot(r, im);
  };
  const peak = mag(0);
  let lo = 0;
  let hi = 3;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (mag(mid) > peak / 2) lo = mid;
    else hi = mid;
  }
  const freq = 2 * lo * (rate / n);
  return { time, freq };
}

/**
 * Whether the two tones come out as two peaks: the spectrum of the clip at
 * 2.25 s (no click or sweep near the tones), the lower of the two peaks and
 * the deepest point between them.
 */
export function tonePair(n: number) {
  const c = Math.round(2.25 * RATE);
  const win = new Float32Array(n);
  const start = c - n / 2;
  for (let i = 0; i < n; i++) win[i] = sample(start + i);
  const db = new Float32Array(n / 2 + 1);
  spectraAt(win, [n / 2, null], n, db, null);
  const bin = RATE / n;
  const near = (f: number) => {
    const k = Math.round(f / bin);
    return Math.max(db[k - 1] ?? -Infinity, db[k]!, db[k + 1] ?? -Infinity);
  };
  const [fa, fb] = TONES.f;
  const peak = Math.min(near(fa), near(fb));
  let valley = Infinity;
  for (let k = Math.round(fa / bin) + 1; k < Math.round(fb / bin); k++) valley = Math.min(valley, db[k]!);
  const dip = Number.isFinite(valley) ? peak - valley : 0;
  // a synthetic clip has no noise: a valley under the picture's floor is reported as that
  return { dip: Math.max(0, dip), resolved: dip >= 3, floor: valley < DB_LO };
}
