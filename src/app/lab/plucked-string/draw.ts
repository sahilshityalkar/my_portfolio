import type { Tokens } from "@/lab/kit";
import { loopGain, type Pluck } from "./ks";

const MINUS = "−";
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
/** Text on a patch of paper, so it reads over grid lines. */
function tag(ctx: CanvasRenderingContext2D, t: Tokens, text: string, x: number, y: number, color: string) {
  const w = ctx.measureText(text).width;
  const left = ctx.textAlign === "right" ? x - w : ctx.textAlign === "center" ? x - w / 2 : x;
  ctx.fillStyle = t.paper2;
  ctx.fillRect(left - 3, y - 9, w + 6, 12);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/** Harmonics whose decay the drawing predicts. */
export const FAN = [1, 10, 30];

/** The N samples in the line during pass `pass`, the pluck's first pass behind them, and the loop that feeds it. */
export function drawLine(ctx: CanvasRenderingContext2D, w: number, h: number, t: Tokens, p: Pluck, pass: number) {
  const narrow = w < 420;
  const pad = { l: 30, r: 14, t: 66, b: 30 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;
  const X = (i: number) => pad.l + (i / (p.n - 1)) * pw;
  const Y = (v: number) => pad.t + ((1 - v) / 2) * ph;

  ctx.font = `10px ${t.mono}`;
  ctx.lineWidth = 1;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = t.ink;
  ctx.textAlign = "left";
  ctx.fillText(`DELAY LINE · N = ${p.n}`, pad.l, 14);
  ctx.fillStyle = t.ink3;
  ctx.textAlign = "right";
  ctx.fillText(`PASS ${pass} · ${((pass * p.n) / p.rate).toFixed(3)} S`, w - pad.r, 14);

  // the loop: read at the left end, average two, scale, write at the right end
  const top = 34;
  ctx.strokeStyle = t.mark;
  ctx.beginPath();
  ctx.moveTo(pad.l + 0.5, pad.t - 4);
  ctx.lineTo(pad.l + 0.5, top + 0.5);
  ctx.lineTo(pad.l + pw - 0.5, top + 0.5);
  ctx.lineTo(pad.l + pw - 0.5, pad.t - 6);
  ctx.stroke();
  ctx.fillStyle = t.mark;
  ctx.beginPath();
  ctx.moveTo(pad.l + pw - 4, pad.t - 10);
  ctx.lineTo(pad.l + pw, pad.t - 3);
  ctx.lineTo(pad.l + pw + 4, pad.t - 10);
  ctx.fill();
  ctx.textAlign = "center";
  const loop = narrow ? `½(A + B) × ρ ${p.rho.toFixed(5)}` : `READ, AVERAGE TWO ½(A + B), × ρ ${p.rho.toFixed(5)}, WRITE BACK`;
  tag(ctx, t, loop, pad.l + pw / 2, top + 4, t.mark);
  ctx.textAlign = "left";
  tag(ctx, t, "A B", pad.l + 4, pad.t - 8, t.mark);

  // amplitude grid
  ctx.textAlign = "right";
  for (const v of [1, 0.5, 0, -0.5, -1]) {
    ctx.strokeStyle = v === 0 || Math.abs(v) === 1 ? t.ruleStrong : t.rule;
    hline(ctx, pad.l, pad.l + pw, Y(v));
    if (Math.abs(v) !== 0.5) {
      ctx.fillStyle = t.ink3;
      ctx.fillText(v > 0 ? "+1" : v < 0 ? `${MINUS}1` : "0", pad.l - 6, Y(v) + 3.5);
    }
  }
  ctx.textAlign = "left";
  ctx.fillStyle = t.ink3;
  ctx.fillText(narrow ? "OLDEST, OUT" : "OLDEST SAMPLE, READ AND SENT OUT", pad.l, h - 10);
  ctx.textAlign = "right";
  ctx.fillText(narrow ? "NEWEST" : "NEWEST, JUST WRITTEN", pad.l + pw, h - 10);

  // late passes are quiet: magnify the current one by a round factor so its shape stays readable
  let peak = 0;
  for (let i = 0; i < p.n; i++) peak = Math.max(peak, Math.abs(p.y[pass * p.n + i] ?? 0));
  const zoom = [1000, 500, 200, 100, 50, 20, 10, 5, 2, 1].find((z) => z * peak <= 0.95) ?? 1;

  const trace = (from: number, color: string, width: number, gain = 1) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = "round";
    const stems = p.n <= pw / 4;
    ctx.beginPath();
    for (let i = 0; i < p.n; i++) {
      const v = (p.y[from + i] ?? 0) * gain;
      if (stems) {
        ctx.moveTo(X(i), Y(0));
        ctx.lineTo(X(i), Y(v));
      } else if (i) ctx.lineTo(X(i), Y(v));
      else ctx.moveTo(X(i), Y(v));
    }
    ctx.stroke();
  };
  trace(0, t.ruleStrong, 1);
  trace(pass * p.n, t.ink, 1.5, zoom);

  // legend
  ctx.lineWidth = 1;
  ctx.textAlign = "right";
  const lx = pad.l + pw - 6;
  tag(ctx, t, zoom > 1 ? `PASS ${pass}, SHOWN ×${zoom}` : `PASS ${pass}`, lx, pad.t + 12, t.ink);
  tag(ctx, t, "PASS 0, THE PLUCK", lx, pad.t + 25, t.ink3);
}

/** Level of each pass against time, with the decay the loop predicts for a few harmonics. */
export function drawDecay(ctx: CanvasRenderingContext2D, w: number, h: number, t: Tokens, p: Pluck, pass: number) {
  const narrow = w < 420;
  const pad = { l: 34, r: 14, t: 30, b: 26 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;
  const dur = p.y.length / p.rate;
  const floor = -80;
  const X = (s: number) => pad.l + (s / dur) * pw;
  const Y = (db: number) => pad.t + (Math.min(0, Math.max(floor, db)) / floor) * ph;

  ctx.font = `10px ${t.mono}`;
  ctx.lineWidth = 1;
  ctx.fillStyle = t.ink;
  ctx.textAlign = "left";
  ctx.fillText("DECAY", pad.l, 14);
  ctx.fillStyle = t.ink3;
  ctx.textAlign = "right";
  ctx.fillText(`${p.passDb.length} PASSES · ${p.freq.toFixed(2)} A SECOND`, w - pad.r, 14);

  const stepS = dur > 2.5 || narrow ? 1 : 0.5;
  ctx.textAlign = "center";
  for (let s = 0; s <= dur + 1e-9; s += stepS) {
    ctx.strokeStyle = s === 0 ? t.ruleStrong : t.rule;
    vline(ctx, X(s), pad.t, pad.t + ph);
    ctx.fillStyle = t.ink3;
    ctx.fillText(s === 0 ? "0" : `${+s.toFixed(1)} S`, X(s) + (s === 0 ? 3 : 0), h - 9);
  }
  ctx.textAlign = "right";
  for (let db = 0; db >= floor; db -= 20) {
    ctx.strokeStyle = db === 0 ? t.ruleStrong : t.rule;
    hline(ctx, pad.l, pad.l + pw, Y(db));
    ctx.fillStyle = t.ink3;
    ctx.fillText(db === 0 ? "0 DB" : `${MINUS}${-db}`, pad.l - 5, Y(db) + 3.5);
  }
  ctx.strokeStyle = t.ruleStrong;
  ctx.setLineDash([4, 3]);
  hline(ctx, pad.l, pad.l + pw, Y(-60));
  ctx.setLineDash([]);

  ctx.save();
  ctx.beginPath();
  ctx.rect(pad.l, pad.t, pw, ph);
  ctx.clip();
  // predicted: harmonic k loses 20 log10(loop gain) dB on every pass
  const ends: { k: number; i: number }[] = [];
  FAN.forEach((k, i) => {
    const f = k * p.freq;
    if (f >= p.rate / 2) return;
    const perS = 20 * Math.log10(loopGain(p.rho, f, p.rate)) * p.freq;
    const sEnd = Math.min(dur, floor / perS);
    ctx.strokeStyle = t.mark;
    ctx.lineWidth = i === 0 ? 1.5 : 1;
    ctx.setLineDash([[], [6, 3], [2, 3]][i]!);
    ctx.beginPath();
    ctx.moveTo(X(0), Y(0));
    ctx.lineTo(X(sEnd), Y(perS * sEnd));
    ctx.stroke();
    ends.push({ k, i });
  });
  ctx.setLineDash([]);
  // measured: the RMS of every pass
  ctx.strokeStyle = t.ink;
  ctx.lineWidth = 1.5;
  ctx.lineJoin = "round";
  ctx.beginPath();
  p.passDb.forEach((db, i) => {
    const x = X((i * p.n) / p.rate);
    if (i) ctx.lineTo(x, Y(db));
    else ctx.moveTo(x, Y(db));
  });
  ctx.stroke();
  ctx.restore();

  // a key in the top right corner, which every line leaves empty (they all
  // fall from 0 dB at the left): labels at the line ends crowded each other
  // and the -60 dB line on a phone
  const rows = [...ends.map((e) => ({ text: `K = ${e.k}`, color: t.mark, width: e.i === 0 ? 1.5 : 1, dash: [[], [6, 3], [2, 3]][e.i]! })), { text: "MEASURED", color: t.ink, width: 1.5, dash: [] as number[] }];
  const right = pad.l + pw - 6;
  const sample = 22;
  const textW = Math.max(...rows.map((r) => ctx.measureText(r.text).width));
  const left = right - textW - 8 - sample;
  ctx.fillStyle = t.paper2;
  ctx.fillRect(left - 6, pad.t + 4, right - left + 10, rows.length * 14 + 6);
  ctx.textAlign = "right";
  rows.forEach((r, j) => {
    const y = pad.t + 16 + j * 14;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = r.width;
    ctx.setLineDash(r.dash);
    hline(ctx, left, left + sample, y - 3.5);
    ctx.setLineDash([]);
    ctx.fillStyle = r.color;
    ctx.fillText(r.text, right, y);
  });

  // where the delay line drawing is looking
  const x = X((pass * p.n) / p.rate);
  ctx.strokeStyle = t.mark;
  ctx.lineWidth = 1;
  vline(ctx, x, pad.t, pad.t + ph);
  ctx.fillStyle = t.mark;
  ctx.beginPath();
  ctx.moveTo(x - 4, pad.t - 6);
  ctx.lineTo(x + 4, pad.t - 6);
  ctx.lineTo(x, pad.t);
  ctx.fill();
}
