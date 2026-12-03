"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { clamp, useCanvasSize, useFrame, useReducedMotion, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import {
  H,
  N,
  besides,
  faces,
  filled,
  fit,
  hitTest,
  inBounds,
  index,
  paintOrder,
  palette,
  projection,
  sample,
  toScreen,
  toSvg,
  type Cell,
  type Face,
  type Layout,
  type Projection,
  type ProjectionId,
} from "./engine";

const projections = [
  { value: "iso", label: "Isometric, 30°" },
  { value: "dimetric", label: "Dimetric 2:1, 26.57°" },
] as const satisfies readonly { value: ProjectionId; label: string }[];

type Tool = "add" | "remove";
type Target = { cell: Cell; remove: boolean };

const PAD = { l: 34, r: 26, t: 12, b: 34 };
const at = (c: Cell) => `x ${c.x}, y ${c.y}, z ${c.z}`;
const deg = (r: number) => `${((r * 180) / Math.PI).toFixed(2)}°`;

/** A filled label kept inside the stage. */
function tag(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, h: number, fill: string, ink: string) {
  const tw = ctx.measureText(text).width + 10;
  const X = clamp(x - tw / 2, 2, w - tw - 2);
  const Y = clamp(y, 17, h - 2);
  ctx.fillStyle = fill;
  ctx.fillRect(X, Y - 15, tw, 15);
  ctx.fillStyle = ink;
  ctx.fillText(text, X + 5, Y - 4);
}

function quad(ctx: CanvasRenderingContext2D, p: Projection, L: Layout, pts: [number, number, number][]) {
  ctx.beginPath();
  pts.forEach(([x, y, z], i) => {
    const [sx, sy] = toScreen(p, L, x, y, z);
    if (i) ctx.lineTo(sx, sy);
    else ctx.moveTo(sx, sy);
  });
  ctx.closePath();
}

/** A cube's silhouette, the hexagon around its three visible faces (path only). */
function outline(ctx: CanvasRenderingContext2D, P: (x: number, y: number, z: number) => [number, number], { x, y, z }: Cell) {
  const ring: [number, number, number][] = [
    [x + 1, y, z],
    [x + 1, y + 1, z],
    [x, y + 1, z],
    [x, y + 1, z + 1],
    [x, y, z + 1],
    [x + 1, y, z + 1],
  ];
  ctx.beginPath();
  ring.forEach((q, i) => (i ? ctx.lineTo(...P(...q)) : ctx.moveTo(...P(...q))));
  ctx.closePath();
}

