/**
 * The halftone screen: a lattice of square cells at an angle, each printing
 * one dot whose inked area equals the darkness of the picture under it.
 * Pictures are Float32Arrays of linear light, 0 (black) to 1 (white), SW by
 * SH, row by row.
 */

export type Shape = "round" | "square" | "line";

export const SW = 600;
export const SH = 400;

/** sRGB stored value (0 to 1) to linear light. */
export const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Wedge geometry in the generated picture, in units of the picture's height. */
export const WEDGE = { x0: 1.2, x1: 1.4, y0: 0.06, step: 0.08, steps: 11 };

/**
 * The sample picture, from formulas: a sphere lit from the upper left, its
 * shadow on the floor, and an eleven step wedge from 0 to 100% ink.
 */
export function generated(): Float32Array {
  const out = new Float32Array(SW * SH);
  const cx = 0.56;
  const cy = 0.44;
  const R = 0.32;
  const l = norm(-0.45, -0.5, 0.74);
  const hv = norm(l[0], l[1], l[2] + 1);
  const px = 1 / SH;
  for (let y = 0; y < SH; y++) {
    for (let x = 0; x < SW; x++) {
      const X = (x + 0.5) / SH;
      const Y = (y + 0.5) / SH;
      // wall and floor
      let L: number;
      if (Y < 0.72) L = 0.8 - 0.2 * Y;
      else {
        L = 0.5 + 0.3 * ((Y - 0.72) / 0.28);
        const d = ((X - 0.66) / 0.38) ** 2 + ((Y - 0.8) / 0.075) ** 2;
        L *= 1 - 0.6 * (1 - smooth(0.3, 1.1, d));
      }
      // the sphere, its edge smoothed over one pixel
      const dx = (X - cx) / R;
      const dy = (Y - cy) / R;
      const r2 = dx * dx + dy * dy;
      const cover = Math.min(1, Math.max(0, (R - Math.sqrt(r2) * R) / px + 0.5));
      if (cover > 0) {
        const nz = Math.sqrt(Math.max(0, 1 - r2));
        const diff = Math.max(0, dx * l[0] + dy * l[1] + nz * l[2]);
        const spec = Math.max(0, dx * hv[0] + dy * hv[1] + nz * hv[2]) ** 40;
        const bounce = 0.12 * Math.max(0, dy);
        const s = Math.min(1, 0.06 + 0.72 * diff + 0.35 * spec + bounce);
        L = L * (1 - cover) + s * cover;
      }
      // the step wedge: patch k from the top prints k tenths of ink
      if (X >= WEDGE.x0 && X < WEDGE.x1 && Y >= WEDGE.y0 && Y < WEDGE.y0 + WEDGE.step * WEDGE.steps) {
        const k = Math.floor((Y - WEDGE.y0) / WEDGE.step);
        L = 1 - k / 10;
      }
      out[y * SW + x] = L;
    }
  }
  return out;
}

function norm(x: number, y: number, z: number): [number, number, number] {
  const m = Math.hypot(x, y, z);
  return [x / m, y / m, z / m];
}

/** A decoded picture, cropped to fill SW by SH, as linear light. */
export function fromImage(img: HTMLImageElement): Float32Array {
  const c = document.createElement("canvas");
  c.width = SW;
  c.height = SH;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const k = Math.max(SW / img.naturalWidth, SH / img.naturalHeight);
  const w = img.naturalWidth * k;
  const h = img.naturalHeight * k;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, SW, SH);
  ctx.drawImage(img, (SW - w) / 2, (SH - h) / 2, w, h);
  const d = ctx.getImageData(0, 0, SW, SH).data;
  const lut = new Float32Array(256);
  for (let i = 0; i < 256; i++) lut[i] = toLinear(i / 255);
  const out = new Float32Array(SW * SH);
  for (let i = 0; i < SW * SH; i++) out[i] = 0.2126 * lut[d[i * 4]!]! + 0.7152 * lut[d[i * 4 + 1]!]! + 0.0722 * lut[d[i * 4 + 2]!]!;
  return out;
}

