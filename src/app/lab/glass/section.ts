import type { Tokens } from "@/lab/kit";
import { HEIGHT_MM, type Optics } from "./optics";

/**
 * The lens seen side on, as a ray construction: the axis runs left to right,
 * the page stands on the left of the lens and the eye is off to the right.
 * Two rays from the tip of a letter (one parallel to the axis, one through
 * the centre of the lens) leave the lens diverging; traced back, they meet
 * at the virtual image, which is where the eye thinks the letter is.
 */

function arrowHead(ctx: CanvasRenderingContext2D, x: number, y: number, dx: number, dy: number, size = 5) {
  const l = Math.hypot(dx, dy) || 1;
  const ux = dx / l;
  const uy = dy / l;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - ux * size - uy * size * 0.5, y - uy * size + ux * size * 0.5);
  ctx.lineTo(x - ux * size + uy * size * 0.5, y - uy * size - ux * size * 0.5);
  ctx.closePath();
  ctx.fill();
}

function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

/** A dimension: a hairline between ticks with its value above it (or beside it when short). */
function dimension(ctx: CanvasRenderingContext2D, x1: number, x2: number, y: number, text: string, t: Tokens, short = text) {
  const a = Math.round(Math.min(x1, x2)) + 0.5;
  const b = Math.round(Math.max(x1, x2)) + 0.5;
  const Y = Math.round(y) + 0.5;
  ctx.strokeStyle = t.ink3;
  ctx.fillStyle = t.ink3;
  ctx.lineWidth = 1;
  line(ctx, a, Y, b, Y);
  line(ctx, a, Y - 4, a, Y + 4);
  line(ctx, b, Y - 4, b, Y + 4);
  const fit = [text, short].find((s) => ctx.measureText(s).width + 8 <= b - a);
  const label = fit ?? text;
  const tw = ctx.measureText(label).width;
  const lx = fit ? (a + b) / 2 - tw / 2 : b + 6;
  const ly = fit ? Y - 4 : Y + 3;
  // knock the paper out behind the figure, so a ray passing under it never strikes through it
  ctx.fillStyle = t.paper2;
  ctx.fillRect(lx - 2, ly - 9, tw + 4, 11);
  ctx.fillStyle = t.ink3;
  ctx.textAlign = "left";
  ctx.fillText(label, lx, ly);
}

const mm = (v: number) => `${v >= 100 ? Math.round(v) : v.toFixed(v >= 10 ? 0 : 1)} MM`;