function draw(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: Tokens,
  p: Projection,
  L: Layout,
  list: Face[],
  painted: number,
  total: number,
  last: Cell | null,
  target: Target | null,
) {
  const pal = palette(t);
  const P = (x: number, y: number, z: number) => toScreen(p, L, x, y, z);
  ctx.clearRect(0, 0, w, h);
  ctx.lineWidth = 1;
  ctx.font = `10px ${t.mono}`;

  // the floor grid
  ctx.strokeStyle = t.rule;
  ctx.beginPath();
  for (let i = 0; i <= N; i++) {
    ctx.moveTo(...P(i, 0, 0));
    ctx.lineTo(...P(i, N, 0));
    ctx.moveTo(...P(0, i, 0));
    ctx.lineTo(...P(N, i, 0));
  }
  ctx.stroke();
  ctx.strokeStyle = t.ruleStrong;
  quad(ctx, p, L, [
    [0, 0, 0],
    [N, 0, 0],
    [N, N, 0],
    [0, N, 0],
  ]);
  ctx.stroke();

  // cell numbers along the two front edges, where no cube can cover them
  ctx.fillStyle = t.ink3;
  ctx.textAlign = "center";
  const out = (v: [number, number], k: number): [number, number] => {
    const n = Math.hypot(v[0], v[1]);
    return [(v[0] / n) * k, (v[1] / n) * k];
  };
  const ox = out(p.ay, 11);
  const oy = out(p.ax, 11);
  for (let i = 0; i < N; i++) {
    const [ax, ay] = P(i + 0.5, N, 0);
    ctx.fillText(String(i), ax + ox[0], ay + ox[1] + 3.5);
    const [bx, by] = P(N, i + 0.5, 0);
    ctx.fillText(String(i), bx + oy[0], by + oy[1] + 3.5);
  }
  ctx.fillStyle = t.ink2;
  const xl = P(N / 2, N, 0);
  const yl = P(N, N / 2, 0);
  const ox2 = out(p.ay, 25);
  const oy2 = out(p.ax, 25);
  ctx.fillText("X", xl[0] + ox2[0], xl[1] + ox2[1] + 3.5);
  ctx.fillText("Y", yl[0] + oy2[0], yl[1] + oy2[1] + 3.5);

  // the height scale on the left corner, which no cube can cover either
  const [zx, zy] = P(0, N, 0);
  const [, ztop] = P(0, N, H);
  ctx.strokeStyle = t.ruleStrong;
  ctx.beginPath();
  ctx.moveTo(zx + 0.5, zy);
  ctx.lineTo(zx + 0.5, ztop);
  for (let z = 0; z <= H; z++) {
    const y = Math.round(P(0, N, z)[1]) + 0.5;
    ctx.moveTo(zx - 4, y);
    ctx.lineTo(zx + 0.5, y);
  }
  ctx.stroke();
  ctx.textAlign = "right";
  ctx.fillStyle = t.ink3;
  for (let z = 0; z <= H; z++) ctx.fillText(String(z), zx - 7, P(0, N, z)[1] + 3.5);
  ctx.fillStyle = t.ink2;
  ctx.fillText("Z", zx - 7, ztop - 9);

  // the cubes, back to front
  ctx.lineJoin = "round";
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = pal.ink;
  for (const f of list) {
    ctx.fillStyle = f.kind === "top" ? pal.top : f.kind === "left" ? pal.left : pal.right;
    quad(ctx, p, L, f.pts);
    ctx.fill();
    ctx.stroke();
  }

  // while scrubbing the order: the cube painted last, outlined, and its key
  if (last) {
    const { x, y, z } = last;
    ctx.strokeStyle = t.mark;
    ctx.lineWidth = 2;
    outline(ctx, P, last);
    ctx.stroke();
    const [tx, ty] = P(x + 0.5, y + 0.5, z + 1);
    ctx.textAlign = "left";
    ctx.lineWidth = 1;
    tag(ctx, `NO. ${painted} OF ${total} · x+y+z = ${x + y + z}`, tx, ty - 12, w, h, t.mark, t.paper);
  }

  // the cursor: footprint, plumb line, the cube in wire with its hidden edges dashed
  if (target) {
    const { x, y, z } = target.cell;
    ctx.lineWidth = 1;
    ctx.strokeStyle = t.mark;
    ctx.fillStyle = t.markSoft;
    quad(ctx, p, L, [
      [x, y, 0],
      [x + 1, y, 0],
      [x + 1, y + 1, 0],
      [x, y + 1, 0],
    ]);
    ctx.fill();
    ctx.setLineDash([3, 3]);
    ctx.stroke();
    if (z > 0) {
      ctx.beginPath();
      ctx.moveTo(...P(x + 0.5, y + 0.5, 0));
      ctx.lineTo(...P(x + 0.5, y + 0.5, z));
      ctx.stroke();
    }
    // hidden: the three edges from the back bottom corner
    ctx.beginPath();
    ctx.moveTo(...P(x, y, z));
    ctx.lineTo(...P(x + 1, y, z));
    ctx.moveTo(...P(x, y, z));
    ctx.lineTo(...P(x, y + 1, z));
    ctx.moveTo(...P(x, y, z));
    ctx.lineTo(...P(x, y, z + 1));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 1.5;
    if (target.remove) {
      ctx.fillStyle = t.markSoft;
      for (const pts of [
        [
          [x, y, z + 1],
          [x + 1, y, z + 1],
          [x + 1, y + 1, z + 1],
          [x, y + 1, z + 1],
        ],
        [
          [x, y + 1, z],
          [x + 1, y + 1, z],
          [x + 1, y + 1, z + 1],
          [x, y + 1, z + 1],
        ],
        [
          [x + 1, y, z],
          [x + 1, y + 1, z],
          [x + 1, y + 1, z + 1],
          [x + 1, y, z + 1],
        ],
      ] as [number, number, number][][]) {
        quad(ctx, p, L, pts);
        ctx.fill();
      }
    }
    outline(ctx, P, target.cell);
    ctx.moveTo(...P(x + 1, y + 1, z));
    ctx.lineTo(...P(x + 1, y + 1, z + 1));
    ctx.lineTo(...P(x, y + 1, z + 1));
    ctx.moveTo(...P(x + 1, y + 1, z + 1));
    ctx.lineTo(...P(x + 1, y, z + 1));
    ctx.stroke();
    const [tx, ty] = P(x + 0.5, y + 0.5, z + 1);
    ctx.textAlign = "left";
    ctx.lineWidth = 1;
    tag(ctx, `${target.remove ? "REMOVE " : ""}${x} · ${y} · ${z}`, tx, ty - 14, w, h, t.paper, t.mark);
  }
}

