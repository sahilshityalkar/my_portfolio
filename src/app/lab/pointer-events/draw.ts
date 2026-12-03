import type { CanvasSize, Tokens } from "@/lab/kit";
import { eventInterval, pathOf, positionAt, type Frame, type Stroke } from "./stroke";

/** Which event is under inspection: stroke index and frame index. */
export type Pick = { s: number; f: number; n: number };

const width = (p: number) => 1 + 8 * p;

function cross(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x - r, y - r);
  ctx.lineTo(x + r, y + r);
  ctx.moveTo(x - r, y + r);
  ctx.lineTo(x + r, y - r);
  ctx.stroke();
}

export type PadOptions = { predictions: boolean; tilt: boolean; eventLine: boolean; title: string };

/** The drawing: the stroke at its pressure, every coalesced sample, every event, the predictions and the tilt. */
export function drawPad(el: HTMLCanvasElement, size: CanvasSize, k: Tokens, strokes: Stroke[], pick: Pick | null, opt: PadOptions) {
  const ctx = el.getContext("2d");
  if (!ctx) return;
  const { w, h, dpr } = size;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.font = `10px ${k.mono}`;

  // the sheet: small crosses every 32 px
  ctx.strokeStyle = k.rule;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 32; x < w; x += 32)
    for (let y = 32; y < h; y += 32) {
      const X = Math.round(x) + 0.5;
      const Y = Math.round(y) + 0.5;
      ctx.moveTo(X - 3, Y);
      ctx.lineTo(X + 3, Y);
      ctx.moveTo(X, Y - 3);
      ctx.lineTo(X, Y + 3);
    }
  ctx.stroke();

  label(ctx, k, opt.title, 12, 18, "left", k.ink3);

  if (!strokes.length) {
    ctx.textAlign = "center";
    ctx.fillText("DRAW HERE WITH A PEN, A FINGER OR THE MOUSE", w / 2, h / 2);
    return;
  }

  strokes.forEach((s, si) => {
    // a resized pad scales the drawing evenly, so it keeps its shape and stays on the sheet
    const sc = Math.min(w / s.w, h / s.h);
    const path = pathOf(s);
    const X = (v: number) => v * sc;
    const moves = s.frames.filter((f) => f.kind === "move");

    // tilt: the pen's shadow on the surface, longer as it leans further
    if (opt.tilt) {
      ctx.strokeStyle = k.ink3;
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      for (const f of moves) {
        const L = (w < 520 ? 12 : 18) * Math.cos(f.e.alt);
        if (L < 0.5) continue;
        ctx.moveTo(X(f.e.x), X(f.e.y));
        ctx.lineTo(X(f.e.x) + Math.cos(f.e.az) * L, X(f.e.y) + Math.sin(f.e.az) * L);
      }
      ctx.stroke();
    }

    // the stroke, through every sample, as wide as the pressure
    ctx.strokeStyle = k.ink;
    ctx.lineCap = "round";
    if (path.length === 1) {
      ctx.fillStyle = k.ink;
      ctx.beginPath();
      ctx.arc(X(path[0]!.x), X(path[0]!.y), width(path[0]!.p) / 2, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]!;
      const b = path[i]!;
      ctx.lineWidth = width((a.p + b.p) / 2);
      ctx.beginPath();
      ctx.moveTo(X(a.x), X(a.y));
      ctx.lineTo(X(b.x), X(b.y));
      ctx.stroke();
    }
    ctx.lineCap = "butt";

    // each coalesced sample, a pinhole in the ink
    ctx.fillStyle = k.paper2;
    for (const p of path) {
      ctx.beginPath();
      ctx.arc(X(p.x), X(p.y), 1.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // the polygon you get from event positions alone
    if (opt.eventLine) {
      ctx.strokeStyle = k.mark;
      ctx.lineWidth = 1;
      ctx.beginPath();
      s.frames.forEach((f, i) => (i ? ctx.lineTo(X(f.e.x), X(f.e.y)) : ctx.moveTo(X(f.e.x), X(f.e.y))));
      ctx.stroke();
    }

    // each dispatched event
    ctx.strokeStyle = k.mark;
    ctx.lineWidth = 1;
    for (const f of moves) {
      ctx.beginPath();
      ctx.arc(X(f.e.x), X(f.e.y), w < 520 ? 2.75 : 3.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // predictions against where the pen really was at that time
    if (opt.predictions) {
      ctx.lineWidth = 1;
      for (const f of moves) {
        for (const q of f.p) {
          const at = positionAt(path, q.t);
          ctx.strokeStyle = k.ink2;
          cross(ctx, X(q.x), X(q.y), 2.5);
          if (at) {
            ctx.strokeStyle = k.ink3;
            ctx.setLineDash([2, 2]);
            ctx.beginPath();
            ctx.moveTo(X(q.x), X(q.y));
            ctx.lineTo(X(at.x), X(at.y));
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }
      }
    }

    if (pick && pick.s === si) drawPick(ctx, k, s.frames[pick.f]!, pick.n, X, w, opt);
  });
}

function drawPick(
  ctx: CanvasRenderingContext2D,
  k: Tokens,
  f: Frame,
  n: number,
  X: (v: number) => number,
  w: number,
  opt: PadOptions,
) {
  const x = X(f.e.x);
  const y = X(f.e.y);
  ctx.strokeStyle = k.mark;
  ctx.fillStyle = k.mark;
  ctx.lineWidth = 1.5;
  if (opt.tilt) {
    const L = 40 * Math.cos(f.e.alt);
    if (L >= 0.5) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(f.e.az) * L, y + Math.sin(f.e.az) * L);
      ctx.stroke();
    }
  }
  ctx.beginPath();
  ctx.arc(x, y, 8, 0, Math.PI * 2);
  ctx.stroke();
  for (const c of f.c) {
    ctx.beginPath();
    ctx.arc(X(c.x), X(c.y), 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  if (opt.predictions && f.p.length) {
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (const q of f.p) ctx.lineTo(X(q.x), X(q.y));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 1.5;
    for (const q of f.p) cross(ctx, X(q.x), X(q.y), 4);
  }
  // the label rides in the sheet's header, out of the drawing's way
  ctx.font = `10px ${k.mono}`;
  const text = `EVENT ${n} · ${f.c.length} SAMPLE${f.c.length === 1 ? "" : "S"} · ${f.p.length} PREDICTED`;
  label(ctx, k, text, w - 12, w < 520 ? 34 : 18, "right", k.mark);
}

/** Mono text on a patch of paper, so the sheet's crosses do not run through it. */
function label(ctx: CanvasRenderingContext2D, k: Tokens, text: string, x: number, y: number, align: "left" | "right", color: string) {
  const tw = ctx.measureText(text).width;
  const x0 = align === "left" ? x : x - tw;
  ctx.fillStyle = k.paper2;
  ctx.fillRect(x0 - 4, y - 10, tw + 8, 14);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
}

function niceStep(span: number, n: number) {
  const raw = span / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}

/** Pressure against time around the picked event: event hairlines, the samples between them, the predictions ahead. */
export function drawStrip(el: HTMLCanvasElement, size: CanvasSize, k: Tokens, stroke: Stroke | null, pick: Pick | null, t0: number) {
  const ctx = el.getContext("2d");
  if (!ctx) return;
  const { w, h, dpr } = size;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.font = `10px ${k.mono}`;
  ctx.lineWidth = 1;
  const pad = { l: 38, r: 14, t: 34, b: 26 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;
  ctx.fillStyle = k.ink3;
  ctx.textAlign = "left";
  if (!stroke || !pick) {
    ctx.fillText("PRESSURE AGAINST TIME · NO EVENT YET", 8, 14);
    return;
  }
  const f = stroke.frames[pick.f]!;
  const gap = eventInterval(stroke);
  const frames = w < 480 ? 3 : 6;
  const lo = f.e.t - gap * frames;
  const hi = f.e.t + gap * frames;
  const X = (t: number) => pad.l + ((t - lo) / (hi - lo)) * pw;
  const Y = (p: number) => pad.t + (1 - p) * ph;

  ctx.fillText(`PRESSURE AROUND EVENT ${pick.n}`, 8, 14);
  ctx.textAlign = "right";
  ctx.fillText("MS", w - 6, h - 8);

  // pressure grid
  for (const p of [0, 0.5, 1]) {
    const y = Math.round(Y(p)) + 0.5;
    ctx.strokeStyle = p === 0 ? k.ruleStrong : k.rule;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(pad.l + pw, y);
    ctx.stroke();
    ctx.fillStyle = k.ink3;
    ctx.fillText(p.toFixed(1), pad.l - 6, y + 3);
  }
  // time ticks from the drawing's first sample
  const step = niceStep(hi - lo, w < 480 ? 3 : 6);
  ctx.textAlign = "center";
  for (let t = Math.ceil((lo - t0) / step) * step; t + t0 <= hi; t += step) {
    const x = Math.round(X(t + t0)) + 0.5;
    ctx.strokeStyle = k.ruleStrong;
    ctx.beginPath();
    ctx.moveTo(x, pad.t + ph);
    ctx.lineTo(x, pad.t + ph + 4);
    ctx.stroke();
    if (x < w - 30) ctx.fillText(String(Math.round(t)), x, pad.t + ph + 15);
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(pad.l, pad.t - 20, pw, ph + 20);
  ctx.clip();

  // event hairlines
  for (const fr of stroke.frames) {
    if (fr.e.t < lo - gap || fr.e.t > hi + gap) continue;
    const x = Math.round(X(fr.e.t)) + 0.5;
    ctx.strokeStyle = fr === f ? k.mark : k.ink3;
    ctx.setLineDash(fr === f ? [] : [2, 3]);
    ctx.beginPath();
    ctx.moveTo(x, pad.t - 4);
    ctx.lineTo(x, pad.t + ph);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // pressure through every sample
  const path = pathOf(stroke);
  ctx.strokeStyle = k.ink;
  ctx.beginPath();
  let started = false;
  for (const s of path) {
    if (s.t < lo - gap || s.t > hi + gap) continue;
    if (started) ctx.lineTo(X(s.t), Y(s.p));
    else ctx.moveTo(X(s.t), Y(s.p));
    started = true;
  }
  ctx.stroke();
  ctx.fillStyle = k.ink;
  for (const s of path) {
    if (s.t < lo - gap || s.t > hi + gap) continue;
    ctx.beginPath();
    ctx.arc(X(s.t), Y(s.p), 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = k.mark;
  for (const s of f.c) {
    ctx.beginPath();
    ctx.arc(X(s.t), Y(s.p), 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = k.mark;
  ctx.lineWidth = 1.5;
  for (const q of f.p) cross(ctx, X(q.t), Y(q.p), 3.5);
  ctx.restore();

  // the bracket over this event's samples: from the previous event to this one
  const prev = stroke.frames[pick.f - 1];
  if (prev) {
    const xa = X(prev.e.t);
    const xb = X(f.e.t);
    const y = pad.t - 12.5;
    ctx.strokeStyle = k.mark;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(xa, y + 4);
    ctx.lineTo(xa, y);
    ctx.lineTo(xb, y);
    ctx.lineTo(xb, y + 4);
    ctx.stroke();
    const text = `${f.c.length} IN ${(f.e.t - prev.e.t).toFixed(1)} MS`;
    ctx.fillStyle = k.mark;
    ctx.textAlign = "left";
    const tw = ctx.measureText(text).width;
    ctx.fillText(text, Math.max(pad.l, Math.min(w - tw - 6, xb + 6)), y + 3);
  }
}
