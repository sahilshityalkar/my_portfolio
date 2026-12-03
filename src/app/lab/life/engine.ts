import { rng } from "@/lab/kit";

/**
 * Conway's Game of Life on a fixed grid: B3/S23. A dead cell with exactly
 * three live neighbours is born; a live cell with two or three survives;
 * every other cell is dead in the next generation.
 */

export const COLS = 64;
export const ROWS = 40;

/** Live neighbours of cell c. With wrap the edges join; without it, cells past the edge are dead. */
export function neighbours(g: Uint8Array, c: number, wrap: boolean) {
  const x = c % COLS;
  const y = (c / COLS) | 0;
  let k = 0;
  for (let dy = -1; dy <= 1; dy++) {
    let yy = y + dy;
    if (yy < 0 || yy >= ROWS) {
      if (!wrap) continue;
      yy = (yy + ROWS) % ROWS;
    }
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      let xx = x + dx;
      if (xx < 0 || xx >= COLS) {
        if (!wrap) continue;
        xx = (xx + COLS) % COLS;
      }
      k += g[yy * COLS + xx]!;
    }
  }
  return k;
}

export const fate = (alive: boolean, k: number) => (alive ? k === 2 || k === 3 : k === 3);

export function step(g: Uint8Array, wrap: boolean) {
  const out = new Uint8Array(g.length);
  for (let c = 0; c < g.length; c++) out[c] = fate(!!g[c], neighbours(g, c, wrap)) ? 1 : 0;
  return out;
}

export const population = (g: Uint8Array) => g.reduce((s, v) => s + v, 0);

/** Two independent 32-bit hashes of the grid: a key for spotting a generation seen before. */
export function key(g: Uint8Array) {
  let a = 0x811c9dc5;
  let b = 5381;
  for (let i = 0; i < g.length; i++) {
    a = Math.imul(a ^ (g[i]! + (i & 0xff)), 0x01000193);
    b = (Math.imul(b, 33) + g[i]! * (i + 1)) | 0;
  }
  return `${a >>> 0}:${b >>> 0}`;
}

type Pattern = { name: string; rows?: string[]; at?: "center" | [number, number]; soup?: number; note: string };

export const patterns = {
  gun: {
    name: "Gosper glider gun",
    at: [2, 2],
    note: "a gun: it fires a steady stream of gliders",
    rows: [
      "........................O...........",
      "......................O.O...........",
      "............OO......OO............OO",
      "...........O...O....OO............OO",
      "OO........O.....O...OO..............",
      "OO........O...O.OO....O.O...........",
      "..........O.....O.......O...........",
      "...........O...O....................",
      "............OO......................",
    ],
  },
  glider: { name: "Glider", at: [2, 2], note: "the smallest spaceship, crawling diagonally", rows: [".O.", "..O", "OOO"] },
  lwss: {
    name: "Lightweight spaceship",
    at: [2, 18],
    note: "a spaceship that travels in a straight line",
    rows: [".O..O", "O....", "O...O", "OOOO."],
  },
  pulsar: {
    name: "Pulsar",
    at: "center",
    note: "an oscillator",
    rows: [
      "..OOO...OOO..",
      ".............",
      "O....O.O....O",
      "O....O.O....O",
      "O....O.O....O",
      "..OOO...OOO..",
      ".............",
      "..OOO...OOO..",
      "O....O.O....O",
      "O....O.O....O",
      "O....O.O....O",
      ".............",
      "..OOO...OOO..",
    ],
  },
  pentadecathlon: { name: "Pentadecathlon", at: "center", note: "an oscillator with a long period", rows: ["..O....O..", "OO.OOOO.OO", "..O....O.."] },
  r: { name: "R-pentomino", at: "center", note: "five cells that take a long time to settle", rows: [".OO", "OO.", ".O."] },
  acorn: { name: "Acorn", at: "center", note: "seven cells that grow for a long time before they settle", rows: [".O.....", "...O...", "OO..OOO"] },
  diehard: { name: "Diehard", at: "center", note: "a small pattern that dies out completely", rows: ["......O.", "OO......", ".O...OOO"] },
  soup: { name: "Random soup", note: "a third of the cells alive, from a fixed seed", soup: 3 },
} satisfies Record<string, Pattern>;

export type PatternKey = keyof typeof patterns;

export function place(k: PatternKey) {
  const p: Pattern = patterns[k];
  const g = new Uint8Array(COLS * ROWS);
  if (p.soup) {
    const r = rng(p.soup);
    for (let c = 0; c < g.length; c++) g[c] = r() < 1 / 3 ? 1 : 0;
    return g;
  }
  const rows = p.rows!;
  const w = rows[0]!.length;
  const h = rows.length;
  const [x0, y0] = p.at === "center" || !p.at ? [Math.floor((COLS - w) / 2), Math.floor((ROWS - h) / 2)] : p.at;
  rows.forEach((row, y) => {
    for (let x = 0; x < w; x++) if (row[x] === "O") g[(y0 + y) * COLS + x0 + x] = 1;
  });
  return g;
}
