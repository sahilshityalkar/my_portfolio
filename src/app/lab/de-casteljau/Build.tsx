"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { clamp, useCanvasSize, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import { arcLength, chord, construct, dist, lengthTo, nearestT, point, polygon, split, tAtLength, velocity, type Cubic, type Pt } from "./bezier";

type Ticks = "t" | "length" | "none";
const tickOptions = [
  { value: "t", label: "Every 0.1 of t" },
  { value: "length", label: "Every tenth of the length" },
  { value: "none", label: "None" },
] as const satisfies readonly { value: Ticks; label: string }[];

/** The sample curve, as fractions of the stage: a short first handle, so the point starts slowly and t runs ahead of length. */
const START: Cubic = [
  { x: 0.08, y: 0.84 },
  { x: 0.1, y: 0.7 },
  { x: 0.55, y: 0.04 },
  { x: 0.92, y: 0.8 },
];
const START_T = 0.4;
const FALLBACK = { w: 1000, h: 480 };
const NAMES = ["P0", "P1", "P2", "P3"];

const fx = (v: number, d = 1) => v.toFixed(d);

/** A small label with a paper ground, kept inside the stage. */
function tag(ctx: CanvasRenderingContext2D, t: Tokens, text: string, x: number, y: number, w: number, h: number, color: string) {
  const tw = ctx.measureText(text).width;
  const lx = clamp(x, 4, w - tw - 4);
  const ly = clamp(y, 12, h - 5);
  ctx.fillStyle = t.paper2;
  ctx.fillRect(lx - 2, ly - 10, tw + 4, 13);
  ctx.fillStyle = color;
  ctx.fillText(text, lx, ly);
}