/** Light at (u, v), each 0 to 1 across the picture, bilinear, clamped at the edges. */
export function lightAt(src: Float32Array, u: number, v: number) {
  const x = Math.min(SW - 1, Math.max(0, u * SW - 0.5));
  const y = Math.min(SH - 1, Math.max(0, v * SH - 0.5));
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(SW - 1, x0 + 1);
  const y1 = Math.min(SH - 1, y0 + 1);
  const fx = x - x0;
  const fy = y - y0;
  const a = src[y0 * SW + x0]! * (1 - fx) + src[y0 * SW + x1]! * fx;
  const b = src[y1 * SW + x0]! * (1 - fx) + src[y1 * SW + x1]! * fx;
  return a * (1 - fy) + b * fy;
}

/** The mean ink of the whole picture: 1 minus its mean light. */
export function meanInk(src: Float32Array) {
  let s = 0;
  for (let i = 0; i < src.length; i++) s += src[i]!;
  return 1 - s / src.length;
}

/**
 * Area of a round dot of radius r in a cell of side 1, clipped to the cell.
 * Up to r = 1/2 it is the whole circle; past that the four caps beyond the
 * cell's sides are cut off; from r = 1/sqrt(2) the cell is full.
 */
export function roundArea(r: number) {
  const h = 0.5;
  if (r <= h) return Math.PI * r * r;
  if (r >= h * Math.SQRT2) return 1;
  const cap = r * r * Math.acos(h / r) - h * Math.sqrt(r * r - h * h);
  return Math.PI * r * r - 4 * cap;
}

/** Coverage at which round dots first touch their four neighbours: pi / 4. */
export const ROUND_TOUCH = Math.PI / 4;

/** The radius (in cells) of the round dot that inks `a` of its cell, solved by bisection. */
export function roundRadius(a: number) {
  if (a <= 0) return 0;
  if (a >= 1) return Math.SQRT1_2;
  if (a <= ROUND_TOUCH) return Math.sqrt(a / Math.PI);
  let lo = 0.5;
  let hi = Math.SQRT1_2;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (roundArea(mid) < a) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

const LUT_N = 1024;
const lut = new Float32Array(LUT_N + 1);
for (let i = 0; i <= LUT_N; i++) lut[i] = roundRadius(i / LUT_N);
/** roundRadius from a table, for the thousands of cells drawn per frame. */
const radiusOf = (a: number) => {
  const f = Math.min(1, Math.max(0, a)) * LUT_N;
  const i = Math.min(LUT_N - 1, Math.floor(f));
  return lut[i]! + (lut[i + 1]! - lut[i]!) * (f - i);
};

/** The screen: cell side s (px), angle theta (radians), origin at the picture's centre. */
export type Screen = { s: number; theta: number; ox: number; oy: number };

/** Sub-samples per side that make up one cell's tone. */
export const SUB = 4;

export type Cells = { cx: Float32Array; cy: Float32Array; ink: Float32Array; n: number };

/**
 * Every cell that touches the w by h picture, with its ink: 1 minus the mean
 * light of SUB by SUB samples spread evenly across the cell.
 */
export function cellsOver(src: Float32Array, scr: Screen, w: number, h: number): Cells {
  const { s, theta, ox, oy } = scr;
  const ux = Math.cos(theta);
  const uy = Math.sin(theta);
  // lattice coordinates of the picture's corners
  let iMin = Infinity;
  let iMax = -Infinity;
  let jMin = Infinity;
  let jMax = -Infinity;
  for (const [x, y] of [
    [0, 0],
    [w, 0],
    [0, h],
    [w, h],
  ] as const) {
    const pu = ((x - ox) * ux + (y - oy) * uy) / s;
    const pv = (-(x - ox) * uy + (y - oy) * ux) / s;
    iMin = Math.min(iMin, pu);
    iMax = Math.max(iMax, pu);
    jMin = Math.min(jMin, pv);
    jMax = Math.max(jMax, pv);
  }
  const i0 = Math.floor(iMin) - 1;
  const i1 = Math.ceil(iMax) + 1;
  const j0 = Math.floor(jMin) - 1;
  const j1 = Math.ceil(jMax) + 1;
  const cap = (i1 - i0 + 1) * (j1 - j0 + 1);
  const cx = new Float32Array(cap);
  const cy = new Float32Array(cap);
  const ink = new Float32Array(cap);
  const reach = s * Math.SQRT1_2;
  let n = 0;
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const x = ox + i * s * ux - j * s * uy;
      const y = oy + i * s * uy + j * s * ux;
      if (x < -reach || x > w + reach || y < -reach || y > h + reach) continue;
      let L = 0;
      for (let b = 0; b < SUB; b++)
        for (let a = 0; a < SUB; a++) {
          const du = ((a + 0.5) / SUB - 0.5) * s;
          const dv = ((b + 0.5) / SUB - 0.5) * s;
          L += lightAt(src, (x + du * ux - dv * uy) / w, (y + du * uy + dv * ux) / h);
        }
      cx[n] = x;
      cy[n] = y;
      ink[n] = Math.min(1, Math.max(0, 1 - L / (SUB * SUB)));
      n++;
    }
  return { cx, cy, ink, n };
}

