"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useCanvasSize, useFrame, useReducedMotion, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import { BACK, CARVE, E, KEEP, N, S, W, algos, generate, sides, solve, stats, texture, type Algo, type Maze, type Solution } from "./engine";

const sizes = [
  { value: "16x10", label: "16 by 10 cells" },
  { value: "24x15", label: "24 by 15 cells" },
  { value: "40x25", label: "40 by 25 cells" },
] as const;
type Size = (typeof sizes)[number]["value"];

const speeds = [
  { value: "30", label: "30 events a second" },
  { value: "120", label: "120 events a second" },
  { value: "480", label: "480 events a second" },
] as const;
type Speed = (typeof speeds)[number]["value"];

const algoOptions = algos.map((a) => ({ value: a.key, label: a.name }));
const pct = (x: number) => `${Math.round(x * 100)}%`;

/** The maze as it stands after the first `step` events of the replay. */
type View = {
  open: Uint8Array;
  /** Cells the carving has reached (all of them for Kruskal, which starts with every cell as its own tree). */
  inside: Uint8Array;
  /** Backtracker: the walk's stack, bottom first. */
  stack: number[];
  /** Prim: cells next to the tree, waiting to be joined. */
  frontier: Uint8Array | null;
  /** Kruskal: the last wall looked at, whether it fell, and the tree it now belongs to. */
  last: { a: number; b: number; kind: number } | null;
  tree: Uint8Array | null;
  /** Cells the solver has taken off its queue. */
  searched: number;
};

function replay(m: Maze, sol: Solution, step: number): View {
  const n = m.cols * m.rows;
  const G = m.kind.length;
  const k = Math.min(step, G);
  const open = new Uint8Array(n);
  const inside = new Uint8Array(n);
  const stack: number[] = [];
  if (m.algo === "kruskal") inside.fill(1);
  else {
    inside[m.start] = 1;
    stack.push(m.start);
  }
  const parent = m.algo === "kruskal" ? Int32Array.from({ length: n }, (_, i) => i) : null;
  const find = (c: number) => {
    while (parent![c] !== c) {
      parent![c] = parent![parent![c]!]!;
      c = parent![c]!;
    }
    return c;
  };
  for (let i = 0; i < k; i++) {
    const a = m.a[i]!;
    const b = m.b[i]!;
    const kind = m.kind[i]!;
    if (kind === CARVE) {
      const [sa, sb] = sides(a, b, m.cols);
      open[a]! |= sa;
      open[b]! |= sb;
      inside[b] = 1;
      if (m.algo === "backtracker") stack.push(b);
      if (parent) parent[find(a)] = find(b);
    } else if (kind === BACK) stack.pop();
  }
  let frontier: Uint8Array | null = null;
  if (m.algo === "prim" && k < G) {
    frontier = new Uint8Array(n);
    for (let c = 0; c < n; c++) {
      if (inside[c]) continue;
      const x = c % m.cols;
      const y = (c / m.cols) | 0;
      if ((y > 0 && inside[c - m.cols]) || (y < m.rows - 1 && inside[c + m.cols]) || (x > 0 && inside[c - 1]) || (x < m.cols - 1 && inside[c + 1]))
        frontier[c] = 1;
    }
  }
  let last: View["last"] = null;
  let tree: Uint8Array | null = null;
  if (parent && k > 0 && k < G) {
    last = { a: m.a[k - 1]!, b: m.b[k - 1]!, kind: m.kind[k - 1]! };
    tree = new Uint8Array(n);
    const root = find(last.a);
    for (let c = 0; c < n; c++) if (find(c) === root) tree[c] = 1;
  }
  return {
    open,
    inside,
    stack: k < G ? stack : [],
    frontier,
    last,
    tree,
    searched: Math.max(0, Math.min(step - G, sol.order.length)),
  };
}

