import type { CanvasSize, Tokens } from "@/lab/kit";
import { capOf, ratioOf, rootSpan, type Geo } from "./geometry";

export type Last = { ratio: number; isIn: boolean; n: number } | null;

/** How far above and below the content the drawing reaches: the largest rootMargin and a little air. */
const EXT = 130;

/**
 * The scroller drawn to scale on the left (content, scrollport, root rectangle
 * after rootMargin, the part of each target inside it), and one ratio row per
 * target on the right: thresholds as ticks, the ratio now as a bar, the last
 * reported ratio as a pencil mark.
 */
export function drawMap(
  el: HTMLCanvasElement,
  size: CanvasSize,
  k: Tokens,
  geo: Geo,
  top: number,
  margin: number,
  thresholds: number[],
  last: Last[],
) {
  const ctx = el.getContext("2d");
  if (!ctx) return;
  const { w, h, dpr } = size;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.font = `10px ${k.mono}`;
  ctx.lineWidth = 1;
  const pad = { t: 34, b: 14 };
  const narrow = w < 420;
  const mapX = 16;
  const mw = Math.round(Math.min(150, Math.max(70, w * 0.26)));
  const s = (h - pad.t - pad.b) / (geo.content + 2 * EXT);
  const Y = (v: number) => pad.t + (v + EXT) * s;
  const span = rootSpan(top, geo.port, margin);
  const n = geo.targets.length;

  ctx.fillStyle = k.ink3;
  ctx.textAlign = "left";
  ctx.fillText("TO SCALE", mapX - 4, 16);

  // the content box
  ctx.fillStyle = k.paper;
  ctx.fillRect(mapX, Y(0), mw, geo.content * s);
  ctx.strokeStyle = k.rule;
  ctx.strokeRect(mapX + 0.5, Math.round(Y(0)) + 0.5, mw - 1, Math.round(geo.content * s) - 1);

  // targets, and the part of each inside the root
  geo.targets.forEach((t) => {
    const x = mapX + 6;
    const tw = mw - 12;
    const y0 = Y(Math.max(t.top, span[0]));
    const y1 = Y(Math.min(t.top + t.h, span[1]));
    if (y1 > y0) {
      ctx.fillStyle = k.markSoft;
      ctx.fillRect(x, y0, tw, y1 - y0);
    }
    ctx.strokeStyle = k.ink3;
    ctx.strokeRect(x + 0.5, Math.round(Y(t.top)) + 0.5, tw - 1, Math.max(1, Math.round(t.h * s) - 1));
  });

  // the scrollport: what you see
  ctx.strokeStyle = k.ink;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(mapX - 2, Y(top), mw + 4, geo.port * s);
  // the root rectangle after rootMargin
  ctx.strokeStyle = k.mark;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 3]);
  ctx.strokeRect(mapX - 6.5, Math.round(Y(span[0])) + 0.5, mw + 13, Math.max(0, Math.round((span[1] - span[0]) * s)));
  ctx.setLineDash([]);

  // ratio rows
  const rx0 = mapX + mw + (narrow ? 22 : 40);
  const ax0 = rx0 + 26;
  const ax1 = w - (narrow ? 40 : 52);
  const X = (r: number) => ax0 + r * (ax1 - ax0);
  const rowH = (h - pad.t - pad.b) / n;
  ctx.fillStyle = k.ink3;
  ctx.textAlign = "center";
  for (const r of [0, 0.5, 1]) ctx.fillText(r.toFixed(r === 0.5 ? 1 : 0), X(r), 16);
  ctx.textAlign = "right";
  ctx.fillText("LAST", w - 8, 16);
  ctx.strokeStyle = k.rule;
  ctx.beginPath();
  for (const r of [0, 0.5, 1]) {
    const x = Math.round(X(r)) + 0.5;
    ctx.moveTo(x, 22);
    ctx.lineTo(x, h - pad.b);
  }
  ctx.stroke();

  geo.targets.forEach((t, i) => {
    const yc = Math.round(pad.t + (i + 0.5) * rowH) + 0.5;
    const ty = Y(t.top + t.h / 2);
    const now = ratioOf(t, span);
    const L = last[i];
    const inside = now > 0 || (L?.isIn ?? false);

    // leader from the target in the drawing to its row
    ctx.strokeStyle = inside ? k.ruleStrong : k.rule;
    ctx.beginPath();
    ctx.moveTo(mapX + mw - 6, ty);
    ctx.lineTo(mapX + mw + 8, ty);
    ctx.lineTo(rx0 - 6, yc);
    ctx.stroke();

    ctx.fillStyle = inside ? k.ink : k.ink3;
    ctx.textAlign = "left";
    ctx.fillText(String(i + 1).padStart(2, "0"), rx0, yc + 3.5);

    // axis and thresholds
    ctx.strokeStyle = k.ruleStrong;
    ctx.beginPath();
    ctx.moveTo(ax0, yc);
    ctx.lineTo(ax1, yc);
    ctx.stroke();
    ctx.strokeStyle = k.mark;
    ctx.beginPath();
    for (const th of thresholds) {
      const x = Math.round(X(th)) + 0.5;
      ctx.moveTo(x, yc - 5);
      ctx.lineTo(x, yc + 5);
    }
    ctx.stroke();

    // the ratio now, from the layout
    ctx.fillStyle = k.ink;
    if (now > 0) ctx.fillRect(ax0, yc - 2.5, X(now) - ax0, 5);

    // a target taller than the root cannot reach 1
    const cap = capOf(t, geo.port, margin);
    if (cap < 1) {
      ctx.strokeStyle = k.ink2;
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      ctx.moveTo(Math.round(X(cap)) + 0.5, yc - 8);
      ctx.lineTo(Math.round(X(cap)) + 0.5, yc + 8);
      ctx.stroke();
      ctx.setLineDash([]);
      if (!narrow && rowH > 22) {
        ctx.fillStyle = k.ink2;
        ctx.textAlign = "left";
        ctx.fillText(`MAX ${cap.toFixed(2)}`, X(cap) + 4, yc - 5);
      }
    }

    // the last report: a pencil triangle under the axis, its value at the end of the row
    if (L) {
      const x = X(L.ratio);
      ctx.fillStyle = k.mark;
      ctx.beginPath();
      ctx.moveTo(x, yc + 3);
      ctx.lineTo(x - 4, yc + 10);
      ctx.lineTo(x + 4, yc + 10);
      ctx.closePath();
      ctx.fill();
      ctx.textAlign = "right";
      ctx.fillText(L.ratio.toFixed(2), w - 8, yc + 3.5);
    }
  });
}
