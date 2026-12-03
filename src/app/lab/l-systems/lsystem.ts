/**
 * An L-system in two parts: a grammar that rewrites every symbol of a string
 * at once, generation after generation, and a turtle that reads the final
 * string as drawing orders. Nothing here knows about the screen.
 */

export type Grammar = {
  id: string;
  name: string;
  axiom: string;
  rules: Record<string, string>;
  /** The turn for + and -, in degrees. */
  angle: number;
  /** The symbols that move the turtle one step with the pen down. */
  draw: string;
  /** The turtle's first heading, in degrees, counter-clockwise from east. */
  heading: number;
  /** The generation shown first, and the last one offered. */
  start: number;
  max: number;
};

export const grammars: Grammar[] = [
  { id: "koch", name: "Koch snowflake", axiom: "F--F--F", rules: { F: "F+F--F+F" }, angle: 60, draw: "F", heading: 0, start: 4, max: 6 },
  { id: "hilbert", name: "Hilbert curve", axiom: "A", rules: { A: "+BF-AFA-FB+", B: "-AF+BFB+FA-" }, angle: 90, draw: "F", heading: 0, start: 5, max: 7 },
  { id: "sierpinski", name: "Sierpinski arrowhead", axiom: "A", rules: { A: "B-A-B", B: "A+B+A" }, angle: 60, draw: "AB", heading: 0, start: 6, max: 8 },
  { id: "plant", name: "Plant", axiom: "X", rules: { X: "F+[[X]-X]-F[-FX]+X", F: "FF" }, angle: 25, draw: "F", heading: 65, start: 5, max: 6 },
];

export type Generation = { symbols: number; steps: number };

/** Rewrite the axiom n times. Returns the final string and the size of every generation on the way. */
export function expand(g: Grammar, n: number) {
  let s = g.axiom;
  const count = (str: string) => {
    let k = 0;
    for (let i = 0; i < str.length; i++) if (g.draw.includes(str[i]!)) k++;
    return k;
  };
  const gens: Generation[] = [{ symbols: s.length, steps: count(s) }];
  for (let i = 0; i < n; i++) {
    const out: string[] = [];
    for (let j = 0; j < s.length; j++) {
      const c = s[j]!;
      out.push(g.rules[c] ?? c);
    }
    s = out.join("");
    gens.push({ symbols: s.length, steps: count(s) });
  }
  return { str: s, gens };
}

export type Walk = {
  /** Segments as x1, y1, x2, y2 in steps, y up. */
  segs: Float64Array;
  /** segAt[i]: segments drawn after the turtle has read i symbols. */
  segAt: Int32Array;
  /** The turtle after i symbols: x, y, heading in radians. */
  state: Float64Array;
  /** The stack depth after i symbols. */
  depth: Uint16Array;
  maxDepth: number;
  bounds: { x0: number; y0: number; x1: number; y1: number };
};

/** Read the string as turtle orders: draw symbols step forward, + and - turn, [ and ] save and restore. */
export function walk(str: string, g: Grammar, angle: number): Walk {
  const turn = (angle * Math.PI) / 180;
  const n = str.length;
  let steps = 0;
  for (let i = 0; i < n; i++) if (g.draw.includes(str[i]!)) steps++;
  const segs = new Float64Array(steps * 4);
  const segAt = new Int32Array(n + 1);
  const state = new Float64Array((n + 1) * 3);
  const depth = new Uint16Array(n + 1);
  let x = 0;
  let y = 0;
  let a = (g.heading * Math.PI) / 180;
  const stack: number[] = [];
  let k = 0;
  let maxDepth = 0;
  let x0 = 0;
  let y0 = 0;
  let x1 = 0;
  let y1 = 0;
  state[2] = a;
  for (let i = 0; i < n; i++) {
    const c = str[i]!;
    if (g.draw.includes(c)) {
      const nx = x + Math.cos(a);
      const ny = y + Math.sin(a);
      segs[k * 4] = x;
      segs[k * 4 + 1] = y;
      segs[k * 4 + 2] = nx;
      segs[k * 4 + 3] = ny;
      k++;
      x = nx;
      y = ny;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    } else if (c === "+") a += turn;
    else if (c === "-") a -= turn;
    else if (c === "[") {
      stack.push(x, y, a);
      if (stack.length / 3 > maxDepth) maxDepth = stack.length / 3;
    } else if (c === "]" && stack.length) {
      a = stack.pop()!;
      y = stack.pop()!;
      x = stack.pop()!;
    }
    segAt[i + 1] = k;
    state[(i + 1) * 3] = x;
    state[(i + 1) * 3 + 1] = y;
    state[(i + 1) * 3 + 2] = a;
    depth[i + 1] = stack.length / 3;
  }
  return { segs, segAt, state, depth, maxDepth, bounds: { x0, y0, x1, y1 } };
}

/** What each symbol of a grammar does, for the legend. */
export function legend(g: Grammar, angle: number) {
  const symbols = new Set((g.axiom + Object.values(g.rules).join("")).split(""));
  const out: [string, string][] = [];
  const draw = [...g.draw].filter((c) => symbols.has(c));
  out.push([draw.join(", "), "draw one step"]);
  out.push(["+", `turn left ${fmtAngle(angle)}`]);
  out.push(["-", `turn right ${fmtAngle(angle)}`]);
  if (symbols.has("[")) out.push(["[ ]", "save, restore the turtle"]);
  const quiet = [...symbols].filter((c) => /[A-Z]/.test(c) && !g.draw.includes(c));
  if (quiet.length) out.push([quiet.join(", "), "rewritten only, never drawn"]);
  return out;
}

export const fmtAngle = (a: number) => `${Number.isInteger(a) ? a : a.toFixed(1)}°`;