function draw(ctx: CanvasRenderingContext2D, w: number, h: number, t: Tokens, m: Maze, sol: Solution, v: View, done: boolean) {
  ctx.clearRect(0, 0, w, h);
  const pad = { x: 12, t: 24, b: 24 };
  const cell = Math.max(3, Math.floor(Math.min((w - 2 * pad.x) / m.cols, (h - pad.t - pad.b) / m.rows)));
  const mw = cell * m.cols;
  const mh = cell * m.rows;
  const ox = Math.round((w - mw) / 2);
  const oy = Math.round(pad.t + (h - pad.t - pad.b - mh) / 2);
  const X = (c: number) => ox + (c % m.cols) * cell;
  const Y = (c: number) => oy + ((c / m.cols) | 0) * cell;
  const n = m.cols * m.rows;
  const G = m.kind.length;

  // the stock not yet cut, then the paper the carving has opened up
  ctx.fillStyle = t.paper;
  ctx.fillRect(ox, oy, mw, mh);
  ctx.fillStyle = t.rule;
  ctx.globalAlpha = 0.55;
  for (let c = 0; c < n; c++) if (!v.inside[c]) ctx.fillRect(X(c), Y(c), cell, cell);
  ctx.globalAlpha = 1;

  const tint = (cells: Iterable<number>, alpha: number) => {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = t.mark;
    for (const c of cells) ctx.fillRect(X(c), Y(c), cell, cell);
    ctx.globalAlpha = 1;
  };
  if (v.tree) {
    const cells: number[] = [];
    for (let c = 0; c < n; c++) if (v.tree[c]) cells.push(c);
    tint(cells, 0.16);
  }
  if (v.stack.length) {
    tint(v.stack.slice(0, -1), 0.16);
    tint([v.stack[v.stack.length - 1]!], 0.7);
  }
  if (v.searched) tint(sol.order.subarray(0, v.searched), 0.16);
  if (v.frontier) {
    ctx.strokeStyle = t.mark;
    ctx.lineWidth = 1;
    const inset = Math.max(1, Math.round(cell * 0.2));
    for (let c = 0; c < n; c++) if (v.frontier[c]) ctx.strokeRect(X(c) + inset + 0.5, Y(c) + inset + 0.5, cell - 2 * inset - 1, cell - 2 * inset - 1);
  }

  // walls: each cell's top and left, then the right and bottom edges of the sheet.
  // Walls between cells the carving has not reached are faint: the grid it will cut.
  const lw = cell >= 14 ? 2 : 1;
  for (const cut of [false, true]) {
    const w1 = cut ? lw : 1;
    const off = w1 === 1 ? 0.5 : 0;
    ctx.strokeStyle = cut ? t.ink : t.ruleStrong;
    ctx.lineWidth = w1;
    ctx.lineCap = "square";
    ctx.beginPath();
    const reached = (a: number, b: number) => !!(v.inside[a] || (b >= 0 && v.inside[b]));
    for (let c = 0; c < n; c++) {
      const x = X(c) + off;
      const y = Y(c) + off;
      const col = c % m.cols;
      if (!(v.open[c]! & N) && c !== 0 && reached(c, c >= m.cols ? c - m.cols : -1) === cut) {
        ctx.moveTo(x, y);
        ctx.lineTo(x + cell, y);
      }
      if (!(v.open[c]! & W) && reached(c, col > 0 ? c - 1 : -1) === cut) {
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + cell);
      }
      if (col === m.cols - 1 && !(v.open[c]! & E) && reached(c, -1) === cut) {
        ctx.moveTo(x + cell, y);
        ctx.lineTo(x + cell, y + cell);
      }
      if (c >= n - m.cols && !(v.open[c]! & S) && c !== n - 1 && reached(c, -1) === cut) {
        ctx.moveTo(x, y + cell);
        ctx.lineTo(x + cell, y + cell);
      }
    }
    ctx.stroke();
  }
  ctx.lineCap = "butt";

  const mid = (c: number) => [X(c) + cell / 2, Y(c) + cell / 2] as const;

  // Kruskal: the wall it just looked at
  if (v.last) {
    const [ax, ay] = mid(v.last.a);
    const [bx, by] = mid(v.last.b);
    const wx = (ax + bx) / 2;
    const wy = (ay + by) / 2;
    ctx.strokeStyle = t.mark;
    ctx.lineWidth = Math.max(1.5, Math.min(3, cell * 0.12));
    ctx.beginPath();
    if (v.last.kind === KEEP) {
      const r = Math.max(2, cell * 0.22);
      ctx.moveTo(wx - r, wy - r);
      ctx.lineTo(wx + r, wy + r);
      ctx.moveTo(wx + r, wy - r);
      ctx.lineTo(wx - r, wy + r);
    } else {
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
    }
    ctx.stroke();
  }

  // where the carving began
  if (m.start >= 0 && v.stack.length + (v.frontier ? 1 : 0) > 0) {
    const [sx, sy] = mid(m.start);
    ctx.strokeStyle = t.mark;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(2, cell * 0.28), 0, Math.PI * 2);
    ctx.stroke();
  }

  // the solution
  if (done) {
    ctx.strokeStyle = t.mark;
    ctx.lineWidth = Math.max(1.5, Math.min(3, cell * 0.18));
    ctx.lineJoin = "round";
    ctx.beginPath();
    const [x0] = mid(0);
    ctx.moveTo(x0, oy - 8);
    for (const c of sol.path) ctx.lineTo(...mid(c));
    const [x1] = mid(n - 1);
    ctx.lineTo(x1, oy + mh + 8);
    ctx.stroke();
  }

  // entrance and exit
  ctx.font = `10px ${t.mono}`;
  ctx.fillStyle = t.ink2;
  ctx.textAlign = "center";
  const [ix] = mid(0);
  const [ex] = mid(n - 1);
  ctx.fillText("IN", Math.max(ix, ox + 8), oy - 12);
  ctx.fillText("OUT", Math.min(ex, ox + mw - 10), oy + mh + 19);
  ctx.textAlign = "right";
  ctx.fillStyle = t.ink3;
  ctx.fillText(`${m.cols} × ${m.rows} · ${G} EVENTS`, ox + mw, oy - 12);
}

