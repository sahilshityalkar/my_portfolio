/**
 * Unit cubes on a grid, drawn in a parallel projection. Everything here is
 * plain geometry: no canvas, no DOM, so the canvas and the SVG export share it.
 */

/** Cells across and deep, and the tallest stack. */
export const N = 8;
export const H = 6;

export type Cell = { x: number; y: number; z: number };
export type FaceKind = "top" | "left" | "right";
/** One face to paint; `rank` is its cube's place in the paint order. */
export type Face = { cell: Cell; rank: number; kind: FaceKind; pts: [number, number, number][] };

export const index = (x: number, y: number, z: number) => x + y * N + z * N * N;
export const inBounds = (c: Cell) => c.x >= 0 && c.x < N && c.y >= 0 && c.y < N && c.z >= 0 && c.z < H;
export const filled = (vox: Uint8Array, c: Cell) => inBounds(c) && vox[index(c.x, c.y, c.z)] === 1;

export type ProjectionId = "iso" | "dimetric";

export type Projection = {
  id: ProjectionId;
  /** The angle the floor axes make with the horizontal, radians. */
  alpha: number;
  /** Screen vectors of one unit along x, y and z, with a floor edge one unit long on screen. */
  ax: [number, number];
  ay: [number, number];
  az: [number, number];
  /** A vertical edge's length on screen, as a multiple of a floor edge's. */
  vertical: number;
  /** How much each axis is shortened by the projection: screen length over true length. */
  shortFloor: number;
  shortVertical: number;
  /** Tile width over tile height for one floor cell (the diamond). */
  tileRatio: number;
  /** The direction toward the viewer, for depth. */
  view: [number, number, number];
};

/**
 * An orthographic projection with x and y symmetric about the vertical. The
 * two rows of the 2 by 3 matrix must be orthogonal and equally long; with the
 * floor axes at angle a and one unit long on screen, that fixes the vertical
 * edge at sqrt(2 cos 2a). At 30 degrees it is 1, so all three edges match.
 */
export function projection(id: ProjectionId): Projection {
  const alpha = id === "iso" ? Math.PI / 6 : Math.atan(0.5);
  const c = Math.cos(alpha);
  const s = Math.sin(alpha);
  const v = Math.sqrt(2 * Math.cos(2 * alpha));
  const k = Math.SQRT2 * c; // the length of each matrix row, the true-length scale
  const n = Math.hypot(v, v, 2 * s);
  return {
    id,
    alpha,
    ax: [c, s],
    ay: [-c, s],
    az: [0, -v],
    vertical: v,
    shortFloor: 1 / k,
    shortVertical: v / k,
    tileRatio: c / s,
    view: [v / n, v / n, (2 * s) / n],
  };
}