/** The cell centre nearest (x, y). */
export function cellAt(scr: Screen, x: number, y: number) {
  const { s, theta, ox, oy } = scr;
  const ux = Math.cos(theta);
  const uy = Math.sin(theta);
  const i = Math.round(((x - ox) * ux + (y - oy) * uy) / s);
  const j = Math.round((-(x - ox) * uy + (y - oy) * ux) / s);
  return { i, j, x: ox + i * s * ux - j * s * uy, y: oy + i * s * uy + j * s * ux };
}

/** The sub-sample positions of the cell centred at (x, y). */
export function samplesOf(scr: Screen, x: number, y: number) {
  const { s, theta } = scr;
  const ux = Math.cos(theta);
  const uy = Math.sin(theta);
  const pts: [number, number][] = [];
  for (let b = 0; b < SUB; b++)
    for (let a = 0; a < SUB; a++) {
      const du = ((a + 0.5) / SUB - 0.5) * s;
      const dv = ((b + 0.5) / SUB - 0.5) * s;
      pts.push([x + du * ux - dv * uy, y + du * uy + dv * ux]);
    }
  return pts;
}

/** The size that defines a dot of `ink` in a cell of side s: radius, side or thickness, in px. */
export function dotSize(shape: Shape, ink: number, s: number) {
  if (shape === "round") return radiusOf(ink) * s;
  if (shape === "square") return Math.sqrt(ink) * s;
  return ink * s;
}

/**
 * Add one dot to a path. Round dots past pi / 4 are drawn as the circle
 * clipped by the cell: four arcs around the corners joined by the straight
 * runs along the cell's sides, so neighbouring dots meet edge to edge.
 */
export function addDot(p: Path2D, shape: Shape, x: number, y: number, ink: number, s: number, theta: number) {
  if (ink <= 0.0005) return;
  const ux = Math.cos(theta);
  const uy = Math.sin(theta);
  const quad = (hu: number, hv: number) => {
    p.moveTo(x + hu * ux - hv * uy, y + hu * uy + hv * ux);
    p.lineTo(x - hu * ux - hv * uy, y - hu * uy + hv * ux);
    p.lineTo(x - hu * ux + hv * uy, y - hu * uy - hv * ux);
    p.lineTo(x + hu * ux + hv * uy, y + hu * uy - hv * ux);
    p.closePath();
  };
  if (shape === "square") {
    const q = (Math.sqrt(ink) * s) / 2;
    quad(q, q);
    return;
  }
  if (shape === "line") {
    quad(s / 2, (ink * s) / 2);
    return;
  }
  const r = radiusOf(ink) * s;
  const h = s / 2;
  if (r <= h) {
    p.moveTo(x + r, y);
    p.arc(x, y, r, 0, Math.PI * 2);
    return;
  }
  if (r >= h * Math.SQRT2 - 1e-6) {
    quad(h, h);
    return;
  }
  const al = Math.atan2(Math.sqrt(r * r - h * h), h);
  p.moveTo(x + r * Math.cos(theta + al), y + r * Math.sin(theta + al));
  for (let k = 0; k < 4; k++) p.arc(x, y, r, theta + (k * Math.PI) / 2 + al, theta + ((k + 1) * Math.PI) / 2 - al);
  p.closePath();
}

/** One path holding every dot, so they fill in one pass with no seams. */
export function dotsPath(cells: Cells, shape: Shape, s: number, theta: number) {
  const p = new Path2D();
  for (let k = 0; k < cells.n; k++) addDot(p, shape, cells.cx[k]!, cells.cy[k]!, cells.ink[k]!, s, theta);
  return p;
}
