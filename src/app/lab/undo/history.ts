/**
 * The command pattern on a small drawing. The document is a list of shapes
 * on a grid; every change is a command that knows how to apply itself and
 * what its inverse is. Undo applies the inverse of the command before the
 * cursor, redo applies the command after it, and a scrub is just several of
 * either: the document is never rebuilt from the start.
 */

export const COLS = 16;
export const ROWS = 9;

export type Shape = { id: string; kind: "block" | "round"; x: number; y: number; w: number; h: number; hatch: boolean };
export type Doc = Shape[];

/** How the command was made, and how many raw inputs were folded into it. */
export type Origin = { via: "drag" | "keys" | "button" | "click" | "sample"; n: number };

export type Cmd =
  | ({ type: "add"; shape: Shape; index: number } & Origin)
  | ({ type: "delete"; shape: Shape; index: number } & Origin)
  | ({ type: "move"; id: string; dx: number; dy: number } & Origin)
  | ({ type: "resize"; id: string; dw: number; dh: number } & Origin)
  | ({ type: "hatch"; id: string } & Origin);

export type State = {
  doc: Doc;
  history: Cmd[];
  /** Commands before the cursor are applied; the ones after it can be redone. */
  cursor: number;
  /** The redo branch thrown away by the last new command after an undo. */
  dropped: { at: number; cmds: Cmd[] } | null;
  /** How many commands the last undo, redo or scrub applied, and which way. */
  last: { steps: number; dir: "undo" | "redo" } | null;
  /** Letters already used, so a new shape never reuses a name. */
  made: number;
};

const MAX = 40;

export function apply(doc: Doc, c: Cmd): Doc {
  switch (c.type) {
    case "add": {
      const d = [...doc];
      d.splice(c.index, 0, c.shape);
      return d;
    }
    case "delete":
      return doc.filter((s) => s.id !== c.shape.id);
    case "move":
      return doc.map((s) => (s.id === c.id ? { ...s, x: s.x + c.dx, y: s.y + c.dy } : s));
    case "resize":
      return doc.map((s) => (s.id === c.id ? { ...s, w: s.w + c.dw, h: s.h + c.dh } : s));
    case "hatch":
      return doc.map((s) => (s.id === c.id ? { ...s, hatch: !s.hatch } : s));
  }
}

/** The inverse: applying a command and then its inverse leaves the document as it was. */
export function invert(c: Cmd): Cmd {
  switch (c.type) {
    case "add":
      return { ...c, type: "delete" };
    case "delete":
      return { ...c, type: "add" };
    case "move":
      return { ...c, dx: -c.dx, dy: -c.dy };
    case "resize":
      return { ...c, dw: -c.dw, dh: -c.dh };
    case "hatch":
      return c;
  }
}

/** A signed offset, with a true minus sign rather than a hyphen. */
const signed = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : "0");
const nameOf = (s: Shape) => `${s.kind === "block" ? "block" : "round"} ${s.id}`;

/** The command in words, as the history list shows it. */
export function describe(c: Cmd): string {
  switch (c.type) {
    case "add":
      return `Add ${nameOf(c.shape)}, ${c.shape.w} × ${c.shape.h} at ${c.shape.x}, ${c.shape.y}`;
    case "delete":
      return `Delete ${nameOf(c.shape)}`;
    case "move":
      return `Move ${c.id} by ${signed(c.dx)}, ${signed(c.dy)}`;
    case "resize":
      return `Resize ${c.id} by ${signed(c.dw)}, ${signed(c.dh)}`;
    case "hatch":
      return `Toggle hatching on ${c.id}`;
  }
}

/** A short verb for the timeline. */
export const verb = (c: Cmd) => ({ add: "ADD", delete: "DEL", move: "MOVE", resize: "SIZE", hatch: "HATCH" })[c.type];

/** The id of the shape a command touches. */
export const target = (c: Cmd) => (c.type === "add" || c.type === "delete" ? c.shape.id : c.id);

export function undo(s: State, steps = 1): State {
  let { doc, cursor } = s;
  let k = 0;
  while (k < steps && cursor > 0) {
    doc = apply(doc, invert(s.history[--cursor]!));
    k++;
  }
  return k ? { ...s, doc, cursor, last: { steps: k, dir: "undo" } } : s;
}

export function redo(s: State, steps = 1): State {
  let { doc, cursor } = s;
  let k = 0;
  while (k < steps && cursor < s.history.length) {
    doc = apply(doc, s.history[cursor++]!);
    k++;
  }
  return k ? { ...s, doc, cursor, last: { steps: k, dir: "redo" } } : s;
}

export const scrub = (s: State, to: number) => (to < s.cursor ? undo(s, s.cursor - to) : redo(s, to - s.cursor));