/** The filled cells, back to front: ascending x + y + z. */
export function paintOrder(vox: Uint8Array): Cell[] {
  const out: Cell[] = [];
  for (let z = 0; z < H; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (vox[index(x, y, z)]) out.push({ x, y, z });
  return out.sort((a, b) => a.x + a.y + a.z - (b.x + b.y + b.z) || a.z - b.z || a.x - b.x);
}

/**
 * The three faces of each cube that look toward the viewer (top, +y on the
 * left, +x on the right), in paint order, minus every face pressed against
 * a neighbour. `shared` counts the faces skipped.
 */
export function faces(vox: Uint8Array, order: Cell[]) {
  const out: Face[] = [];
  let shared = 0;
  order.forEach((cell, rank) => {
    const { x, y, z } = cell;
    if (filled(vox, { x, y, z: z + 1 })) shared++;
    else
      out.push({
        cell,
        rank,
        kind: "top",
        pts: [
          [x, y, z + 1],
          [x + 1, y, z + 1],
          [x + 1, y + 1, z + 1],
          [x, y + 1, z + 1],
        ],
      });
    if (filled(vox, { x, y: y + 1, z })) shared++;
    else
      out.push({
        cell,
        rank,
        kind: "left",
        pts: [
          [x, y + 1, z],
          [x + 1, y + 1, z],
          [x + 1, y + 1, z + 1],
          [x, y + 1, z + 1],
        ],
      });
    if (filled(vox, { x: x + 1, y, z })) shared++;
    else
      out.push({
        cell,
        rank,
        kind: "right",
        pts: [
          [x + 1, y, z],
          [x + 1, y + 1, z],
          [x + 1, y + 1, z + 1],
          [x + 1, y, z + 1],
        ],
      });
  });
  return { faces: out, shared };
}

/** Screen placement: origin and pixels per floor edge. */
export type Layout = { s: number; ox: number; oy: number };

export const toScreen = (p: Projection, L: Layout, x: number, y: number, z: number): [number, number] => [
  L.ox + L.s * (x * p.ax[0] + y * p.ay[0] + z * p.az[0]),
  L.oy + L.s * (x * p.ax[1] + y * p.ay[1] + z * p.az[1]),
];

/** The floor point (z = 0) under a screen point: the 2 by 2 projection inverted. */
export function fromScreen(p: Projection, L: Layout, sx: number, sy: number) {
  const u = (sx - L.ox) / L.s;
  const v = (sy - L.oy) / L.s;
  const det = p.ax[0] * p.ay[1] - p.ay[0] * p.ax[1];
  return { x: (u * p.ay[1] - v * p.ay[0]) / det, y: (v * p.ax[0] - u * p.ax[1]) / det };
}

/** Fit the whole N by N by H volume into a box, leaving the given margins. */
export function fit(p: Projection, w: number, h: number, pad: { l: number; r: number; t: number; b: number }): Layout {
  const pts = [
    [0, 0, 0],
    [N, 0, 0],
    [0, N, 0],
    [N, N, 0],
    [0, 0, H],
    [N, 0, H],
    [0, N, H],
  ].map(([x, y, z]) => toScreen(p, { s: 1, ox: 0, oy: 0 }, x!, y!, z!));
  const xs = pts.map((q) => q[0]);
  const ys = pts.map((q) => q[1]);
  const bw = Math.max(...xs) - Math.min(...xs);
  const bh = Math.max(...ys) - Math.min(...ys);
  const s = Math.max(4, Math.min((w - pad.l - pad.r) / bw, (h - pad.t - pad.b) / bh));
  const ox = pad.l + (w - pad.l - pad.r - bw * s) / 2 - Math.min(...xs) * s;
  const oy = pad.t + (h - pad.t - pad.b - bh * s) / 2 - Math.min(...ys) * s;
  return { s, ox, oy };
}

export function insideQuad(q: [number, number][], x: number, y: number) {
  let sign = 0;
  for (let i = 0; i < q.length; i++) {
    const [ax, ay] = q[i]!;
    const [bx, by] = q[(i + 1) % q.length]!;
    const c = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    if (Math.abs(c) < 1e-9) continue;
    const s = Math.sign(c);
    if (sign && s !== sign) return false;
    sign = s;
  }
  return true;
}

export type Hit = { cell: Cell; kind: FaceKind | "floor" };

/** The front-most face under a screen point, or the floor cell. */
export function hitTest(p: Projection, L: Layout, list: Face[], sx: number, sy: number): Hit | null {
  for (let i = list.length - 1; i >= 0; i--) {
    const f = list[i]!;
    const q = f.pts.map(([x, y, z]) => toScreen(p, L, x, y, z));
    if (insideQuad(q, sx, sy)) return { cell: f.cell, kind: f.kind };
  }
  const g = fromScreen(p, L, sx, sy);
  const cell = { x: Math.floor(g.x), y: Math.floor(g.y), z: 0 };
  return inBounds(cell) ? { cell, kind: "floor" } : null;
}

/** The empty cell a click on this face would fill. */
export function besides(hit: Hit): Cell {
  const { x, y, z } = hit.cell;
  if (hit.kind === "top") return { x, y, z: z + 1 };
  if (hit.kind === "left") return { x, y: y + 1, z };
  if (hit.kind === "right") return { x: x + 1, y, z };
  return { x, y, z };
}

/** The sample drawing: a flight of steps, a tower on a plinth and an arch whose lintel hangs over nothing. */
export function sample(): Uint8Array {
  const vox = new Uint8Array(N * N * H);
  const put = (x: number, y: number, z: number) => (vox[index(x, y, z)] = 1);
  const column = (x: number, y: number, h: number) => {
    for (let z = 0; z < h; z++) put(x, y, z);
  };
  for (let x = 0; x < 4; x++) for (let y = 0; y < 2; y++) column(x, y, 4 - x);
  column(6, 1, 5);
  column(5, 1, 1);
  column(6, 2, 1);
  column(7, 1, 2);
  column(1, 5, 2);
  column(3, 5, 2);
  for (let x = 1; x <= 3; x++) put(x, 5, 2);
  column(5, 4, 1);
  column(5, 5, 1);
  column(6, 6, 3);
  column(4, 7, 1);
  return vox;
}

// colours

type RGBA = [number, number, number, number];

/** Parse "#rgb", "#rrggbb", "#rrggbbaa" or "rgb(r g b / a)", as the theme resolves them. */
export function parseColour(c: string): RGBA {
  const s = c.trim();
  if (s.startsWith("#")) {
    const h = s.length <= 5 ? [...s.slice(1)].map((d) => d + d).join("") : s.slice(1);
    const a = h.length >= 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), a];
  }
  const nums = s.match(/[\d.]+%?/g)?.map((n) => (n.endsWith("%") ? parseFloat(n) / 100 : parseFloat(n))) ?? [];
  return [nums[0] ?? 0, nums[1] ?? 0, nums[2] ?? 0, nums[3] ?? 1];
}

