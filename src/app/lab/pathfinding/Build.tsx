"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useCanvasSize, useFrame, useReducedMotion, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Select, Slider } from "@/lab/ui";
import { COLS, EMPTY, MUD, MUDDY, ROWS, WALL, algos, sampleMap, search, type Result } from "./search";

type Tool = "wall" | "mud" | "erase";
type Plan = { grid: Uint8Array; start: number; goal: number };
type Drag = { mode: "paint"; value: number; last: number } | { mode: "start" | "goal" };

const speeds = [
  { value: "10", label: "10 cells a second" },
  { value: "30", label: "30 cells a second" },
  { value: "90", label: "90 cells a second" },
] as const;
type Speed = (typeof speeds)[number]["value"];

const fmt = (n: number) => n.toLocaleString("en-US");
const where = (c: number) => `column ${(c % COLS) + 1}, row ${Math.floor(c / COLS) + 1}`;

/** The cells on a straight line between two cells, so a fast drag leaves no gaps. */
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

function draw(ctx: CanvasRenderingContext2D, w: number, h: number, t: Tokens, map: Plan, res: Result, step: number, cursor: number | null) {
  const cw = w / COLS;
  const ch = h / ROWS;
  const X = (x: number) => x * cw;
  const Y = (y: number) => y * ch;
  const cell = (c: number) => [X(c % COLS), Y(Math.floor(c / COLS))] as const;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = t.paper;
  ctx.fillRect(0, 0, w, h);

  // expanded and frontier
  const done = step >= res.order.length;
  for (let c = 0; c < COLS * ROWS; c++) {
    const [x, y] = cell(c);
    const shut = res.closed[c]! >= 0 && res.closed[c]! < step;
    const open = !shut && res.opened[c]! >= 0 && res.opened[c]! <= step;
    if (shut) {
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = t.mark;
      ctx.fillRect(x, y, cw, ch);
      ctx.globalAlpha = 1;
    } else if (open) {
      ctx.strokeStyle = t.mark;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 2.5, y + 2.5, cw - 5, ch - 5);
    }
  }

  // mud, hatched
  ctx.save();
  ctx.beginPath();
  for (let c = 0; c < COLS * ROWS; c++) if (map.grid[c] === MUDDY) ctx.rect(...cell(c), cw, ch);
  ctx.clip();
  ctx.strokeStyle = t.ink3;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let k = -h; k < w; k += 4) {
    ctx.moveTo(k, h);
    ctx.lineTo(k + h, 0);
  }
  ctx.stroke();
  ctx.restore();

  // the grid
  ctx.strokeStyle = t.rule;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 1; x < COLS; x++) {
    const px = Math.round(X(x)) + 0.5;
    ctx.moveTo(px, 0);
    ctx.lineTo(px, h);
  }
  for (let y = 1; y < ROWS; y++) {
    const py = Math.round(Y(y)) + 0.5;
    ctx.moveTo(0, py);
    ctx.lineTo(w, py);
  }
  ctx.stroke();

  // walls
  ctx.fillStyle = t.ink;
  for (let c = 0; c < COLS * ROWS; c++) if (map.grid[c] === WALL) ctx.fillRect(...cell(c), Math.ceil(cw), Math.ceil(ch));

  // the path, once found
  if (done && res.path.length) {
    ctx.strokeStyle = t.mark;
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.beginPath();
    res.path.forEach((c, i) => {
      const [x, y] = cell(c);
      if (i) ctx.lineTo(x + cw / 2, y + ch / 2);
      else ctx.moveTo(x + cw / 2, y + ch / 2);
    });
    ctx.stroke();
  }

  // start: a filled disc; goal: a ring with a dot
  const r = Math.min(cw, ch) * 0.36;
  const [sx, sy] = cell(map.start);
  ctx.fillStyle = t.ink;
  ctx.beginPath();
  ctx.arc(sx + cw / 2, sy + ch / 2, r, 0, Math.PI * 2);
  ctx.fill();
  const [gx, gy] = cell(map.goal);
  ctx.strokeStyle = t.ink;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(gx + cw / 2, gy + ch / 2, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = t.ink;
  ctx.beginPath();
  ctx.arc(gx + cw / 2, gy + ch / 2, r * 0.35, 0, Math.PI * 2);
  ctx.fill();

  if (cursor !== null) {
    const [x, y] = cell(cursor);
    ctx.strokeStyle = t.mark;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 2]);
    ctx.strokeRect(x + 0.75, y + 0.75, cw - 1.5, ch - 1.5);
    ctx.setLineDash([]);
  }

  // outer frame
  ctx.strokeStyle = t.ruleStrong;
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
}

