"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useCanvasSize, useFrame, useReducedMotion, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select } from "@/lab/ui";
import { COLS, ROWS, fate, key, neighbours, patterns, place, population, step, type PatternKey } from "./engine";

type Settled = { period: number; since: number };
type Sim = {
  grid: Uint8Array;
  gen: number;
  /** Population at every generation of this run, from generation 0. */
  pops: number[];
  /** Grid key to the generation it was first seen at, since the last edit. Append only. */
  seen: Map<string, number>;
  settled: Settled | null;
};

const MAX_SEEN = 60000;

function start(grid: Uint8Array, gen = 0, pops: number[] = []): Sim {
  const seen = new Map([[key(grid), gen]]);
  return { grid, gen, pops: [...pops.slice(0, gen), population(grid)], seen, settled: population(grid) ? null : { period: 1, since: gen } };
}

/** n generations on. The seen map is shared with the run and only grows. */
function advance(s: Sim, n: number, wrap: boolean): Sim {
  let { grid, gen, settled } = s;
  const pops = s.pops.slice();
  for (let i = 0; i < n; i++) {
    grid = step(grid, wrap);
    gen++;
    pops.push(population(grid));
    if (settled) continue;
    const k = key(grid);
    const before = s.seen.get(k);
    if (before !== undefined) settled = { period: gen - before, since: before };
    else if (s.seen.size < MAX_SEEN) s.seen.set(k, gen);
  }
  return { grid, gen, pops, seen: s.seen, settled };
}

const fmt = (n: number) => n.toLocaleString("en-US");
const where = (c: number) => `column ${(c % COLS) + 1}, row ${Math.floor(c / COLS) + 1}`;

const patternOptions = (Object.keys(patterns) as PatternKey[]).map((k) => ({ value: k, label: patterns[k].name }));
const speeds = [
  { value: "5", label: "5 generations a second" },
  { value: "15", label: "15 generations a second" },
  { value: "60", label: "60 generations a second" },
] as const;
type Speed = (typeof speeds)[number]["value"];

/** The first visit opens on the gun a few volleys in, so gliders are already on their way. */
const OPENING = 90;

function status(s: Sim) {
  if (!s.settled) return `Changing: no generation has repeated yet`;
  const { period, since } = s.settled;
  if (!s.pops[since]) return `Empty from generation ${fmt(since)}`;
  if (period === 1) return `Still from generation ${fmt(since)}`;
  return `Repeats every ${fmt(period)} generations from generation ${fmt(since)}`;
}