const hex = (v: number) => Math.round(Math.max(0, Math.min(255, v)))
  .toString(16)
  .padStart(2, "0");

/** `b` laid over `a` at fraction t (and at b's own alpha), as a solid #rrggbb. */
export function mix(a: string, b: string, t = 1) {
  const A = parseColour(a);
  const B = parseColour(b);
  const k = t * B[3];
  return `#${hex(A[0] + (B[0] - A[0]) * k)}${hex(A[1] + (B[1] - A[1]) * k)}${hex(A[2] + (B[2] - A[2]) * k)}`;
}

export type Palette = { paper: string; grid: string; edge: string; ink: string; top: string; left: string; right: string };

/** Face tones lit from above and to the left, in the theme's own paper and ink. */
export function palette(t: { paper: string; paper2: string; ink: string; rule: string; ruleStrong: string; night: boolean }): Palette {
  const tone = (k: number) => mix(t.paper2, t.ink, k);
  return {
    paper: t.paper2,
    grid: mix(t.paper2, t.rule),
    edge: mix(t.paper2, t.ruleStrong),
    ink: t.ink,
    top: t.night ? tone(0.3) : t.paper,
    left: t.night ? tone(0.17) : tone(0.12),
    right: t.night ? tone(0.07) : tone(0.27),
  };
}

/** The drawing as a standalone SVG: floor grid, then every painted face back to front. */
export function toSvg(p: Projection, vox: Uint8Array, pal: Palette, unit = 32) {
  const order = paintOrder(vox);
  const { faces: list } = faces(vox, order);
  const pad = unit / 2;
  // measure at the export scale, then place with a margin
  const probe: Layout = { s: unit, ox: 0, oy: 0 };
  const corners = [
    [0, 0, 0],
    [N, 0, 0],
    [0, N, 0],
    [N, N, 0],
    [0, 0, H],
    [N, 0, H],
    [0, N, H],
  ].map(([x, y, z]) => toScreen(p, probe, x!, y!, z!));
  const minX = Math.min(...corners.map((c) => c[0]));
  const minY = Math.min(...corners.map((c) => c[1]));
  const W = Math.max(...corners.map((c) => c[0])) - minX + 2 * pad;
  const Hh = Math.max(...corners.map((c) => c[1])) - minY + 2 * pad;
  const L: Layout = { s: unit, ox: pad - minX, oy: pad - minY };
  const f = (v: number) => Number(v.toFixed(2));
  const pt = (x: number, y: number, z: number) => toScreen(p, L, x, y, z).map(f).join(",");
  const lines: string[] = [];
  for (let i = 0; i <= N; i++) {
    lines.push(`<line x1="${pt(i, 0, 0).replace(",", '" y1="')}" x2="${pt(i, N, 0).replace(",", '" y2="')}"/>`);
    lines.push(`<line x1="${pt(0, i, 0).replace(",", '" y1="')}" x2="${pt(N, i, 0).replace(",", '" y2="')}"/>`);
  }
  const polys = list.map((face) => `<polygon class="${face.kind[0]}" points="${face.pts.map(([x, y, z]) => pt(x, y, z)).join(" ")}"/>`);
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(W)} ${f(Hh)}" width="${Math.round(W)}" height="${Math.round(Hh)}">`,
    `<title>${order.length} cubes on an ${N} by ${N} grid, ${p.id === "iso" ? "isometric, floor axes at 30 degrees" : "2:1 dimetric, floor axes at 26.57 degrees"}</title>`,
    `<style>line{stroke:${pal.grid};stroke-width:1}polygon{stroke:${pal.ink};stroke-width:1.25;stroke-linejoin:round}.t{fill:${pal.top}}.l{fill:${pal.left}}.r{fill:${pal.right}}</style>`,
    `<rect width="100%" height="100%" fill="${pal.paper}"/>`,
    `<g>${lines.join("")}</g>`,
    `<g>${polys.join("")}</g>`,
    `</svg>`,
  ].join("\n");
  return { svg, polygons: list.length };
}
