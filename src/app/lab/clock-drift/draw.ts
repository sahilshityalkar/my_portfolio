import type { Tokens } from "@/lab/kit";

const MINUS = "−";
const fmt = (ms: number) => (ms < 0 ? `${MINUS}${+(-ms).toFixed(2)}` : `${+ms.toFixed(2)}`);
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

export type Data = { a: number[]; b: number[]; period: number };

/** One error axis for both drawings, in ms: from 0 (or the earliest click) to the latest, in round bins. */
export function axis(d: Data) {
  const all = [...d.a, ...d.b].map((s) => s * 1000);
  const min = Math.min(0, ...all);
  const max = Math.max(1, ...all);
  const span = max - min;
  const bin = [0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10, 20, 50].find((b) => span / b <= 36) ?? 100;
  const lo = Math.floor(min / bin) * bin;
  // the latest click falls inside the last bin, never on its right edge
  const hi = Math.max(lo + bin * 8, (Math.floor(max / bin) + 1) * bin);
  const tick = [0.5, 1, 2, 5, 10, 20, 50, 100, 200].find((s) => (hi - lo) / s <= 6) ?? 500;
  return { lo, hi, bin, tick };
}

/** Each click's error against its beat number: the drift shows as a slope, jitter as spread. */
export function drawTimeline(ctx: CanvasRenderingContext2D, w: number, h: number, t: Tokens, d: Data) {
  const narrow = w < 420;
  const pad = { l: 38, r: 14, t: 30, b: 26 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;
  const { lo, hi, tick } = axis(d);
  const n = Math.max(d.a.length, d.b.length);
  const span = Math.max(40, Math.ceil(n / 20) * 20);
  const X = (i: number) => pad.l + ((i + 0.5) / span) * pw;
  const Y = (ms: number) => pad.t + ((hi - ms) / (hi - lo)) * ph;

  ctx.font = `10px ${t.mono}`;
  ctx.lineWidth = 1;
  ctx.fillStyle = t.ink;
  ctx.textAlign = "left";
  ctx.fillText(narrow ? "EACH BEAT" : "EACH CLICK AGAINST ITS BEAT", pad.l, 14);
  ctx.fillStyle = t.ink3;
  ctx.textAlign = "right";
  ctx.fillText(`${n} BEATS · ${Math.round(d.period * 1000)} MS APART`, w - pad.r, 14);

  ctx.textAlign = "right";
  for (let ms = Math.ceil(lo / tick) * tick; ms <= hi + 1e-9; ms += tick) {
    ctx.strokeStyle = Math.abs(ms) < 1e-9 ? t.ruleStrong : t.rule;
    hline(ctx, pad.l, pad.l + pw, Y(ms));
    ctx.fillStyle = t.ink3;
    ctx.fillText(Math.abs(ms) < 1e-9 ? "0 MS" : fmt(ms), pad.l - 5, Y(ms) + 3.5);
  }
  const beatTick = span <= 80 ? 10 : span <= 200 ? 50 : span <= 600 ? 100 : 500;
  ctx.textAlign = "center";
  for (let i = 0; i <= span; i += beatTick) {
    const x = pad.l + (i / span) * pw;
    ctx.strokeStyle = t.rule;
    vline(ctx, x, pad.t, pad.t + ph);
    ctx.fillStyle = t.ink3;
    ctx.fillText(i === 0 ? "BEAT 0" : String(i), x + (i === 0 ? 18 : 0), h - 9);
  }
  ctx.strokeStyle = t.ruleStrong;
  hline(ctx, pad.l, pad.l + pw, pad.t + ph);

  const dots = (errs: number[], color: string, size: number) => {
    ctx.fillStyle = color;
    errs.forEach((e, i) => {
      const y = Y(e * 1000);
      ctx.fillRect(X(i) - size / 2, y - size / 2, size, size);
    });
  };
  dots(d.a, t.ink, 3);
  dots(d.b, t.mark, 3);
}

/** The two distributions on the shared axis: setInterval above, the audio clock below. */
export function drawHistograms(ctx: CanvasRenderingContext2D, w: number, h: number, t: Tokens, d: Data) {
  const narrow = w < 420;
  const pad = { l: 14, r: 14, t: 30, b: 26 };
  const pw = w - pad.l - pad.r;
  const gap = 22;
  const rowH = (h - pad.t - pad.b - gap) / 2;
  const { lo, hi, bin, tick } = axis(d);
  const X = (ms: number) => pad.l + ((ms - lo) / (hi - lo)) * pw;
  const bins = Math.round((hi - lo) / bin);

  ctx.font = `10px ${t.mono}`;
  ctx.lineWidth = 1;
  ctx.fillStyle = t.ink;
  ctx.textAlign = "left";
  ctx.fillText("HISTOGRAM", pad.l, 14);
  ctx.fillStyle = t.ink3;
  ctx.textAlign = "right";
  ctx.fillText(`BINS OF ${bin} MS`, w - pad.r, 14);

  const rows: [number[], string, string][] = [
    [d.a, t.ink, narrow ? "SETINTERVAL" : "SETINTERVAL, SOUND NOW"],
    [d.b, t.mark, narrow ? "AUDIO CLOCK" : "AUDIO CLOCK, START(TIME)"],
  ];
  rows.forEach(([errs, color, label], r) => {
    const top = pad.t + r * (rowH + gap);
    const base = top + rowH;
    const counts = new Array<number>(bins).fill(0);
    for (const e of errs) counts[Math.min(bins - 1, Math.max(0, Math.floor((e * 1000 - lo) / bin + 1e-9)))]! += 1;
    const peak = Math.max(1, ...counts);
    // ticks
    for (let ms = Math.ceil(lo / tick) * tick; ms <= hi + 1e-9; ms += tick) {
      ctx.strokeStyle = Math.abs(ms) < 1e-9 ? t.ruleStrong : t.rule;
      vline(ctx, X(ms), top, base);
    }
    ctx.fillStyle = color === t.ink ? t.ink2 : t.mark;
    counts.forEach((c, i) => {
      if (!c) return;
      const x0 = X(lo + i * bin);
      const x1 = X(lo + (i + 1) * bin);
      const bh = Math.max(1, (c / peak) * (rowH - 16));
      ctx.fillRect(Math.round(x0) + 1, base - bh, Math.max(1, Math.round(x1) - Math.round(x0) - 1), bh);
    });
    ctx.strokeStyle = t.ruleStrong;
    hline(ctx, pad.l, pad.l + pw, base);
    ctx.textAlign = "left";
    ctx.fillStyle = color;
    ctx.fillText(label, pad.l + 4, top + 10);
    ctx.textAlign = "right";
    ctx.fillStyle = t.ink3;
    ctx.fillText(errs.length ? `TALLEST ${peak} OF ${errs.length}` : "NO BEATS YET", pad.l + pw - 2, top + 10);
  });

  // axis labels from the right, skipping any that would run into the one after it
  ctx.fillStyle = t.ink3;
  const marks: number[] = [];
  for (let ms = Math.ceil(lo / tick) * tick; ms <= hi + 1e-9; ms += tick) marks.push(ms);
  let limit = Infinity;
  marks.reverse().forEach((ms, i) => {
    const x = X(ms);
    const text = i === 0 ? `${fmt(ms)} MS LATE` : fmt(ms);
    const tw = ctx.measureText(text).width;
    const align = i === 0 ? "right" : Math.abs(ms - lo) < 1e-9 ? "left" : "center";
    const left = align === "right" ? x - tw : align === "left" ? x : x - tw / 2;
    const right = left + tw;
    if (right > limit - 8) return;
    ctx.textAlign = align;
    ctx.fillText(text, x, h - 9);
    limit = left;
  });
}
