/**
 * What the browser actually paints for one vertical line: stroke it into a
 * small canvas at a given device pixel ratio and read the pixels back. The
 * coverage of each device pixel column is its alpha.
 */

export type Raster = {
  /** Device pixel index of the first column. */
  first: number;
  /** Coverage of each column, 0 to 1, as read back from the canvas. */
  cov: number[];
};

/** The window of CSS px every loupe shows: three CSS pixels around both lines. */
export const WINDOW: readonly [number, number] = [8.75, 11.75];

let scratch: HTMLCanvasElement | null = null;

/** Stroke a vertical line of `width` CSS px centred on `x` at ratio `dpr` and measure it. */
export function rasterise(x: number, width: number, dpr: number, win = WINDOW): Raster {
  const first = Math.floor(win[0] * dpr);
  const last = Math.ceil(win[1] * dpr);
  scratch ??= document.createElement("canvas");
  scratch.width = last - first;
  scratch.height = 3;
  const ctx = scratch.getContext("2d", { willReadFrequently: true });
  if (!ctx) return { first, cov: [] };
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, scratch.width, scratch.height);
  // CSS px to device px, with the window's first device column at 0
  ctx.setTransform(dpr, 0, 0, dpr, -first, 0);
  ctx.strokeStyle = "#000";
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x, -10);
  ctx.lineTo(x, 10);
  ctx.stroke();
  const data = ctx.getImageData(0, 1, scratch.width, 1).data;
  const cov: number[] = [];
  for (let i = 0; i < scratch.width; i++) cov.push(data[i * 4 + 3]! / 255);
  return { first, cov };
}

/**
 * Snap a line to device pixels: round its width to whole device pixels, then
 * centre it on a pixel boundary (even width) or a pixel centre (odd width).
 */
export function snap(x: number, width: number, dpr: number) {
  const wd = Math.max(1, Math.round(width * dpr));
  const centre = wd % 2 ? Math.floor(x * dpr) + 0.5 : Math.round(x * dpr);
  return { x: centre / dpr, width: wd / dpr, device: wd };
}

/** Columns touched, and whether every touched column is (nearly) full. */
export function verdict(r: Raster) {
  const touched = r.cov.filter((c) => c > 0.02);
  const partial = touched.filter((c) => c < 0.98);
  const peak = Math.max(0, ...touched);
  return { columns: touched.length, partial: partial.length, crisp: touched.length > 0 && partial.length === 0, peak };
}

export const fmt = (v: number) => String(Number(v.toFixed(2)));
