/**
 * Greys in, black and white out. Every function here works on a Float32Array
 * of values from 0 (black) to 1 (white), one per pixel, row by row.
 */

export type Method = "threshold" | "bayer" | "floyd" | "atkinson";

/** sRGB transfer curve: stored value to light, and back. */
export const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const toStored = (l: number) => (l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055);

/** The n by n Bayer matrix (n a power of two), built by the usual recursion from [[0, 2], [3, 1]]. */
export function bayer(n: number): number[][] {
  if (n <= 1) return [[0]];
  const m = bayer(n / 2);
  const h = n / 2;
  const out: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let y = 0; y < h; y++)
    for (let x = 0; x < h; x++) {
      const v = 4 * m[y]![x]!;
      out[y]![x] = v;
      out[y]![x + h] = v + 2;
      out[y + h]![x] = v + 3;
      out[y + h]![x + h] = v + 1;
    }
  return out;
}

/** Error diffusion kernels: [dx, dy, weight], dx mirrored on right to left rows. */
export const kernels = {
  floyd: { divisor: 16, taps: [[1, 0, 7], [-1, 1, 3], [0, 1, 5], [1, 1, 1]] as const },
  atkinson: { divisor: 8, taps: [[1, 0, 1], [2, 0, 1], [-1, 1, 1], [0, 1, 1], [1, 1, 1], [0, 2, 1]] as const },
};

export type Options = {
  method: Method;
  /** Threshold on the stored value, 0 to 255 (threshold method). */
  level: number;
  /** Bayer matrix size: 2, 4 or 8. */
  size: number;
  serpentine: boolean;
  /** Work in light (linear) rather than in stored sRGB values. */
  linear: boolean;
};

/** Dither `src` (stored sRGB values, 0 to 1) into 0s and 1s. */
export function dither(src: Float32Array, w: number, h: number, o: Options): Uint8Array {
  const out = new Uint8Array(w * h);
  const n = w * h;
  if (o.method === "threshold") {
    const t = o.level / 255;
    for (let i = 0; i < n; i++) out[i] = src[i]! >= t ? 1 : 0;
    return out;
  }
  // the values the algorithm sees
  const v = new Float32Array(n);
  for (let i = 0; i < n; i++) v[i] = o.linear ? toLinear(src[i]!) : src[i]!;
  if (o.method === "bayer") {
    const m = bayer(o.size);
    const s = o.size;
    const cells = s * s;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        out[i] = v[i]! > (m[y % s]![x % s]! + 0.5) / cells ? 1 : 0;
      }
    return out;
  }
  const k = kernels[o.method];
  for (let y = 0; y < h; y++) {
    const rtl = o.serpentine && y % 2 === 1;
    for (let j = 0; j < w; j++) {
      const x = rtl ? w - 1 - j : j;
      const i = y * w + x;
      const old = v[i]!;
      const nv = old >= 0.5 ? 1 : 0;
      out[i] = nv;
      const err = old - nv;
      for (const [dx, dy, wt] of k.taps) {
        const xx = x + (rtl ? -dx : dx);
        const yy = y + dy;
        if (xx < 0 || xx >= w || yy >= h) continue;
        const t = yy * w + xx;
        v[t] = v[t]! + (err * wt) / k.divisor;
      }
    }
  }
  return out;
}

/**
 * How well the result keeps the local tone: both images are averaged over a
 * square of side `r * 2 + 1` (roughly what the eye does from a distance),
 * in light, and the mean absolute difference returned, 0 to 1.
 */
export function toneError(src: Float32Array, out: Uint8Array, w: number, h: number, r = 2) {
  const W = w + 1;
  const a = new Float64Array(W * (h + 1));
  const b = new Float64Array(W * (h + 1));
  for (let y = 0; y < h; y++) {
    let ra = 0;
    let rb = 0;
    for (let x = 0; x < w; x++) {
      ra += toLinear(src[y * w + x]!);
      rb += out[y * w + x]!;
      a[(y + 1) * W + x + 1] = a[y * W + x + 1]! + ra;
      b[(y + 1) * W + x + 1] = b[y * W + x + 1]! + rb;
    }
  }
  const box = (t: Float64Array, x0: number, y0: number, x1: number, y1: number) => t[y1 * W + x1]! - t[y0 * W + x1]! - t[y1 * W + x0]! + t[y0 * W + x0]!;
  let sum = 0;
  let count = 0;
  for (let y = r; y < h - r; y++)
    for (let x = r; x < w - r; x++) {
      const x0 = x - r;
      const y0 = y - r;
      const x1 = x + r + 1;
      const y1 = y + r + 1;
      const area = (x1 - x0) * (y1 - y0);
      sum += Math.abs(box(a, x0, y0, x1, y1) - box(b, x0, y0, x1, y1)) / area;
      count++;
    }
  return count ? sum / count : 0;
}

