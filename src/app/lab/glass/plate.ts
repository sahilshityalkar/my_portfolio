import type { Tokens } from "@/lab/kit";

/**
 * The page under the glass: sample text set in the site's own faces on a 2D
 * canvas, at more pixels than the screen has, so the lens has detail to
 * magnify. The result is uploaded as a WebGL2 texture (see gl.ts).
 */

export const SAMPLE = [
  "A reading glass is the oldest optical instrument most people own. Hold a convex lens a little closer to the page than its focal length and you see an upright virtual image, larger than the type beneath it.",
  "The nearer the page sits to the focal point, the larger the image grows, until at the focal point itself it runs away. Glass bends blue light a little more than red, so the blue image is a little larger than the red one: at the centre they agree, toward the rim they drift apart into coloured fringes.",
  "Lens makers cement a crown glass to a flint glass to cancel that drift. A single lens, like this one, cannot.",
];

/** Largest texture side we ask for: every WebGL2 implementation supports at least 4096. */
const MAX_SIDE = 4096;

/** Texture pixels per CSS pixel: twice the screen's density, within MAX_SIDE. */
export const plateScale = (w: number, h: number, dpr: number) => Math.min(2 * dpr, MAX_SIDE / Math.max(w, h));

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** Paint the plate into `canvas` at `scale` texture pixels per CSS pixel. */
export function paintPlate(canvas: HTMLCanvasElement, w: number, h: number, scale: number, t: Tokens) {
  const tw = Math.round(w * scale);
  const th = Math.round(h * scale);
  canvas.width = tw;
  canvas.height = th;
  // a CPU-backed canvas: the upload to WebGL then copies memory instead of reading back from the GPU
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return { tw, th };
  ctx.setTransform(tw / w, 0, 0, th / h, 0, 0);
  ctx.fillStyle = t.paper2;
  ctx.fillRect(0, 0, w, h);

  const pad = w < 480 ? 16 : 32;
  const right = w - pad;

  // a ruler in CSS pixels: under the lens its ticks spread by the magnification
  const ry = pad + 18;
  ctx.strokeStyle = t.ink3;
  ctx.fillStyle = t.ink3;
  ctx.lineWidth = 1;
  ctx.font = `9px ${t.mono}`;
  ctx.textAlign = "center";
  const every = w < 480 ? 100 : 50;
  ctx.beginPath();
  ctx.moveTo(pad, ry + 0.5);
  ctx.lineTo(right, ry + 0.5);
  for (let x = 0; pad + x <= right + 0.01; x += 10) {
    const X = pad + x + 0.5;
    const long = x % every === 0;
    ctx.moveTo(X, ry);
    ctx.lineTo(X, ry - (long ? 8 : x % 50 === 0 ? 6 : 4));
    if (long) ctx.fillText(String(x), X, ry - 11);
  }
  ctx.stroke();
  ctx.textAlign = "left";

  // a mono caption that states what the plate is
  ctx.font = `10px ${t.mono}`;
  const caption = `SAMPLE TEXT · RULER IN CSS PX · TEXTURE ${tw} × ${th} PX`;
  ctx.fillText(ctx.measureText(caption).width <= right - pad ? caption : `SAMPLE TEXT · TEXTURE ${tw} × ${th}`, pad, ry + 22);

  // the paragraphs, at the largest size (15 to 30 px) at which they all fit
  const top = ry + 30;
  const fit = (size: number) => {
    ctx.font = `${size}px ${t.serif}`;
    const lead = Math.round(size * 1.45);
    const paras: { text: string; y: number }[][] = [];
    let y = top + lead;
    for (const para of SAMPLE) {
      paras.push(wrap(ctx, para, right - pad).map((text) => ({ text, y: (y += lead) - lead })));
      y += Math.round(lead * 0.5);
    }
    return paras;
  };
  const last = (paras: { y: number }[][]) => paras.at(-1)?.at(-1)?.y ?? 0;
  let size = 30;
  let set = fit(size);
  while (size > 15 && last(set) > h - pad) set = fit(--size);
  // on a small stage, set only the paragraphs that fit whole, so none ends mid-sentence at the edge
  ctx.fillStyle = t.ink;
  const whole = set.filter((para, i) => i === 0 || (para.at(-1)?.y ?? 0) <= h - pad / 2);
  for (const para of whole) for (const l of para) if (l.y <= h - pad / 2) ctx.fillText(l.text, pad, l.y);
  return { tw, th };
}
