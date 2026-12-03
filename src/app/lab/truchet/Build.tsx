"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { clamp, useCanvasSize, useFrame, useReducedMotion, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import { analyse, edgeLength, rowsFor, seeded, showcase, type Analysis, type Curve, type Grid, type TileSet } from "./engine";

const sets = [
  { value: "arcs", label: "Arcs, after Smith" },
  { value: "diagonals", label: "Diagonals" },
] as const satisfies readonly { value: TileSet; label: string }[];

const START = { seed: 11, bias: 0.5, cols: 16 };
const TURN = 0.16; // seconds for a quarter turn

const ease = (p: number) => 1 - (1 - p) ** 3;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The one or two edges of tile k in the analysis' edge numbering. */
const edgesOf = (set: TileSet, k: number) => (set === "arcs" ? [2 * k, 2 * k + 1] : [k]);

function curvesAt(set: TileSet, a: Analysis, k: number): Curve[] {
  const ids = [...new Set(edgesOf(set, k).map((e) => a.comp[e]!))];
  return ids.map((id) => a.curves[id]!);
}

function describe(set: TileSet, c: Curve) {
  const len = (c.edges * edgeLength(set)).toFixed(2);
  if (set === "arcs") return `${c.closed ? "loop" : "path"} of ${plural(c.edges, "arc")}, ${len} tile widths`;
  return `wall of ${plural(c.edges, "diagonal")}, ${len} tile widths`;
}

/** Trace tile (i, j)'s edges as a path, in a box of side s at (x, y). */
function tilePath(ctx: CanvasRenderingContext2D, set: TileSet, state: number, x: number, y: number, s: number, only?: number) {
  const r = s / 2;
  if (set === "diagonals") {
    if (state) {
      ctx.moveTo(x, y + s);
      ctx.lineTo(x + s, y);
    } else {
      ctx.moveTo(x, y);
      ctx.lineTo(x + s, y + s);
    }
    return;
  }
  const arcs: [number, number, number, number][] = state
    ? [
        [x + s, y, Math.PI / 2, Math.PI],
        [x, y + s, 1.5 * Math.PI, 2 * Math.PI],
      ]
    : [
        [x, y, 0, Math.PI / 2],
        [x + s, y + s, Math.PI, 1.5 * Math.PI],
      ];
  arcs.forEach(([cx, cy, a0, a1], a) => {
    if (only !== undefined && only !== a) return;
    ctx.moveTo(cx + r * Math.cos(a0), cy + r * Math.sin(a0));
    ctx.arc(cx, cy, r, a0, a1);
  });
}

/** The shaded part of a tile: the two corner discs, or the band between them, so neighbours always alternate. */
function fillTile(ctx: CanvasRenderingContext2D, state: number, discs: boolean, x: number, y: number, s: number) {
  const r = s / 2;
  const corners = state
    ? [
        [x + s, y, Math.PI / 2, Math.PI],
        [x, y + s, 1.5 * Math.PI, 2 * Math.PI],
      ]
    : [
        [x, y, 0, Math.PI / 2],
        [x + s, y + s, Math.PI, 1.5 * Math.PI],
      ];
  ctx.beginPath();
  if (!discs) ctx.rect(x, y, s, s);
  for (const [cx, cy, a0, a1] of corners) {
    ctx.moveTo(cx!, cy!);
    ctx.arc(cx!, cy!, r, a0!, a1!);
    ctx.closePath();
  }
  ctx.fill("evenodd");
}

type Spin = { k: number; p: number };

