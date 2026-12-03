"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { clamp, useCanvasSize, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Slider } from "@/lab/ui";
import { caseOf, chain, contours, corners, crossing, edgePoint, levelsFor, pairs, sample, saddlePairs, type Field } from "./terrain";

const INTERVALS = [250, 200, 100, 50, 40, 25, 20, 10];
const FIRST_SEED = 12;
const START_INTERVAL = 5; // 25 m

const m = (v: number) => `${Math.round(v)}`;

/** The level the probe shows for a cell: of those that cross it, the nearest to its centre. */
function probeLevel(c: readonly number[], levels: number[]) {
  const lo = Math.min(...c);
  const hi = Math.max(...c);
  const centre = (c[0]! + c[1]! + c[2]! + c[3]!) / 4;
  const across = levels.filter((L) => L >= lo && L < hi);
  const pool = across.length ? across : levels;
  let best = pool[0] ?? 0;
  for (const L of pool) if (Math.abs(L - centre) < Math.abs(best - centre)) best = L;
  return { L: best, across: across.length };
}

/**
 * The first cell to probe: near (fx, fy), fractions of the stage, one whose
 * line enters and leaves well away from the corners, so the drawing reads.
 */
function clearCellNear(f: Field, levels: number[], fx: number, fy: number) {
  const ci = clamp(Math.floor(fx * f.nx), 0, f.nx - 1);
  const cj = clamp(Math.floor(fy * f.ny), 0, f.ny - 1);
  for (let r = 0; r < Math.max(f.nx, f.ny); r++)
    for (let j = cj - r; j <= cj + r; j++)
      for (let i = ci - r; i <= ci + r; i++) {
        if (i < 0 || j < 0 || i >= f.nx || j >= f.ny || Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r) continue;
        const c = corners(f, i, j);
        const { L, across } = probeLevel(c, levels);
        const cs = caseOf(c, L);
        if (across !== 1 || cs === 0 || cs === 15 || cs === 5 || cs === 10) continue;
        const pr = pairs(cs, c).pairs[0];
        if (pr && pr.every((e) => Math.abs(crossing(c, e, L, true) - 0.5) < 0.3)) return { i, j };
      }
  return { i: ci, j: cj };
}

/** A label set along a line: a strip of paper under it, rotated to the line and kept upright. */
function lineLabel(ctx: CanvasRenderingContext2D, t: Tokens, text: string, x: number, y: number, a: number) {
  let ang = a;
  if (ang > Math.PI / 2) ang -= Math.PI;
  if (ang < -Math.PI / 2) ang += Math.PI;
  const tw = ctx.measureText(text).width;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.fillStyle = t.paper2;
  ctx.fillRect(-tw / 2 - 3, -6, tw + 6, 12);
  ctx.fillStyle = t.ink;
  ctx.fillText(text, -tw / 2, 3.5);
  ctx.restore();
}