function Panel({
  index,
  map,
  res,
  step,
  tokens,
  cursor,
  onDown,
  onMove,
  onUp,
  onKey,
  label,
}: {
  index: number;
  map: Plan;
  res: Result;
  step: number;
  tokens: Tokens | null;
  cursor: number | null;
  onDown: (c: number, e: PointerEvent<HTMLCanvasElement>) => void;
  onMove: (c: number) => void;
  onUp: () => void;
  onKey: (e: KeyboardEvent<HTMLCanvasElement>) => void;
  label: string;
}) {
  const info = algos[index]!;
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens) return;
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    draw(ctx, size.w, size.h, tokens, map, res, step, focused ? cursor : null);
  }, [size, tokens, map, res, step, cursor, focused]);

  const at = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.min(COLS - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * COLS)));
    const y = Math.min(ROWS - 1, Math.max(0, Math.floor(((e.clientY - r.top) / r.height) * ROWS)));
    return y * COLS + x;
  };

  const done = step >= res.order.length;
  const expanded = Math.min(step, res.order.length);
  let frontier = 0;
  for (let c = 0; c < COLS * ROWS; c++) {
    const shut = res.closed[c]! >= 0 && res.closed[c]! < step;
    if (!shut && res.opened[c]! >= 0 && res.opened[c]! <= step) frontier++;
  }
  const found = res.path.length > 0;

  return (
    <div className="min-w-0 bg-paper-2 p-4">
      <p className="t-meta text-ink">{info.name}</p>
      <p className="t-meta mt-1 text-ink-3">{info.how}</p>
      <canvas
        ref={canvas}
        tabIndex={0}
        role="application"
        aria-roledescription="grid editor"
        aria-label={`${info.name} on a ${COLS} by ${ROWS} grid. ${label} ${fmt(expanded)} cells expanded, ${frontier} on the frontier. ${
          done ? (found ? `Path of ${res.path.length - 1} steps, cost ${res.cost}.` : "No path to the goal.") : "Still searching."
        }`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          onDown(at(e), e);
        }}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && onMove(at(e))}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={onKey}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        className="mt-3 block aspect-[24/15] w-full cursor-crosshair touch-none"
      />
      <dl className="t-mono mt-3 grid grid-cols-3 gap-x-3 text-[0.75rem]">
        <div>
          <dt className="t-meta text-ink-3">Expanded</dt>
          <dd className="tabular-nums text-ink">{fmt(expanded)}</dd>
        </div>
        <div>
          <dt className="t-meta text-ink-3">Path steps</dt>
          <dd className="tabular-nums text-ink">{done ? (found ? res.path.length - 1 : "none") : "..."}</dd>
        </div>
        <div>
          <dt className="t-meta text-ink-3">Path cost</dt>
          <dd className={`tabular-nums ${done && found ? "text-mark" : "text-ink-3"}`}>{done ? (found ? res.cost : "none") : "..."}</dd>
        </div>
      </dl>
    </div>
  );
}