function draw(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: Tokens,
  set: TileSet,
  g: Grid,
  a: Analysis,
  fill: boolean,
  focus: number,
  cursor: number | null,
  spin: Spin | null,
) {
  const s = w / g.cols;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = t.paper;
  ctx.fillRect(0, 0, w, h);

  // rotate the turning tile about its centre, from its old state to its new one
  const withTile = (k: number, fn: (x: number, y: number) => void) => {
    const x = (k % g.cols) * s;
    const y = Math.floor(k / g.cols) * s;
    if (spin && spin.k === k && spin.p < 1) {
      ctx.save();
      ctx.translate(x + s / 2, y + s / 2);
      ctx.rotate((-Math.PI / 2) * (1 - ease(spin.p)));
      ctx.translate(-(x + s / 2), -(y + s / 2));
      fn(x, y);
      ctx.restore();
    } else fn(x, y);
  };

  // fill: arcs in two colours by parity, diagonals by closed room
  if (fill) {
    ctx.fillStyle = t.ink;
    ctx.globalAlpha = t.night ? 0.2 : 0.16;
    for (let k = 0; k < g.tiles.length; k++) {
      const i = Math.floor(k / g.cols);
      const j = k % g.cols;
      const state = g.tiles[k]!;
      if (set === "arcs") withTile(k, (x, y) => fillTile(ctx, state, (i + j + state) % 2 === 0, x, y, s));
      else
        withTile(k, (x, y) => {
          for (const half of [0, 1]) {
            if (a.roomOf[2 * k + half]! < 0) continue;
            // the top half touches the top edge; its third corner is top right for "\" and top left for "/"
            ctx.beginPath();
            if (half === 0) {
              ctx.moveTo(x, y);
              ctx.lineTo(x + s, y);
              ctx.lineTo(state ? x : x + s, y + s);
            } else {
              ctx.moveTo(x, y + s);
              ctx.lineTo(x + s, y + s);
              ctx.lineTo(state ? x + s : x, y);
            }
            ctx.closePath();
            ctx.fill();
          }
        });
    }
    ctx.globalAlpha = 1;
  }

  // the tile grid, faint
  ctx.strokeStyle = t.rule;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let j = 1; j < g.cols; j++) {
    const x = Math.round(j * s) + 0.5;
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let i = 1; i < g.rows; i++) {
    const y = Math.round(i * s) + 0.5;
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();

  // every edge in ink, then the curves through the focused tile in the pencil
  const lw = clamp(s * 0.07, 1.25, 2.5);
  ctx.lineCap = "round";
  ctx.strokeStyle = t.ink;
  ctx.lineWidth = lw;
  for (let k = 0; k < g.tiles.length; k++) {
    withTile(k, (x, y) => {
      ctx.beginPath();
      tilePath(ctx, set, g.tiles[k]!, x, y, s);
      ctx.stroke();
    });
  }
  const lit = new Set(edgesOf(set, focus).map((e) => a.comp[e]!));
  ctx.strokeStyle = t.mark;
  ctx.lineWidth = lw + 1.5;
  for (let k = 0; k < g.tiles.length; k++) {
    edgesOf(set, k).forEach((e, n) => {
      if (!lit.has(a.comp[e]!)) return;
      withTile(k, (x, y) => {
        ctx.beginPath();
        tilePath(ctx, set, g.tiles[k]!, x, y, s, set === "arcs" ? n : undefined);
        ctx.stroke();
      });
    });
  }

  // the keyboard cursor
  if (cursor !== null) {
    const x = (cursor % g.cols) * s;
    const y = Math.floor(cursor / g.cols) * s;
    ctx.strokeStyle = t.mark;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 3]);
    ctx.strokeRect(x + 1.5, y + 1.5, s - 3, s - 3);
    ctx.setLineDash([]);
  }

  // a label on the focused tile's curves
  const curves = curvesAt(set, a, focus);
  const text = curves
    .map((c) => (set === "arcs" ? `${c.closed ? "LOOP" : "PATH"} ${c.edges} ARCS` : `WALL ${c.edges} DIAGONALS`))
    .join(" · ");
  ctx.font = `10px ${t.mono}`;
  const tw = ctx.measureText(text).width + 10;
  const fx = (focus % g.cols) * s + s / 2;
  const fy = Math.floor(focus / g.cols) * s;
  const above = fy - 6 >= 17;
  const X = clamp(fx - tw / 2, 2, w - tw - 2);
  const Y = above ? fy - 6 : fy + s + 21;
  ctx.fillStyle = t.mark;
  ctx.fillRect(X, Y - 15, tw, 15);
  ctx.fillStyle = t.paper;
  ctx.fillText(text, X + 5, Y - 4);
}

