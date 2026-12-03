/**
 * SVG path data, read and written by hand: a parser that follows the grammar
 * (implicit repetition, numbers that run together, single-digit arc flags),
 * a walk that turns every command into absolute geometry, the conversion
 * between absolute and relative commands, and the arc's endpoint to centre
 * conversion from the SVG implementation notes.
 */

export type P = { x: number; y: number };
export type Cmd = { c: string; a: number[] };

const ARITY: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };

export type ParseError = { at: number; from: number; message: string };
export type Parsed = { cmds: Cmd[]; error: ParseError | null };

const NUM = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;

/** Parse a d string. On an error, the commands before it are kept, as a browser draws a path up to its first error. */
export function parse(d: string): Parsed {
  const cmds: Cmd[] = [];
  let i = 0;
  const skip = () => {
    while (i < d.length && /[\s,]/.test(d[i]!)) i++;
  };
  const num = (): number | null => {
    NUM.lastIndex = i;
    const m = NUM.exec(d);
    if (!m) return null;
    i += m[0].length;
    return Number(m[0]);
  };
  const flag = (): number | null => {
    if (d[i] === "0" || d[i] === "1") return Number(d[i++]);
    return null;
  };
  skip();
  let letter = "";
  while (i < d.length) {
    const from = i;
    let c = letter;
    if (/[a-zA-Z]/.test(d[i]!)) {
      c = d[i]!;
      if (!(c.toLowerCase() in ARITY)) return { cmds, error: { at: i, from, message: `Unknown command ${c}` } };
      i++;
      skip();
    } else if (!letter) {
      return { cmds, error: { at: i, from, message: "A path must start with M or m" } };
    } else if (letter.toLowerCase() === "z") {
      return { cmds, error: { at: i, from, message: "Expected a command after Z" } };
    }
    if (!cmds.length && c.toLowerCase() !== "m") return { cmds, error: { at: from, from, message: "A path must start with M or m" } };
    const lower = c.toLowerCase();
    const args: number[] = [];
    for (let k = 0; k < ARITY[lower]!; k++) {
      skip();
      const at = i;
      const v = lower === "a" && (k === 3 || k === 4) ? flag() : num();
      if (v === null) return { cmds, error: { at, from, message: lower === "a" && (k === 3 || k === 4) ? "Expected a flag, 0 or 1" : "Expected a number" } };
      args.push(v);
    }
    cmds.push({ c, a: args });
    // a moveto followed by more pairs continues as lineto
    letter = c === "M" ? "L" : c === "m" ? "l" : c;
    skip();
  }
  return { cmds, error: null };
}

export type Arc = { rx: number; ry: number; phi: number; large: boolean; sweep: boolean; cx: number; cy: number; t1: number; dt: number; other: P };

export type Seg = {
  i: number;
  kind: "M" | "L" | "C" | "Q" | "A" | "Z";
  from: P;
  to: P;
  c1?: P;
  c2?: P;
  /** For S and T: the control point that was not written but reflected from the last one. */
  implicit?: P;
  arc?: Arc | null;
};

export type Handle = { i: number; xi: number | null; yi: number | null; p: P; base: P; rel: boolean; role: "end" | "ctrl"; anchor?: P };

/** The angle from u to v, in radians. */
const angle = (ux: number, uy: number, vx: number, vy: number) => {
  const a = Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy)))));
  return ux * vy - uy * vx < 0 ? -a : a;
};