/** Mean light of the source, and the share of white pixels in the result: both 0 to 1. */
export function light(src: Float32Array, out: Uint8Array) {
  let s = 0;
  let o = 0;
  for (let i = 0; i < src.length; i++) {
    s += toLinear(src[i]!);
    o += out[i]!;
  }
  return { source: s / (src.length || 1), output: o / (out.length || 1) };
}

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/**
 * The sample picture, drawn from formulas at any size: a lit sphere and its
 * shadow on a floor, a zone plate of rings that get finer outwards, and a
 * ramp from black to white along the bottom. Values are stored sRGB, 0 to 1.
 */
export function generated(w: number, h: number): Float32Array {
  const out = new Float32Array(w * h);
  const L = [-0.5, -0.62, 0.6];
  const ll = Math.hypot(L[0]!, L[1]!, L[2]!);
  const lx = L[0]! / ll;
  const ly = L[1]! / ll;
  const lz = L[2]! / ll;
  const horizon = 0.66;
  for (let py = 0; py < h; py++) {
    const v = (py + 0.5) / h;
    for (let px = 0; px < w; px++) {
      const u = (px + 0.5) / w;
      // x in units of height, so circles stay round
      const X = (u * w) / h;
      let c: number;
      if (v > 0.88) {
        c = u; // the ramp, black to white in stored values
      } else if (v < horizon) {
        c = 0.9 - 0.28 * (v / horizon) ** 2; // sky, darker toward the horizon
      } else {
        c = 0.3 + 0.45 * ((v - horizon) / (0.88 - horizon)); // floor, lighter toward the viewer
        // the sphere's shadow, a soft ellipse
        const sx = (X - (0.58 * w) / h) / 0.3;
        const sy = (v - 0.73) / 0.06;
        c *= 0.45 + 0.55 * smooth(0.6, 1.1, Math.hypot(sx, sy));
      }
      // the sphere
      const cx = (0.4 * w) / h;
      const cy = 0.43;
      const R = 0.27;
      const dx = (X - cx) / R;
      const dy = (v - cy) / R;
      const d2 = dx * dx + dy * dy;
      // the edge is blended over one pixel so the outline is not stepped
      const edge = Math.min(1, Math.max(0, (1 - Math.sqrt(d2)) * R * h + 0.5));
      if (edge > 0) {
        const nz = Math.sqrt(Math.max(0, 1 - d2));
        const lam = Math.max(0, dx * lx + dy * ly + nz * lz);
        // the half vector between the light and the viewer, for a highlight
        const hx = lx;
        const hy = ly;
        const hz = lz + 1;
        const hl = Math.hypot(hx, hy, hz);
        const spec = Math.max(0, (dx * hx + dy * hy + nz * hz) / hl) ** 40;
        c += (Math.min(1, 0.06 + 0.8 * lam + 0.5 * spec) - c) * edge;
      }
      // a zone plate, top right: rings whose spacing shrinks with the radius
      const zx = X - (0.84 * w) / h;
      const zy = v - 0.3;
      const zr = Math.hypot(zx, zy);
      if (zr < 0.17) c = 0.5 + 0.5 * Math.cos(zr * zr * 900);
      out[py * w + px] = c;
    }
  }
  return out;
}

/** A picture's pixels as stored sRGB greys, cropped to fill w by h (like object-fit: cover). */
export function fromImage(img: CanvasImageSource & { width: number; height: number }, w: number, h: number): Float32Array {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const s = Math.max(w / img.width, h / img.height);
  const dw = img.width * s;
  const dh = img.height * s;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
  const d = ctx.getImageData(0, 0, w, h).data;
  const out = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    // luminance is a sum of light, so mix the channels in linear terms
    const Y = 0.2126 * toLinear(d[i * 4]! / 255) + 0.7152 * toLinear(d[i * 4 + 1]! / 255) + 0.0722 * toLinear(d[i * 4 + 2]! / 255);
    out[i] = toStored(Y);
  }
  return out;
}
