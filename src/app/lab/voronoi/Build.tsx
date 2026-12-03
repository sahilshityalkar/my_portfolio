"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { clamp, rng, useCanvasSize, useTokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Slider } from "@/lab/ui";
import { drawVoronoi } from "./draw";
import { area, diagram, toStage, type Pt } from "./geometry";

const MAX = 48;
/** The shape the sample is laid out for: about the stage's width over its height on a desktop. */
const ASPECT = 2;

/** Sample seeds by best candidate: each new seed is the farthest of a few random tries from the ones so far. */
function scatter(seed: number, n = 18): Pt[] {
  const r = rng(seed);
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    let best: Pt = { x: 0.5, y: 0.5 };
    let bestD = -1;
    for (let k = 0; k < 12; k++) {
      const c = { x: 0.05 + r() * 0.9, y: 0.07 + r() * 0.86 };
      const d = out.reduce((m, p) => Math.min(m, Math.hypot((p.x - c.x) * ASPECT, p.y - c.y)), Infinity);
      if (d > bestD) {
        bestD = d;
        best = c;
      }
    }
    out.push(best);
  }
  return out;
}
const nearestTo = (pts: Pt[], x: number, y: number) =>
  pts.reduce((b, p, i) => (Math.hypot((p.x - x) * ASPECT, p.y - y) < Math.hypot((pts[b]!.x - x) * ASPECT, pts[b]!.y - y) ? i : b), 0);

const FIRST_SEED = 29;
const START = scatter(FIRST_SEED);
const START_SEL = nearestTo(START, 0.5, 0.5);
/** Before the canvas is measured (and on the server) the numbers are worked out on a stage of this size. */
const FALLBACK = { w: 1000, h: 500 };