export function drawSection(ctx: CanvasRenderingContext2D, w: number, h: number, o: Optics, t: Tokens) {
  ctx.clearRect(0, 0, w, h);
  ctx.font = `10px ${t.mono}`;
  ctx.lineWidth = 1;

  const pad = 16;
  const top = 34; // room for the title
  const y0 = Math.round(top + (h - top - 58) * 0.78) + 0.5; // the axis; dimensions go below it
  const vMax = Math.max(...o.image); // farthest image (blue)
  const fOn = Number.isFinite(o.focal) && o.focal <= Math.max(1.6 * vMax, 120);
  const rightMM = fOn ? o.focal * 1.15 : Math.max(0.6 * vMax, 60);
  const leftMM = vMax * 1.08;
  // px per mm, both directions; capped so a wide screen centres the drawing instead of stretching it
  // room on the left for the image's two-line label
  const reserve = Math.max(ctx.measureText("IMAGE").width, ctx.measureText("×0.00").width) + 10;
  const s = Math.min(3.2, (w - 2 * pad - reserve - 10) / (leftMM + rightMM));
  const x0 = Math.max(pad + reserve, (w - (leftMM + rightMM) * s) / 2);
  const xLens = Math.round(x0 + leftMM * s) + 0.5;
  const X = (d: number) => xLens - d * s; // distance in front of the lens (towards the page) to x

  // an object small enough that its largest image still fits above the axis
  const room = y0 - top - 14;
  const obj = Math.min(60, room / Math.max(...o.mag));
  const xPage = X(HEIGHT_MM);
  const tipY = y0 - obj;

  ctx.fillStyle = t.ink3;
  ctx.textAlign = "left";
  ctx.fillText(`SECTION THROUGH THE AXIS · 1 MM = ${s.toFixed(2)} PX`, pad, 18);

  // the axis
  ctx.strokeStyle = t.ruleStrong;
  ctx.setLineDash([10, 3, 2, 3]);
  line(ctx, pad, y0, w - pad, y0);
  ctx.setLineDash([]);

  // the page, edge on
  ctx.strokeStyle = t.ink3;
  const px = Math.round(xPage) + 0.5;
  line(ctx, px, tipY - 10, px, y0 + 6);
  ctx.textAlign = "right";
  ctx.fillText("PAGE", px - 5, y0 + 13);

  // the lens: a thin-lens symbol, convex (arrowheads pointing out)
  const lensH = Math.max(obj + 12, 30);
  ctx.strokeStyle = t.ink;
  ctx.fillStyle = t.ink;
  // the lower half stops short of the dimension lines below the axis
  const lensLow = y0 + Math.min(lensH * 0.5, 18);
  line(ctx, xLens, y0 - lensH, xLens, lensLow);
  arrowHead(ctx, xLens, y0 - lensH, 0, -1, 5);
  arrowHead(ctx, xLens, lensLow, 0, 1, 5);
  ctx.textAlign = "left";
  ctx.fillText(`LENS ${o.power.toFixed(1)} D`, xLens + 7, y0 - lensH + 4);

  // the focal point behind the lens
  const right = w - pad;
  if (Number.isFinite(o.focal)) {
    const xf = xLens + o.focal * s;
    if (xf <= right) {
      ctx.fillStyle = t.ink;
      ctx.beginPath();
      ctx.arc(xf, y0, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.textAlign = "center";
      ctx.fillText("F′", xf, y0 + 16);
    }
  }

  // rays: real paths in ink, traced back in dashes
  const slope = Number.isFinite(o.focal) ? obj / (o.focal * s) : 0; // ray 1 falls by `obj` over f
  const chief = obj / (HEIGHT_MM * s); // ray 2 falls by `obj` over h
  ctx.save();
  ctx.beginPath();
  ctx.rect(pad, top - 6, w - 2 * pad, h - top);
  ctx.clip();
  ctx.strokeStyle = t.ink;
  ctx.lineWidth = 1.25;
  line(ctx, xPage, tipY, xLens, tipY);
  line(ctx, xLens, tipY, right, tipY + slope * (right - xLens));
  line(ctx, xPage, tipY, right, tipY + chief * (right - xPage));
  const xImg = X(o.image[1]);
  ctx.strokeStyle = t.ink3;
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  line(ctx, xLens, tipY, xImg, tipY - slope * (xLens - xImg));
  line(ctx, xPage, tipY, xImg, tipY - chief * (xPage - xImg));
  ctx.setLineDash([]);
  ctx.restore();

  // the letter on the page
  ctx.strokeStyle = t.ink;
  ctx.fillStyle = t.ink;
  ctx.lineWidth = 1.5;
  line(ctx, px, y0, px, tipY + 4);
  arrowHead(ctx, px, tipY, 0, -1, 6);

  // the virtual image, and its red and blue versions along the chief ray
  const imgTop = y0 - obj * o.mag[1];
  const ix = Math.round(xImg) + 0.5;
  ctx.strokeStyle = t.mark;
  ctx.fillStyle = t.mark;
  line(ctx, ix, y0, ix, imgTop + 4);
  arrowHead(ctx, ix, imgTop, 0, -1, 6);
  ctx.lineWidth = 1;
  ctx.textAlign = "right";
  const mid = Math.round((y0 + imgTop) / 2);
  ctx.fillText("IMAGE", ix - 6, mid - 2);
  ctx.fillText(`×${o.mag[1].toFixed(2)}`, ix - 6, mid + 10);
  if (o.dispersion > 0 && o.power > 0) {
    const pts = [0, 2].map((i) => ({ x: X(o.image[i]!), y: y0 - obj * o.mag[i]!, name: i ? "F" : "C" }));
    for (const p of pts) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    // the blue image lies farther out along the chief ray, the red one nearer: label them outward
    // only once the two points are far enough apart to tell which label is which
    const [c, f] = pts;
    if (Math.hypot(f!.x - c!.x, f!.y - c!.y) >= 12) {
      ctx.textAlign = "right";
      ctx.fillText(f!.name, f!.x - 5, f!.y - 3);
      ctx.textAlign = "left";
      ctx.fillText(c!.name, c!.x + 5, c!.y + 10);
    }
  }

  // dimensions, measured from the lens
  ctx.lineWidth = 1;
  dimension(ctx, xPage, xLens, y0 + 26, `h ${mm(HEIGHT_MM)}`, t, `h ${HEIGHT_MM}`);
  if (fOn) dimension(ctx, xLens, xLens + o.focal * s, y0 + 26, `f ${mm(o.focal)}`, t, `f ${o.focal.toFixed(0)}`);
  else {
    const text = Number.isFinite(o.focal) ? `f ${mm(o.focal)} →` : "f ∞";
    ctx.textAlign = "left";
    ctx.fillStyle = t.paper2;
    ctx.fillRect(xLens + 6, y0 + 20, ctx.measureText(text).width + 4, 11);
    ctx.fillStyle = t.ink3;
    ctx.fillText(text, xLens + 8, y0 + 29);
  }
  dimension(ctx, xImg, xLens, y0 + 46, `v ${mm(o.image[1])}`, t, `v ${o.image[1].toFixed(0)}`);
}