export default function Build() {
  const [algo, setAlgo] = useState<Algo>("backtracker");
  const [size, setSize] = useState<Size>("24x15");
  const [seed, setSeed] = useState(7);
  const [step, setStep] = useState(Infinity);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>("120");
  const tokens = useTokens();
  const reduced = useReducedMotion();

  const [cols, rows] = size.split("x").map(Number) as [number, number];
  const maze = useMemo(() => generate(algo, cols, rows, seed), [algo, cols, rows, seed]);
  const sol = useMemo(() => solve(maze), [maze]);
  const G = maze.kind.length;
  const total = G + sol.order.length;
  const shown = Math.min(step, total);
  const done = shown >= total;
  const view = useMemo(() => replay(maze, sol, shown), [maze, sol, shown]);

  // every generator on the same seed, and their average texture over many seeds
  const same = useMemo(
    () =>
      algos.map(({ key }) => {
        const m = generate(key, cols, rows, seed);
        return { algo: key, ...stats(m, solve(m)) };
      }),
    [cols, rows, seed],
  );
  const mean = useMemo(() => texture(cols, rows, 100), [cols, rows]);
  const mine = same.find((s) => s.algo === algo)!;

  // build the first maze in front of the visitor; with reduced motion it opens finished
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      setStep(0);
      setPlaying(true);
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const stage = useRef<HTMLElement>(null);
  const acc = useRef(0);
  useFrame(
    (dt) => {
      acc.current += dt * Number(speed);
      const whole = Math.floor(acc.current);
      if (!whole) return;
      acc.current -= whole;
      const next = Math.min(total, shown + whole);
      setStep(next);
      if (next >= total) {
        setPlaying(false);
        return false;
      }
    },
    playing,
    stage,
  );

  /** A new maze: replay its carving from the first wall, or show it finished with reduced motion. */
  const remake = (fn: () => void) => {
    fn();
    acc.current = 0;
    if (reduced) {
      setPlaying(false);
      setStep(Infinity);
    } else {
      setStep(0);
      setPlaying(true);
    }
  };

  const play = () => {
    if (playing) return setPlaying(false);
    if (reduced) return setStep(Infinity);
    setStep(done ? 0 : shown);
    acc.current = 0;
    setPlaying(true);
  };

  const canvas = useRef<HTMLCanvasElement>(null);
  const csize = useCanvasSize(canvas);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !csize || !tokens) return;
    ctx.setTransform(csize.dpr, 0, 0, csize.dpr, 0, 0);
    draw(ctx, csize.w, csize.h, tokens, maze, sol, view, done);
  }, [csize, tokens, maze, sol, view, done]);

  const name = algos.find((a) => a.key === algo)!.name;
  const carving = shown < G;
  const phase = carving
    ? `Carving: event ${shown.toLocaleString("en-US")} of ${G.toLocaleString("en-US")}`
    : done
      ? "Solved"
      : `Solving: ${view.searched} of ${sol.order.length} cells searched`;
  const legend = carving
    ? algo === "backtracker"
      ? [
          ["fill", "the walk's stack"],
          ["head", "where it is now"],
          ["ring", "where it began"],
          ["stock", "not reached yet"],
        ]
      : algo === "prim"
        ? [
            ["box", "frontier, waiting to join"],
            ["ring", "where it began"],
            ["stock", "not reached yet"],
          ]
        : [
            ["fill", "the tree just joined"],
            ["line", "wall knocked down"],
            ["cross", "wall kept: would close a loop"],
          ]
    : [
        ["fill", "searched by breadth-first search"],
        ["line", "the one route from in to out"],
      ];

  return (
    <div className="space-y-8">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <figure ref={stage} className="min-w-0 border border-rule bg-paper-2">
          <canvas
            ref={canvas}
            role="img"
            aria-label={`A ${cols} by ${rows} maze carved by ${name} from seed ${seed}. ${phase}.${
              done
                ? ` The route from the top-left entrance to the bottom-right exit passes through ${mine.path} cells; breadth-first search took ${mine.searched} cells off its queue to find it. The maze has ${mine.deadEnds} dead ends.`
                : ""
            }`}
            className="block aspect-[4/3] max-h-[38rem] w-full sm:aspect-[3/2]"
          />
          <figcaption className="t-meta flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-ink-3">
            <span className="text-ink tabular-nums">{phase}</span>
            {legend.map(([k, label]) => (
              <span key={label} className="flex items-center gap-1.5">
                <Swatch kind={k!} />
                {label}
              </span>
            ))}
          </figcaption>
        </figure>

        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-x-6 gap-y-5">
            <Readout label="Route" value={`${mine.path} cells`} />
            <Readout label="Searched" value={`${mine.searched} of ${mine.cells}`} />
            <Readout label="Dead ends" value={`${mine.deadEnds} · ${pct(mine.deadEnds / mine.cells)}`} />
            <Readout label="Junctions" value={mine.junctions} />
          </div>
          <table className="t-mono w-full border-collapse text-left text-[0.75rem] tabular-nums">
            <caption className="t-meta pb-3 text-left text-ink-3">
              Each generator, {cols} by {rows}: this seed, and the mean of seeds 1 to 100
            </caption>
            <thead>
              <tr className="t-meta text-ink-3">
                <th scope="col" className="border-b border-rule py-2 pr-2 font-normal">
                  Generator
                </th>
                <th scope="col" className="border-b border-rule py-2 pr-2 text-right font-normal">
                  Dead ends
                </th>
                <th scope="col" className="border-b border-rule py-2 pr-2 text-right font-normal">
                  Mean
                </th>
                <th scope="col" className="border-b border-rule py-2 pr-2 text-right font-normal">
                  Route
                </th>
                <th scope="col" className="border-b border-rule py-2 text-right font-normal">
                  Mean
                </th>
              </tr>
            </thead>
            <tbody>
              {algos.map((a, i) => {
                const s = same[i]!;
                const mu = mean[i]!;
                const on = a.key === algo;
                return (
                  <tr key={a.key} className={on ? "text-mark" : "text-ink"}>
                    <th scope="row" className={`t-meta border-b border-rule py-2 pr-2 font-normal ${on ? "text-mark" : "text-ink-2"}`}>
                      {a.short}
                    </th>
                    <td className="border-b border-rule py-2 pr-2 text-right">{pct(s.deadEnds / s.cells)}</td>
                    <td className="border-b border-rule py-2 pr-2 text-right">{pct(mu.deadShare)}</td>
                    <td className="border-b border-rule py-2 pr-2 text-right">{s.path}</td>
                    <td className="border-b border-rule py-2 text-right">{Math.round(mu.path)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <Hint>Route counts the cells from the entrance to the exit, both included. Dead ends are cells with one opening.</Hint>
        </div>
      </div>

      <Controls label="Maze">
        <Select label="Generator" value={algo} options={algoOptions} onChange={(v) => remake(() => setAlgo(v))} />
        <Select label="Size" value={size} options={sizes} onChange={(v) => remake(() => setSize(v))} />
        <Slider label="Seed" value={seed} min={1} max={500} onChange={(v) => remake(() => setSeed(v))} width="w-48" />
      </Controls>

      <Controls label="Playback">
        <Button onClick={play} pressed={playing}>
          {playing ? "Pause" : done ? "Replay" : "Play"}
        </Button>
        <Slider
          label="Step"
          value={shown}
          min={0}
          max={total}
          onChange={(v) => {
            setPlaying(false);
            setStep(v);
          }}
          width="w-64"
        />
        <Button
          onClick={() => {
            setPlaying(false);
            setStep(G);
          }}
        >
          Skip to solve
        </Button>
        <Select label="Speed" value={speed} options={speeds} onChange={setSpeed} />
      </Controls>
    </div>
  );
}

function Swatch({ kind }: { kind: string }) {
  if (kind === "fill") return <i aria-hidden="true" className="inline-block size-3 bg-mark/20" />;
  if (kind === "head") return <i aria-hidden="true" className="inline-block size-3 bg-mark/70" />;
  if (kind === "box") return <i aria-hidden="true" className="inline-block size-2.5 border border-mark" />;
  if (kind === "stock") return <i aria-hidden="true" className="inline-block size-3 bg-rule/55" />;
  if (kind === "ring") return <i aria-hidden="true" className="inline-block size-2.5 rounded-full border border-mark" />;
  if (kind === "line") return <i aria-hidden="true" className="inline-block h-0.5 w-4 bg-mark" />;
  return (
    <svg aria-hidden="true" viewBox="0 0 10 10" className="size-2.5 text-mark">
      <path d="M1 1L9 9M9 1L1 9" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}
