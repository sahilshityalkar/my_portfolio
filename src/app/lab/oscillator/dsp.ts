/**
 * The signal side of the oscillator: the harmonic series each waveform is
 * made of, the AnalyserNode's own recipe for a spectrum (Blackman window,
 * FFT, magnitude over N in decibels) so a silent offline render can be read
 * the same way as the live node, and the few measurements the page reports.
 */

export const WAVES = ["sine", "square", "sawtooth", "triangle"] as const;
export type Wave = (typeof WAVES)[number];

/** Samples the analyser holds: 8192 gives bins about 6 Hz wide at 48 kHz. */
export const FFT_SIZE = 8192;
/** The sample rate of the silent preview render. */
export const PREVIEW_RATE = 48000;

/** Amplitude of harmonic k relative to the fundamental, from each waveform's Fourier series. */
export function series(wave: Wave, k: number): number {
  if (k < 1) return 0;
  switch (wave) {
    case "sine":
      return k === 1 ? 1 : 0;
    case "square":
      return k % 2 ? 1 / k : 0;
    case "sawtooth":
      return 1 / k;
    case "triangle":
      return k % 2 ? 1 / (k * k) : 0;
  }
}

/** Harmonics with energy below the Nyquist frequency: what a band-limited oscillator can play. */
export function partials(wave: Wave, freq: number, rate: number) {
  let n = 0;
  for (let k = 1; k * freq < rate / 2; k++) if (series(wave, k) > 0) n++;
  return n;
}

/** In-place radix-2 FFT of a complex signal held as two arrays. */
function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j]!, re[i]!];
      [im[i], im[j]] = [im[j]!, im[i]!];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k;
        const b = a + len / 2;
        const tr = re[b]! * cr - im[b]! * ci;
        const ti = re[b]! * ci + im[b]! * cr;
        re[b] = re[a]! - tr;
        im[b] = im[a]! - ti;
        re[a] = re[a]! + tr;
        im[a] = im[a]! + ti;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
}

/**
 * The spectrum as AnalyserNode.getFloatFrequencyData computes it, without the
 * smoothing between frames: a Blackman window (alpha 0.16), an FFT, each
 * bin's magnitude divided by N, in decibels. Returns N / 2 bins.
 */
export function analyserSpectrum(x: Float32Array): Float32Array {
  const n = x.length;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const p = (2 * Math.PI * i) / n;
    re[i] = x[i]! * (0.42 - 0.5 * Math.cos(p) + 0.08 * Math.cos(2 * p));
  }
  fft(re, im);
  const out = new Float32Array(n / 2);
  for (let k = 0; k < n / 2; k++) out[k] = 20 * Math.log10(Math.hypot(re[k]!, im[k]!) / n + 1e-12);
  return out;
}

/** Render the oscillator silently, exactly as the live graph builds it, and return the last FFT_SIZE samples. */
export async function renderOffline(wave: Wave, freq: number, gain: number): Promise<Float32Array | null> {
  if (typeof OfflineAudioContext === "undefined") return null;
  const len = FFT_SIZE + 1024;
  const ctx = new OfflineAudioContext(1, len, PREVIEW_RATE);
  const osc = new OscillatorNode(ctx, { type: wave, frequency: freq });
  const amp = new GainNode(ctx, { gain });
  osc.connect(amp).connect(ctx.destination);
  osc.start(0);
  const buf = await ctx.startRendering();
  return buf.getChannelData(0).slice(len - FFT_SIZE);
}

export type Analysis = {
  /** Fractional sample index of the first rising zero crossing that leaves a full window after it. */
  trigger: number | null;
  /** Largest absolute sample, and in dBFS. */
  peak: number;
  peakDb: number;
  /** The fundamental's peak, interpolated between bins. */
  fundHz: number;
  fundDb: number;
  /** Level of harmonics 2 and 3 relative to the fundamental, in dB (-Infinity when absent). */
  rel: [number, number];
};

/** The time window the scope shows: the shortest of these that holds two periods. */
export function timeBase(freq: number) {
  const choices = [1, 2, 5, 10, 20, 50];
  return choices.find((ms) => ms / 1000 >= 2 / freq) ?? 50;
}

/** Measure a frame: the trigger point, the peak level, and the harmonics read from the spectrum. */
export function analyse(time: Float32Array, db: Float32Array, rate: number, freq: number): Analysis {
  const win = Math.round((timeBase(freq) / 1000) * rate);
  let trigger: number | null = null;
  for (let i = 1; i < time.length - win; i++) {
    const a = time[i - 1]!;
    const b = time[i]!;
    if (a < 0 && b >= 0) {
      trigger = i - 1 + a / (a - b);
      break;
    }
  }
  let peak = 0;
  for (const v of time) peak = Math.max(peak, Math.abs(v));

  const bin = rate / (db.length * 2);
  /** Highest bin within a quarter of the fundamental either side of f, with parabolic interpolation. */
  const near = (f: number) => {
    const lo = Math.max(1, Math.floor((f - freq / 4) / bin));
    const hi = Math.min(db.length - 2, Math.ceil((f + freq / 4) / bin));
    let best = lo;
    for (let k = lo; k <= hi; k++) if (db[k]! > db[best]!) best = k;
    const a = db[best - 1]!;
    const b = db[best]!;
    const c = db[best + 1]!;
    const d = a - 2 * b + c;
    const off = d < 0 ? (0.5 * (a - c)) / d : 0;
    return { hz: (best + off) * bin, db: b - 0.25 * (a - c) * off };
  };
  const f1 = near(freq);
  // an absent harmonic reads as the window's leakage floor; call it absent below 60 dB down
  const rel = [2, 3].map((k) => {
    if (k * freq >= rate / 2) return -Infinity;
    const r = near(k * freq).db - f1.db;
    return r < -60 ? -Infinity : r;
  }) as [number, number];
  return { trigger, peak, peakDb: 20 * Math.log10(peak + 1e-12), fundHz: f1.hz, fundDb: f1.db, rel };
}

const NAMES = ["A", "A#", "B", "C", "C#", "D", "D#", "E", "F", "F#", "G", "G#"];
/** Note name of a semitone count above A1 (55 Hz). */
export function noteName(semi: number) {
  const name = NAMES[((semi % 12) + 12) % 12]!;
  const octave = 1 + Math.floor((semi + 9) / 12);
  return `${name}${octave}`;
}
export const semiToHz = (semi: number) => 55 * 2 ** (semi / 12);
