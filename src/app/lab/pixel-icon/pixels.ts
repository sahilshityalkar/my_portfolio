/**
 * The model behind the editor: an indexed image. Each of the 256 pixels holds
 * a palette slot, not a colour, so changing a slot recolours every pixel that
 * uses it. Slot 0 is transparent.
 */

export const N = 16;

/** Slot 0 is transparent; slots 1 to 8 are colours you can change. */
export const PALETTE: readonly (string | null)[] = [
  null,
  "#1f1d1a", // ink
  "#58534b", // graphite
  "#a29a8d", // warm grey
  "#f4efe5", // paper
  "#c4472b", // vermilion
  "#c29b4f", // brass
  "#5f7d64", // sage
  "#3d5a73", // slate
];

/** Sample data: a pencil, one character per pixel, a dot for transparent. */
const PENCIL = [
  "................",
  "............11..",
  "...........1331.",
  "..........133321",
  ".........166321.",
  "........156661..",
  ".......155561...",
  "......155521....",
  ".....155521.....",
  "....155521......",
  "...145521.......",
  "...14421........",
  "..14411.........",
  "..141...........",
  ".111............",
  "................",
];

export function sample(): number[] {
  return PENCIL.flatMap((row) => [...row].map((ch) => (ch === "." ? 0 : Number(ch))));
}

export function blank(): number[] {
  return Array<number>(N * N).fill(0);
}

/** The cells on a straight line between two cells (Bresenham), both ends included. */
export function line(x0: number, y0: number, x1: number, y1: number) {
  const out: [number, number][] = [];
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    out.push([x0, y0]);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }
  return out;
}

/** Four-way flood fill from one cell: every connected pixel of the same slot takes the new one. */
export function fill(px: number[], x: number, y: number, slot: number): number[] {
  const from = px[y * N + x]!;
  if (from === slot) return px;
  const next = px.slice();
  const stack = [y * N + x];
  while (stack.length) {
    const i = stack.pop()!;
    if (next[i] !== from) continue;
    next[i] = slot;
    const cx = i % N;
    const cy = (i - cx) / N;
    if (cx > 0) stack.push(i - 1);
    if (cx < N - 1) stack.push(i + 1);
    if (cy > 0) stack.push(i - N);
    if (cy < N - 1) stack.push(i + N);
  }
  return next;
}

const hexRgb = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16)) as [number, number, number];

/** The image as RGBA bytes at `scale` pixels per pixel, transparent where the slot is 0. */
export function rgba(px: number[], palette: readonly (string | null)[], scale = 1) {
  const s = N * scale;
  const out = new Uint8ClampedArray(s * s * 4);
  for (let y = 0; y < s; y++)
    for (let x = 0; x < s; x++) {
      const c = palette[px[Math.floor(y / scale) * N + Math.floor(x / scale)]!];
      if (!c) continue;
      const [r, g, b] = hexRgb(c);
      const o = (y * s + x) * 4;
      out[o] = r;
      out[o + 1] = g;
      out[o + 2] = b;
      out[o + 3] = 255;
    }
  return out;
}

export type PngInfo = { bytes: number; width: number; height: number; depth: number; colourType: number; chunks: string[] };

const COLOUR_TYPES: Record<number, string> = {
  0: "greyscale",
  2: "RGB",
  3: "indexed",
  4: "grey and alpha",
  6: "RGBA",
};
export const colourTypeName = (t: number) => COLOUR_TYPES[t] ?? `type ${t}`;

/** Read a PNG's header and the names of its chunks, straight from its bytes. */
export function readPng(buf: ArrayBuffer): PngInfo | null {
  const v = new DataView(buf);
  if (buf.byteLength < 33 || v.getUint32(0) !== 0x89504e47) return null;
  const chunks: string[] = [];
  let o = 8;
  while (o + 8 <= buf.byteLength) {
    const len = v.getUint32(o);
    const type = String.fromCharCode(v.getUint8(o + 4), v.getUint8(o + 5), v.getUint8(o + 6), v.getUint8(o + 7));
    chunks.push(type);
    o += 12 + len;
    if (type === "IEND") break;
  }
  return { bytes: buf.byteLength, width: v.getUint32(16), height: v.getUint32(20), depth: v.getUint8(24), colourType: v.getUint8(25), chunks };
}
