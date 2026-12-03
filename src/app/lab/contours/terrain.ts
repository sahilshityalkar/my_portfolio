/**
 * Sample terrain and its contour lines. The height is fractal value noise:
 * random heights on a square lattice, smoothly interpolated, summed over
 * five octaves. The lines come from marching squares on a grid of samples.
 */

/** A seeded hash of a lattice point to a number in [0, 1). */
function hash(ix: number, iy: number, seed: number) {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Value noise: the lattice's random heights, blended with a quintic so the slope is continuous across cells. */
function valueNoise(x: number, y: number, seed: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = fade(x - ix);
  const fy = fade(y - iy);
  const a = hash(ix, iy, seed);
  const b = hash(ix + 1, iy, seed);
  const c = hash(ix, iy + 1, seed);
  const d = hash(ix + 1, iy + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

export const OCTAVES = 5;
/** Each octave's weight against the one before: below a half, the small bumps stay small. */
export const GAIN = 0.42;
/** One lattice cell of the coarsest octave, in CSS pixels. */
export const FEATURE = 300;

/** Height in metres, 0 to 1000: five octaves, each twice the frequency and 0.42 times the weight of the last. */
export function height(x: number, y: number, seed: number) {
  let sum = 0;
  let amp = 1;
  let freq = 1 / FEATURE;
  let norm = 0;
  for (let o = 0; o < OCTAVES; o++) {
    sum += amp * valueNoise(x * freq + o * 17.3, y * freq - o * 9.1, seed * 7 + o);
    norm += amp;
    amp *= GAIN;
    freq *= 2;
  }
  return (sum / norm) * 1000;
}

export type Field = {
  /** Cells across and down; there are (nx + 1) by (ny + 1) samples. */
  nx: number;
  ny: number;
  cell: number;
  vals: Float32Array;
  min: number;
  max: number;
  /** The highest sample. */
  top: { i: number; j: number };
};

/** Sample the terrain at every grid corner. The terrain is centred on the stage, so a narrow stage shows its middle. */
export function sample(w: number, h: number, cell: number, seed: number): Field {
  const nx = Math.ceil(w / cell);
  const ny = Math.ceil(h / cell);
  const vals = new Float32Array((nx + 1) * (ny + 1));
  let min = Infinity;
  let max = -Infinity;
  let top = { i: 0, j: 0 };
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const v = height(i * cell - w / 2 + 2000, j * cell - h / 2 + 2000, seed);
      vals[j * (nx + 1) + i] = v;
      if (v < min) min = v;
      if (v > max) {
        max = v;
        top = { i, j };
      }
    }
  return { nx, ny, cell, vals, min, max, top };
}

/** The contour levels: every multiple of the interval strictly between the lowest and highest sample. */
export function levelsFor(f: Field, interval: number) {
  const out: number[] = [];
  for (let L = Math.floor(f.min / interval + 1) * interval; L < f.max; L += interval) out.push(L);
  return out;
}

/** Corners of a cell, in the order of their bits in the case number: top left 8, top right 4, bottom right 2, bottom left 1. */
export function corners(f: Field, i: number, j: number): [number, number, number, number] {
  const W = f.nx + 1;
  const k = j * W + i;
  return [f.vals[k]!, f.vals[k + 1]!, f.vals[k + W + 1]!, f.vals[k + W]!];
}

export const caseOf = (c: readonly number[], L: number) => (+(c[0]! > L) << 3) | (+(c[1]! > L) << 2) | (+(c[2]! > L) << 1) | +(c[3]! > L);

/** Edges of a cell: 0 top (corner 0 to 1), 1 right (1 to 2), 2 bottom (3 to 2), 3 left (0 to 3). */
const EDGE: [number, number][] = [
  [0, 1],
  [1, 2],
  [3, 2],
  [0, 3],
];

/**
 * The pairs of edges a level's line joins inside one cell. A saddle (case 5
 * or 10: diagonal corners above, the other two below) is ambiguous; the
 * average of the four corners decides whether the high corners connect
 * through the middle of the cell.
 */
export function pairs(cs: number, c: readonly number[]): { pairs: [number, number][]; saddle: boolean; centre: number } {
  const centre = (c[0]! + c[1]! + c[2]! + c[3]!) / 4;
  if (cs === 5 || cs === 10) return { pairs: [], saddle: true, centre };
  const crossed = [0, 1, 2, 3].filter((e) => {
    const [p, q] = EDGE[e]!;
    return ((cs >> (3 - p)) & 1) !== ((cs >> (3 - q)) & 1);
  });
  return { pairs: crossed.length === 2 ? [[crossed[0]!, crossed[1]!]] : [], saddle: false, centre };
}

export function saddlePairs(cs: number, c: readonly number[], L: number): [number, number][] {
  const centreAbove = (c[0]! + c[1]! + c[2]! + c[3]!) / 4 > L;
  // case 10: top left and bottom right above; case 5: top right and bottom left above
  const highTLBR = cs === 10;
  // the corners that end up cut off on their own are the low ones if the middle is high, else the high ones
  const isolateTLBR = highTLBR !== centreAbove;
  return isolateTLBR
    ? [
        [3, 0],
        [1, 2],
      ]
    : [
        [0, 1],
        [2, 3],
      ];
}

/** Where on edge e (0 to 1 along it, from its first corner) the level crosses. */
export function crossing(c: readonly number[], e: number, L: number, interpolate: boolean) {
  if (!interpolate) return 0.5;
  const [p, q] = EDGE[e]!;
  const a = c[p]!;
  const b = c[q]!;
  return (L - a) / (b - a);
}

/** The point on edge e of a unit cell at fraction t: x right, y down. */
export function edgePoint(e: number, t: number): [number, number] {
  switch (e) {
    case 0:
      return [t, 0];
    case 1:
      return [1, t];
    case 2:
      return [t, 1];
    default:
      return [0, t];
  }
}

export type Contours = {
  /** Per level: x1 y1 x2 y2 per segment, in CSS pixels. */
  segs: Float32Array[];
  /** Per level: the grid edge each segment end lies on, for joining segments into lines. */
  keys: Int32Array[];
  segments: number;
  saddles: number;
  length: number;
};

export function contours(f: Field, levels: number[], interpolate: boolean): Contours {
  const { nx, ny, cell } = f;
  const W = nx + 1;
  const segs: number[][] = levels.map(() => []);
  const keys: number[][] = levels.map(() => []);
  let saddles = 0;
  let length = 0;
  // a grid edge's id: horizontal edges from node k are 2k, vertical ones 2k + 1
  const edgeKey = (i: number, j: number, e: number) => {
    if (e === 0) return 2 * (j * W + i);
    if (e === 2) return 2 * ((j + 1) * W + i);
    if (e === 3) return 2 * (j * W + i) + 1;
    return 2 * (j * W + i + 1) + 1;
  };
  const lo0 = levels[0] ?? 0;
  const step = levels.length > 1 ? levels[1]! - levels[0]! : 1;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const c = corners(f, i, j);
      const lo = Math.min(c[0], c[1], c[2], c[3]);
      const hi = Math.max(c[0], c[1], c[2], c[3]);
      // only the levels between this cell's lowest and highest corner can cross it
      const first = Math.max(0, Math.ceil((lo - lo0) / step - 1e-9));
      for (let li = first; li < levels.length && levels[li]! < hi; li++) {
        const L = levels[li]!;
        if (L < lo) continue;
        const cs = caseOf(c, L);
        if (cs === 0 || cs === 15) continue;
        const pr = cs === 5 || cs === 10 ? saddlePairs(cs, c, L) : pairs(cs, c).pairs;
        if (cs === 5 || cs === 10) saddles++;
        for (const [ea, eb] of pr) {
          const [ax, ay] = edgePoint(ea, crossing(c, ea, L, interpolate));
          const [bx, by] = edgePoint(eb, crossing(c, eb, L, interpolate));
          const x1 = (i + ax) * cell;
          const y1 = (j + ay) * cell;
          const x2 = (i + bx) * cell;
          const y2 = (j + by) * cell;
          segs[li]!.push(x1, y1, x2, y2);
          keys[li]!.push(edgeKey(i, j, ea), edgeKey(i, j, eb));
          length += Math.hypot(x2 - x1, y2 - y1);
        }
      }
    }
  const segments = segs.reduce((n, s) => n + s.length / 4, 0);
  return { segs: segs.map((s) => Float32Array.from(s)), keys: keys.map((k) => Int32Array.from(k)), segments, saddles, length };
}

/** Join one level's segments end to end into polylines, through the grid edges they share. */
export function chain(segs: Float32Array, keys: Int32Array): number[][] {
  const n = segs.length / 4;
  const at = new Map<number, number[]>();
  for (let s = 0; s < n; s++)
    for (const end of [0, 1]) {
      const k = keys[2 * s + end]!;
      const list = at.get(k);
      if (list) list.push(s);
      else at.set(k, [s]);
    }
  const used = new Uint8Array(n);
  const lines: number[][] = [];
  const pt = (s: number, end: number) => [segs[4 * s + 2 * end]!, segs[4 * s + 2 * end + 1]!] as const;
  const walk = (s: number, end: number, out: number[]) => {
    // leave segment s through its `end`, and keep going while another unused segment shares that edge
    let cur = s;
    let e = end;
    for (;;) {
      const k = keys[2 * cur + e]!;
      const next = at.get(k)?.find((o) => !used[o]);
      if (next === undefined) return;
      used[next] = 1;
      const enter = keys[2 * next] === k ? 0 : 1;
      const [x, y] = pt(next, 1 - enter);
      out.push(x, y);
      cur = next;
      e = 1 - enter;
    }
  };
  for (let s = 0; s < n; s++) {
    if (used[s]) continue;
    used[s] = 1;
    const fwd: number[] = [...pt(s, 0), ...pt(s, 1)];
    walk(s, 1, fwd);
    const back: number[] = [];
    walk(s, 0, back);
    const line: number[] = [];
    for (let k = back.length - 2; k >= 0; k -= 2) line.push(back[k]!, back[k + 1]!);
    lines.push(line.concat(fwd));
  }
  return lines;
}
