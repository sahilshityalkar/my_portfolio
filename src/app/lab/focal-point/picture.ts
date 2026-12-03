import { rng, type Tokens } from "@/lab/kit";

/** The picture's natural size, in pixels: what the img reports as naturalWidth and naturalHeight. */
export const W = 1200;
export const H = 800;

/** Where the lighthouse's lamp sits, as fractions of the picture: the starting focal point. */
export const LAMP = { x: 868 / W, y: 168 / H };

/**
 * A pen drawing of a lighthouse on a headland, made on a canvas in the
 * theme's ink and pencil and turned into an image file. The subject sits well
 * off centre on purpose, where a centred crop loses it.
 */
export function drawPicture(ctx: CanvasRenderingContext2D, t: Tokens) {
  const r = rng(12);
  ctx.fillStyle = t.paper;
  ctx.fillRect(0, 0, W, H);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const horizon = 470;

  // the sky: sparse horizontal hatching, thinning upward
  ctx.strokeStyle = t.ruleStrong;
  ctx.lineWidth = 1.5;
  for (let y = 60; y < horizon - 10; y += 14) {
    const density = (y - 40) / (horizon - 40);
    let x = r() * 60;
    while (x < W) {
      const len = 30 + r() * 120 * density;
      if (r() < 0.35 + density * 0.5) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(Math.min(W, x + len), y);
        ctx.stroke();
      }
      x += len + 20 + r() * 80;
    }
  }

  // the moon, upper left
  ctx.fillStyle = t.paper;
  ctx.strokeStyle = t.ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(250, 170, 54, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // the beam from the lamp, two pencil wedges
  ctx.fillStyle = t.markSoft;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(868, 168);
    ctx.lineTo(868 + dir * 700, 168 - 70);
    ctx.lineTo(868 + dir * 700, 168 + 60);
    ctx.closePath();
    ctx.fill();
  }

  // the sea: wavy strokes, closer together near the horizon
  ctx.strokeStyle = t.ink2;
  for (let i = 0; i < 26; i++) {
    const y = horizon + 6 + Math.pow(i / 25, 1.6) * (H - horizon - 10);
    ctx.lineWidth = 1 + (i / 25) * 1.8;
    let x = r() * 40 - 40;
    while (x < W) {
      const len = 40 + r() * 90;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + len / 2, y - 3 - (i / 25) * 6, x + len, y);
      ctx.stroke();
      x += len + 14 + r() * 40;
    }
  }
  ctx.strokeStyle = t.ink;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, horizon);
  ctx.lineTo(W, horizon);
  ctx.stroke();

  // the headland, right
  const land: [number, number][] = [
    [640, H],
    [690, 560],
    [742, 470],
    [770, 420],
    [820, 396],
    [960, 392],
    [1040, 414],
    [1110, 450],
    [1200, 470],
    [1200, H],
  ];
  ctx.fillStyle = t.paper2;
  ctx.strokeStyle = t.ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  land.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // cross hatching on the cliff face
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = t.ink3;
  ctx.lineWidth = 1.5;
  for (let k = -400; k < 800; k += 16) {
    ctx.beginPath();
    ctx.moveTo(640 + k, H);
    ctx.lineTo(640 + k + 400, H - 400);
    ctx.stroke();
  }
  for (let k = 0; k < 600; k += 22) {
    ctx.beginPath();
    ctx.moveTo(660 + k, 520);
    ctx.lineTo(660 + k + 260, H);
    ctx.stroke();
  }
  ctx.restore();

  // the lighthouse: a tapered tower with pencil bands
  const base = 396;
  const top = 196;
  const cx = 868;
  const half = (y: number) => 22 + ((y - top) / (base - top)) * 12;
  const tower = () => {
    ctx.beginPath();
    ctx.moveTo(cx - half(base), base);
    ctx.lineTo(cx - half(top), top);
    ctx.lineTo(cx + half(top), top);
    ctx.lineTo(cx + half(base), base);
    ctx.closePath();
  };
  ctx.fillStyle = t.paper;
  tower();
  ctx.fill();
  ctx.save();
  tower();
  ctx.clip();
  ctx.fillStyle = t.mark;
  for (let y = top + 36; y < base; y += 72) ctx.fillRect(cx - 40, y, 80, 36);
  ctx.restore();
  ctx.strokeStyle = t.ink;
  ctx.lineWidth = 3;
  tower();
  ctx.stroke();
  // the gallery, the lamp room and the cap
  ctx.strokeRect(cx - 32, top - 8, 64, 8);
  ctx.fillStyle = t.paper;
  ctx.fillRect(cx - 18, 150, 36, 38);
  ctx.strokeRect(cx - 18, 150, 36, 38);
  ctx.fillStyle = t.mark;
  ctx.beginPath();
  ctx.arc(cx, 169, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = t.ink;
  ctx.beginPath();
  ctx.moveTo(cx - 26, 150);
  ctx.lineTo(cx, 122);
  ctx.lineTo(cx + 26, 150);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, 122);
  ctx.lineTo(cx, 106);
  ctx.stroke();
  // a door
  ctx.fillStyle = t.ink;
  ctx.fillRect(cx - 7, base - 26, 14, 26);

  // a small boat, left, and its reflection
  ctx.strokeStyle = t.ink;
  ctx.lineWidth = 3;
  ctx.fillStyle = t.paper;
  ctx.beginPath();
  ctx.moveTo(196, 540);
  ctx.lineTo(304, 540);
  ctx.lineTo(286, 560);
  ctx.lineTo(214, 560);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(250, 540);
  ctx.lineTo(250, 452);
  ctx.stroke();
  ctx.fillStyle = t.paper;
  ctx.beginPath();
  ctx.moveTo(254, 458);
  ctx.lineTo(300, 532);
  ctx.lineTo(254, 532);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // birds
  ctx.lineWidth = 2.5;
  for (const [x, y, s] of [
    [520, 250, 14],
    [556, 226, 11],
    [598, 262, 9],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(x - s, y);
    ctx.quadraticCurveTo(x - s / 2, y - s * 0.7, x, y);
    ctx.quadraticCurveTo(x + s / 2, y - s * 0.7, x + s, y);
    ctx.stroke();
  }
}