export default function Build() {
  const [map, setMap] = useState<Plan>(sampleMap);
  const [tool, setTool] = useState<Tool>("wall");
  const [step, setStep] = useState(Infinity);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>("30");
  const [cursor, setCursor] = useState(() => 7 * COLS + 8);
  const [said, setSaid] = useState("");
  const tokens = useTokens();
  const reduced = useReducedMotion();

  const results = useMemo(() => algos.map((a) => search(a.key, map.grid, map.start, map.goal)), [map]);
  const total = Math.max(...results.map((r) => r.order.length));
  const shown = Math.min(step, total);

  // run the search once on arrival; with reduced motion it opens on the finished state
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      setStep(0);
      setPlaying(true);
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const stage = useRef<HTMLDivElement>(null);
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

  // editing shows the finished searches at once, so paths re-route as you draw
  const edit = (fn: (m: Plan) => Plan | null) => {
    setPlaying(false);
    setStep(Infinity);
    setMap((m) => fn(m) ?? m);
  };
  const paint = (cells: number[], value: number) =>
    edit((m) => {
      const grid = m.grid.slice();
      let changed = false;
      for (const c of cells) {
        if (c === m.start || c === m.goal || grid[c] === value) continue;
        grid[c] = value;
        changed = true;
      }
      return changed ? { ...m, grid } : null;
    });
  const place = (which: "start" | "goal", c: number) =>
    edit((m) => {
      if (m.grid[c] === WALL || c === m.start || c === m.goal) return null;
      return { ...m, [which]: c };
    });
  const toolValue = tool === "wall" ? WALL : tool === "mud" ? MUDDY : EMPTY;

  const drag = useRef<Drag | null>(null);
  const onDown = (c: number) => {
    setCursor(c);
    if (c === map.start || c === map.goal) {
      drag.current = { mode: c === map.start ? "start" : "goal" };
      return;
    }
    // pressing on a cell that already has the tool's value rubs it out for this stroke
    const value = map.grid[c] === toolValue && tool !== "erase" ? EMPTY : toolValue;
    drag.current = { mode: "paint", value, last: c };
    paint([c], value);
  };
  const onMove = (c: number) => {
    const d = drag.current;
    if (!d) return;
    if (d.mode === "paint") {
      if (c === d.last) return;
      paint(line(d.last, c), d.value);
      d.last = c;
    } else place(d.mode, c);
    setCursor(c);
  };
  const onUp = () => {
    drag.current = null;
  };

  const describe = (c: number, m: Plan) =>
    `${where(c)}: ${c === m.start ? "start" : c === m.goal ? "goal" : m.grid[c] === WALL ? "wall" : m.grid[c] === MUDDY ? `mud, cost ${MUD}` : "open"}`;

  const onKey = (e: KeyboardEvent<HTMLCanvasElement>) => {
    const x = cursor % COLS;
    const y = Math.floor(cursor / COLS);
    const moves: Record<string, [number, number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };
    const mv = moves[e.key];
    if (mv) {
      e.preventDefault();
      const nx = Math.min(COLS - 1, Math.max(0, x + mv[0]));
      const ny = Math.min(ROWS - 1, Math.max(0, y + mv[1]));
      const c = ny * COLS + nx;
      setCursor(c);
      // Shift paints as the cursor moves
      if (e.shiftKey && c !== map.start && c !== map.goal) paint([c], toolValue);
      setSaid(describe(c, map));
      return;
    }
    const k = e.key.toLowerCase();
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (cursor === map.start || cursor === map.goal)
        return setSaid(`${where(cursor)} holds the ${cursor === map.start ? "start" : "goal"}; move the cursor off it to draw.`);
      const value = map.grid[cursor] === toolValue && tool !== "erase" ? EMPTY : toolValue;
      paint([cursor], value);
      setSaid(`${where(cursor)}: ${value === WALL ? "wall" : value === MUDDY ? "mud" : "open"}`);
    } else if (k === "s" || k === "g") {
      e.preventDefault();
      const which = k === "s" ? "start" : "goal";
      const other = k === "s" ? map.goal : map.start;
      if (map.grid[cursor] === WALL) return setSaid("A wall cell cannot hold the start or the goal.");
      if (cursor === other) return setSaid(`The start and the goal cannot share a cell.`);
      if (cursor === map[which]) return setSaid(`The ${which} is already at ${where(cursor)}.`);
      place(which, cursor);
      setSaid(`${k === "s" ? "Start" : "Goal"} moved to ${where(cursor)}.`);
    }
  };

  const replay = () => {
    if (playing) return setPlaying(false);
    if (reduced) return setStep(Infinity);
    setStep(shown >= total ? 0 : shown);
    acc.current = 0;
    setPlaying(true);
  };

  const label = `Cursor at ${describe(cursor, map)}.`;
  const walls = map.grid.reduce((s, v) => s + (v === WALL ? 1 : 0), 0);
  const mud = map.grid.reduce((s, v) => s + (v === MUDDY ? 1 : 0), 0);

  return (
    <div className="space-y-8">
      <figure ref={stage} className="border border-rule bg-paper-2">
        <div className="grid gap-px bg-rule lg:grid-cols-3">
          {results.map((res, k) => (
            <Panel
              key={res.algo}
              index={k}
              map={map}
              res={res}
              step={shown}
              tokens={tokens}
              cursor={cursor}
              onDown={onDown}
              onMove={onMove}
              onUp={onUp}
              onKey={onKey}
              label={label}
            />
          ))}
        </div>
        <figcaption className="t-meta flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-ink-3">
          <span>
            Step {fmt(shown)} of {fmt(total)} · one cell expanded per search per step
          </span>
          <span className="flex items-center gap-1.5">
            <i aria-hidden="true" className="inline-block size-3 bg-ink" /> wall ({walls})
          </span>
          <span className="flex items-center gap-1.5">
            <svg aria-hidden="true" viewBox="0 0 12 12" className="size-3 text-ink-3"><path d="M0 4L4 0M0 8L8 0M0 12L12 0M4 12L12 4M8 12L12 8" stroke="currentColor" strokeWidth="1" /></svg> mud, costs {MUD} ({mud})
          </span>
          <span className="flex items-center gap-1.5">
            <i aria-hidden="true" className="inline-block size-3 bg-mark/25" /> expanded
          </span>
          <span className="flex items-center gap-1.5">
            <i aria-hidden="true" className="inline-block size-3 border border-mark" /> frontier
          </span>
          <span className="flex items-center gap-1.5">
            <i aria-hidden="true" className="inline-block h-0.5 w-4 bg-mark" /> path
          </span>
        </figcaption>
      </figure>
      <p className="sr-only" aria-live="polite">
        {said}
      </p>

      <Controls label="Drawing">
        <div role="group" aria-label="Tool" className="flex flex-col gap-1.5">
          <span className="t-meta text-ink-3">Tool</span>
          <div className="flex flex-wrap gap-2">
            <Button pressed={tool === "wall"} onClick={() => setTool("wall")}>
              Wall
            </Button>
            <Button pressed={tool === "mud"} onClick={() => setTool("mud")}>
              Mud
            </Button>
            <Button pressed={tool === "erase"} onClick={() => setTool("erase")}>
              Erase
            </Button>
          </div>
        </div>
        <Button onClick={() => edit((m) => ({ ...m, grid: new Uint8Array(COLS * ROWS) }))}>Clear grid</Button>
        <Button onClick={() => edit(() => sampleMap())}>Sample map</Button>
      </Controls>

      <Controls label="Playback">
        <Button onClick={replay} pressed={playing}>
          {playing ? "Pause" : shown >= total ? "Replay" : "Play"}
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
        <Select label="Speed" value={speed} options={speeds} onChange={setSpeed} />
      </Controls>

      <Hint>
        Drag on any grid to draw · drag the disc (start) or the ring (goal) to move them · on a focused grid: arrows move the cursor, Space toggles the tool, Shift and arrows paint, S and G place start and goal
      </Hint>
    </div>
  );
}