export default function Build() {
  const [pts, setPts] = useState<Cubic>(START);
  const [t, setT] = useState(START_T);
  const [ticks, setTicks] = useState<Ticks>("t");
  const [halves, setHalves] = useState(false);
  const [sel, setSel] = useState<number | null>(null);
  const tokens = useTokens();
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);
  const drag = useRef<number | "t" | null>(null);

  const W = size?.w ?? FALLBACK.w;
  const H = size?.h ?? FALLBACK.h;
  const P = useMemo(() => pts.map((p) => ({ x: p.x * W, y: p.y * H })) as Cubic, [pts, W, H]);
  const total = useMemo(() => arcLength(P), [P]);
  const sNow = useMemo(() => lengthTo(P, t), [P, t]);
  const tickTs = useMemo(() => {
    if (ticks === "none") return [];
    const ks = Array.from({ length: 9 }, (_, k) => (k + 1) / 10);
    return ticks === "t" ? ks : ks.map((f) => tAtLength(P, f * total.length));
  }, [P, ticks, total.length]);
  const { b } = construct(P, t);
  const v = velocity(P, t);
  const speed = Math.hypot(v.x, v.y);
  const share = total.length ? sNow / total.length : 0;

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens) return;
    const { w, h, dpr } = size;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.font = `10px ${tokens.mono}`;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const { q, r, b } = construct(P, t);
    const line = (pts: Pt[], color: string, width: number, dash: number[] = []) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      ctx.beginPath();
      pts.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
      ctx.setLineDash([]);
    };
    const curve = (C: Cubic, color: string, width: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(C[0].x, C[0].y);
      ctx.bezierCurveTo(C[1].x, C[1].y, C[2].x, C[2].y, C[3].x, C[3].y);
      ctx.stroke();
    };
    const dot = (p: Pt, rad: number, fill: string, stroke?: string) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }
    };

    // the curve, split at t: the part already traced in pencil
    const [left, right] = split(P, t);
    curve(right, tokens.ink, 1.75);
    curve(left, tokens.mark, 2.25);

    // ticks across the curve
    tickTs.forEach((tt, k) => {
      const p = point(P, tt);
      const d = velocity(P, tt);
      const m = Math.hypot(d.x, d.y) || 1;
      const nx = -d.y / m;
      const ny = d.x / m;
      ctx.strokeStyle = tokens.ink2;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(p.x - nx * 6, p.y - ny * 6);
      ctx.lineTo(p.x + nx * 6, p.y + ny * 6);
      ctx.stroke();
      // the middle tick says what it is, half of t or half of the length, unless B is standing on it
      if (k === 4 && dist(p, b) > 60) {
        const c = (P[0].x + P[1].x + P[2].x + P[3].x) / 4;
        const cyy = (P[0].y + P[1].y + P[2].y + P[3].y) / 4;
        const s = nx * (c - p.x) + ny * (cyy - p.y) > 0 ? -1 : 1;
        const text = ticks === "t" ? "t 0.5" : "half length";
        const tw = ctx.measureText(text).width;
        tag(ctx, tokens, text, p.x + s * nx * 18 - tw / 2, p.y + s * ny * 18 + 3.5, w, h, tokens.ink2);
      }
    });

    // the construction: control polygon, then each level between the points of the one before
    line(P, tokens.ink3, 1);
    line(q, tokens.ink2, 1);
    // the last level is the tangent at B; run it on a little either way
    const ext = (a: Pt, c: Pt, k: number): Pt => ({ x: a.x + (c.x - a.x) * k, y: a.y + (c.y - a.y) * k });
    line([ext(r[1], r[0], 1.25), ext(r[0], r[1], 1.25)], tokens.ink, 1, [3, 3]);
    line(r, tokens.ink, 1.25);
    if (halves) {
      line(left, tokens.mark, 2.5);
      line(right, tokens.ink, 2.5);
    }

    // points
    P.forEach((p, k) => dot(p, k === sel ? 7 : 5.5, tokens.paper2, k === sel ? tokens.mark : tokens.ink));
    q.forEach((p) => dot(p, 3.5, tokens.ink2));
    r.forEach((p) => dot(p, 3.5, tokens.ink));
    dot(b, 5.5, tokens.mark);

    // labels, set off from each point away from the middle of the drawing
    const cx = (P[0].x + P[1].x + P[2].x + P[3].x) / 4;
    const cy = (P[0].y + P[1].y + P[2].y + P[3].y) / 4;
    const label = (p: Pt, text: string, color: string, gap = 10) => {
      const dx = p.x - cx;
      const dy = p.y - cy;
      const m = Math.hypot(dx, dy) || 1;
      const tw = ctx.measureText(text).width;
      const ly = p.y + (dy / m) * gap + 3.5 + (dy > 0 ? 4 : -2);
      // no room above or below a point near the top or bottom edge: set the label beside it instead
      if (ly < 12 || ly > h - 5) {
        const side = p.x + gap + tw < w - 4 ? 1 : -1;
        tag(ctx, tokens, text, side > 0 ? p.x + gap : p.x - gap - tw, p.y + 3.5, w, h, color);
        return;
      }
      tag(ctx, tokens, text, p.x + (dx / m) * gap - tw / 2 + (dx / m) * (tw / 2), ly, w, h, color);
    };
    P.forEach((p, k) => label(p, NAMES[k]!, tokens.ink, 12));
    q.forEach((p, k) => label(p, `Q${k}`, tokens.ink2));
    r.forEach((p, k) => label(p, `R${k}`, tokens.ink));
    // B: beside the point, on the side away from the tangent's normal toward the middle
    const vn = velocity(P, t);
    const vm = Math.hypot(vn.x, vn.y) || 1;
    let nx = -vn.y / vm;
    let ny = vn.x / vm;
    if (nx * (cx - b.x) + ny * (cy - b.y) > 0) {
      nx = -nx;
      ny = -ny;
    }
    const bt = `B(${t.toFixed(2)})`;
    const btw = ctx.measureText(bt).width;
    tag(ctx, tokens, bt, b.x + nx * 16 - btw / 2 + nx * (btw / 2), b.y + ny * 16 + 3.5, w, h, tokens.mark);
  }, [size, tokens, P, t, tickTs, ticks, halves, sel]);

  const at = (e: PointerEvent<HTMLCanvasElement>) => {
    const rc = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rc.left, y: e.clientY - rc.top, fw: rc.width, fh: rc.height };
  };
  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const p = at(e);
    const reach = e.pointerType === "touch" ? 24 : 14;
    let hit = -1;
    let hd = reach;
    P.forEach((c, k) => {
      const d = dist(c, p);
      if (d < hd) {
        hd = d;
        hit = k;
      }
    });
    if (hit >= 0) {
      drag.current = hit;
      setSel(hit);
    } else {
      const n = nearestT(P, p);
      if (n.d > reach * 1.5) return;
      drag.current = "t";
      setT(Math.round(n.t * 1000) / 1000);
    }
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    if (d === null) return;
    const p = at(e);
    if (d === "t") setT(Math.round(nearestT(P, p).t * 1000) / 1000);
    else moveTo(d, p.x / p.fw, p.y / p.fh);
  };
  const onUp = () => {
    // a point picked up by the pointer is let go; one focused from the keyboard stays marked until it loses focus
    if (typeof drag.current === "number" && !(document.activeElement instanceof HTMLButtonElement && document.activeElement.dataset.point === String(drag.current))) setSel(null);
    drag.current = null;
  };
  const moveTo = (k: number, x: number, y: number) =>
    setPts((s) => s.map((p, i) => (i === k ? { x: clamp(x, 0.01, 0.99), y: clamp(y, 0.02, 0.98) } : p)) as Cubic);
  const onKey = (k: number) => (e: KeyboardEvent<HTMLButtonElement>) => {
    const step = e.shiftKey ? 0.05 : 0.01;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const mv = moves[e.key];
    if (!mv) return;
    e.preventDefault();
    moveTo(k, pts[k]!.x + mv[0], pts[k]!.y + mv[1]);
  };

  const changed = pts.some((p, k) => p.x !== START[k]!.x || p.y !== START[k]!.y);
  const ch = chord(P);
  const poly = polygon(P);

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="relative">
          <canvas
            ref={canvas}
            className="block h-[clamp(20rem,44vw,32rem)] w-full touch-none"
            role="img"
            aria-label={`A cubic Bézier curve with control points P0 to P3, and De Casteljau's construction at t = ${t.toFixed(2)}: three points Q on the control polygon, two points R between them, and B on the curve between those. The curve is ${fx(total.length)} pixels long; B is ${fx(sNow)} pixels along it, ${Math.round(share * 100)} percent of the length.${ticks === "t" ? " Ticks mark every 0.1 of t and are unevenly spaced." : ticks === "length" ? " Ticks mark every tenth of the length." : ""}`}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          />
          {pts.map((p, k) => (
            <button
              key={NAMES[k]}
              type="button"
              data-point={k}
              onKeyDown={onKey(k)}
              onFocus={() => setSel(k)}
              onBlur={() => setSel(null)}
              aria-label={`Control point ${NAMES[k]}, at ${Math.round(P[k]!.x)}, ${Math.round(P[k]!.y)} pixels. Arrow keys move it, Shift for bigger steps.`}
              className="pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
            />
          ))}
        </div>
        <figcaption className="t-meta flex flex-wrap gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-ink-3">
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-px w-5 bg-ink-3" />
            Control polygon
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-px w-5 bg-ink-2" />Q, the first level
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-px w-5 bg-ink" />R, the second level and the tangent at B
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-0.5 w-5 bg-mark" />
            The curve so far
          </span>
        </figcaption>
      </figure>

      <Controls label="Construction">
        <Slider label="t" value={t} min={0} max={1} step={0.01} onChange={setT} format={(v) => v.toFixed(2)} width="w-56" />
        <Select label="Ticks" value={ticks} options={tickOptions} onChange={setTicks} />
        <Button pressed={halves} onClick={() => setHalves((h) => !h)}>
          Show the two halves
        </Button>
        <Button onClick={() => setPts(START)} disabled={!changed}>
          Reset points
        </Button>
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6">
        <Readout label="B(t)" value={`${Math.round(b.x)}, ${Math.round(b.y)} px`} />
        <Readout label="Length to t" value={`${fx(sNow)} px`} />
        <Readout label="Share of length" value={`${(share * 100).toFixed(1)}% at t ${t.toFixed(2)}`} />
        <Readout label="Total length" value={`${fx(total.length)} px · ${total.pieces} pieces`} />
        <Readout label="Speed |B′(t)|" value={`${Math.round(speed)} px per unit t`} />
        <Readout label="Chord ≤ length ≤ polygon" value={`${Math.round(ch)} ≤ ${Math.round(total.length)} ≤ ${Math.round(poly)}`} />
      </div>

      <Hint>Drag the four control points, or drag along the curve to move t. Tab to a point to move it with the arrow keys.</Hint>
    </div>
  );
}
