"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { clamp, useCanvasSize, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import { combine, contours, nearestEdge, sample, sdBox, sdCircle, type Op, type Seg } from "./sdf";

const ops = [
  { value: "union", label: "Union" },
  { value: "intersection", label: "Intersection" },
  { value: "smooth", label: "Smooth union" },
] as const satisfies readonly { value: Op; label: string }[];

const MINUS = "−";
const signed = (v: number, d = 1) => `${v < 0 ? MINUS : v > 0 ? "+" : ""}${Math.abs(v).toFixed(d)}`;

/** Shape sizes as fractions of the stage's height, so the drawing scales with it. */
const R = 0.25;
const HW = 0.2;
const HH = 0.16;
const GRID = 3;

type P = { x: number; y: number };
type Handle = "probe" | "a" | "b";

function chip(ctx: CanvasRenderingContext2D, t: Tokens, text: string, x: number, y: number, colour: string, w: number) {
  ctx.font = `11px ${t.mono}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  const tw = ctx.measureText(text).width + 10;
  const cx = clamp(x, 4, w - tw - 4);
  ctx.fillStyle = t.paper;
  ctx.fillRect(cx, y - 9, tw, 18);
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1;
  ctx.strokeRect(Math.round(cx) + 0.5, Math.round(y - 9) + 0.5, Math.round(tw) - 1, 17);
  ctx.fillStyle = colour;
  ctx.fillText(text, cx + 5, y + 0.5);
}

export default function Build() {
  const [op, setOp] = useState<Op>("smooth");
  const [k, setK] = useState(40);
  const [parts, setParts] = useState(true);
  const [a, setA] = useState<P>({ x: 0.37, y: 0.57 });
  const [b, setB] = useState<P>({ x: 0.59, y: 0.42 });
  const [probe, setProbe] = useState<P>({ x: 0.5, y: 0.52 });
  const tokens = useTokens();

  const stage = useRef<HTMLCanvasElement>(null);
  const plot = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(stage);
  const psize = useCanvasSize(plot);
  const w = size?.w ?? 0;
  const h = size?.h ?? 0;

  // the shapes in px, kept inside the stage so every edge is drawn and measurable
  const circle = useMemo(() => {
    const r = R * h;
    return { x: clamp(a.x * w, r + 2, w - r - 2), y: clamp(a.y * h, r + 2, h - r - 2), r };
  }, [a, w, h]);
  const box = useMemo(() => {
    const hw = HW * h;
    const hh = HH * h;
    return { x: clamp(b.x * w, hw + 2, w - hw - 2), y: clamp(b.y * h, hh + 2, h - hh - 2), hw, hh };
  }, [b, w, h]);
  const field = useMemo(
    () => (x: number, y: number) => combine(op, sdCircle(circle, x, y), sdBox(box, x, y), k),
    [op, circle, box, k],
  );
  // iso-lines every `spacing` px, a round number near a fortieth of the height
  const spacing = useMemo(() => [6, 8, 10, 12, 16, 20].reduce((best, s) => (Math.abs(s - h / 40) < Math.abs(best - h / 40) ? s : best), 6), [h]);

  // the field on a grid, its iso-lines, and the edge as segments for measuring
  const drawing = useMemo(() => {
    if (!w || !h) return null;
    const g = sample(w, h, GRID, field);
    const inside = new Path2D();
    const outside = new Path2D();
    const index = new Path2D();
    const edge = new Path2D();
    const segs: Seg[] = [];
    contours(g, 0, spacing, (L, x0, y0, x1, y1) => {
      const p = Math.abs(L) < 1e-6 ? edge : Math.round(L / spacing) % 4 === 0 ? index : L < 0 ? inside : outside;
      p.moveTo(x0, y0);
      p.lineTo(x1, y1);
      if (p === edge) segs.push([x0, y0, x1, y1]);
    });
    // the outlines of a and b on their own
    const own = new Path2D();
    for (const f of [(x: number, y: number) => sdCircle(circle, x, y), (x: number, y: number) => sdBox(box, x, y)])
      contours(sample(w, h, GRID, f), 0, 0, (_L, x0, y0, x1, y1) => {
        own.moveTo(x0, y0);
        own.lineTo(x1, y1);
      });
    // the blend band of the smooth union: where a and b are within k of each other
    const band = new Path2D();
    if (op === "smooth" && k > 0)
      contours(sample(w, h, GRID, (x, y) => sdCircle(circle, x, y) - sdBox(box, x, y)), -k, 2 * k, (L, x0, y0, x1, y1) => {
        // only the stretch near the shapes, where the blend shapes the edge
        if (Math.abs(Math.abs(L) - k) > 1e-6) return;
        const mx = (x0 + x1) / 2;
        const my = (y0 + y1) / 2;
        if (Math.min(sdCircle(circle, mx, my), sdBox(box, mx, my)) > 1.5 * k) return;
        band.moveTo(x0, y0);
        band.lineTo(x1, y1);
      });
    return { inside, outside, index, edge, segs, own, band };
  }, [w, h, field, spacing, circle, box, op, k]);

  const P = { x: probe.x * w, y: probe.y * h };
  const fa = sdCircle(circle, P.x, P.y);
  const fb = sdBox(box, P.x, P.y);
  const f = combine(op, fa, fb, k);
  const near = drawing && drawing.segs.length ? nearestEdge(drawing.segs, field, P.x, P.y, GRID) : null;
  const truth = near ? Math.sign(f || 1) * near.d : NaN;
  const err = f - truth;
  const verdict = !near ? "" : Math.abs(err) < 0.25 ? "exact" : Math.abs(f) < near.d ? `${Math.abs(err).toFixed(1)} px short` : `${Math.abs(err).toFixed(1)} px over`;

  // the stage
  useEffect(() => {
    const el = stage.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens || !drawing || !near) return;
    const { w: W, h: H, dpr } = size;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = tokens.paper;
    ctx.fillRect(0, 0, W, H);
    ctx.lineCap = "round";

    ctx.strokeStyle = tokens.ruleStrong;
    ctx.lineWidth = 1;
    ctx.stroke(drawing.outside);
    ctx.setLineDash([2, 3]);
    ctx.strokeStyle = tokens.ink3;
    ctx.stroke(drawing.inside);
    ctx.setLineDash([]);
    ctx.strokeStyle = tokens.ink3;
    ctx.lineWidth = 1.25;
    ctx.stroke(drawing.index);
    if (op === "smooth") {
      ctx.setLineDash([1, 4]);
      ctx.strokeStyle = tokens.mark;
      ctx.lineWidth = 1.25;
      ctx.stroke(drawing.band);
      ctx.setLineDash([]);
    }
    if (parts) {
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = tokens.ink2;
      ctx.lineWidth = 1;
      ctx.stroke(drawing.own);
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = tokens.mark;
    ctx.lineWidth = 2.25;
    ctx.stroke(drawing.edge);

    // the section line through the probe, with the index levels it crosses
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = tokens.ink3;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, Math.round(P.y) + 0.5);
    ctx.lineTo(W, Math.round(P.y) + 0.5);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = `10px ${tokens.mono}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    let prev = field(0, P.y);
    let lastX = -100;
    for (let x = 1; x <= W; x++) {
      const v = field(x, P.y);
      const step = spacing * 4;
      const lv = Math.floor(prev / step);
      const nv = Math.floor(v / step);
      if (lv !== nv && x - lastX > 34 && Math.abs(x - P.x) > 30) {
        const L = Math.max(lv, nv) * step;
        const text = L === 0 ? "0" : signed(L, 0);
        const tw = ctx.measureText(text).width + 6;
        // a label that would be cut by the stage's edge is left out
        if (x - tw / 2 < 2 || x + tw / 2 > W - 2) {
          prev = v;
          continue;
        }
        ctx.fillStyle = tokens.paper;
        ctx.fillRect(x - tw / 2, P.y - 15, tw, 13);
        ctx.fillStyle = L === 0 ? tokens.mark : tokens.ink3;
        ctx.fillText(text, x, P.y - 3);
        lastX = x;
      }
      prev = v;
    }

    // the handles of a and b
    const cross = (x: number, y: number, label: string) => {
      ctx.strokeStyle = tokens.paper;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x - 7, y);
      ctx.lineTo(x + 7, y);
      ctx.moveTo(x, y - 7);
      ctx.lineTo(x, y + 7);
      ctx.stroke();
      ctx.strokeStyle = tokens.ink;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      chip(ctx, tokens, label, x + 9, y + 16, tokens.ink, W);
    };
    // on a narrow stage the handles carry only their letter
    cross(circle.x, circle.y, W < 520 ? "a" : "a · circle");
    cross(box.x, box.y, W < 520 ? "b" : "b · box");

    // the probe: the circle the field promises is empty, and the true nearest edge
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = tokens.ink;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(P.x, P.y, Math.abs(f), 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = tokens.mark;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(P.x, P.y);
    ctx.lineTo(near.x, near.y);
    ctx.stroke();
    ctx.fillStyle = tokens.mark;
    ctx.beginPath();
    ctx.arc(near.x, near.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = tokens.paper;
    ctx.strokeStyle = tokens.mark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(P.x, P.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // the probe's label: above it, unless that would cover a handle's label or leave the stage
    const text = `f ${signed(f)} · edge ${signed(truth)}`;
    ctx.font = `11px ${tokens.mono}`;
    const tw = ctx.measureText(text).width + 10;
    const lx = clamp(P.x + 10, 4, W - tw - 4);
    const hits = (y: number) =>
      y < 12 ||
      y > H - 12 ||
      [circle, box].some((c) => lx < c.x + 9 + (W < 520 ? 24 : 90) && lx + tw > c.x + 9 && Math.abs(y - (c.y + 16)) < 20);
    const ly = [P.y - 26, P.y + 26, P.y - 50, P.y + 50].find((y) => !hits(y)) ?? P.y - 26;
    chip(ctx, tokens, text, lx, ly, tokens.mark, W);
  }, [size, tokens, drawing, near, op, parts, circle, box, P.x, P.y, f, truth, field, spacing]);

  // the section: a, b and the combined field along the line through the probe
  useEffect(() => {
    const el = plot.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !psize || !tokens || !w) return;
    const { w: W, h: H, dpr } = psize;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const n = Math.round(W);
    const xs = (i: number) => (i / (n - 1)) * w;
    const A: number[] = [];
    const B: number[] = [];
    const F: number[] = [];
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < n; i++) {
      const x = xs(i);
      A.push(sdCircle(circle, x, P.y));
      B.push(sdBox(box, x, P.y));
      F.push(field(x, P.y));
      lo = Math.min(lo, A[i]!, B[i]!, F[i]!);
      hi = Math.max(hi, F[i]!);
    }
    // the combined field always fits; a and b may run off the top
    hi = Math.max(hi, spacing * 2);
    lo = Math.min(lo, -spacing);
    const pad = { t: 10, b: 10 };
    const Y = (v: number) => pad.t + ((hi - v) / (hi - lo)) * (H - pad.t - pad.b);
    const X = (i: number) => (i / (n - 1)) * W;

    // level lines at the index spacing, labelled
    ctx.font = `10px ${tokens.mono}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    // index levels, doubled until their labels sit at least 24 px apart
    let step = spacing * 4;
    while ((step / (hi - lo)) * (H - pad.t - pad.b) < 24) step *= 2;
    for (let L = Math.ceil(lo / step) * step; L <= hi; L += step) {
      const y = Math.round(Y(L)) + 0.5;
      ctx.strokeStyle = L === 0 ? tokens.ruleStrong : tokens.rule;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
      ctx.fillStyle = L === 0 ? tokens.mark : tokens.ink3;
      ctx.textBaseline = "bottom";
      ctx.fillText(L === 0 ? "0" : signed(L, 0), 4, y - 2);
    }
    const line = (vs: number[], col: string, lw: number, dash: number[]) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, H);
      ctx.clip();
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.setLineDash(dash);
      ctx.beginPath();
      vs.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))));
      ctx.stroke();
      ctx.restore();
    };
    line(A, tokens.ink2, 1, [6, 4]);
    line(B, tokens.ink2, 1, [1.5, 3]);
    line(F, tokens.mark, 2, []);
    // the probe's column
    const px = Math.round((P.x / w) * W) + 0.5;
    ctx.strokeStyle = tokens.ink;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, H);
    ctx.stroke();
    ctx.fillStyle = tokens.mark;
    ctx.beginPath();
    ctx.arc(px, Y(f), 3.5, 0, Math.PI * 2);
    ctx.fill();
  }, [psize, tokens, w, circle, box, field, P.x, P.y, f, spacing]);

  // pointer: grab the nearest handle, or move the probe to where you press
  const grab = useRef<Handle | null>(null);
  const toFrac = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: clamp((e.clientX - r.left) / r.width, 0.01, 0.99), y: clamp((e.clientY - r.top) / r.height, 0.01, 0.99), px: e.clientX - r.left, py: e.clientY - r.top };
  };
  const put = (who: Handle, p: P) => {
    if (who === "probe") setProbe(p);
    // a and b are stored where they are drawn, so a drag never jumps from a clamped spot
    else if (who === "a") setA({ x: clamp(p.x * w, circle.r + 2, w - circle.r - 2) / w, y: clamp(p.y * h, circle.r + 2, h - circle.r - 2) / h });
    else setB({ x: clamp(p.x * w, box.hw + 2, w - box.hw - 2) / w, y: clamp(p.y * h, box.hh + 2, h - box.hh - 2) / h });
  };
  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = toFrac(e);
    const d = (x: number, y: number) => Math.hypot(p.px - x, p.py - y);
    const who: Handle = d(P.x, P.y) < 20 ? "probe" : d(circle.x, circle.y) < 22 ? "a" : d(box.x, box.y) < 22 ? "b" : "probe";
    grab.current = who;
    put(who, p);
  };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (grab.current && e.currentTarget.hasPointerCapture(e.pointerId)) put(grab.current, toFrac(e));
  };
  const onUp = () => {
    grab.current = null;
  };
  const onKey = (who: Handle) => (e: KeyboardEvent) => {
    const n = e.shiftKey ? 10 : 2;
    const dx = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    const dy = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
    if (!dx && !dy) return;
    e.preventDefault();
    const at = who === "probe" ? P : who === "a" ? circle : box;
    put(who, { x: clamp((at.x + dx * n) / w, 0.01, 0.99), y: clamp((at.y + dy * n) / h, 0.01, 0.99) });
  };

  const formula = op === "union" ? "min(a, b)" : op === "intersection" ? "max(a, b)" : `smin(a, b, ${k})`;
  const opName = ops.find((o) => o.value === op)!.label.toLowerCase();
  const handles: { who: Handle; at: P; label: string }[] = w
    ? [
        { who: "a", at: circle, label: `Circle a, centre at ${Math.round(circle.x)}, ${Math.round(circle.y)} px.` },
        { who: "b", at: box, label: `Box b, centre at ${Math.round(box.x)}, ${Math.round(box.y)} px.` },
        { who: "probe", at: P, label: `Probe, field ${signed(f)} px, nearest edge ${signed(truth)} px.` },
      ]
    : [];

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="relative">
          <canvas
            ref={stage}
            className="block aspect-[4/3] w-full touch-none sm:aspect-[16/10]"
            role="img"
            aria-label={`The ${opName} of a circle and a box, ${formula}, drawn as iso-lines every ${spacing} px with the edge where the field is 0. At the probe the field is ${signed(f)} px and the nearest edge is ${signed(truth)} px away: ${verdict}.`}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          />
          {handles.map(({ who, at, label }) => (
            <button
              key={who}
              type="button"
              onKeyDown={onKey(who)}
              aria-label={`${label} Arrow keys move it 2 px, Shift moves 10.`}
              className="pointer-events-none absolute size-7 -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${(at.x / w) * 100}%`, top: `${(at.y / h) * 100}%` }}
            />
          ))}
        </div>
        <div className="border-t border-rule">
          <p className="t-meta flex flex-wrap justify-between gap-x-3 border-b border-rule px-4 py-2 text-ink-3">
            <span>Section along the dashed line</span>
            <span className="flex flex-wrap items-center gap-x-4">
              <span className="flex items-center gap-2">
                <span aria-hidden="true" className="inline-block w-5 border-t border-dashed border-ink-2" />a
              </span>
              <span className="flex items-center gap-2">
                <span aria-hidden="true" className="inline-block w-5 border-t-[1.5px] border-dotted border-ink-2" />b
              </span>
              <span className="flex items-center gap-2 text-mark">
                <span aria-hidden="true" className="inline-block w-5 border-t-2 border-mark" />
                <span className="normal-case">{formula}</span>
              </span>
            </span>
          </p>
          <canvas
            ref={plot}
            className="block h-36 w-full"
            role="img"
            aria-label={`The fields along the line through the probe: a, b and ${formula}. ${op === "union" ? "The combined field follows the lower of the two, with a sharp crease where they cross." : op === "intersection" ? "The combined field follows the higher of the two." : `Within ${k} px of each other the two are blended and pulled down, which rounds the crease.`}`}
          />
        </div>
        <figcaption className="t-meta flex flex-wrap gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-ink-3">
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block w-5 border-t-2 border-mark" />
            Edge, field 0
          </span>
          <span>Iso-lines every {spacing} px, dotted inside, darker every {spacing * 4}</span>
          {op === "smooth" ? (
            <span className="flex items-center gap-2 text-mark">
              <span aria-hidden="true" className="inline-block w-5 border-t-[1.5px] border-dotted border-mark" />
              Blend band near the shapes, |a {MINUS} b| = k
            </span>
          ) : null}
          <span>Dashed circle: the empty disc the field promises</span>
        </figcaption>
      </figure>

      <Controls label="Shapes">
        <Select label="Combine" value={op} options={ops} onChange={setOp} />
        {op === "smooth" ? <Slider label="Radius k" value={k} min={0} max={100} onChange={setK} format={(v) => `${v} px`} /> : null}
        <Button pressed={parts} onClick={() => setParts((v) => !v)}>
          Show a and b
        </Button>
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Field at the probe" value={`${signed(f)} px`} />
        <Readout label="Nearest edge, measured" value={near ? `${signed(truth)} px` : ""} />
        <Readout label="Field against edge" value={verdict} />
        <Readout label="a and b at the probe" value={`${signed(fa)} · ${signed(fb)}`} />
      </div>

      <Hint>
        Drag the probe, or the crosses at the centres of a and b. The measured edge is found from the drawn outline itself, the nearest point on its segments refined on a quarter pixel grid, so it shows where the field is a true distance and where it is only a bound.
      </Hint>
    </div>
  );
}