/** True when `c` folded into the command before the cursor would cancel it out. */
export function cancels(s: State, c: Cmd) {
  const prev = s.cursor === s.history.length ? s.history[s.cursor - 1] : undefined;
  if (!prev || prev.type !== c.type || target(prev) !== target(c)) return false;
  if (prev.type === "move" && c.type === "move") return prev.dx + c.dx === 0 && prev.dy + c.dy === 0;
  if (prev.type === "resize" && c.type === "resize") return prev.dw + c.dw === 0 && prev.dh + c.dh === 0;
  return false;
}

/**
 * Do a new command. Anything after the cursor is dropped: history is a line,
 * not a tree. With `merge`, a command of the same kind on the same shape
 * made just before is folded into this one, so a run of nudges is one undo.
 */
export function run(s: State, c: Cmd, merge = false): State {
  const prev = s.cursor === s.history.length ? s.history[s.cursor - 1] : undefined;
  if (merge && prev && prev.type === c.type && target(prev) === target(c) && prev.via === c.via) {
    let folded: Cmd | null = null;
    if (prev.type === "move" && c.type === "move") folded = { ...prev, dx: prev.dx + c.dx, dy: prev.dy + c.dy, n: prev.n + c.n };
    if (prev.type === "resize" && c.type === "resize") folded = { ...prev, dw: prev.dw + c.dw, dh: prev.dh + c.dh, n: prev.n + c.n };
    if (folded) {
      // nudges that cancel out (right, then left) leave no command at all
      const none = folded.type === "move" ? !folded.dx && !folded.dy : folded.type === "resize" ? !folded.dw && !folded.dh : false;
      const history = none ? s.history.slice(0, -1) : [...s.history.slice(0, -1), folded];
      return { ...s, doc: apply(s.doc, c), history, cursor: history.length, last: null };
    }
  }
  const tail = s.history.slice(s.cursor);
  const dropped = tail.length ? { at: s.cursor, cmds: tail } : s.dropped;
  let history = [...s.history.slice(0, s.cursor), c];
  let cursor = history.length;
  let drop = dropped;
  // a bounded history: the oldest command is forgotten, the document keeps its effect
  if (history.length > MAX) {
    history = history.slice(1);
    cursor--;
    drop = drop && drop.at > 0 ? { ...drop, at: drop.at - 1 } : null;
  }
  const made = c.type === "add" ? s.made + 1 : s.made;
  return { ...s, doc: apply(s.doc, c), history, cursor, dropped: drop, last: null, made };
}

export const letter = (i: number) => String.fromCharCode(65 + (i % 26)) + (i >= 26 ? String(Math.floor(i / 26)) : "");

/** Does the shape fit the grid and stay clear of the others? */
export function fits(doc: Doc, sh: Shape) {
  if (sh.w < 1 || sh.h < 1 || sh.x < 0 || sh.y < 0 || sh.x + sh.w > COLS || sh.y + sh.h > ROWS) return false;
  return !doc.some((o) => o.id !== sh.id && sh.x < o.x + o.w && o.x < sh.x + sh.w && sh.y < o.y + o.h && o.y < sh.y + sh.h);
}

/** The first free place for a new shape, scanning rows then columns. */
export function freeSpot(doc: Doc, w: number, h: number) {
  for (let y = 0; y <= ROWS - h; y++) for (let x = 0; x <= COLS - w; x++) if (fits(doc, { id: "?", kind: "block", x, y, w, h, hatch: false })) return { x, y };
  return null;
}

/** Sample data: a small site plan drawn in eight commands, the last two undone. */
export function sample(): State {
  const o = (n: number, via: Origin["via"] = "sample"): Origin => ({ via, n });
  const A: Shape = { id: "A", kind: "block", x: 1, y: 1, w: 4, h: 3, hatch: false };
  const B: Shape = { id: "B", kind: "block", x: 7, y: 1, w: 3, h: 5, hatch: false };
  const C: Shape = { id: "C", kind: "round", x: 12, y: 2, w: 2, h: 2, hatch: false };
  const D: Shape = { id: "D", kind: "block", x: 1, y: 1, w: 5, h: 2, hatch: false };
  const history: Cmd[] = [
    { type: "add", shape: A, index: 0, ...o(1, "click") },
    { type: "add", shape: B, index: 1, ...o(1, "click") },
    { type: "add", shape: C, index: 2, ...o(1, "button") },
    { type: "move", id: "A", dx: 0, dy: 4, ...o(23, "drag") },
    { type: "hatch", id: "B", ...o(1, "keys") },
    { type: "resize", id: "C", dw: 1, dh: 2, ...o(3, "keys") },
    { type: "add", shape: D, index: 3, ...o(1, "click") },
    { type: "delete", shape: { ...C, w: 3, h: 4 }, index: 2, ...o(1, "keys") },
  ];
  const cursor = 6;
  let doc: Doc = [];
  for (const c of history.slice(0, cursor)) doc = apply(doc, c);
  return { doc, history, cursor, dropped: null, last: null, made: 4 };
}
