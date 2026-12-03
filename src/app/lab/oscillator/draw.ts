import type { Tokens } from "@/lab/kit";
import { series, timeBase, type Analysis, type Wave } from "./dsp";

export type Frame = {
  time: Float32Array;
  db: Float32Array;
  rate: number;
  wave: Wave;
  freq: number;
  a: Analysis;
  live: boolean;
};

const hline = (ctx: CanvasRenderingContext2D, x0: number, x1: number, y: number) => {
  ctx.beginPath();
  ctx.moveTo(x0, Math.round(y) + 0.5);
  ctx.lineTo(x1, Math.round(y) + 0.5);
  ctx.stroke();
};
const vline = (ctx: CanvasRenderingContext2D, x: number, y0: number, y1: number) => {
  ctx.beginPath();
  ctx.moveTo(Math.round(x) + 0.5, y0);
  ctx.lineTo(Math.round(x) + 0.5, y1);
  ctx.stroke();
};

/** The time domain from the trigger point: two periods or more, with the period dimensioned. */
export function drawScope(ctx: CanvasRenderingContext2D, w: number, h: number, t: Tokens, f: Frame) {
  const narrow = w < 420;
  const pad = { l: 30, r: 12, t: 30, b: 26 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;
  const ms = timeBase(f.freq);
  const X = (sec: number) => pad.l + ((sec * 1000) / ms) * pw;
  const Y = (v: number) => pad.t + ((1 - v) / 2) * ph;

  ctx.font = `10px ${t.mono}`;
  ctx.lineWidth = 1;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = t.ink;
  ctx.textAlign = "left";
  ctx.fillText(narrow ? "SCOPE" : "OSCILLOSCOPE", pad.l, 14);
  ctx.fillStyle = t.ink3;
  ctx.textAlign = "right";
  ctx.fillText(`${ms} MS · TRIGGER RISING 0`, w - pad.r, 14);

  // divisions: five across, labelled in ms; amplitude at -1, 0, +1
  const step = ms / 5;
  ctx.textAlign = "center";
  for (let i = 0; i <= 5; i++) {
    const x = X((i * step) / 1000);
    ctx.strokeStyle = i === 0 || i === 5 ? t.ruleStrong : t.rule;
    vline(ctx, x, pad.t, pad.t + ph);
    ctx.fillStyle = t.ink3;
    const label = `${+(i * step).toFixed(1)}`;
    ctx.textAlign = i === 0 ? "left" : i === 5 ? "right" : "center";
    ctx.fillText(i === 5 ? `${label} MS` : label, x, h - 9);
  }
  ctx.textAlign = "right";
  for (const v of [1, 0.5, 0, -0.5, -1]) {
    ctx.strokeStyle = v === 0 || Math.abs(v) === 1 ? t.ruleStrong : t.rule;
    hline(ctx, pad.l, pad.l + pw, Y(v));
    if (v !== 0.5 && v !== -0.5) {
      ctx.fillStyle = t.ink3;
      ctx.fillText(v > 0 ? "+1" : v < 0 ? "−1" : "0", pad.l - 6, Y(v) + 3.5);
    }
  }

  // measured peak, dashed, both sides
  ctx.strokeStyle = t.mark;
  ctx.setLineDash([3, 3]);
  hline(ctx, pad.l, pad.l + pw, Y(Math.min(1, f.a.peak)));
  hline(ctx, pad.l, pad.l + pw, Y(-Math.min(1, f.a.peak)));
  ctx.setLineDash([]);
  ctx.fillStyle = t.mark;
  ctx.textAlign = "right";
  const pk = f.a.peakDb;
  const peakLabel = `PEAK ${pk < -0.05 ? "−" : pk > 0.05 ? "+" : ""}${Math.abs(pk).toFixed(1)} DBFS`;
  const peakY = Y(-Math.min(1, f.a.peak));
  ctx.fillText(peakLabel, pad.l + pw - 4, Math.min(pad.t + ph - 4, peakY + 13));

  // the trace, from the trigger
  const start = f.a.trigger ?? 0;
  const n = Math.ceil((ms / 1000) * f.rate) + 1;
  ctx.save();
  ctx.beginPath();
  ctx.rect(pad.l, pad.t - 2, pw, ph + 4);
  ctx.clip();
  ctx.strokeStyle = t.ink;
  ctx.lineWidth = 1.5;
  ctx.lineJoin = "round";
  ctx.beginPath();
  const i0 = Math.floor(start);
  const frac = start - i0;
  for (let j = 0; j <= n && i0 + j < f.time.length; j++) {
    const x = X((j - frac) / f.rate);
    const y = Y(f.time[i0 + j]!);
    if (j) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.stroke();
  // at high notes there are only a few samples per period: mark each one, so
  // the straight segments read as joins between samples, not as the wave
  const gap = pw / ((ms / 1000) * f.rate);
  if (gap >= 5) {
    ctx.fillStyle = t.ink;
    for (let j = 0; j <= n && i0 + j < f.time.length; j++) {
      const x = X((j - frac) / f.rate);
      const y = Y(f.time[i0 + j]!);
      ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
    }
  }
  ctx.restore();

  // the trigger mark and one period dimensioned above the trace
  if (f.a.trigger !== null) {
    ctx.fillStyle = t.mark;
    ctx.beginPath();
    ctx.moveTo(pad.l, Y(0) - 4);
    ctx.lineTo(pad.l + 6, Y(0));
    ctx.lineTo(pad.l, Y(0) + 4);
    ctx.fill();
    const period = 1 / f.freq;
    const x1 = X(period);
    const y = pad.t - 8;
    ctx.strokeStyle = t.mark;
    ctx.lineWidth = 1;
    vline(ctx, pad.l, y - 4, y + 4);
    vline(ctx, x1, y - 4, y + 4);
    hline(ctx, pad.l, x1, y);
    ctx.textAlign = "left";
    const label = `T = ${(period * 1000).toFixed(2)} MS`;
    const lw = ctx.measureText(label).width;
    const fits = x1 - pad.l > lw + 12;
    ctx.fillStyle = t.paper2;
    if (fits) ctx.fillRect(pad.l + (x1 - pad.l - lw) / 2 - 4, y - 6, lw + 8, 11);
    ctx.fillStyle = t.mark;
    ctx.fillText(label, fits ? pad.l + (x1 - pad.l - lw) / 2 : x1 + 6, y + 3.5);
  }
}

const TICKS = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];
const khz = (hz: number) => (hz >= 1000 ? `${hz / 1000}K` : String(hz));

/** The spectrum on a log frequency axis, with the Fourier series' prediction for every harmonic. */
export function drawSpectrum(ctx: CanvasRenderingContext2D, w: number, h: number, t: Tokens, f: Frame) {
  const narrow = w < 420;
  const pad = { l: 34, r: 12, t: 30, b: 26 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;
  const nyq = f.rate / 2;
  const lo = 20;
  const hi = nyq;
  const top = 0;
  const floor = -120;
  const X = (hz: number) => pad.l + (Math.log(hz / lo) / Math.log(hi / lo)) * pw;
  const Y = (db: number) => pad.t + ((top - Math.max(floor, Math.min(top, db))) / (top - floor)) * ph;
  const bin = f.rate / (f.db.length * 2);

  ctx.font = `10px ${t.mono}`;
  ctx.lineWidth = 1;
  ctx.fillStyle = t.ink;
  ctx.textAlign = "left";
  ctx.fillText("SPECTRUM", pad.l, 14);
  ctx.fillStyle = t.ink3;
  ctx.textAlign = "right";
  ctx.fillText(`FFT ${f.db.length * 2} · BIN ${bin.toFixed(2)} HZ`, w - pad.r, 14);

  ctx.textAlign = "center";
  for (const hz of TICKS) {
    if (hz > hi) continue;
    const major = hz === 100 || hz === 1000 || hz === 10000;
    ctx.strokeStyle = major ? t.ruleStrong : t.rule;
    vline(ctx, X(hz), pad.t, pad.t + ph);
    if (!narrow || major) {
      ctx.fillStyle = t.ink3;
      ctx.fillText(hz === 20 ? "20 HZ" : khz(hz), X(hz) + (hz === 20 ? 14 : 0), h - 9);
    }
  }
  ctx.textAlign = "right";
  for (let db = 0; db >= floor; db -= 20) {
    ctx.strokeStyle = db === 0 ? t.ruleStrong : t.rule;
    hline(ctx, pad.l, pad.l + pw, Y(db));
    ctx.fillStyle = t.ink3;
    if (db % 40 === 0 || !narrow) ctx.fillText(db === 0 ? "0 DB" : `−${-db}`, pad.l - 5, Y(db) + 3.5);
  }
  // Nyquist: the right edge, where a band-limited oscillator stops
  ctx.strokeStyle = t.ruleStrong;
  ctx.setLineDash([2, 3]);
  vline(ctx, pad.l + pw, pad.t, pad.t + ph);
  ctx.setLineDash([]);

  // the measured spectrum: the loudest bin under each pixel column
  ctx.save();
  ctx.beginPath();
  ctx.rect(pad.l, pad.t, pw, ph);
  ctx.clip();
  ctx.strokeStyle = t.ink;
  ctx.lineWidth = 1.25;
  ctx.lineJoin = "round";
  ctx.beginPath();
  let started = false;
  for (let px = 0; px <= pw; px++) {
    const a = lo * (hi / lo) ** (px / pw);
    const b = lo * (hi / lo) ** ((px + 1) / pw);
    const k0 = Math.max(1, Math.floor(a / bin));
    const k1 = Math.min(f.db.length - 1, Math.max(k0, Math.floor(b / bin)));
    let m = -Infinity;
    for (let k = k0; k <= k1; k++) m = Math.max(m, f.db[k]!);
    const y = Y(m);
    if (started) ctx.lineTo(pad.l + px, y);
    else ctx.moveTo(pad.l + px, y);
    started = true;
  }
  ctx.stroke();

  // the series: where each harmonic should sit, relative to the measured fundamental
  ctx.strokeStyle = t.mark;
  ctx.fillStyle = t.mark;
  ctx.lineWidth = 2;
  ctx.textAlign = "center";
  let lastLabel = -Infinity;
  for (let k = 1; k * f.freq < nyq; k++) {
    const amp = series(f.wave, k);
    if (!amp) continue;
    const x = X(k * f.freq);
    const y = Y(f.a.fundDb + 20 * Math.log10(amp));
    ctx.beginPath();
    ctx.moveTo(x - 4, y - 4);
    ctx.lineTo(x + 4, y - 4);
    ctx.stroke();
    if (x - lastLabel > 16 && x < pad.l + pw - 8) {
      ctx.fillText(String(k), x, y - 8);
      lastLabel = x;
    }
  }
  ctx.restore();

  // legend
  ctx.lineWidth = 1;
  ctx.textAlign = "left";
  const ly = pad.t + ph - 8;
  const lx = pad.l + 8;
  const l1 = f.live ? "ANALYSERNODE, LIVE" : narrow ? "OFFLINE RENDER" : "OFFLINE RENDER, SAME RECIPE";
  const l2 = narrow ? "SERIES, HARMONIC K" : "FOURIER SERIES, HARMONIC K";
  ctx.fillStyle = t.paper2;
  ctx.fillRect(lx - 4, ly - 22, Math.max(ctx.measureText(l1).width, ctx.measureText(l2).width) + 30, 30);
  ctx.strokeStyle = t.ink;
  ctx.lineWidth = 1.25;
  hline(ctx, lx, lx + 14, ly - 14);
  ctx.strokeStyle = t.mark;
  ctx.lineWidth = 2;
  hline(ctx, lx + 3, lx + 11, ly);
  ctx.fillStyle = t.ink2;
  ctx.fillText(l1, lx + 20, ly - 10.5);
  ctx.fillText(l2, lx + 20, ly + 3.5);
}
