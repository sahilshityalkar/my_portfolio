import type { Tokens } from "@/lab/kit";
import { freqOf, HIGH_HZ, LOW_HZ, niceTicks, noteOf, uOf, type Mapping, type Series } from "./data";

export function layout(w: number, h: number, s: Series) {
  const narrow = w < 520;
  const l = narrow ? 34 : 44;
  const r = narrow ? 58 : 96;
  const t = 44;
  const b = 34;
  const pw = w - l - r;
  const ph = h - t - b;
  const lo = Math.min(...s.values);
  const hi = Math.max(...s.values);
  const pad = (hi - lo) * 0.08;
  const y0 = lo - pad;
  const y1 = hi + pad;
  const n = s.values.length;
  const X = (i: number) => l + (i / (n - 1)) * pw;
  const Y = (v: number) => t + (1 - (v - y0) / (y1 - y0)) * ph;
  /** The nearest point to a canvas x. */
  const I = (x: number) => Math.max(0, Math.min(n - 1, Math.round(((x - l) / pw) * (n - 1))));
  return { narrow, l, r, t, b, pw, ph, lo, hi, y0, y1, X, Y, I, w, h };
}

const px = (v: number) => Math.round(v) + 0.5;

export function draw(ctx: CanvasRenderingContext2D, tk: Tokens, s: Series, map: Mapping, at: number, w: number, h: number) {
  const L = layout(w, h, s);
  const { l, t, pw, ph, lo, hi, y0, y1, X, Y, narrow } = L;
  const x1 = l + pw;
  const n = s.values.length;
  const fmt = (v: number) => v.toFixed(s.decimals);
  ctx.font = `10px ${tk.mono}`;
  ctx.lineWidth = 1;
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = tk.ink;
  ctx.textAlign = "left";
  ctx.fillText(`${s.title.toUpperCase()}${s.unit ? `, ${s.unit.toUpperCase()}` : ""}`, l, 16);
  ctx.fillStyle = tk.ink3;
  ctx.textAlign = "right";
  ctx.fillText(narrow ? "PITCH" : "PITCH, HZ", w - 8, 16);

  // value grid
  const { ticks } = niceTicks(y0, y1, narrow ? 4 : 6);
  ctx.textAlign = "right";
  for (const v of ticks) {
    ctx.strokeStyle = tk.rule;
    ctx.beginPath();
    ctx.moveTo(l, px(Y(v)));
    ctx.lineTo(x1, px(Y(v)));
    ctx.stroke();
    ctx.fillStyle = tk.ink3;
    ctx.fillText(String(v), l - 7, Y(v) + 3.5);
  }
  // steps along x
  const { ticks: xt } = niceTicks(1, n, narrow ? 4 : 8);
  ctx.textAlign = "center";
  for (const k of [1, ...xt.filter((k) => k > 1 && k <= n)]) {
    const x = px(X(k - 1));
    ctx.strokeStyle = tk.rule;
    ctx.beginPath();
    ctx.moveTo(x, t + ph);
    ctx.lineTo(x, t + ph + 4);
    ctx.stroke();
    ctx.fillStyle = tk.ink3;
    ctx.fillText(String(k), x, t + ph + 16);
  }
  ctx.strokeStyle = tk.ruleStrong;
  ctx.beginPath();
  ctx.moveTo(l, px(t + ph));
  ctx.lineTo(x1, px(t + ph));
  ctx.stroke();
  ctx.fillStyle = tk.ink3;
  ctx.textAlign = "right";
  ctx.fillText(s.step.toUpperCase(), x1, t + ph + 30);

  // the pitch axis: every semitone from A3 to A5, placed where its value sits
  const ax = x1 + 12;
  const yOfF = (f: number) => Y(lo + uOf(f, map) * (hi - lo));
  ctx.strokeStyle = tk.ruleStrong;
  ctx.beginPath();
  ctx.moveTo(px(ax), yOfF(LOW_HZ));
  ctx.lineTo(px(ax), yOfF(HIGH_HZ));
  ctx.stroke();
  let lastLabel = Infinity;
  for (let k = 0; k <= 24; k++) {
    const f = LOW_HZ * 2 ** (k / 12);
    const y = px(yOfF(f));
    const { name } = noteOf(f);
    const big = k % 12 === 0;
    const named = big || /^[CE]\d/.test(name);
    ctx.strokeStyle = big ? tk.ink2 : tk.ruleStrong;
    ctx.beginPath();
    ctx.moveTo(ax, y);
    ctx.lineTo(ax + (big ? 8 : named ? 6 : 4), y);
    ctx.stroke();
    // name A3, C4, E4... where there is room, so in Hz the bunching shows
    if (named && Math.abs(lastLabel - y) >= 12) {
      ctx.fillStyle = big ? tk.ink2 : tk.ink3;
      ctx.textAlign = "left";
      ctx.fillText(narrow ? name : `${name} ${Math.round(f)}`, ax + 12, y + 3.5);
      lastLabel = y;
    }
  }

  // the line, its points, and its extremes
  ctx.strokeStyle = tk.ink;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  s.values.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))));
  ctx.stroke();
  ctx.lineWidth = 1;
  if (pw / n > 5) {
    ctx.fillStyle = tk.ink;
    s.values.forEach((v, i) => {
      ctx.beginPath();
      ctx.arc(X(i), Y(v), 1.6, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  const iLo = s.values.indexOf(lo);
  const iHi = s.values.indexOf(hi);
  ctx.strokeStyle = tk.ink;
  for (const [i, label, below] of [
    [iLo, `MIN ${fmt(lo)}`, true],
    [iHi, `MAX ${fmt(hi)}`, false],
  ] as const) {
    ctx.beginPath();
    ctx.arc(X(i), Y(s.values[i]!), 4, 0, Math.PI * 2);
    ctx.stroke();
    if (i === at) continue;
    ctx.fillStyle = tk.ink2;
    const tw = ctx.measureText(label).width;
    const py = Y(s.values[i]!);
    ctx.textAlign = "left";
    if (below) {
      // beside the point, on whichever side has room, clear of the axis
      const left = X(i) - 10 - tw > l + 2;
      ctx.fillText(label, left ? X(i) - 10 - tw : X(i) + 10, Math.min(py + 3.5, t + ph - 4));
    } else {
      const lx = Math.max(l + 2, Math.min(x1 - tw - 2, X(i) - tw / 2));
      ctx.fillText(label, lx, py - 9);
    }
  }

  // the cursor: the point, its value, and the pitch it sounds
  const v = s.values[at]!;
  const u = (v - lo) / (hi - lo || 1);
  const f = freqOf(u, map);
  const cx = X(at);
  const cy = Y(v);
  const fy = yOfF(f);
  ctx.strokeStyle = tk.mark;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(px(cx), t);
  ctx.lineTo(px(cx), t + ph);
  ctx.moveTo(cx, px(cy));
  ctx.lineTo(ax, px(cy));
  ctx.stroke();
  ctx.setLineDash([]);
  // snapped to a semitone, the pitch sits off the value's line: show the step
  if (Math.abs(fy - cy) > 0.5) {
    ctx.beginPath();
    ctx.moveTo(ax - 4, px(cy));
    ctx.lineTo(ax - 4, px(fy));
    ctx.lineTo(ax, px(fy));
    ctx.stroke();
  }
  ctx.fillStyle = tk.mark;
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(ax, fy);
  ctx.lineTo(ax - 6, fy - 4);
  ctx.lineTo(ax - 6, fy + 4);
  ctx.closePath();
  ctx.fill();
  const tag = `${s.step.toUpperCase()} ${at + 1} · ${fmt(v)}${s.unit ? ` ${s.unit.toUpperCase()}` : ""} · ${f.toFixed(0)} HZ`;
  const tw = ctx.measureText(tag).width;
  ctx.textAlign = "left";
  const tx = Math.max(l, Math.min(x1 - tw, cx - tw / 2));
  ctx.fillText(tag, tx, t - 10);
}
