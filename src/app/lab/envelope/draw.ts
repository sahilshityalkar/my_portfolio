import type { Tokens } from "@/lab/kit";
import { FLOOR_DB, level, sample, SPAN, toDb, type Env, type Shape } from "./env";

/** The gain axis runs a little past 1 so the attack's peak handle is not on the frame. */
const GMAX = 1.08;

/** Where everything sits, from the canvas size alone (the handles use it too). */
export function layout(w: number, h: number) {
  const narrow = w < 480;
  const l = narrow ? 36 : 46;
  const r = narrow ? 12 : 18;
  const top = 54;
  const bottom = 30;
  const gap = 50;
  const plotH = h - top - bottom - gap;
  const gh = Math.round(plotH * 0.6);
  const dh = plotH - gh;
  const gt = top;
  const dt = top + gh + gap;
  const pw = w - l - r;
  const X = (t: number) => l + (t / SPAN) * pw;
  const T = (x: number) => ((x - l) / pw) * SPAN;
  const Yg = (v: number) => gt + (1 - v / GMAX) * gh;
  const V = (y: number) => (1 - (y - gt) / gh) * GMAX;
  const Yd = (db: number) => dt + (Math.max(FLOOR_DB, Math.min(0, db)) / FLOOR_DB) * dh;
  return { narrow, l, r, pw, gt, gh, dt, dh, X, T, Yg, V, Yd, w, h };
}
export type Layout = ReturnType<typeof layout>;

export type Scene = {
  env: Env;
  shape: Shape;
  /** The browser's render of the plan, or null before it arrives (the model is drawn instead). */
  data: Float32Array | null;
  /** Gain measured from the live graph, in 5 ms bins; NaN where nothing was measured. */
  trace: Float32Array | null;
  /** Seconds since note on while a note plays, else null. */
  now: number | null;
};
export const BIN = 0.005;

const px = (v: number) => Math.round(v) + 0.5;

