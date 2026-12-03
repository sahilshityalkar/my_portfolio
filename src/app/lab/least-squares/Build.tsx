"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { clamp, useCanvasSize, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Slider } from "@/lab/ui";
import { fit, round1, START, sumSquares, XMAX, YMAX, type Pt } from "./fit";

type P = Pt & { id: number };
const MAX_POINTS = 24;
const PAD = { l: 30, r: 22, t: 22, b: 30 };
const seeded = (): P[] => START.map((p, i) => ({ ...p, id: i + 1 }));

/** Where the plane sits in the canvas: one scale for both axes, centred in the space left by the axis labels. */
function geom(w: number, h: number) {
  const aw = w - PAD.l - PAD.r;
  const ah = h - PAD.t - PAD.b;
  const s = Math.min(aw / XMAX, ah / YMAX);
  const ox = PAD.l + (aw - XMAX * s) / 2;
  const oy = PAD.t + (ah - YMAX * s) / 2;
  return { s, ox, oy, X: (x: number) => ox + x * s, Y: (y: number) => oy + (YMAX - y) * s };
}

const f2 = (v: number) => v.toFixed(2);
const signed = (v: number, d = 2) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(d)}`;
const equation = (m: number, c: number) => `y = ${f2(m)}x ${c >= 0 ? "+" : "−"} ${f2(Math.abs(c))}`;

/** A label on a paper ground, kept inside the canvas. */
function tag(ctx: CanvasRenderingContext2D, t: Tokens, text: string, x: number, y: number, w: number, h: number, color: string) {
  const tw = ctx.measureText(text).width;
  const lx = clamp(x, 3, w - tw - 3);
  const ly = clamp(y, 12, h - 4);
  ctx.fillStyle = t.paper2;
  ctx.fillRect(lx - 3, ly - 10, tw + 6, 14);
  ctx.fillStyle = color;
  ctx.fillText(text, lx, ly);
}

export default function Build() {
  const [pts, setPts] = useState<P[]>(seeded);
  const [sel, setSel] = useState<number | null>(null);
  const [tilt, setTilt] = useState(0);
  const [lift, setLift] = useState(0);
  const [nextId, setNextId] = useState(START.length + 1);
  const tokens = useTokens();
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);
  const drag = useRef<number | null>(null);
  const buttons = useRef(new Map<number, HTMLButtonElement>());

  const best = useMemo(() => fit(pts), [pts]);
  // your line: the fitted one turned about the mean point and lifted
  const line = useMemo(() => (best ? { slope: best.slope + tilt, intercept: best.intercept - tilt * best.mx + lift } : null), [best, tilt, lift]);
  const offFit = tilt !== 0 || lift !== 0;
  const residuals = useMemo(() => (line ? pts.map((p) => p.y - (line.slope * p.x + line.intercept)) : []), [pts, line]);
  const areas = residuals.map((r) => r * r);
  const total = line ? sumSquares(pts, line.slope, line.intercept) : 0;
  const biggest = areas.length ? areas.indexOf(Math.max(...areas)) : -1;
  const byX = useMemo(() => [...pts].sort((a, b) => a.x - b.x || a.id - b.id), [pts]);
  const selIndex = sel === null ? -1 : pts.findIndex((p) => p.id === sel);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens) return;
    const { w, h, dpr } = size;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.font = `10px ${tokens.mono}`;
    ctx.lineWidth = 1;
    const { s, X, Y } = geom(w, h);

    // grid: every unit, labelled every two (every one when there is room)
    const every = s > 44 ? 1 : 2;
    ctx.fillStyle = tokens.ink3;
    for (let x = 0; x <= XMAX; x++) {
      const px = Math.round(X(x)) + 0.5;
      ctx.strokeStyle = x === 0 ? tokens.ruleStrong : tokens.rule;
      ctx.beginPath();
      ctx.moveTo(px, Y(YMAX));
      ctx.lineTo(px, Y(0) + (x % every ? 0 : 4));
      ctx.stroke();
      if (x % every === 0) {
        ctx.textAlign = "center";
        ctx.fillText(String(x), px, Y(0) + 16);
      }
    }
    for (let y = 0; y <= YMAX; y++) {
      const py = Math.round(Y(y)) + 0.5;
      ctx.strokeStyle = y === 0 ? tokens.ruleStrong : tokens.rule;
      ctx.beginPath();
      ctx.moveTo(X(0) - (y % every ? 0 : 4), py);
      ctx.lineTo(X(XMAX), py);
      ctx.stroke();
      if (y % every === 0) {
        ctx.textAlign = "right";
        ctx.fillText(String(y), X(0) - 7, py + 3.5);
      }
    }
    // axis names at the ends of the axes
    ctx.fillStyle = tokens.ink2;
    ctx.textAlign = "left";
    ctx.fillText("X", X(XMAX) + 8, Y(0) + 3.5);
    ctx.textAlign = "center";
    ctx.fillText("Y", X(0), Y(YMAX) - 9);

    ctx.save();
    ctx.beginPath();
    ctx.rect(X(0), Y(YMAX), XMAX * s, YMAX * s);
    ctx.clip();

    // boxes the MEAN label should keep clear of, in canvas pixels
    const busy: { x0: number; y0: number; x1: number; y1: number }[] = [];
    const areaTags: { text: string; x: number; y: number }[] = [];
    if (best && line) {
      // the squares, built on each residual and turned toward the open side
      pts.forEach((p, i) => {
        const r = residuals[i]!;
        const side = Math.abs(r);
        if (side < 1e-6) return;
        const yHat = p.y - r;
        const dir = p.x + side <= XMAX ? 1 : -1;
        const x0 = X(p.x);
        const x1 = X(p.x + dir * side);
        const yA = Y(p.y);
        const yB = Y(yHat);
        const on = p.id === sel || i === biggest;
        busy.push({ x0: Math.min(x0, x1), y0: Math.min(yA, yB), x1: Math.max(x0, x1), y1: Math.max(yA, yB) });
        ctx.globalAlpha = p.id === sel ? 0.24 : 0.12;
        ctx.fillStyle = tokens.mark;
        ctx.fillRect(Math.min(x0, x1), Math.min(yA, yB), Math.abs(x1 - x0), Math.abs(yB - yA));
        ctx.globalAlpha = on ? 1 : 0.7;
        ctx.strokeStyle = tokens.mark;
        ctx.strokeRect(Math.min(x0, x1) + 0.5, Math.min(yA, yB) + 0.5, Math.abs(x1 - x0), Math.abs(yB - yA));
        ctx.globalAlpha = 1;
        // the area, written in the square when it fits (set after every square is drawn)
        if (side * s >= 34) areaTags.push({ text: f2(r * r), x: (x0 + x1) / 2, y: (yA + yB) / 2 });
      });
      ctx.textAlign = "left";
      for (const a of areaTags) {
        const tw = ctx.measureText(a.text).width;
        ctx.fillStyle = tokens.paper2;
        ctx.globalAlpha = 0.85;
        ctx.fillRect(a.x - tw / 2 - 2, a.y - 6, tw + 4, 12);
        ctx.globalAlpha = 1;
        ctx.fillStyle = tokens.mark;
        ctx.fillText(a.text, a.x - tw / 2, a.y + 3.5);
      }

      const drawLine = (m: number, c: number, color: string, width: number, dash: number[]) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.setLineDash(dash);
        ctx.beginPath();
        ctx.moveTo(X(0), Y(c));
        ctx.lineTo(X(XMAX), Y(m * XMAX + c));
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.lineWidth = 1;
      };
      if (offFit) drawLine(best.slope, best.intercept, tokens.ink3, 1, [5, 4]);
      drawLine(line.slope, line.intercept, tokens.ink, 1.75, []);

      // residuals, point to line
      ctx.strokeStyle = tokens.mark;
      ctx.lineWidth = 1.5;
      pts.forEach((p, i) => {
        const x = Math.round(X(p.x)) + 0.5;
        ctx.beginPath();
        ctx.moveTo(x, Y(p.y));
        ctx.lineTo(x, Y(p.y - residuals[i]!));
        ctx.stroke();
      });
      ctx.lineWidth = 1;

      // the mean point, which the least squares line always passes through
      const cx = X(best.mx);
      const cy = Y(best.my);
      ctx.strokeStyle = tokens.ink2;
      ctx.beginPath();
      ctx.moveTo(cx - 6, cy);
      ctx.lineTo(cx + 6, cy);
      ctx.moveTo(cx, cy - 6);
      ctx.lineTo(cx, cy + 6);
      ctx.stroke();
    }

    // points
    pts.forEach((p) => {
      ctx.beginPath();
      ctx.arc(X(p.x), Y(p.y), p.id === sel ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fillStyle = tokens.paper2;
      ctx.fill();
      ctx.strokeStyle = p.id === sel ? tokens.mark : tokens.ink;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.lineWidth = 1;
    });
    ctx.restore();

    // labels: the equation by the line's right end, the mean by its cross
    if (best && line) {
      // the equations, in the corner of the plane under the line, where the sample leaves room
      ctx.textAlign = "left";
      const rows = [{ text: `${offFit ? "YOUR LINE" : "LEAST SQUARES"}  ${equation(line.slope, line.intercept)}`, color: tokens.ink }];
      if (offFit) rows.push({ text: `LEAST SQUARES  ${equation(best.slope, best.intercept)}`, color: tokens.ink3 });
      // on a phone the plane is too small to share: the readouts carry the equations there
      if (w >= 480) rows.forEach((r, k) => {
        const tw = ctx.measureText(r.text).width;
        tag(ctx, tokens, r.text, X(XMAX) - tw - 8, Y(0) - 10 - (rows.length - 1 - k) * 16, w, h, r.color);
      });
      // the mean's label goes in whichever corner of its cross covers the least: squares, points and the line
      const cx = X(best.mx);
      const cy = Y(best.my);
      const tw = ctx.measureText("MEAN").width;
      const lineY = (px: number) => Y(line.slope * ((px - X(0)) / s) + line.intercept);
      const cost = (lx: number, ly: number) => {
        const box = { x0: lx - 3, y0: ly - 10, x1: lx + tw + 3, y1: ly + 4 };
        let c = 0;
        for (const b of busy) c += Math.max(0, Math.min(box.x1, b.x1) - Math.max(box.x0, b.x0)) * Math.max(0, Math.min(box.y1, b.y1) - Math.max(box.y0, b.y0));
        for (const p of pts) if (X(p.x) > box.x0 - 6 && X(p.x) < box.x1 + 6 && Y(p.y) > box.y0 - 6 && Y(p.y) < box.y1 + 6) c += 400;
        for (let px = box.x0; px <= box.x1; px += 2) if (lineY(px) > box.y0 - 2 && lineY(px) < box.y1 + 2) c += 40;
        return c;
      };
      const spots = [
        [cx + 9, cy + 15],
        [cx - 9 - tw, cy + 15],
        [cx + 9, cy - 8],
        [cx - 9 - tw, cy - 8],
        [cx - tw / 2, cy + 22],
        [cx - tw / 2, cy - 14],
      ] as const;
      let pick = spots[0];
      let low = Infinity;
      for (const sp of spots) {
        const c = cost(sp[0], sp[1]);
        if (c < low) {
          low = c;
          pick = sp;
        }
      }
      tag(ctx, tokens, "MEAN", pick[0], pick[1], w, h, tokens.ink2);
    } else {
      ctx.textAlign = "left";
      const msg = pts.length < 2 ? "A LINE NEEDS TWO POINTS: CLICK TO ADD" : "EVERY POINT HAS THE SAME X: NO SLOPE";
      tag(ctx, tokens, msg, X(XMAX / 2) - ctx.measureText(msg).width / 2, Y(YMAX / 2), w, h, tokens.ink2);
    }
  }, [size, tokens, pts, sel, best, line, offFit, residuals, biggest]);

  // pointer: press a point to drag it, press the empty plane to add one there
  const local = (e: PointerEvent<HTMLCanvasElement>) => {
    const rc = e.currentTarget.getBoundingClientRect();
    const g = geom(rc.width, rc.height);
    const px = e.clientX - rc.left;
    const py = e.clientY - rc.top;
    return { px, py, g, x: (px - g.ox) / g.s, y: YMAX - (py - g.oy) / g.s };
  };
  const place = (id: number, x: number, y: number) =>
    setPts((ps) => ps.map((p) => (p.id === id ? { ...p, x: clamp(round1(x), 0, XMAX), y: clamp(round1(y), 0, YMAX) } : p)));
  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const { px, py, g, x, y } = local(e);
    const reach = e.pointerType === "touch" ? 22 : 12;
    let hit: P | null = null;
    let hd = reach;
    for (const p of pts) {
      const d = Math.hypot(g.X(p.x) - px, g.Y(p.y) - py);
      if (d < hd) {
        hd = d;
        hit = p;
      }
    }
    if (hit) {
      drag.current = hit.id;
      setSel(hit.id);
    } else {
      if (x < 0 || x > XMAX || y < 0 || y > YMAX || pts.length >= MAX_POINTS) return;
      const id = nextId;
      setNextId(id + 1);
      setPts((ps) => [...ps, { id, x: round1(x), y: round1(y) }]);
      setSel(id);
      drag.current = id;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (drag.current === null) return;
    const { x, y } = local(e);
    place(drag.current, x, y);
  };
  const onUp = () => {
    drag.current = null;
  };

  const remove = (id: number) => {
    const at = byX.findIndex((p) => p.id === id);
    const neighbour = byX[at + 1] ?? byX[at - 1];
    setPts((ps) => ps.filter((p) => p.id !== id));
    setSel(neighbour ? neighbour.id : null);
    if (neighbour) requestAnimationFrame(() => buttons.current.get(neighbour.id)?.focus());
  };
  const add = () => {
    if (pts.length >= MAX_POINTS) return;
    // a new point in the widest gap along x, on the current line, a little off it
    const xs = [0, ...byX.map((p) => p.x), XMAX];
    let gx = XMAX / 2;
    let gap = 0;
    for (let i = 1; i < xs.length; i++) {
      if (xs[i]! - xs[i - 1]! > gap) {
        gap = xs[i]! - xs[i - 1]!;
        gx = (xs[i]! + xs[i - 1]!) / 2;
      }
    }
    const gy = line ? line.slope * gx + line.intercept + (nextId % 2 ? 0.8 : -0.8) : YMAX / 2;
    const id = nextId;
    setNextId(id + 1);
    setPts((ps) => [...ps, { id, x: round1(gx), y: clamp(round1(gy), 0, YMAX) }]);
    setSel(id);
    requestAnimationFrame(() => buttons.current.get(id)?.focus());
  };
  const onKey = (p: P) => (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      remove(p.id);
      return;
    }
    const step = e.shiftKey ? 0.5 : 0.1;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    const mv = moves[e.key];
    if (!mv) return;
    e.preventDefault();
    place(p.id, p.x + mv[0], p.y + mv[1]);
  };

  const reset = () => {
    setPts(seeded());
    setSel(null);
    setTilt(0);
    setLift(0);
    setNextId(START.length + 1);
  };
  const changed = offFit || pts.length !== START.length || pts.some((p, i) => p.x !== START[i]?.x || p.y !== START[i]?.y);

  const g = size ? geom(size.w, size.h) : null;
  const selP = selIndex >= 0 ? pts[selIndex]! : null;
  // the strip under the plane: each square's area laid end to end
  const scale = best ? Math.max(total * 1.04, best.sse * 2, 1e-9) : 1;

  return (
    <div className="space-y-8">
      <div className="grid gap-8 lg:grid-cols-12">
        <figure className="border border-rule bg-paper-2 lg:col-span-8">
          <div className="relative">
            <canvas
              ref={canvas}
              className="block aspect-[4/3] w-full touch-none sm:aspect-[3/2]"
              role="img"
              aria-label={
                best && line
                  ? `${pts.length} sample points with ${offFit ? "your line" : "the least squares line"}, ${equation(line.slope, line.intercept)}. Each point's vertical distance to the line is drawn as a square; the squares add up to ${f2(total)}${offFit ? `, against ${f2(best.sse)} for the least squares line` : ", the smallest total any straight line can reach"}.`
                  : `${pts.length} sample points and no line: a line needs at least two points with different x.`
              }
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
            />
            {g
              ? byX.map((p) => {
                  const i = pts.indexOf(p);
                  const r = residuals[i];
                  return (
                    <button
                      key={p.id}
                      ref={(el) => {
                        if (el) buttons.current.set(p.id, el);
                        else buttons.current.delete(p.id);
                      }}
                      type="button"
                      onKeyDown={onKey(p)}
                      onFocus={() => setSel(p.id)}
                      aria-label={`Point at x ${p.x.toFixed(1)}, y ${p.y.toFixed(1)}${r !== undefined ? `, residual ${signed(r)}, square ${f2(r * r)}` : ""}. Arrow keys move it, Shift for bigger steps, Delete removes it.`}
                      className="pointer-events-none absolute size-5 -translate-x-1/2 -translate-y-1/2"
                      style={{ left: g.X(p.x), top: g.Y(p.y) }}
                    />
                  );
                })
              : null}
          </div>
          <div className="border-t border-rule px-4 py-3">
            <div className="t-meta flex justify-between gap-3 text-ink-3">
              <span>Total area of the squares</span>
              <span className="tabular-nums text-mark">{best ? f2(total) : "none"}</span>
            </div>
            <div className="relative mt-2 h-4 border border-rule bg-paper" aria-hidden="true">
              <div className="flex h-full">
                {best
                  ? pts.map((p, i) => (
                      <span
                        key={p.id}
                        className={`h-full border-r border-mark ${p.id === sel ? "bg-mark opacity-50" : "bg-(--mark-soft)"}`}
                        style={{ width: `${(areas[i]! / scale) * 100}%` }}
                      />
                    ))
                  : null}
              </div>
              {best ? <span className="absolute -inset-y-1 w-px bg-ink" style={{ left: `${(best.sse / scale) * 100}%` }} /> : null}
            </div>
            <p className="t-meta mt-2 text-ink-3">
              One segment per point, end to end. The upright rule is the least squares total{best ? `, ${f2(best.sse)}` : ""}.
            </p>
          </div>
          <figcaption className="t-meta flex flex-wrap gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-ink-3">
            <span>Sample data</span>
            <span className="flex items-center gap-2">
              <span aria-hidden="true" className="inline-block h-0.5 w-5 bg-ink" />
              {offFit ? "Your line" : "Least squares line"}
            </span>
            {offFit ? (
              <span className="flex items-center gap-2">
                <span aria-hidden="true" className="inline-block h-0 w-5 border-t border-dashed border-ink-3" />
                Least squares line
              </span>
            ) : null}
            <span className="flex items-center gap-2">
              <span aria-hidden="true" className="inline-block size-2.5 border border-mark bg-(--mark-soft)" />
              Residual squared
            </span>
          </figcaption>
        </figure>

        <div className="grid content-start gap-6 sm:grid-cols-2 lg:col-span-4 lg:grid-cols-1">
          <Readout label={offFit ? "Your line" : "Least squares line"} value={line ? equation(line.slope, line.intercept) : "none"} />
          <Readout
            label="Sum of squares"
            value={
              best
                ? !offFit
                  ? `${f2(total)}, the least possible`
                  : best.sse < 1e-9
                    ? `${f2(total)}, against 0.00 for the least`
                    : `${f2(total)}, ${signed(((total - best.sse) / best.sse) * 100, 1)}% over the least`
                : "none"
            }
            live
          />
          <Readout
            label="R², share of the spread in y explained"
            value={best ? (best.sst < 1e-9 ? "undefined, every y is equal" : f2(offFit ? 1 - total / best.sst : best.r2)) : "none"}
          />
          <Readout
            label="Largest square"
            value={biggest >= 0 && total > 0 ? `${f2(areas[biggest]!)} at (${pts[biggest]!.x.toFixed(1)}, ${pts[biggest]!.y.toFixed(1)}), ${Math.round((areas[biggest]! / total) * 100)}% of the total` : "none"}
          />
          <Readout
            label="Selected point"
            value={selP ? `(${selP.x.toFixed(1)}, ${selP.y.toFixed(1)})${line ? `, residual ${signed(residuals[selIndex]!)}, square ${f2(areas[selIndex]!)}` : ""}` : "none"}
          />
        </div>
      </div>

      <Controls label="Line and points">
        <Slider label="Turn the line" value={tilt} min={-0.6} max={0.6} step={0.02} onChange={setTilt} format={(v) => `${signed(v)} slope`} width="w-48" />
        <Slider label="Lift the line" value={lift} min={-2} max={2} step={0.05} onChange={setLift} format={(v) => signed(v)} width="w-48" />
        <Button
          onClick={() => {
            setTilt(0);
            setLift(0);
          }}
          disabled={!offFit}
        >
          Back to least squares
        </Button>
        <Button onClick={add} disabled={pts.length >= MAX_POINTS}>
          Add a point
        </Button>
        <Button onClick={() => sel !== null && remove(sel)} disabled={selP === null}>
          Remove selected
        </Button>
        <Button onClick={reset} disabled={!changed}>
          Reset
        </Button>
      </Controls>

      <Hint>
        Click the plane to add a point, drag a point to move it. Tab to a point to move it with the arrow keys, Delete removes it. Up to {MAX_POINTS} points.
      </Hint>
    </div>
  );
}
