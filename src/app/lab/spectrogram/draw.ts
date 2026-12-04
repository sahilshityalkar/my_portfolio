import type { Tokens } from "@/lab/kit";
import { CLICKS, DB_HI, DB_LO, DURATION, F_MAX, F_MIN_LOG, freqRow, sweepAt, SWEEP, TONES, type Axis } from "./dsp";

const MINUS = "−";

/** The picture's cells: one byte per row per column, column after column. */
export type Grid = {
  cols: number;
  rows: number;
  levels: Uint8Array;
  /** The next column to be written. In a scrolling view it is also the oldest. */
  head: number;
  axis: Axis;
};

export type View = "clip" | "scroll" | "wipe";

export const PAD = { l: 46, r: 14, t: 30, b: 30 };

export function plotBox(w: number, h: number) {
  return { x: PAD.l, y: PAD.t, w: Math.max(1, w - PAD.l - PAD.r), h: Math.max(1, h - PAD.t - PAD.b) };
}

/** Parse any CSS colour into RGB by letting a 1 by 1 canvas resolve it. */
function rgb(color: string): [number, number, number] {
  const c = document.createElement("canvas");
  c.width = c.height = 1;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [0, 0, 0];
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);
  const d = ctx.getImageData(0, 0, 1, 1).data;
  return [d[0]!, d[1]!, d[2]!];
}

/** 256 colours from the stage's paper (silence) to ink (loudest), as packed RGBA. */
export function palette(tokens: Tokens) {
  const a = rgb(tokens.paper2);
  const b = rgb(tokens.ink);
  const lut = new Uint32Array(256);
  const little = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    const r = Math.round(a[0] + (b[0] - a[0]) * t);
    const g = Math.round(a[1] + (b[1] - a[1]) * t);
    const bl = Math.round(a[2] + (b[2] - a[2]) * t);
    lut[i] = little ? ((255 << 24) | (bl << 16) | (g << 8) | r) >>> 0 : ((r << 24) | (g << 16) | (bl << 8) | 255) >>> 0;
  }
  return lut;
}

/** Paint every cell of the grid into the sheet (an offscreen canvas of cols by rows). */
export function paintSheet(sheet: HTMLCanvasElement, grid: Grid, lut: Uint32Array) {
  if (sheet.width !== grid.cols || sheet.height !== grid.rows) {
    sheet.width = grid.cols;
    sheet.height = grid.rows;
  }
  const ctx = sheet.getContext("2d");
  if (!ctx) return;
  const img = ctx.createImageData(grid.cols, grid.rows);
  const px = new Uint32Array(img.data.buffer);
  const { cols, rows, levels } = grid;
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) px[r * cols + c] = lut[levels[c * rows + r]!]!;
  ctx.putImageData(img, 0, 0);
}

/** Paint one column of the grid into the sheet. */
export function paintColumn(sheet: HTMLCanvasElement, grid: Grid, lut: Uint32Array, c: number) {
  const ctx = sheet.getContext("2d");
  if (!ctx) return;
  const img = ctx.createImageData(1, grid.rows);
  const px = new Uint32Array(img.data.buffer);
  for (let r = 0; r < grid.rows; r++) px[r] = lut[grid.levels[c * grid.rows + r]!]!;
  ctx.putImageData(img, c, 0);
}

const kHz = (f: number) => (f >= 1000 ? `${f / 1000}k` : String(f));

type Opts = {
  view: View;
  /** Label the parts of the sample clip. */
  annotate: boolean;
  /** The loudest frequency of the newest column, live only. */
  peak: number | null;
  n: number;
  rate: number;
};