export function draw(ctx: CanvasRenderingContext2D, L: Layout, tk: Tokens, sc: Scene) {
  const { env: e, shape, data } = sc;
  const { l, pw, gt, gh, dt, dh, X, Yg, Yd, narrow } = L;
  const x1 = l + pw;
  const end = e.g + e.r;
  const gainAt = (t: number) => (data ? Math.max(0, sample(data, t)) : level(e, shape, t));
  ctx.font = `10px ${tk.mono}`;
  ctx.lineWidth = 1;
  ctx.textBaseline = "alphabetic";

  // titles
  ctx.fillStyle = tk.ink;
  ctx.textAlign = "left";
  ctx.fillText("GAIN", l, 16);
  ctx.fillText(narrow ? "LEVEL, DB" : "LEVEL, DB FULL SCALE", l, dt - 14);
  ctx.fillStyle = tk.ink3;
  ctx.textAlign = "right";
  ctx.fillText(data ? (narrow ? "RENDERED" : "RENDERED BY THE BROWSER") : "MODEL", x1, 16);

  // time grid, shared by both panels
  ctx.textAlign = "center";
  for (let i = 0; i <= SPAN * 4; i++) {
    const t = i / 4;
    const x = px(X(t));
    ctx.strokeStyle = i % 2 ? tk.rule : tk.ruleStrong;
    ctx.globalAlpha = i % 2 ? 0.6 : 1;
    ctx.beginPath();
    ctx.moveTo(x, gt);
    ctx.lineTo(x, gt + gh);
    ctx.moveTo(x, dt);
    ctx.lineTo(x, dt + dh);
    ctx.stroke();
    ctx.globalAlpha = 1;
    if (i % 2 === 0) {
      ctx.fillStyle = tk.ink3;
      ctx.textAlign = i === 0 ? "left" : i === SPAN * 4 ? "right" : "center";
      ctx.fillText(i === SPAN * 4 ? `${t} S` : String(t), x + (i === 0 ? -2 : 0), dt + dh + 16);
    }
  }
  // gain levels
  ctx.textAlign = "right";
  for (const v of [0, 0.25, 0.5, 0.75, 1]) {
    ctx.strokeStyle = v === 0 || v === 1 ? tk.ruleStrong : tk.rule;
    ctx.beginPath();
    ctx.moveTo(l, px(Yg(v)));
    ctx.lineTo(x1, px(Yg(v)));
    ctx.stroke();
    ctx.fillStyle = tk.ink3;
    ctx.fillText(String(v), l - 7, Yg(v) + 3.5);
  }
  // decibels
  for (const db of [0, -20, -40, -60]) {
    ctx.strokeStyle = db === 0 || db === FLOOR_DB ? tk.ruleStrong : tk.rule;
    ctx.beginPath();
    ctx.moveTo(l, px(Yd(db)));
    ctx.lineTo(x1, px(Yd(db)));
    ctx.stroke();
    ctx.fillStyle = tk.ink3;
    ctx.fillText(db ? `−${-db}` : "0", l - 7, Yd(db) + 3.5);
  }

  // the phases, dimensioned above the gain panel
  const decayEnd = Math.min(e.a + e.d, e.g);
  const phases: [string, string, number, number][] = [];
  phases.push(["A", "ATTACK", 0, Math.min(e.a, e.g)]);
  if (e.g > e.a) phases.push(["D", "DECAY", e.a, decayEnd]);
  if (e.g > e.a + e.d) phases.push(["S", "SUSTAIN", e.a + e.d, e.g]);
  phases.push(["R", "RELEASE", e.g, end]);
  const ms = (s: number) => (s < 1 ? `${Math.round(s * 1000)} MS` : `${s.toFixed(2)} S`);
  const dimY = gt - 16;
  ctx.strokeStyle = tk.ink3;
  ctx.fillStyle = tk.ink2;
  ctx.textAlign = "center";
  for (const [k, name, t0, t1] of phases) {
    const a = X(t0);
    const b = X(t1);
    ctx.beginPath();
    ctx.moveTo(px(a), dimY - 4);
    ctx.lineTo(px(a), dimY + 4);
    ctx.moveTo(px(b), dimY - 4);
    ctx.lineTo(px(b), dimY + 4);
    ctx.moveTo(a, px(dimY));
    ctx.lineTo(b, px(dimY));
    ctx.stroke();
    // the sustain phase's length is the time the key is held, not a setting
    // a phase cut short by note off says so instead of giving a length it never had
    const cut = (k === "A" && e.g < e.a) || (k === "D" && e.g < e.a + e.d);
    const dur = k === "S" ? "" : cut ? ", CUT" : ` ${ms(t1 - t0)}`;
    const room = b - a - 6;
    const label = [`${name}${dur}`, `${k}${dur}`, k].find((s) => ctx.measureText(s).width <= room);
    if (label) ctx.fillText(label, (a + b) / 2, dimY - 6);
  }

  // note off, through both panels
  ctx.strokeStyle = tk.ink3;
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.moveTo(px(X(e.g)), gt);
  ctx.lineTo(px(X(e.g)), gt + gh);
  ctx.moveTo(px(X(e.g)), dt);
  ctx.lineTo(px(X(e.g)), dt + dh);
  ctx.stroke();
  ctx.setLineDash([]);
  // right of the line unless it would run off the plot or into the release handle,
  // else left of it; when neither fits (note off early on a narrow stage), shorter
  const rx = X(e.g + e.r);
  const gx = X(e.g);
  ctx.fillStyle = tk.ink3;
  let placed = false;
  for (const text of [`NOTE OFF ${e.g.toFixed(2)} S`, `OFF ${e.g.toFixed(2)} S`]) {
    const tw = ctx.measureText(text).width;
    const right = gx + 5 + tw < x1 && !(rx > gx && rx - 10 < gx + 5 + tw);
    const left = gx - 5 - tw > l + 2;
    if (!right && !left) continue;
    ctx.textAlign = right ? "left" : "right";
    ctx.fillText(text, gx + (right ? 5 : -5), gt + gh - 6);
    placed = true;
    break;
  }
  if (!placed) {
    // past the release handle, on the same baseline; the dotted line says which moment it names
    const text = `NOTE OFF ${e.g.toFixed(2)} S`;
    const past = rx + 12 + ctx.measureText(text).width < x1;
    ctx.textAlign = "left";
    ctx.fillText(past ? text : `OFF ${e.g.toFixed(2)} S`, past ? rx + 12 : gx + 5, gt + gh - (past ? 6 : 24));
  }

  // what note on had planned, where note off cut it short
  if (e.g < e.a + e.d) {
    ctx.strokeStyle = tk.ink3;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    for (let t = e.g; t <= e.a + e.d + 1e-9; t += 0.004) {
      const y = Yg(level(e, shape, t, false));
      if (t === e.g) ctx.moveTo(X(t), y);
      else ctx.lineTo(X(t), y);
    }
    ctx.lineTo(X(e.a + e.d), Yg(level(e, shape, e.a + e.d, false)));
    ctx.stroke();
    ctx.setLineDash([]);
    if (!narrow) {
      ctx.fillStyle = tk.ink3;
      ctx.textAlign = "left";
      ctx.fillText("CANCELLED", X(e.a + e.d) + 14, Yg(e.s) + 3.5);
    }
  }

  // the sustain level
  if (e.g > e.a + e.d) {
    ctx.strokeStyle = tk.mark;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(l, px(Yg(e.s)));
    ctx.lineTo(X(e.a + e.d), px(Yg(e.s)));
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const step = SPAN / Math.max(200, Math.round(pw * 1.5));
  const trace = (Y: (t: number) => number, t0: number, t1: number) => {
    ctx.beginPath();
    for (let t = t0, first = true; t <= t1 + 1e-9; t += step, first = false) {
      if (first) ctx.moveTo(X(t), Y(t));
      else ctx.lineTo(X(t), Y(t));
    }
    ctx.stroke();
  };

  // the other shape, dashed, in decibels: the comparison worth seeing
  const other: Shape = shape === "linear" ? "target" : "linear";
  ctx.save();
  ctx.beginPath();
  ctx.rect(l, dt - 1, pw, dh + 2);
  ctx.clip();
  ctx.strokeStyle = tk.ink3;
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = 1.25;
  trace((t) => Yd(toDb(level(e, other, t))), 0.0005, SPAN);
  ctx.setLineDash([]);
  // this shape, in decibels
  ctx.strokeStyle = tk.ink;
  ctx.lineWidth = 1.75;
  trace((t) => Yd(toDb(gainAt(t))), 0.0005, SPAN);
  ctx.restore();

  // this shape, in gain
  ctx.strokeStyle = tk.ink;
  ctx.lineWidth = 1.75;
  trace((t) => Yg(gainAt(t)), 0, SPAN);
  ctx.lineWidth = 1;

  // legend for the decibel panel
  const name = (s: Shape) => (s === "linear" ? (narrow ? "linear" : "linearRamp") : narrow ? "target" : "setTarget");
  ctx.textAlign = "left";
  let lx = x1 - ctx.measureText(name(shape)).width - ctx.measureText(name(other)).width - (narrow ? 18 : 24) * 2 - (narrow ? 8 : 14);
  const ly = dt - 14;
  if (lx > l + ctx.measureText(narrow ? "LEVEL, DB" : "LEVEL, DB FULL SCALE").width + 12) {
    for (const [s, solid] of [
      [shape, true],
      [other, false],
    ] as const) {
      ctx.strokeStyle = solid ? tk.ink : tk.ink3;
      ctx.lineWidth = solid ? 1.75 : 1.25;
      ctx.setLineDash(solid ? [] : [4, 3]);
      ctx.beginPath();
      ctx.moveTo(lx, ly - 3.5);
      ctx.lineTo(lx + (narrow ? 12 : 18), ly - 3.5);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = solid ? tk.ink : tk.ink3;
      ctx.fillText(name(s), lx + (narrow ? 18 : 24), ly);
      lx += (narrow ? 18 : 24) + ctx.measureText(name(s)).width + (narrow ? 8 : 14);
    }
    ctx.lineWidth = 1;
  }

  // halfway through the release, where the two shapes part most audibly
  const mid = e.g + e.r / 2;
  const v0 = gainAt(e.g);
  if (v0 > 0.002 && !narrow) {
    const db = toDb(gainAt(mid)) - toDb(v0);
    const y = Yd(toDb(gainAt(mid)));
    ctx.fillStyle = tk.mark;
    ctx.beginPath();
    ctx.arc(X(mid), y, 3, 0, Math.PI * 2);
    ctx.fill();
    const text = `${db > -0.05 ? "0.0" : `−${(-db).toFixed(1)}`} DB AT HALF RELEASE`;
    const right = X(mid) + 8 + ctx.measureText(text).width < x1;
    ctx.textAlign = right ? "left" : "right";
    ctx.fillText(text, X(mid) + (right ? 8 : -8), Math.min(dt + dh - 6, Math.max(dt + 12, y - 6)));
  }

  // live: what the graph measured, and where the note is now
  if (sc.trace) {
    ctx.strokeStyle = tk.mark;
    ctx.lineWidth = 1.5;
    for (const [Y, top, bot] of [
      [(v: number) => Yg(v), gt, gt + gh],
      [(v: number) => Yd(toDb(v)), dt, dt + dh],
    ] as const) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(l, top - 1, pw, bot - top + 2);
      ctx.clip();
      ctx.beginPath();
      let pen = false;
      sc.trace.forEach((v, i) => {
        if (Number.isNaN(v)) {
          pen = false;
          return;
        }
        const x = X((i + 0.5) * BIN);
        if (pen) ctx.lineTo(x, Y(v));
        else ctx.moveTo(x, Y(v));
        pen = true;
      });
      ctx.stroke();
      ctx.restore();
    }
    ctx.lineWidth = 1;
  }
  if (sc.now !== null && sc.now <= SPAN) {
    const x = px(X(sc.now));
    ctx.strokeStyle = tk.mark;
    ctx.beginPath();
    ctx.moveTo(x, gt);
    ctx.lineTo(x, gt + gh);
    ctx.moveTo(x, dt);
    ctx.lineTo(x, dt + dh);
    ctx.stroke();
  }
}