/** SVG arc from endpoints to centre parameterisation (SVG 1.1, F.6.5), radii scaled up when too small. */
export function arcCentre(p1: P, p2: P, rx0: number, ry0: number, deg: number, large: boolean, sweep: boolean): Arc | null {
  let rx = Math.abs(rx0);
  let ry = Math.abs(ry0);
  if (!rx || !ry || (p1.x === p2.x && p1.y === p2.y)) return null;
  const phi = (deg * Math.PI) / 180;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  const dx = (p1.x - p2.x) / 2;
  const dy = (p1.y - p2.y) / 2;
  const x1 = cos * dx + sin * dy;
  const y1 = -sin * dx + cos * dy;
  const lambda = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry);
  if (lambda > 1) {
    rx *= Math.sqrt(lambda);
    ry *= Math.sqrt(lambda);
  }
  const num = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1;
  const den = rx * rx * y1 * y1 + ry * ry * x1 * x1;
  const root = Math.sqrt(Math.max(0, num / den));
  const centre = (sign: number): P => {
    const cxp = (sign * root * rx * y1) / ry;
    const cyp = (-sign * root * ry * x1) / rx;
    return { x: cos * cxp - sin * cyp + (p1.x + p2.x) / 2, y: sin * cxp + cos * cyp + (p1.y + p2.y) / 2 };
  };
  const sign = large !== sweep ? 1 : -1;
  const c = centre(sign);
  const cxp = (sign * root * rx * y1) / ry;
  const cyp = (-sign * root * ry * x1) / rx;
  const t1 = angle(1, 0, (x1 - cxp) / rx, (y1 - cyp) / ry);
  let dt = angle((x1 - cxp) / rx, (y1 - cyp) / ry, (-x1 - cxp) / rx, (-y1 - cyp) / ry);
  if (!sweep && dt > 0) dt -= 2 * Math.PI;
  if (sweep && dt < 0) dt += 2 * Math.PI;
  return { rx, ry, phi: deg, large, sweep, cx: c.x, cy: c.y, t1, dt, other: centre(-sign) };
}

/** Every command as absolute geometry, and the points a reader can drag, each tied back to the arguments it writes. */
export function walk(cmds: Cmd[]): { segs: Seg[]; handles: Handle[] } {
  const segs: Seg[] = [];
  const handles: Handle[] = [];
  let cur: P = { x: 0, y: 0 };
  let start: P = { x: 0, y: 0 };
  let lastC: P | null = null; // last cubic control, for S
  let lastQ: P | null = null; // last quadratic control, for T
  cmds.forEach((cmd, i) => {
    const lower = cmd.c.toLowerCase();
    const rel = cmd.c === lower && !(i === 0 && lower === "m");
    const base = rel ? cur : { x: 0, y: 0 };
    const a = cmd.a;
    const pt = (xi: number, yi: number): P => ({ x: base.x + a[xi]!, y: base.y + a[yi]! });
    const handle = (xi: number | null, yi: number | null, p: P, role: "end" | "ctrl", anchor?: P) =>
      handles.push({ i, xi, yi, p, base, rel, role, anchor });
    const from = cur;
    let nextC: P | null = null;
    let nextQ: P | null = null;
    switch (lower) {
      case "m": {
        const to = pt(0, 1);
        segs.push({ i, kind: "M", from, to });
        handle(0, 1, to, "end");
        cur = start = to;
        break;
      }
      case "l": {
        const to = pt(0, 1);
        segs.push({ i, kind: "L", from, to });
        handle(0, 1, to, "end");
        cur = to;
        break;
      }
      case "h": {
        const to = { x: base.x + a[0]!, y: cur.y };
        segs.push({ i, kind: "L", from, to });
        handle(0, null, to, "end");
        cur = to;
        break;
      }
      case "v": {
        const to = { x: cur.x, y: base.y + a[0]! };
        segs.push({ i, kind: "L", from, to });
        handle(null, 0, to, "end");
        cur = to;
        break;
      }
      case "c":
      case "s": {
        const smooth = lower === "s";
        const o = smooth ? -2 : 0;
        const c1 = smooth ? (lastC ? { x: 2 * cur.x - lastC.x, y: 2 * cur.y - lastC.y } : cur) : pt(0, 1);
        const c2 = pt(2 + o, 3 + o);
        const to = pt(4 + o, 5 + o);
        segs.push({ i, kind: "C", from, to, c1, c2, implicit: smooth ? c1 : undefined });
        if (!smooth) handle(0, 1, c1, "ctrl", from);
        handle(2 + o, 3 + o, c2, "ctrl", to);
        handle(4 + o, 5 + o, to, "end");
        nextC = c2;
        cur = to;
        break;
      }
      case "q":
      case "t": {
        const smooth = lower === "t";
        const c1 = smooth ? (lastQ ? { x: 2 * cur.x - lastQ.x, y: 2 * cur.y - lastQ.y } : cur) : pt(0, 1);
        const to = smooth ? pt(0, 1) : pt(2, 3);
        segs.push({ i, kind: "Q", from, to, c1, implicit: smooth ? c1 : undefined });
        if (!smooth) handle(0, 1, c1, "ctrl", from);
        handle(smooth ? 0 : 2, smooth ? 1 : 3, to, "end");
        nextQ = c1;
        cur = to;
        break;
      }
      case "a": {
        const to = pt(5, 6);
        segs.push({ i, kind: "A", from, to, arc: arcCentre(from, to, a[0]!, a[1]!, a[2]!, !!a[3], !!a[4]) });
        handle(5, 6, to, "end");
        cur = to;
        break;
      }
      case "z": {
        segs.push({ i, kind: "Z", from, to: start });
        cur = start;
        break;
      }
    }
    lastC = nextC;
    lastQ = nextQ;
  });
  return { segs, handles };
}