export function drawStage(ctx: CanvasRenderingContext2D, w: number, h: number, t: Tokens, grid: Grid | null, sheet: HTMLCanvasElement | null, o: Opts) {
  ctx.clearRect(0, 0, w, h);
  const p = plotBox(w, h);
  const narrow = p.w < 380;
  ctx.font = `10px ${t.mono}`;
  ctx.lineWidth = 1;
  ctx.textBaseline = "alphabetic";

  // the cells
  if (grid && sheet && sheet.width === grid.cols) {
    ctx.imageSmoothingEnabled = true;
    const { cols, rows, head } = grid;
    if (o.view === "scroll" && head > 0) {
      // the ring from its oldest column: head to the end, then the start to head
      const wa = ((cols - head) / cols) * p.w;
      ctx.drawImage(sheet, head, 0, cols - head, rows, p.x, p.y, wa, p.h);
      ctx.drawImage(sheet, 0, 0, head, rows, p.x + wa, p.y, p.w - wa, p.h);
    } else ctx.drawImage(sheet, 0, 0, cols, rows, p.x, p.y, p.w, p.h);
  }

  // frame
  ctx.strokeStyle = t.ruleStrong;
  ctx.strokeRect(p.x + 0.5, p.y + 0.5, p.w - 1, p.h - 1);

  // frequency axis
  const Y = (f: number) => p.y + (freqRow(f, 1, grid?.axis ?? "linear") * p.h);
  const axis = grid?.axis ?? "linear";
  const ticks = axis === "linear" ? [0, 2000, 4000, 6000, 8000, 10000, 12000] : [50, 100, 200, 500, 1000, 2000, 5000, 10000];
  ctx.fillStyle = t.ink3;
  ctx.strokeStyle = t.ruleStrong;
  ctx.textAlign = "right";
  for (const f of ticks) {
    const y = Math.round(Y(f)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(p.x - 5, y);
    ctx.lineTo(p.x, y);
    ctx.stroke();
    ctx.fillText(kHz(f), p.x - 8, Math.min(p.y + p.h, Math.max(p.y + 7, y + 3.5)));
  }
  ctx.textAlign = "left";
  ctx.fillText("HZ", 6, p.y - 10);

  // time axis
  ctx.textAlign = "center";
  const every = narrow ? 2 : 1;
  for (let s = 0; s <= DURATION; s += every) {
    const x = Math.round(p.x + (s / DURATION) * p.w) + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, p.y + p.h);
    ctx.lineTo(x, p.y + p.h + 5);
    ctx.stroke();
    const label = o.view === "scroll" ? (s === DURATION ? "now" : `${MINUS}${DURATION - s}s`) : `${s}s`;
    ctx.textAlign = s === 0 ? "left" : s === DURATION ? "right" : "center";
    ctx.fillText(label, s === 0 ? x - 0.5 : s === DURATION ? x + 0.5 : x, h - 10);
  }

  // legend: what made the picture, and the level scale
  ctx.textAlign = "left";
  ctx.fillStyle = t.ink;
  ctx.fillText(narrow ? `FFT ${o.n}` : `FFT ${o.n} · BLACKMAN · ${(o.rate / 1000).toFixed(1)} KHZ`, p.x, p.y - 10);
  const rw = narrow ? 48 : 80;
  const lab = `${MINUS}${-DB_HI} DB`;
  ctx.textAlign = "right";
  ctx.fillStyle = t.ink3;
  const xr = p.x + p.w;
  ctx.fillText(lab, xr, p.y - 10);
  const xRamp = xr - ctx.measureText(lab).width - 6 - rw;
  const steps = 16;
  for (let i = 0; i < steps; i++) {
    ctx.globalAlpha = i / (steps - 1);
    ctx.fillStyle = t.ink;
    ctx.fillRect(xRamp + (i * rw) / steps, p.y - 18, rw / steps + 0.5, 9);
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = t.ruleStrong;
  ctx.strokeRect(xRamp + 0.5, p.y - 18.5, rw, 9);
  ctx.fillStyle = t.ink3;
  ctx.fillText(`${MINUS}${-DB_LO}`, xRamp - 6, p.y - 10);

  // the wiping cursor of the reduced-motion live view
  if (o.view === "wipe" && grid) {
    const x = Math.round(p.x + (grid.head / grid.cols) * p.w) + 0.5;
    ctx.strokeStyle = t.mark;
    ctx.beginPath();
    ctx.moveTo(x, p.y);
    ctx.lineTo(x, p.y + p.h);
    ctx.stroke();
  }

  // the loudest frequency right now, pointed at on the right edge
  if (o.peak !== null && o.peak > (axis === "log" ? F_MIN_LOG : 0) && o.peak < F_MAX) {
    const y = Math.round(Y(o.peak)) + 0.5;
    const x = o.view === "wipe" && grid ? p.x + (grid.head / grid.cols) * p.w : p.x + p.w;
    ctx.fillStyle = t.mark;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 7, y - 4);
    ctx.lineTo(x - 7, y + 4);
    ctx.closePath();
    ctx.fill();
    const label = o.peak >= 1000 ? `${(o.peak / 1000).toFixed(2)} kHz` : `${Math.round(o.peak)} Hz`;
    ctx.textAlign = "right";
    tag(ctx, t, label, x - 11, y + 3.5, "right");
  }

  if (o.annotate && grid) {
    const X = (s: number) => p.x + (s / DURATION) * p.w;
    ctx.fillStyle = t.mark;
    // clicks: a broadband line, as thin in time as the window allows
    tag(ctx, t, narrow ? "CLICKS" : "CLICKS: EVERY FREQUENCY AT ONCE", X(CLICKS[0]) + 6, p.y + 14, "left");
    // the pair of tones
    const yt = Y(TONES.f[1]) - 7;
    tag(ctx, t, narrow ? "2 TONES" : `TONES ${TONES.f[0]} + ${TONES.f[1]} HZ`, X(TONES.to) - 4, yt, "right");
    // the sweep, labelled where it is steep enough to be clear of the tones
    const ts = axis === "linear" ? 6.7 : 4.2;
    const fs = sweepAt(ts)!;
    tag(ctx, t, narrow ? "SWEEP" : `SWEEP ${SWEEP.f0} HZ TO ${SWEEP.f1 / 1000} KHZ`, X(ts) - 8, Y(fs) - 2, "right");
  }
}

/** A small mono label on a paper patch, so it reads over the cells. */
function tag(ctx: CanvasRenderingContext2D, t: Tokens, text: string, x: number, y: number, align: "left" | "right") {
  const w = ctx.measureText(text).width;
  const x0 = align === "left" ? x : x - w;
  ctx.fillStyle = t.paper2;
  ctx.fillRect(x0 - 3, y - 9, w + 6, 12);
  ctx.fillStyle = t.mark;
  ctx.textAlign = "left";
  ctx.fillText(text, x0, y);
}