export default function Build() {
  const [seed, setSeed] = useState(FIRST_SEED);
  const [iv, setIv] = useState(START_INTERVAL);
  const [cell, setCell] = useState(10);
  const [interp, setInterp] = useState(true);
  const [grid, setGrid] = useState(false);
  /** The probed cell's centre as fractions of the stage; null until the visitor picks one. */
  const [probeAt, setProbeAt] = useState<{ x: number; y: number } | null>(null);
  const tokens = useTokens();
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);
  const inset = useRef<HTMLCanvasElement>(null);
  const insetSize = useCanvasSize(inset);
  const dragging = useRef(false);

  const interval = INTERVALS[iv]!;
  const w = size?.w ?? 0;
  const h = size?.h ?? 0;
  const field = useMemo(() => (w && h ? sample(w, h, cell, seed) : null), [w, h, cell, seed]);
  const levels = useMemo(() => (field ? levelsFor(field, interval) : []), [field, interval]);
  const lines = useMemo(() => (field ? contours(field, levels, interp) : null), [field, levels, interp]);
  const indexEvery = levels.length <= 6 ? interval : interval * 5;

  const probe = useMemo(() => {
    if (!field) return null;
    const at = probeAt
      ? // the grid runs past the right and bottom edges by part of a cell, so map through pixels, not through the cell count
        { i: clamp(Math.floor((probeAt.x * w) / field.cell), 0, field.nx - 1), j: clamp(Math.floor((probeAt.y * h) / field.cell), 0, field.ny - 1) }
      : clearCellNear(field, levels, 0.42, 0.5);
    const c = corners(field, at.i, at.j);
    const { L, across } = probeLevel(c, levels);
    const cs = caseOf(c, L);
    const saddle = cs === 5 || cs === 10;
    const pr = cs === 0 || cs === 15 ? [] : saddle ? saddlePairs(cs, c, L) : pairs(cs, c).pairs;
    return { ...at, c, L, across, cs, saddle, pr, centre: (c[0] + c[1] + c[2] + c[3]) / 4 };
  }, [field, levels, probeAt, w, h]);

  // the map
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens || !field || !lines || !probe) return;
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    const { cell: g, nx, ny } = field;
    if (grid) {
      ctx.strokeStyle = tokens.rule;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i <= nx; i++) {
        ctx.moveTo(Math.round(i * g) + 0.5, 0);
        ctx.lineTo(Math.round(i * g) + 0.5, size.h);
      }
      for (let j = 0; j <= ny; j++) {
        ctx.moveTo(0, Math.round(j * g) + 0.5);
        ctx.lineTo(size.w, Math.round(j * g) + 0.5);
      }
      ctx.stroke();
    }
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    levels.forEach((L, li) => {
      const s = lines.segs[li]!;
      const idx = L % indexEvery === 0;
      ctx.strokeStyle = idx ? tokens.ink : tokens.ink2;
      ctx.lineWidth = idx ? 1.4 : 0.75;
      ctx.beginPath();
      for (let k = 0; k < s.length; k += 4) {
        ctx.moveTo(s[k]!, s[k + 1]!);
        ctx.lineTo(s[k + 2]!, s[k + 3]!);
      }
      ctx.stroke();
    });

    // labels on index lines, spaced along each line and kept apart from one another
    ctx.font = `10px ${tokens.mono}`;
    // the summit's own label claims its spot first
    const placed: [number, number][] = [[field.top.i * g + 24, field.top.j * g]];
    levels.forEach((L, li) => {
      if (L % indexEvery !== 0) return;
      for (const pl of chain(lines.segs[li]!, lines.keys[li]!)) {
        const cum = [0];
        for (let k = 2; k < pl.length; k += 2) cum.push(cum[cum.length - 1]! + Math.hypot(pl[k]! - pl[k - 2]!, pl[k + 1]! - pl[k - 1]!));
        const total = cum[cum.length - 1]!;
        if (total < 110) continue;
        const count = Math.max(1, Math.floor(total / 380));
        for (let q = 0; q < count; q++) {
          const target = ((q + 0.5) / count) * total;
          let k = 1;
          while (k < cum.length - 1 && cum[k]! < target) k++;
          const x0 = pl[2 * (k - 1)]!;
          const y0 = pl[2 * (k - 1) + 1]!;
          const x1 = pl[2 * k]!;
          const y1 = pl[2 * k + 1]!;
          const f = (target - cum[k - 1]!) / Math.max(1e-9, cum[k]! - cum[k - 1]!);
          const x = x0 + (x1 - x0) * f;
          const y = y0 + (y1 - y0) * f;
          if (x < 18 || y < 10 || x > size.w - 18 || y > size.h - 10) continue;
          if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < 70)) continue;
          // the direction over a few segments either side, so one kinked segment does not tip the label
          const ka = Math.max(0, k - 3);
          const kb = Math.min(cum.length - 1, k + 2);
          const ang = Math.atan2(pl[2 * kb + 1]! - pl[2 * ka + 1]!, pl[2 * kb]! - pl[2 * ka]!);
          placed.push([x, y]);
          lineLabel(ctx, tokens, m(L), x, y, ang);
        }
      }
    });

    // the highest sample
    const tx = field.top.i * g;
    const ty = field.top.j * g;
    ctx.fillStyle = tokens.ink;
    ctx.beginPath();
    ctx.moveTo(tx, ty - 4);
    ctx.lineTo(tx + 4, ty + 3);
    ctx.lineTo(tx - 4, ty + 3);
    ctx.closePath();
    ctx.fill();
    const topText = `${m(field.max)} m`;
    const ttw = ctx.measureText(topText).width;
    const tlx = clamp(tx + 7, 4, size.w - ttw - 4);
    const tly = clamp(ty + 3.5, 12, size.h - 4);
    ctx.fillStyle = tokens.paper2;
    ctx.fillRect(tlx - 2, tly - 10, ttw + 4, 13);
    ctx.fillStyle = tokens.ink;
    ctx.fillText(topText, tlx, tly);

    // the probed cell, and its level's line through it
    ctx.strokeStyle = tokens.mark;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(probe.i * g, probe.j * g, g, g);
    const reach = Math.max(10, g * 1.6);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(probe.i * g + g / 2, probe.j * g - 2);
    ctx.lineTo(probe.i * g + g / 2, probe.j * g - reach);
    ctx.moveTo(probe.i * g + g / 2, (probe.j + 1) * g + 2);
    ctx.lineTo(probe.i * g + g / 2, (probe.j + 1) * g + reach);
    ctx.moveTo(probe.i * g - 2, probe.j * g + g / 2);
    ctx.lineTo(probe.i * g - reach, probe.j * g + g / 2);
    ctx.moveTo((probe.i + 1) * g + 2, probe.j * g + g / 2);
    ctx.lineTo((probe.i + 1) * g + reach, probe.j * g + g / 2);
    ctx.stroke();
  }, [size, tokens, field, lines, levels, grid, probe, indexEvery]);

  // the probe: one cell of marching squares, drawn large
  useEffect(() => {
    const el = inset.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !insetSize || !tokens || !probe) return;
    const { w: iw, h: ih, dpr } = insetSize;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, iw, ih);
    const pad = 46;
    const S = Math.min(iw, ih) - 2 * pad;
    const ox = (iw - S) / 2;
    const oy = (ih - S) / 2;
    const P = (u: number, v: number): [number, number] => [ox + u * S, oy + v * S];
    const { c, L, cs, pr } = probe;
    const above = [0, 1, 2, 3].map((k) => c[k]! > L);
    const unit: [number, number][] = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    const cross = (e: number) => edgePoint(e, crossing(c, e, L, interp));

    // the part of the cell above the level
    ctx.fillStyle = tokens.markSoft;
    const polys: [number, number][][] = [];
    if (cs === 15) polys.push(unit);
    else if (cs !== 0) {
      if (probe.saddle && probe.centre <= L) {
        // the two high corners, each cut off on its own
        for (const [a, b] of pr) {
          const corner = [0, 1, 2, 3].find((k) => above[k] && [a, b].every((e) => [[0, 1], [1, 2], [3, 2], [0, 3]][e]!.includes(k)))!;
          polys.push([unit[corner]!, cross(a), cross(b)]);
        }
      } else {
        // walk round the cell: high corners and the crossings between them
        const ring: [number, number][] = [];
        const edgeAfter = [0, 1, 2, 3];
        const order = [0, 1, 2, 3];
        for (const k of order) {
          if (above[k]) ring.push(unit[k]!);
          const next = (k + 1) % 4;
          if (above[k] !== above[next]) {
            // the edge from corner k to the next one round: top, right, bottom, left
            const e = edgeAfter[k]!;
            ring.push(cross(e));
          }
        }
        polys.push(ring);
      }
    }
    for (const poly of polys) {
      ctx.beginPath();
      poly.forEach(([u, v], k) => (k ? ctx.lineTo(...P(u, v)) : ctx.moveTo(...P(u, v))));
      ctx.closePath();
      ctx.fill();
    }

    // the cell
    ctx.strokeStyle = tokens.ink3;
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(ox) + 0.5, Math.round(oy) + 0.5, Math.round(S), Math.round(S));

    // the level's line through it
    ctx.strokeStyle = tokens.mark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const [a, b] of pr) {
      ctx.moveTo(...P(...cross(a)));
      ctx.lineTo(...P(...cross(b)));
    }
    ctx.stroke();

    ctx.font = `10px ${tokens.mono}`;
    // the crossings, each with how far along its edge it falls
    const seen = new Set<number>();
    const taken: [number, number][] = [];
    for (const [a, b] of pr)
      for (const e of [a, b]) {
        if (seen.has(e)) continue;
        seen.add(e);
        const t = crossing(c, e, L, interp);
        const [x, y] = P(...edgePoint(e, t));
        ctx.fillStyle = tokens.mark;
        ctx.beginPath();
        ctx.arc(x, y, 3.5, 0, Math.PI * 2);
        ctx.fill();
        const label = t.toFixed(2);
        const tw = ctx.measureText(label).width;
        // outside the cell, beside its crossing
        const lx = e === 1 ? x + 8 : e === 3 ? x - tw - 8 : x - tw / 2;
        let ly = e === 0 ? y - 8 : e === 2 ? y + 16 : y + 3.5;
        // two crossings near one corner: push the second label further out
        const push = e === 0 ? -13 : e === 2 ? 13 : t > 0.5 ? -13 : 13;
        for (let tries = 0; tries < 4 && taken.some(([ax, ay]) => Math.abs(ax - lx) < tw + 4 && Math.abs(ay - ly) < 12); tries++) ly += push;
        taken.push([lx, ly]);
        ctx.fillText(label, lx, ly);
      }

    // the corners: filled when above the level, with their height outside and their bit inside
    const bits = [8, 4, 2, 1];
    unit.forEach(([u, v], k) => {
      const [x, y] = P(u, v);
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fillStyle = above[k] ? tokens.ink : tokens.paper2;
      ctx.fill();
      ctx.strokeStyle = tokens.ink;
      ctx.lineWidth = 1.25;
      ctx.stroke();
      const hText = `${m(c[k]!)} m`;
      const tw = ctx.measureText(hText).width;
      ctx.fillStyle = tokens.ink;
      ctx.fillText(hText, u ? Math.min(iw - tw - 2, x - tw + 6) : Math.max(2, x - 6), v ? y + 22 : y - 14);
      ctx.fillStyle = tokens.ink3;
      const bt = String(bits[k]);
      ctx.fillText(bt, u ? x - 10 - ctx.measureText(bt).width : x + 10, v ? y - 8 : y + 16);
    });

    // a saddle is settled by the average of the corners, at the centre
    if (probe.saddle) {
      const [x, y] = P(0.5, 0.5);
      ctx.strokeStyle = tokens.ink2;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x - 4, y - 4);
      ctx.lineTo(x + 4, y + 4);
      ctx.moveTo(x + 4, y - 4);
      ctx.lineTo(x - 4, y + 4);
      ctx.stroke();
      const t = `mean ${m(probe.centre)}`;
      ctx.fillStyle = tokens.ink2;
      ctx.fillText(t, x - ctx.measureText(t).width / 2, y + 16);
    }
  }, [insetSize, tokens, probe, interp]);

  const at = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: clamp((e.clientX - r.left) / r.width, 0, 0.9999), y: clamp((e.clientY - r.top) / r.height, 0, 0.9999) };
  };
  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    setProbeAt(at(e));
  };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (dragging.current) setProbeAt(at(e));
  };
  const onUp = () => {
    dragging.current = false;
  };
  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!field || !probe) return;
    const n = e.shiftKey ? 5 : 1;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -n], ArrowDown: [0, n] };
    const mv = moves[e.key];
    if (!mv) return;
    e.preventDefault();
    const i = clamp(probe.i + mv[0], 0, field.nx - 1);
    const j = clamp(probe.j + mv[1], 0, field.ny - 1);
    setProbeAt({ x: Math.min(0.9999, ((i + 0.5) * field.cell) / w), y: Math.min(0.9999, ((j + 0.5) * field.cell) / h) });
  };

  const n = levels.length;
  const range = field ? `${m(field.min)} to ${m(field.max)} m` : "";
  const bin = probe ? probe.cs.toString(2).padStart(4, "0") : "0000";
  const probeText = probe
    ? `Probed cell, column ${probe.i + 1}, row ${probe.j + 1}: corners ${probe.c.map(m).join(", ")} metres, clockwise from the top left. Level ${probe.L} m gives case ${probe.cs}, ${bin} in binary${
        probe.pr.length ? `; the line crosses ${probe.pr.length === 2 ? "the cell twice" : "it once"}` : "; no line of this level crosses it"
      }${probe.saddle ? `, a saddle settled by the mean of the corners, ${m(probe.centre)} m` : ""}.`
    : "";

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="grid lg:grid-cols-[minmax(0,1fr)_17rem]">
          <div className="relative">
            <canvas
              ref={canvas}
              className="block h-[clamp(20rem,44vw,32rem)] w-full cursor-crosshair touch-none"
              role="img"
              aria-label={`Contour map of sample terrain ${seed - FIRST_SEED + 1}: ${n} contour lines every ${interval} metres, heights sampled from ${range}, the highest point marked. Lines every ${indexEvery} metres are heavier and labelled. ${probeText}`}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
            />
            {field && probe ? (
              <button
                type="button"
                onKeyDown={onKey}
                aria-label={`Probe. ${probeText} Arrow keys move it one cell, Shift for five.`}
                className="pointer-events-none absolute"
                style={{ left: probe.i * field.cell - 3, top: probe.j * field.cell - 3, width: field.cell + 6, height: field.cell + 6 }}
              />
            ) : null}
          </div>
          <div className="border-t border-rule px-4 py-4 lg:border-l lg:border-t-0">
            <p className="t-meta text-ink-3">
              {probe ? (
                <>
                  Cell {probe.i + 1}, {probe.j + 1} · level <span className="text-mark">{probe.L} m</span>
                </>
              ) : (
                "Cell"
              )}
            </p>
            <canvas ref={inset} aria-hidden="true" className="mx-auto mt-2 block aspect-square w-full max-w-[16rem]" />
            <p className="t-meta text-ink-3">
              Case <span className="text-ink">{bin}</span> = <span className="text-ink">{probe?.cs ?? 0}</span>
              {probe?.saddle ? " · saddle" : ""}
              {probe && probe.across > 1 ? ` · ${probe.across} levels cross` : ""}
            </p>
            <p className="t-meta mt-3 text-ink-3">
              A filled corner is above the level. Its bit, 8, 4, 2 or 1 clockwise from the top left, adds to the case; the numbers on the edges are how far along each one the line crosses.
            </p>
          </div>
        </div>
        <figcaption className="t-meta flex flex-wrap gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-ink-3">
          <span>Sample terrain {seed - FIRST_SEED + 1}</span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-[1.5px] w-5 bg-ink" />
            Every {indexEvery} m
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-px w-5 bg-ink-2" />
            Every {interval} m
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block size-2.5 border border-mark" />
            Probed cell
          </span>
        </figcaption>
      </figure>

      <Controls label="Contour map">
        <Slider label="Levels" value={iv} min={0} max={INTERVALS.length - 1} onChange={setIv} format={(v) => `${field ? levelsFor(field, INTERVALS[v]!).length : 0} · ${INTERVALS[v]} m`} width="w-44" />
        <Slider label="Grid" value={cell} min={4} max={32} step={2} onChange={setCell} format={(v) => `${v} px`} />
        <Button pressed={interp} onClick={() => setInterp((v) => !v)}>
          Interpolate edges
        </Button>
        <Button pressed={grid} onClick={() => setGrid((v) => !v)}>
          Show grid
        </Button>
        <Button onClick={() => setSeed((s) => s + 1)}>New terrain</Button>
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6">
        <Readout label="Levels" value={`${n} at ${interval} m`} />
        <Readout label="Heights sampled" value={range} />
        <Readout label="Grid" value={field ? `${field.nx} × ${field.ny} cells` : ""} />
        <Readout label="Line segments" value={(lines?.segments ?? 0).toLocaleString("en-GB")} />
        <Readout label="Saddle cells" value={lines?.saddles ?? 0} />
        <Readout label="Line length" value={`${Math.round(lines?.length ?? 0).toLocaleString("en-GB")} px`} />
      </div>

      <Hint>Click or drag on the map to probe a cell; Tab to the probe and use the arrow keys. Turn off interpolation to see each line cross its edges at the midpoint.</Hint>
    </div>
  );
}