/** A point along a segment, t from 0 to 1. */
export function pointAt(s: Seg, t: number): P {
  const u = 1 - t;
  if (s.kind === "C") {
    const { c1, c2 } = s as Required<Seg>;
    return {
      x: u * u * u * s.from.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * s.to.x,
      y: u * u * u * s.from.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * s.to.y,
    };
  }
  if (s.kind === "Q") {
    const c1 = s.c1!;
    return { x: u * u * s.from.x + 2 * u * t * c1.x + t * t * s.to.x, y: u * u * s.from.y + 2 * u * t * c1.y + t * t * s.to.y };
  }
  if (s.kind === "A" && s.arc) {
    const { cx, cy, rx, ry, phi, t1, dt } = s.arc;
    const a = t1 + dt * t;
    const p = (phi * Math.PI) / 180;
    return { x: cx + rx * Math.cos(p) * Math.cos(a) - ry * Math.sin(p) * Math.sin(a), y: cy + rx * Math.sin(p) * Math.cos(a) + ry * Math.cos(p) * Math.sin(a) };
  }
  if (s.kind === "M") return s.to;
  return { x: s.from.x + (s.to.x - s.from.x) * t, y: s.from.y + (s.to.y - s.from.y) * t };
}

/** The box around the drawn path and its control points. */
export function bounds(segs: Seg[]) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const add = (p: P) => {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  };
  for (const s of segs) {
    if (s.kind !== "M") for (let k = 0; k <= 24; k++) add(pointAt(s, k / 24));
    add(s.to);
    if (s.c1) add(s.c1);
    if (s.c2) add(s.c2);
  }
  return Number.isFinite(x0) ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

/** A number as a path writes it: at most three decimals, no trailing zeros, no "-0". */
export function fmt(n: number) {
  const r = Math.round(n * 1000) / 1000;
  return String(Object.is(r, -0) ? 0 : r);
}

/** Arguments grouped as the reader expects: pairs joined by commas. */
function argsText(cmd: Cmd) {
  const a = cmd.a.map(fmt);
  switch (cmd.c.toLowerCase()) {
    case "h":
    case "v":
      return a[0]!;
    case "a":
      return `${a[0]},${a[1]} ${a[2]} ${a[3]} ${a[4]} ${a[5]},${a[6]}`;
    default: {
      const out: string[] = [];
      for (let k = 0; k < a.length; k += 2) out.push(`${a[k]},${a[k + 1]}`);
      return out.join(" ");
    }
  }
}