export default function Build() {
  const [set, setSet] = useState<TileSet>("arcs");
  const [seed, setSeed] = useState(START.seed);
  const [bias, setBias] = useState(START.bias);
  const [grid, setGrid] = useState<Grid>(() => seeded(START.seed, START.bias, START.cols));
  const [fill, setFill] = useState(false);
  const [cursor, setCursor] = useState(() => {
    const g = seeded(START.seed, START.bias, START.cols);
    return showcase("arcs", g, analyse("arcs", g));
  });
  const [hover, setHover] = useState<number | null>(null);
  const [focused, setFocused] = useState(false);
  const [spin, setSpin] = useState<Spin | null>(null);
  const [said, setSaid] = useState("");
  const tokens = useTokens();
  const reduced = useReducedMotion();

  const a = useMemo(() => analyse(set, grid), [set, grid]);
  const base = useMemo(() => seeded(seed, bias, grid.cols), [seed, bias, grid.cols]);
  const turned = grid.tiles.reduce((n, v, k) => n + (v !== base.tiles[k] ? 1 : 0), 0);
  const focus = hover ?? cursor;

  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens) return;
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    draw(ctx, size.w, size.h, tokens, set, grid, a, fill, focus, focused ? cursor : null, spin);
  }, [size, tokens, set, grid, a, fill, focus, focused, cursor, spin]);

  useFrame(
    (dt) => {
      const p = (spin?.p ?? 1) + dt / TURN;
      if (!spin || p >= 1) {
        setSpin(null);
        return false;
      }
      setSpin({ k: spin.k, p });
    },
    spin !== null,
    canvas,
  );

  const where = (k: number) => `row ${Math.floor(k / grid.cols) + 1}, column ${(k % grid.cols) + 1}`;
  const turn = (k: number) => {
    const tiles = grid.tiles.slice();
    tiles[k] = tiles[k] ? 0 : 1;
    const next = { ...grid, tiles };
    setGrid(next);
    setCursor(k);
    if (!reduced) setSpin({ k, p: 0 });
    const after = analyse(set, next);
    setSaid(`Turned the tile at ${where(k)}. It is now on ${curvesAt(set, after, k).map((c) => describe(set, c)).join(" and ")}.`);
  };
  const regenerate = (s: number, b: number, cols: number) => {
    const g = seeded(s, b, cols);
    setGrid(g);
    setSpin(null);
    setCursor((c) => (cols === grid.cols ? c : showcase(set, g, analyse(set, g))));
  };

  const tileAt = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const j = Math.floor(((e.clientX - r.left) / r.width) * grid.cols);
    const i = Math.floor(((e.clientY - r.top) / r.height) * grid.rows);
    return i >= 0 && i < grid.rows && j >= 0 && j < grid.cols ? i * grid.cols + j : null;
  };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType !== "touch") setHover(tileAt(e));
  };
  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const k = tileAt(e);
    if (k !== null) turn(k);
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = Math.floor(cursor / grid.cols);
    const j = cursor % grid.cols;
    const go = (ni: number, nj: number) => {
      const k = clamp(ni, 0, grid.rows - 1) * grid.cols + clamp(nj, 0, grid.cols - 1);
      setCursor(k);
      setHover(null);
      setSaid(`${where(k)}: ${curvesAt(set, a, k).map((c) => describe(set, c)).join(" and ")}.`);
    };
    if (e.key === "ArrowLeft") go(i, j - 1);
    else if (e.key === "ArrowRight") go(i, j + 1);
    else if (e.key === "ArrowUp") go(i - 1, j);
    else if (e.key === "ArrowDown") go(i + 1, j);
    else if (e.key === "Home") go(i, 0);
    else if (e.key === "End") go(i, grid.cols - 1);
    else if (e.key === "Enter" || e.key === " ") turn(cursor);
    else return;
    e.preventDefault();
  };

  const longest = a.curves.reduce<Curve | null>((m, c) => ((set === "diagonals" || c.closed) && (!m || c.edges > m.edges) ? c : m), null);
  const here = curvesAt(set, a, focus);
  const len = (c: Curve | null) => (c ? `${plural(c.edges, set === "arcs" ? "arc" : "diagonal")} · ${(c.edges * edgeLength(set)).toFixed(2)} w` : "none");
  const label =
    set === "arcs"
      ? `${grid.cols} by ${grid.rows} Truchet tiles of quarter circle arcs, seed ${seed}. The arcs join into ${plural(a.closed, "closed loop")} and ${plural(a.open, "open path")} that run to the border. Highlighted: the ${here.map((c) => describe(set, c)).join(" and the ")} through ${where(focus)}.`
      : `${grid.cols} by ${grid.rows} Truchet tiles of diagonal lines, seed ${seed}. The diagonals join into ${plural(a.curves.length, "wall")} enclosing ${plural(a.rooms, "closed room")}. Highlighted: the ${here.map((c) => describe(set, c)).join(" and the ")} through ${where(focus)}.`;

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="p-3 sm:p-5">
          <div
            tabIndex={0}
            role="group"
            aria-roledescription="tile grid"
            aria-label="Truchet tiles. Arrow keys move the cursor; Enter or Space turns the tile."
            onKeyDown={onKey}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            className="mx-auto w-full"
            style={{ maxWidth: `${(34 * grid.cols) / grid.rows}rem` }}
          >
            <canvas
              ref={canvas}
              className="block w-full cursor-pointer touch-manipulation select-none border border-(--rule-strong)"
              style={{ aspectRatio: `${grid.cols} / ${grid.rows}` }}
              role="img"
              aria-label={label}
              onPointerMove={onMove}
              onPointerLeave={() => setHover(null)}
              onPointerDown={onDown}
            />
          </div>
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          {set === "arcs"
            ? `Each tile: two quarter circles round opposite corners · in the pencil, the curves through the ${hover !== null ? "tile under the pointer" : "cursor"}${fill ? " · shaded by tile parity" : ""}`
            : `Each tile: one corner to corner diagonal · in the pencil, the wall through the ${hover !== null ? "tile under the pointer" : "cursor"}${fill ? " · shaded: rooms closed off from the border" : ""}`}
        </figcaption>
        <p className="sr-only" aria-live="polite">
          {said}
        </p>
      </figure>

      <Controls label="Tiles">
        <Select
          label="Tile set"
          value={set}
          options={sets}
          onChange={(v) => {
            setSet(v);
            setSpin(null);
            // start the new set on its showcase: the longest loop, or the longest wall
            setCursor(showcase(v, grid, analyse(v, grid)));
            setHover(null);
          }}
        />
        <Button pressed={fill} onClick={() => setFill((f) => !f)}>
          Fill
        </Button>
        <Slider
          label="Columns"
          value={grid.cols}
          min={6}
          max={24}
          step={2}
          onChange={(v) => regenerate(seed, bias, v)}
          format={(v) => `${v} × ${rowsFor(v)}`}
        />
        <Slider
          label="Bias"
          value={bias}
          min={0}
          max={1}
          step={0.05}
          onChange={(v) => {
            setBias(v);
            regenerate(seed, v, grid.cols);
          }}
          format={(v) => `${Math.round(v * 100)} : ${100 - Math.round(v * 100)}`}
          width="w-44"
        />
        <div className="flex gap-2">
          <Button
            onClick={() => {
              const s = (seed % 999) + 1;
              setSeed(s);
              regenerate(s, bias, grid.cols);
            }}
          >
            Reseed
          </Button>
          <Button onClick={() => regenerate(seed, bias, grid.cols)} disabled={!turned}>
            Undo turns
          </Button>
        </div>
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6">
        <Readout label="Seed" value={seed} />
        {set === "arcs" ? (
          <>
            <Readout label="Closed loops" value={a.closed} />
            <Readout label="Open paths" value={a.open} />
            <Readout label="Longest loop" value={len(longest)} />
          </>
        ) : (
          <>
            <Readout label="Walls" value={a.curves.length} />
            <Readout label="Closed rooms" value={a.rooms} />
            <Readout label="Longest wall" value={len(longest)} />
          </>
        )}
        <Readout label="Here" value={here.map((c) => `${set === "arcs" ? (c.closed ? "loop " : "path ") : "wall "}${c.edges}`).join(" · ")} />
        <Readout label="Turned by hand" value={`${turned} of ${grid.tiles.length}`} />
      </div>

      <Hint>Click a tile to turn it a quarter. Focus the grid for a cursor: arrow keys move it, Enter or Space turns. Tile widths are written w.</Hint>
    </div>
  );
}