export default function Build() {
  const [seeds, setSeeds] = useState<Pt[]>(START);
  const [sel, setSel] = useState(START_SEL);
  const [step, setStep] = useState<number | null>(null);
  const [delaunay, setDelaunay] = useState(false);
  const [reseed, setReseed] = useState(FIRST_SEED);
  const [said, setSaid] = useState("");
  const tokens = useTokens();
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);
  const drag = useRef<number | null>(null);

  const W = size?.w ?? FALLBACK.w;
  const H = size?.h ?? FALLBACK.h;
  const px = useMemo(() => seeds.map((p) => ({ x: p.x * W, y: p.y * H })), [seeds, W, H]);
  const d = useMemo(() => diagram(px, W, H), [px, W, H]);
  const n = seeds.length;
  const cell = d.cells[sel];
  const tested = cell?.tested ?? 0;
  const shownStep = step === null ? tested : Math.min(step, tested);
  const sides = cell ? cell.poly.filter((v) => v.tag >= 0).length : 0;
  const unbounded = cell ? cell.poly.some((v) => v.tag === -1) : false;
  const h = d.hull.length;
  const cellArea = cell ? area(toStage(cell.poly, W, H)) / (W * H) : 0;

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens) return;
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    drawVoronoi(ctx, size.w, size.h, tokens, { seeds: px, d, sel, step: shownStep, delaunay });
  }, [size, tokens, px, d, sel, shownStep, delaunay]);

  const select = (i: number) => {
    setSel(i);
    setStep(null);
  };
  // a seed never lands exactly on another: two seeds on one spot have no bisector between them
  const moveTo = (i: number, x: number, y: number) =>
    setSeeds((s) => {
      const q = { x: clamp(x, 0.01, 0.99), y: clamp(y, 0.01, 0.99) };
      return s.some((p, k) => k !== i && Math.abs(p.x - q.x) < 1e-4 && Math.abs(p.y - q.y) < 1e-4) ? s : s.map((p, k) => (k === i ? q : p));
    });
  const remove = () => {
    if (n <= 3) return;
    setSeeds((s) => s.filter((_, k) => k !== sel));
    setSaid(`Seed ${sel + 1} removed; the seeds after it are numbered one lower.`);
    select(Math.min(sel, n - 2));
  };
  const add = () => {
    if (n >= MAX) return;
    // a new sample seed where the stage is emptiest: the Voronoi vertex farthest from its seeds
    let best = { x: 0.5, y: 0.5 };
    let bestR = -1;
    for (const v of d.vertices) {
      if (v.x < 0.03 * W || v.x > 0.97 * W || v.y < 0.03 * H || v.y > 0.97 * H) continue;
      const r = Math.min(...px.map((p) => Math.hypot(p.x - v.x, p.y - v.y)));
      if (r > bestR) {
        bestR = r;
        best = { x: v.x / W, y: v.y / H };
      }
    }
    setSeeds((s) => [...s, best]);
    setSaid(`Seed ${n + 1} added at the Voronoi vertex farthest from its seeds.`);
    select(n);
  };
  const shuffle = () => {
    const next = reseed + 1;
    setReseed(next);
    const s = scatter(next);
    setSeeds(s);
    select(nearestTo(s, 0.5, 0.5));
  };

  // pointer: grab the nearest seed, or put a new one down on empty paper
  const at = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, cx: e.clientX - r.left, cy: e.clientY - r.top };
  };
  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const p = at(e);
    const reachPx = e.pointerType === "touch" ? 24 : 14;
    let hit = -1;
    let hitD = reachPx;
    px.forEach((q, i) => {
      const dd = Math.hypot(q.x - p.cx, q.y - p.cy);
      if (dd < hitD) {
        hit = i;
        hitD = dd;
      }
    });
    if (hit < 0) {
      if (n >= MAX) return;
      hit = n;
      setSeeds((s) => [...s, { x: clamp(p.x, 0.01, 0.99), y: clamp(p.y, 0.01, 0.99) }]);
      setSaid(`Seed ${n + 1} added.`);
    }
    select(hit);
    drag.current = hit;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const i = drag.current;
    if (i === null) return;
    const p = at(e);
    moveTo(i, p.x, p.y);
  };
  const onUp = () => {
    drag.current = null;
  };

  // keyboard: the selected seed has a focusable handle
  const me = seeds[sel];
  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!me) return;
    const k = e.shiftKey ? 0.05 : 0.01;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-k, 0], ArrowRight: [k, 0], ArrowUp: [0, -k], ArrowDown: [0, k] };
    const mv = moves[e.key];
    if (mv) moveTo(sel, me.x + mv[0], me.y + mv[1]);
    else if (e.key === "PageDown") select((sel + 1) % n);
    else if (e.key === "PageUp") select((sel + n - 1) % n);
    else if (e.key === "Delete" || e.key === "Backspace") remove();
    else return;
    e.preventDefault();
  };

  const V = d.vertices.length;
  const E = d.edges.length;
  const check = (got: number, want: number) => (got === want ? `${got}, as 2n-2-h` : `${got} (2n-2-h gives ${want})`);

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="relative">
          <canvas
            ref={canvas}
            className="block h-[clamp(20rem,46vw,34rem)] w-full touch-none"
            role="img"
            aria-label={`Voronoi diagram of ${n} sample seeds${delaunay ? ", with the Delaunay triangulation dashed over it" : ""}. Seed ${sel + 1} is selected: its cell has ${sides} sides${unbounded ? " and is unbounded, since the seed is on the hull" : ""}, found after testing ${tested} of ${n - 1} bisectors; ${shownStep < tested ? `shown after ${shownStep} clips` : "shown complete"}.`}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          />
          {me ? (
            <button
              type="button"
              onKeyDown={onKey}
              aria-label={`Seed ${sel + 1} of ${n}, at ${Math.round(me.x * 100)}% across and ${Math.round(me.y * 100)}% down. Arrow keys move it, Shift for bigger steps, Page Up and Page Down choose another seed, Delete removes it.`}
              className="pointer-events-none absolute size-7 -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${me.x * 100}%`, top: `${me.y * 100}%` }}
            />
          ) : null}
        </div>
        <figcaption className="t-meta flex flex-wrap gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-ink-3">
          <span>Sample seeds · scatter {reseed - FIRST_SEED + 1}</span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-px w-5 bg-ink" />
            Voronoi edge
          </span>
          {delaunay ? (
            <span className="flex items-center gap-2">
              <span aria-hidden="true" className="inline-block w-5 border-t border-dashed border-ink-2" />
              Delaunay edge
            </span>
          ) : null}
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block size-2.5 border border-mark bg-(--mark-soft)" />
            Cell of seed {sel + 1}
          </span>
        </figcaption>
      </figure>

      <Controls label="Diagram">
        <Button pressed={delaunay} onClick={() => setDelaunay((v) => !v)}>
          Delaunay dual
        </Button>
        <Slider label="Seed" value={sel + 1} min={1} max={n} onChange={(v) => select(v - 1)} width="w-36" />
        <Slider
          label="Clips applied"
          value={shownStep}
          min={0}
          max={Math.max(1, tested)}
          onChange={(v) => setStep(v)}
          format={(v) => `${v} of ${tested}`}
        />
        <Button onClick={add} disabled={n >= MAX}>
          Add seed
        </Button>
        <Button onClick={remove} disabled={n <= 3}>
          Remove seed {sel + 1}
        </Button>
        <Button onClick={shuffle}>Scatter again</Button>
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6">
        <Readout label="Seeds (n)" value={n} />
        <Readout label="On the hull (h)" value={h} />
        <Readout label="Voronoi vertices" value={check(V, 2 * n - 2 - h)} />
        <Readout label="Delaunay edges" value={E === 3 * n - 3 - h ? `${E}, as 3n-3-h` : `${E} (3n-3-h gives ${3 * n - 3 - h})`} />
        <Readout label={`Cell ${sel + 1}`} value={unbounded ? `${sides} sides, unbounded` : `${sides} sides, ${(cellArea * 100).toFixed(1)}% of stage`} />
        <Readout label="Bisectors tested" value={`${tested} of ${n - 1}`} />
      </div>

      <p className="sr-only" aria-live="polite">
        {said}
      </p>
      <Hint>Drag a seed, or click empty paper to add one. Slide the clips back to watch the cell being cut out one bisector at a time.</Hint>
    </div>
  );
}