export const cmdText = (cmd: Cmd) => (cmd.a.length ? `${cmd.c}${argsText(cmd)}` : cmd.c);
export const argsOnly = (cmd: Cmd) => (cmd.a.length ? argsText(cmd) : "");

/** Readable: one command after another, separated by spaces. */
export const serialize = (cmds: Cmd[]) => cmds.map(cmdText).join(" ");

/**
 * As short as the grammar allows for these commands: a repeated command
 * letter is left out (and an L straight after an M, which the M implies),
 * leading zeros dropped, no separator where a minus sign or a second decimal
 * point already ends the last number, and none after an arc's flags, which
 * are always one digit.
 */
export function minify(cmds: Cmd[]) {
  let out = "";
  let prevLetter = "";
  let last = ""; // the last number written, or "" after a letter
  for (const cmd of cmds) {
    // M repeated becomes L, so a moveto never drops its letter; pairs after M or m are read as L or l
    const implied = prevLetter === "M" ? "L" : prevLetter === "m" ? "l" : prevLetter;
    const implicit = cmd.c === implied && cmd.c.toLowerCase() !== "m" && cmd.a.length > 0;
    if (!implicit) {
      out += cmd.c;
      last = "";
    }
    const isArc = cmd.c.toLowerCase() === "a";
    cmd.a.forEach((v, k) => {
      let s = fmt(v).replace(/^(-?)0\./, "$1.");
      if (isArc && (k === 3 || k === 4)) s = String(v);
      const afterFlag = isArc && (k === 4 || k === 5);
      const needs = last !== "" && !afterFlag && !(s.startsWith("-") || (s.startsWith(".") && last.includes(".") && !/e/i.test(last)));
      out += (needs ? " " : "") + s;
      last = s;
    });
    prevLetter = cmd.c;
  }
  return out;
}

/** The same path with every command absolute or every command relative (the first moveto stays absolute). */
export function convert(cmds: Cmd[], to: "abs" | "rel"): Cmd[] {
  const { segs } = walk(cmds);
  return cmds.map((cmd, i) => {
    const s = segs[i]!;
    const lower = cmd.c.toLowerCase();
    const relNow = to === "rel" && i > 0;
    const o = relNow ? s.from : { x: 0, y: 0 };
    const letter = lower === "z" ? "Z" : relNow ? lower : lower.toUpperCase();
    const P2 = (p: P) => [p.x - o.x, p.y - o.y];
    switch (lower) {
      case "m":
      case "l":
      case "t":
        return { c: letter, a: P2(s.to) };
      case "h":
        return { c: letter, a: [s.to.x - o.x] };
      case "v":
        return { c: letter, a: [s.to.y - o.y] };
      case "c":
        return { c: letter, a: [...P2(s.c1!), ...P2(s.c2!), ...P2(s.to)] };
      case "s":
        return { c: letter, a: [...P2(s.c2!), ...P2(s.to)] };
      case "q":
        return { c: letter, a: [...P2(s.c1!), ...P2(s.to)] };
      case "a":
        return { c: letter, a: [...cmd.a.slice(0, 5), ...P2(s.to)] };
      default:
        return { c: letter, a: [] };
    }
  });
}

/** One segment on its own, in absolute commands, for highlighting. */
export function segPath(s: Seg, cmd: Cmd): string {
  const f = (p: P) => `${fmt(p.x)},${fmt(p.y)}`;
  switch (s.kind) {
    case "M":
      return "";
    case "C":
      return `M${f(s.from)} C${f(s.c1!)} ${f(s.c2!)} ${f(s.to)}`;
    case "Q":
      return `M${f(s.from)} Q${f(s.c1!)} ${f(s.to)}`;
    case "A":
      return `M${f(s.from)} A${fmt(cmd.a[0]!)},${fmt(cmd.a[1]!)} ${fmt(cmd.a[2]!)} ${cmd.a[3]} ${cmd.a[4]} ${f(s.to)}`;
    default:
      return `M${f(s.from)} L${f(s.to)}`;
  }
}