function line(a: number, b: number) {
  let x0 = a % COLS;
  let y0 = Math.floor(a / COLS);
  const x1 = b % COLS;
  const y1 = Math.floor(b / COLS);
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  const out: number[] = [];
  for (;;) {
    out.push(y0 * COLS + x0);
    if (x0 === x1 && y0 === y1) return out;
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
}

function drawGrid(ctx: CanvasRenderingContext2D, w: number, h: number, t: Tokens, g: Uint8Array, wrap: boolean, next: boolean, lens: number | null) {
  const cw = w / COLS;
  const ch = h / ROWS;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = t.paper;
  ctx.fillRect(0, 0, w, h);

  // on a phone the cells are about 5 px: the grid is still drawn, fainter,
  // so the stage reads as a grid to draw on, not blank paper
  if (cw >= 4) {
    ctx.strokeStyle = t.rule;
    ctx.globalAlpha = cw >= 6 ? 1 : 0.55;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 1; x < COLS; x++) {
      const px = Math.round(x * cw) + 0.5;
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
    }
    for (let y = 1; y < ROWS; y++) {
      const py = Math.round(y * ch) + 0.5;
      ctx.moveTo(0, py);
      ctx.lineTo(w, py);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  const rx = (x: number) => Math.round(x * cw);
  const ry = (y: number) => Math.round(y * ch);
  ctx.fillStyle = t.ink;
  for (let c = 0; c < g.length; c++) {
    if (!g[c]) continue;
    const x = c % COLS;
    const y = (c / COLS) | 0;
    ctx.fillRect(rx(x) + 1, ry(y) + 1, rx(x + 1) - rx(x) - 1, ry(y + 1) - ry(y) - 1);
  }

  if (next) {
    // what the rule will do: an outlined square where a cell is born, a dot where one dies
    ctx.strokeStyle = t.mark;
    ctx.fillStyle = t.mark;
    ctx.lineWidth = cw >= 8 ? 1.5 : 1;
    const r = Math.max(1, Math.min(cw, ch) * 0.2);
    for (let c = 0; c < g.length; c++) {
      const alive = !!g[c];
      const k = neighbours(g, c, wrap);
      const lives = fate(alive, k);
      if (alive === lives) continue;
      const x = c % COLS;
      const y = (c / COLS) | 0;
      const mx = (rx(x) + rx(x + 1)) / 2 + 0.5;
      const my = (ry(y) + ry(y + 1)) / 2 + 0.5;
      if (lives) {
        const s = Math.max(2, Math.min(cw, ch) * 0.62);
        ctx.strokeRect(Math.round(mx - s / 2) + 0.5, Math.round(my - s / 2) + 0.5, Math.round(s) - 1, Math.round(s) - 1);
      } else {
        ctx.beginPath();
        ctx.arc(mx, my, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  if (lens !== null) {
    // the cell and the eight neighbours the rule counts
    const x = lens % COLS;
    const y = (lens / COLS) | 0;
    ctx.strokeStyle = t.mark;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 2]);
    ctx.strokeRect(rx(x - 1) + 0.5, ry(y - 1) + 0.5, rx(x + 2) - rx(x - 1), ry(y + 2) - ry(y - 1));
    ctx.setLineDash([]);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(rx(x) + 0.75, ry(y) + 0.75, rx(x + 1) - rx(x) - 0.5, ry(y + 1) - ry(y) - 0.5);
  }

  // the edge: solid when it is a wall of dead cells, dashed when it wraps round
  ctx.strokeStyle = wrap ? t.mark : t.ruleStrong;
  ctx.lineWidth = 1;
  ctx.setLineDash(wrap ? [6, 4] : []);
  ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
  ctx.setLineDash([]);
}

function drawPops(ctx: CanvasRenderingContext2D, w: number, h: number, t: Tokens, s: Sim) {
  ctx.clearRect(0, 0, w, h);
  const pad = { l: 12, r: 12, t: 22, b: 20 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;
  const span = Math.max(100, s.gen);
  // a loop, not Math.max(...pops): a long run would overflow the argument list
  let top = 10;
  for (const p of s.pops) if (p > top) top = p;
  const X = (g: number) => pad.l + (g / span) * pw;
  const Y = (p: number) => pad.t + ph - (p / top) * ph;
  ctx.font = `10px ${t.mono}`;
  ctx.fillStyle = t.ink3;
  ctx.textAlign = "left";
  ctx.fillText(`POPULATION · PEAK ${fmt(top)}`, pad.l, 13);
  ctx.textAlign = "right";
  ctx.fillText(`NOW ${fmt(s.pops[s.gen] ?? 0)}`, w - pad.r, 13);
  ctx.strokeStyle = t.rule;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad.l, Math.round(Y(0)) + 0.5);
  ctx.lineTo(pad.l + pw, Math.round(Y(0)) + 0.5);
  ctx.stroke();
  ctx.textAlign = "left";
  ctx.fillText("GEN 0", pad.l, h - 5);
  ctx.textAlign = "right";
  ctx.fillText(`GEN ${fmt(span)}`, pad.l + pw, h - 5);

  if (s.settled && s.settled.since <= span) {
    const x = Math.round(X(s.settled.since)) + 0.5;
    ctx.strokeStyle = t.mark;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x, pad.t - 4);
    ctx.lineTo(x, pad.t + ph);
    ctx.stroke();
    ctx.setLineDash([]);
    // named in the header, after the peak, when there is room before NOW
    ctx.font = `10px ${t.mono}`;
    const head = ctx.measureText(`POPULATION · PEAK ${fmt(top)}`).width;
    const label = ` · REPEATS FROM ${fmt(s.settled.since)}`;
    const now = ctx.measureText(`NOW ${fmt(s.pops[s.gen] ?? 0)}`).width;
    if (pad.l + head + ctx.measureText(label).width + 12 < w - pad.r - now) {
      ctx.fillStyle = t.mark;
      ctx.textAlign = "left";
      ctx.fillText(label, pad.l + head, 13);
    }
  }

  ctx.strokeStyle = t.ink;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  s.pops.forEach((p, g) => (g ? ctx.lineTo(X(g), Y(p)) : ctx.moveTo(X(g), Y(p))));
  ctx.stroke();
}

export default function Build() {
  const [pattern, setPattern] = useState<PatternKey>("gun");
  const [wrap, setWrap] = useState(false);
  const [next, setNext] = useState(true);
  const [speed, setSpeed] = useState<Speed>("15");
  const [playing, setPlaying] = useState(false);
  const [sim, setSim] = useState<Sim>(() => advance(start(place("gun")), OPENING, false));
  const [cursor, setCursor] = useState(() => 20 * COLS + 32);
  const [hover, setHover] = useState<number | null>(null);
  const [focused, setFocused] = useState(false);
  const [said, setSaid] = useState("");
  const tokens = useTokens();
  const reduced = useReducedMotion();

  // the live state, for the frame loop and handlers that may run twice before a render
  const live = useRef<Sim | null>(null);
  const cur = () => live.current ?? sim;
  const commit = (s: Sim) => {
    live.current = s;
    setSim(s);
  };

  // the gun fires on arrival; with reduced motion it waits for Play
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(true);
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const stage = useRef<HTMLElement>(null);
  const acc = useRef(0);
  useFrame(
    (dt) => {
      acc.current += dt * Number(speed);
      const whole = Math.min(8, Math.floor(acc.current));
      if (!whole) return;
      acc.current -= whole;
      const s = advance(cur(), whole, wrap);
      commit(s);
      // nothing left to watch: an empty grid or a still life
      if (s.settled?.period === 1) {
        setPlaying(false);
        return false;
      }
    },
    playing,
    stage,
  );

  const load = (k: PatternKey) => {
    setPattern(k);
    commit(start(place(k)));
    acc.current = 0;
    setPlaying(!reduced);
  };
  const edit = (cells: number[], value: number) => {
    const s = cur();
    const grid = s.grid.slice();
    let changed = false;
    for (const c of cells)
      if (grid[c] !== value) {
        grid[c] = value;
        changed = true;
      }
    if (changed) commit(start(grid, s.gen, s.pops));
  };
  const toggleWrap = () => {
    const s = cur();
    setWrap((w) => !w);
    // the history no longer applies under the other rule at the edge
    commit(start(s.grid, s.gen, s.pops));
  };
  const once = () => {
    setPlaying(false);
    commit(advance(cur(), 1, wrap));
  };

  // pointer: press toggles a cell, dragging paints the same value
  const drag = useRef<{ value: number; last: number } | null>(null);
  const at = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.min(COLS - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * COLS)));
    const y = Math.min(ROWS - 1, Math.max(0, Math.floor(((e.clientY - r.top) / r.height) * ROWS)));
    return y * COLS + x;
  };
  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const c = at(e);
    const value = cur().grid[c] ? 0 : 1;
    drag.current = { value, last: c };
    setCursor(c);
    setHover(c);
    edit([c], value);
  };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const c = at(e);
    setHover(c);
    const d = drag.current;
    if (!d || c === d.last) return;
    edit(line(d.last, c), d.value);
    d.last = c;
    setCursor(c);
  };
  const onUp = () => {
    drag.current = null;
  };

  const describe = (c: number, g: Uint8Array) => {
    const alive = !!g[c];
    const k = neighbours(g, c, wrap);
    const lives = fate(alive, k);
    return {
      alive,
      k,
      lives,
      text: `${where(c)}: ${alive ? "alive" : "dead"}, ${k} live ${k === 1 ? "neighbour" : "neighbours"}, ${
        alive ? (lives ? "survives" : k < 2 ? "dies of loneliness" : "dies of crowding") : lives ? "is born" : "stays dead"
      }`,
    };
  };

  const onKey = (e: KeyboardEvent<HTMLCanvasElement>) => {
    const moves: Record<string, [number, number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };
    const mv = moves[e.key];
    const g = cur().grid;
    if (mv) {
      e.preventDefault();
      const x = Math.min(COLS - 1, Math.max(0, (cursor % COLS) + mv[0]));
      const y = Math.min(ROWS - 1, Math.max(0, Math.floor(cursor / COLS) + mv[1]));
      const c = y * COLS + x;
      setCursor(c);
      setHover(null);
      setSaid(describe(c, g).text);
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      const value = g[cursor] ? 0 : 1;
      const grid = g.slice();
      grid[cursor] = value;
      edit([cursor], value);
      setSaid(describe(cursor, grid).text);
    } else if (e.key.toLowerCase() === "n") {
      e.preventDefault();
      once();
    }
  };

  const lens = hover ?? (focused ? cursor : null);

  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !size || !tokens) return;
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    drawGrid(ctx, size.w, size.h, tokens, sim.grid, wrap, next, lens);
  }, [size, tokens, sim, wrap, next, lens]);

  const chart = useRef<HTMLCanvasElement>(null);
  const csize = useCanvasSize(chart);
  useEffect(() => {
    const ctx = chart.current?.getContext("2d");
    if (!ctx || !csize || !tokens) return;
    ctx.setTransform(csize.dpr, 0, 0, csize.dpr, 0, 0);
    drawPops(ctx, csize.w, csize.h, tokens, sim);
  }, [csize, tokens, sim]);

  const { born, dying } = useMemo(() => {
    let born = 0;
    let dying = 0;
    for (let c = 0; c < sim.grid.length; c++) {
      const alive = !!sim.grid[c];
      const lives = fate(alive, neighbours(sim.grid, c, wrap));
      if (!alive && lives) born++;
      if (alive && !lives) dying++;
    }
    return { born, dying };
  }, [sim, wrap]);

  const pop = sim.pops[sim.gen] ?? 0;
  const state = status(sim);
  const lensInfo = lens !== null ? describe(lens, sim.grid) : null;

  return (
    <div className="space-y-8">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <figure ref={stage} className="min-w-0 border border-rule bg-paper-2">
          <div className="p-3 sm:p-4">
            <canvas
              ref={canvas}
              tabIndex={0}
              role="application"
              aria-roledescription="cell grid"
              aria-label={`Game of Life, ${COLS} by ${ROWS} cells, ${wrap ? "edges wrap round" : "cells past the edge count as dead"}. Generation ${fmt(sim.gen)}, ${fmt(pop)} alive; ${born} will be born and ${dying} will die in the next generation. ${state}. Cursor at ${describe(cursor, sim.grid).text}.`}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              onPointerLeave={() => setHover(null)}
              onKeyDown={onKey}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              className="block aspect-[8/5] w-full cursor-crosshair touch-none"
            />
          </div>
          <canvas ref={chart} aria-hidden="true" className="block h-20 w-full border-t border-rule" />
          <figcaption className="t-meta flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-ink-3">
            <span className="flex items-center gap-1.5">
              <i aria-hidden="true" className="inline-block size-3 bg-ink" /> alive ({fmt(pop)})
            </span>
            {next ? (
              <>
                <span className="flex items-center gap-1.5">
                  <i aria-hidden="true" className="inline-block size-2.5 border border-mark" /> born next ({born})
                </span>
                <span className="flex items-center gap-1.5">
                  <i aria-hidden="true" className="inline-block size-1.5 rounded-full bg-mark" /> dies next ({dying})
                </span>
              </>
            ) : null}
            <span className="flex items-center gap-1.5">
              <i aria-hidden="true" className={`inline-block h-0 w-4 border-t ${wrap ? "border-dashed border-mark" : "border-(--rule-strong)"}`} />
              {wrap ? "edges wrap round" : "edge: dead cells"}
            </span>
          </figcaption>
        </figure>

        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-x-6 gap-y-5">
            <Readout label="Generation" value={fmt(sim.gen)} />
            <Readout label="Alive" value={fmt(pop)} />
            <Readout label="Born next" value={born} />
            <Readout label="Die next" value={dying} />
          </div>
          <div className="border-t border-rule pt-4">
            <p className="t-meta text-ink-3">State</p>
            <p className={`t-mono mt-1.5 ${sim.settled ? "text-mark" : "text-ink"}`} aria-live="polite">
              {state}
            </p>
          </div>
          <div className="border-t border-rule pt-4">
            <p className="t-meta text-ink-3">The rule, at the cell under the cursor</p>
            <p className="t-mono mt-1.5 text-ink">
              {lensInfo ? (
                <>
                  {lensInfo.alive ? "Alive" : "Dead"} · {lensInfo.k} live · <span className="text-mark">{lensInfo.lives ? (lensInfo.alive ? "survives" : "is born") : lensInfo.alive ? "dies" : "stays dead"}</span>
                </>
              ) : (
                <span className="text-ink-3">Point at a cell or focus the grid</span>
              )}
            </p>
            <table className="t-mono mt-3 w-full border-collapse text-left text-[0.75rem] tabular-nums">
              <thead>
                <tr className="t-meta text-ink-3">
                  <th scope="col" className="border-b border-rule py-1.5 pr-2 font-normal">
                    Live neighbours
                  </th>
                  <th scope="col" className="border-b border-rule py-1.5 pr-2 font-normal">
                    Alive cell
                  </th>
                  <th scope="col" className="border-b border-rule py-1.5 font-normal">
                    Dead cell
                  </th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["0 to 1", "dies", "stays dead", (k: number) => k <= 1],
                  ["2", "survives", "stays dead", (k: number) => k === 2],
                  ["3", "survives", "is born", (k: number) => k === 3],
                  ["4 to 8", "dies", "stays dead", (k: number) => k >= 4],
                ].map(([k, a, d, hit]) => {
                  const on = lensInfo && (hit as (k: number) => boolean)(lensInfo.k);
                  return (
                    <tr key={k as string} className="text-ink">
                      <th scope="row" className="border-b border-rule py-1.5 pr-2 font-normal text-ink-2">
                        {k as string}
                      </th>
                      <td className={`border-b border-rule py-1.5 pr-2 ${on && lensInfo.alive ? "text-mark" : ""}`}>{a as string}</td>
                      <td className={`border-b border-rule py-1.5 ${on && !lensInfo.alive ? "text-mark" : ""}`}>{d as string}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {said}
      </p>

      <Controls label="Pattern">
        <Select label="Pattern" value={pattern} options={patternOptions} onChange={load} />
        <Button onClick={() => load(pattern)}>Reset</Button>
        <Button onClick={() => edit(Array.from({ length: COLS * ROWS }, (_, i) => i), 0)}>Clear</Button>
        <Button pressed={wrap} onClick={toggleWrap}>
          Wraparound
        </Button>
        <Button pressed={next} onClick={() => setNext((v) => !v)}>
          Show next
        </Button>
      </Controls>

      <Controls label="Playback">
        <Button
          pressed={playing}
          onClick={() => {
            acc.current = 0;
            setPlaying((p) => !p);
          }}
        >
          {playing ? "Pause" : "Play"}
        </Button>
        <Button onClick={once}>Step</Button>
        <Select label="Speed" value={speed} options={speeds} onChange={setSpeed} />
      </Controls>

      <Hint>
        {patterns[pattern].name}: {patterns[pattern].note} · Click or drag on the grid to draw · on a focused grid: arrows move, Space toggles a cell, N steps one generation
      </Hint>
    </div>
  );
}