export default function Build() {
  const [vox, setVox] = useState<Uint8Array>(() => sample());
  const [projId, setProjId] = useState<ProjectionId>("iso");
  const [tool, setTool] = useState<Tool>("add");
  const [cursor, setCursor] = useState<Cell>({ x: 4, y: 4, z: 0 });
  const [hover, setHover] = useState<Target | null>(null);
  // the keyboard cursor shows while the drawing has keyboard focus, not after a click
  const [focused, setFocused] = useState(false);
  const [painted, setPainted] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [said, setSaid] = useState("");
  const tokens = useTokens();
  const reduced = useReducedMotion();

  const p = useMemo(() => projection(projId), [projId]);
  const order = useMemo(() => paintOrder(vox), [vox]);
  const { faces: list, shared } = useMemo(() => faces(vox, order), [vox, order]);
  const n = order.length;
  const shown = painted ?? n;
  // part way through the order, a face is skipped only if the cube that hides it is already painted
  const partial = useMemo(() => {
    if (shown >= n) return list;
    const sub = new Uint8Array(vox.length);
    const first = order.slice(0, shown);
    for (const c of first) sub[index(c.x, c.y, c.z)] = 1;
    return faces(sub, first).faces;
  }, [shown, n, list, vox, order]);

  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const size = useCanvasSize(canvas);
  const layout = useMemo(() => (size ? fit(p, size.w, size.h, PAD) : null), [p, size]);

  const cursorTarget: Target = { cell: cursor, remove: tool === "remove" || filled(vox, cursor) };
  const target = hover ?? (focused ? cursorTarget : null);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens || !layout) return;
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    draw(ctx, size.w, size.h, tokens, p, layout, partial, shown, n, shown > 0 && shown < n ? order[shown - 1]! : null, playing ? null : target);
  });

  // playing the paint order: one cube after another, back to front
  const progress = useRef(0);
  useFrame(
    (dt) => {
      const rate = Math.max(6, n / 4);
      progress.current = Math.min(n, progress.current + dt * rate);
      const k = Math.floor(progress.current);
      if (k >= n) {
        setPainted(null);
        setPlaying(false);
        return false;
      }
      setPainted(k);
    },
    playing,
    stage,
  );
  const play = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    progress.current = 0;
    setPainted(0);
    setHover(null);
    setPlaying(true);
  };

  const edit = (c: Cell, on: boolean) => {
    if (!inBounds(c) || filled(vox, c) === on) return false;
    const next = vox.slice();
    next[index(c.x, c.y, c.z)] = on ? 1 : 0;
    setVox(next);
    setPainted(null);
    setPlaying(false);
    const count = n + (on ? 1 : -1);
    setSaid(`${on ? "Added" : "Removed"} a cube at ${at(c)}. ${count} ${count === 1 ? "cube" : "cubes"}.`);
    return true;
  };

  // pointer: the face under it says where a new cube goes
  const targetAt = (e: PointerEvent<HTMLCanvasElement>, remove: boolean): Target | null => {
    if (!layout) return null;
    const r = e.currentTarget.getBoundingClientRect();
    const hit = hitTest(p, layout, list, e.clientX - r.left, e.clientY - r.top);
    if (!hit) return null;
    if (remove) return hit.kind === "floor" ? null : { cell: hit.cell, remove: true };
    const cell = besides(hit);
    return inBounds(cell) && !filled(vox, cell) ? { cell, remove: false } : null;
  };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === "touch" || playing) return;
    setHover(targetAt(e, tool === "remove" || e.shiftKey));
  };
  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    setFocused(false);
    const tg = targetAt(e, tool === "remove" || e.shiftKey);
    if (!tg) return;
    edit(tg.cell, !tg.remove);
    setCursor(tg.cell);
    // after the edit, the face under the pointer has changed: look again on the next move
    setHover(null);
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const move = (dx: number, dy: number, dz: number) => {
      const c = { x: clamp(cursor.x + dx, 0, N - 1), y: clamp(cursor.y + dy, 0, N - 1), z: clamp(cursor.z + dz, 0, H - 1) };
      setCursor(c);
      setHover(null);
      setSaid(`Cursor at ${at(c)}, ${filled(vox, c) ? "filled" : "empty"}.`);
    };
    const k = e.key;
    if ((k === "ArrowUp" && e.shiftKey) || k === "PageUp") move(0, 0, 1);
    else if ((k === "ArrowDown" && e.shiftKey) || k === "PageDown") move(0, 0, -1);
    else if (k === "ArrowLeft") move(-1, 0, 0);
    else if (k === "ArrowRight") move(1, 0, 0);
    else if (k === "ArrowUp") move(0, -1, 0);
    else if (k === "ArrowDown") move(0, 1, 0);
    else if (k === "Enter" || k === " ") edit(cursor, tool === "remove" ? false : !filled(vox, cursor));
    else if (k === "Delete" || k === "Backspace") edit(cursor, false);
    else return;
    e.preventDefault();
  };

  const svg = useMemo(() => (tokens ? toSvg(p, vox, palette(tokens)) : null), [p, vox, tokens]);
  const exportSvg = () => {
    if (!svg) return;
    const url = URL.createObjectURL(new Blob([svg.svg], { type: "image/svg+xml" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `isometric-${n}-cubes.svg`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setSaid(`Saved isometric-${n}-cubes.svg, ${svg.polygons} polygons.`);
  };

  const tallest = order.reduce((m, c) => Math.max(m, c.z + 1), 0);
  const label = `${p.id === "iso" ? "Isometric" : "Dimetric"} drawing of ${n} unit cubes on an ${N} by ${N} grid, stacked up to ${tallest} high: ${list.length} faces painted back to front${shown < n ? `, ${shown} of ${n} cubes painted so far` : ""}. Cursor at ${at(cursor)}.`;

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div
          ref={stage}
          tabIndex={0}
          role="group"
          aria-roledescription="isometric grid"
          aria-label={`Cube grid. Arrow keys move the cursor along x and y; Shift with Up and Down, or Page Up and Page Down, moves it in z. Enter or Space ${tool === "remove" ? "removes" : "fills or empties"} the cell; Delete removes.`}
          onKeyDown={(e) => {
            setFocused(true);
            onKey(e);
          }}
          onFocus={(e) => setFocused(e.currentTarget.matches(":focus-visible"))}
          onBlur={() => setFocused(false)}
        >
          <canvas
            ref={canvas}
            className={`block h-[clamp(20rem,50vw,34rem)] w-full touch-manipulation select-none ${tool === "remove" ? "cursor-pointer" : "cursor-crosshair"}`}
            role="img"
            aria-label={label}
            onPointerMove={onMove}
            onPointerLeave={() => setHover(null)}
            onPointerDown={onDown}
          />
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          {N} by {N} cells, {H} high · faces painted in order of x + y + z, nearest last · faces pressed against a neighbour skipped
        </figcaption>
        <p className="sr-only" aria-live="polite">
          {said}
        </p>
      </figure>

      <Controls label="Drawing">
        <Select label="Projection" value={projId} options={projections} onChange={setProjId} />
        <div className="flex gap-2" role="group" aria-label="Tool">
          <Button pressed={tool === "add"} onClick={() => setTool("add")}>
            Add
          </Button>
          <Button pressed={tool === "remove"} onClick={() => setTool("remove")}>
            Remove
          </Button>
        </div>
        <Slider
          label="Painted"
          value={shown}
          min={0}
          max={Math.max(1, n)}
          onChange={(v) => {
            setPlaying(false);
            setPainted(v >= n ? null : v);
          }}
          format={(v) => `${v} of ${n}`}
          width="w-48"
        />
        {reduced ? null : (
          <Button pressed={playing} onClick={play} disabled={!n}>
            {playing ? "Stop" : "Play the order"}
          </Button>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => {
              setVox(sample());
              setPainted(null);
              setPlaying(false);
              setSaid("Sample drawing restored.");
            }}
          >
            Sample
          </Button>
          <Button
            onClick={() => {
              setVox(new Uint8Array(N * N * H));
              setPainted(null);
              setPlaying(false);
              setSaid("Grid cleared.");
            }}
            disabled={!n}
          >
            Clear
          </Button>
          <Button onClick={exportSvg} disabled={!svg}>
            Export SVG
          </Button>
        </div>
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6">
        <Readout label="Cubes" value={n} />
        <Readout label="Faces painted" value={`${list.length} of ${3 * n}`} />
        <Readout label="Shared faces skipped" value={shared} />
        <Readout label="Floor axes" value={`${deg(p.alpha)} · ${p.tileRatio.toFixed(3)} : 1`} />
        <Readout label="Vertical edge" value={`${p.vertical.toFixed(3)} × floor`} />
        <Readout label="SVG" value={svg ? `${svg.polygons} faces · ${(svg.svg.length / 1024).toFixed(1)} kB` : ""} />
      </div>

      <Hint>
        Click a face to set a cube against it; Shift-click, or the Remove tool, takes one away. Focus the drawing for the keyboard cursor. Scrub Painted to watch
        the order.
      </Hint>
    </div>
  );
}
