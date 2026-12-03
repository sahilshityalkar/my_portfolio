"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Spring } from "@/lib/spring";
import { clamp, useCanvasSize, useFrame, useReducedMotion, useTokens, type CanvasSize, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Slider } from "@/lab/ui";
import { band, slope, unband } from "./band";

/** The sample pull shown on arrival, as a fraction of the panel width. */
const SAMPLE = 0.8;
/** The plot and the slider span pointer offsets up to this many panel widths. */
const SPAN = 3;
/** Critically damped (2 · sqrt(300) is 34.6): back to the edge without overshooting it. */
const RETURN = { stiffness: 300, damping: 35 };

type Mode = "held" | "drag" | "return" | "rest";

const px = (v: number) => `${Math.round(v) < 0 ? "−" : ""}${Math.abs(Math.round(v))}`;

function niceStep(span: number, n: number) {
  const raw = span / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}

/** Text on a knockout of the stage's paper, so it reads over rules and hatching. Honours the current textAlign. */
function label(ctx: CanvasRenderingContext2D, k: Tokens, text: string, x: number, y: number, colour: string, bg = k.paper2) {
  const tw = ctx.measureText(text).width;
  const left = ctx.textAlign === "center" ? x - tw / 2 : ctx.textAlign === "right" ? x - tw : x;
  ctx.fillStyle = bg;
  ctx.fillRect(left - 3, y - 9, tw + 6, 12);
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

/**
 * A horizontal dimension line from the panel edge `x0` to `x1`, ticked at
 * both ends. Past the canvas it stops at the edge with an arrow.
 */
function dimension(ctx: CanvasRenderingContext2D, k: Tokens, w: number, x0: number, x1: number, y: number, colour: string, text: string) {
  const dir = x1 >= x0 ? 1 : -1;
  const off = x1 > w || x1 < 0;
  const end = clamp(x1, 0.5, w - 0.5);
  ctx.strokeStyle = colour;
  ctx.fillStyle = colour;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x0, y + 0.5);
  ctx.lineTo(end, y + 0.5);
  ctx.stroke();
  for (const x of off ? [x0] : [x0, end]) {
    const xx = Math.round(clamp(x, 0.5, w - 0.5)) + (dir > 0 ? 0.5 : -0.5);
    ctx.beginPath();
    ctx.moveTo(xx, y - 4);
    ctx.lineTo(xx, y + 5);
    ctx.stroke();
  }
  if (off) {
    ctx.beginPath();
    ctx.moveTo(end, y + 0.5);
    ctx.lineTo(end - dir * 7, y - 3);
    ctx.lineTo(end - dir * 7, y + 4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.font = `10px ${k.mono}`;
  const tw = ctx.measureText(text).width;
  const len = Math.abs(end - x0);
  let tx: number;
  if (len > tw + 24) {
    ctx.textAlign = "center";
    tx = (x0 + end) / 2;
  } else if (dir > 0) {
    ctx.textAlign = "left";
    tx = Math.min(end + 8, w - tw - 4);
  } else {
    ctx.textAlign = "right";
    tx = Math.max(end - 8, tw + 4);
  }
  label(ctx, k, text, tx, y + 4, colour);
}

/** The panel: the sheet pulled past its edge, the hatched overscroll, and the two offsets dimensioned. */
function drawStage(el: HTMLCanvasElement, size: CanvasSize, k: Tokens, xPx: number, yPx: number) {
  const ctx = el.getContext("2d");
  if (!ctx) return;
  const { w, h, dpr } = size;
  const d = w;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.font = `10px ${k.mono}`;
  const top = 58;
  const bottom = h - 14;
  const edge = yPx >= 0 ? 0 : w; // the edge being pulled past
  const left = yPx; // the sheet's left side

  // the overscroll: the panel's empty back, hatched
  const gapA = Math.min(edge, edge + yPx);
  const gapB = Math.max(edge, edge + yPx);
  if (gapB - gapA > 0.5) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(gapA, top, gapB - gapA, bottom - top);
    ctx.clip();
    ctx.strokeStyle = k.rule;
    ctx.lineWidth = 1;
    for (let x = gapA - (bottom - top); x < gapB; x += 7) {
      ctx.beginPath();
      ctx.moveTo(x, bottom);
      ctx.lineTo(x + (bottom - top), top);
      ctx.stroke();
    }
    ctx.restore();
  }

  // the sheet, with a ruler in its own coordinates
  ctx.fillStyle = k.paper;
  ctx.fillRect(left, top, d, bottom - top);
  ctx.strokeStyle = k.ruleStrong;
  ctx.lineWidth = 1;
  ctx.strokeRect(Math.round(left) + 0.5, top + 0.5, d - 1, bottom - top - 1);
  ctx.strokeStyle = k.ink3;
  ctx.fillStyle = k.ink3;
  ctx.textAlign = "left";
  for (let s = 10; s < d; s += 10) {
    const x = Math.round(left + s) + 0.5;
    if (x < -1 || x > w + 1) continue;
    const len = s % 100 === 0 ? 11 : s % 50 === 0 ? 7 : 4;
    ctx.beginPath();
    ctx.moveTo(x, top + 1);
    ctx.lineTo(x, top + 1 + len);
    ctx.stroke();
    if (s % 100 === 0 && s + 30 < d) ctx.fillText(String(s), x + 3, top + 22);
  }
  ctx.fillStyle = k.ink2;
  ctx.fillText(w < 520 ? `SHEET · ${Math.round(d)} PX WIDE` : `SHEET · ${Math.round(d)} PX WIDE, THE PANEL'S WIDTH d`, left + 10, bottom - 11);

  // where the pointer is: dashed, from its dimension line down through the panel
  const xp = edge + xPx;
  if (Math.abs(xPx) > 0.5 && xp > 0 && xp < w) {
    ctx.strokeStyle = k.ink2;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(Math.round(xp) + 0.5, 22);
    ctx.lineTo(Math.round(xp) + 0.5, bottom);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (Math.abs(xPx) > 0.5) {
    dimension(ctx, k, w, edge, xp, 18, k.ink, `POINTER ${px(Math.abs(xPx))} PX`);
    dimension(ctx, k, w, edge, edge + yPx, 40, k.mark, `SHEET ${px(Math.abs(yPx))} PX`);
  } else {
    ctx.textAlign = "left";
    ctx.fillStyle = k.ink3;
    ctx.fillText(w < 420 ? "AT REST" : "AT REST · DRAG THE SHEET LEFT OR RIGHT", 10, 22);
  }
}

/** Sheet offset against pointer offset: the curve, its tangent at 0, the 1 : 1 line, the limit, and where the pull is now. */
function drawPlot(el: HTMLCanvasElement, size: CanvasSize, k: Tokens, d: number, c: number, xNow: number, released: number | null) {
  const ctx = el.getContext("2d");
  if (!ctx) return;
  const { w, h, dpr } = size;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (d <= 0) return;
  const narrow = w < 480;
  const pad = { l: 46, r: 14, t: 30, b: 32 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;
  const xMax = SPAN * d;
  const yMax = 1.15 * d;
  const X = (x: number) => pad.l + (x / xMax) * pw;
  const Y = (y: number) => pad.t + (1 - y / yMax) * ph;
  ctx.font = `10px ${k.mono}`;
  ctx.lineWidth = 1;

  const xs = niceStep(xMax, narrow ? 3 : 6);
  ctx.textAlign = "center";
  for (let v = 0; v <= xMax + 1e-6; v += xs) {
    const x = Math.round(X(v)) + 0.5;
    ctx.strokeStyle = v === 0 ? k.ruleStrong : k.rule;
    ctx.beginPath();
    ctx.moveTo(x, pad.t);
    ctx.lineTo(x, pad.t + ph);
    ctx.stroke();
    ctx.fillStyle = k.ink3;
    ctx.fillText(String(v), x, h - 12);
  }
  const ys = niceStep(yMax, narrow ? 3 : 4);
  ctx.textAlign = "right";
  for (let v = 0; v <= yMax + 1e-6; v += ys) {
    const y = Math.round(Y(v)) + 0.5;
    ctx.strokeStyle = v === 0 ? k.ruleStrong : k.rule;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(pad.l + pw, y);
    ctx.stroke();
    ctx.fillStyle = k.ink3;
    ctx.fillText(String(v), pad.l - 6, y + 3);
  }
  ctx.textAlign = "left";
  ctx.fillStyle = k.ink3;
  ctx.fillText("SHEET OFFSET, PX", 8, 14);
  ctx.textAlign = "right";
  ctx.fillText(narrow ? "POINTER, PX" : "POINTER OFFSET, PX", pad.l + pw, 14);

  ctx.save();
  ctx.beginPath();
  ctx.rect(pad.l, pad.t - 4, pw, ph + 4);
  ctx.clip();
  // the limit
  const yd = Math.round(Y(d)) + 0.5;
  ctx.strokeStyle = k.ruleStrong;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(pad.l, yd);
  ctx.lineTo(pad.l + pw, yd);
  ctx.stroke();
  // 1 : 1, no resistance
  ctx.strokeStyle = k.ink3;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(X(0), Y(0));
  ctx.lineTo(X(yMax), Y(yMax));
  ctx.stroke();
  // x · c, the tangent at 0: a fixed fraction, as many hand-written versions do it
  ctx.strokeStyle = k.ink2;
  ctx.setLineDash([1.5, 3]);
  ctx.lineWidth = 1.25;
  const tx = Math.min(xMax, yMax / c);
  ctx.beginPath();
  ctx.moveTo(X(0), Y(0));
  ctx.lineTo(X(tx), Y(tx * c));
  ctx.stroke();
  ctx.setLineDash([]);
  // the rubber band
  ctx.strokeStyle = k.mark;
  ctx.lineWidth = 1.75;
  ctx.beginPath();
  for (let i = 0; i <= 200; i++) {
    const x = (i / 200) * xMax;
    if (i) ctx.lineTo(X(x), Y(band(x, d, c)));
    else ctx.moveTo(X(x), Y(band(x, d, c)));
  }
  ctx.stroke();
  ctx.restore();

  // line names, each beside its own line where nothing else runs
  ctx.textAlign = "right";
  label(ctx, k, `LIMIT d = ${Math.round(d)}`, pad.l + pw - 4, yd - 7, k.ink2);
  ctx.textAlign = "left";
  const oneX = d * 0.45;
  label(ctx, k, "1 : 1", X(oneX) + 8, Y(oneX) + 4, k.ink3);
  const ta = Math.min(0.8 * xMax, (0.62 * yMax) / c);
  ctx.textAlign = "left";
  label(ctx, k, `x · ${c.toFixed(2)}, NO LIMIT`, X(ta) + 8, Y(ta * c) + 4, k.ink2);
  // under the curve, clear of it at the label's left end, where the curve is lowest
  const bandText = narrow ? `c = ${c.toFixed(2)}` : `RUBBER BAND, c = ${c.toFixed(2)}`;
  const bandLeft = X(xMax) - 4 - ctx.measureText(bandText).width;
  const xLeft = ((bandLeft - pad.l) / pw) * xMax;
  ctx.textAlign = "right";
  label(ctx, k, bandText, X(xMax) - 4, Y(band(xLeft, d, c)) + 17, k.mark);

  // half the limit is reached at x = d / c
  const half = d / c;
  if (half <= xMax) {
    const hx = Math.round(X(half)) + 0.5;
    const hy = Y(d / 2);
    ctx.strokeStyle = k.ink3;
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx, pad.t + ph);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = k.ink2;
    ctx.beginPath();
    ctx.arc(hx, hy, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.textAlign = "left";
    label(ctx, k, narrow ? "d / c" : `x = d / c, HALF OF d`, hx + 6, pad.t + ph - 6, k.ink2);
  }

  // the last release, hollow
  if (released !== null && Math.abs(released) > 0.5 && Math.abs(released) <= xMax) {
    const rx = X(Math.abs(released));
    const ry = Y(Math.abs(band(released, d, c)));
    ctx.strokeStyle = k.ink2;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(rx, ry, 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.textAlign = "right";
    label(ctx, k, "LET GO", rx - 7, ry - 7, k.ink2);
  }

  // now
  const a = Math.abs(xNow);
  if (a > 0.5) {
    const cx = X(Math.min(a, xMax));
    const cy = Y(Math.abs(band(a, d, c)));
    ctx.strokeStyle = k.mark;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx, pad.t + ph);
    ctx.moveTo(cx, cy);
    ctx.lineTo(pad.l, cy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = k.mark;
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();
    const text = `${px(a)} → ${px(Math.abs(band(a, d, c)))}`;
    // below the curve, which rises to the right: nothing else is drawn there
    const right = cx > pad.l + pw * 0.7;
    ctx.textAlign = right ? "right" : "left";
    label(ctx, k, text, cx + (right ? -8 : 8), cy + 17, k.mark);
  }
}

export default function Build() {
  const [u, setU] = useState(SAMPLE); // pointer offset as a fraction of the panel width
  const [c, setC] = useState(0.55);
  const [mode, setMode] = useState<Mode>("held");
  const [released, setReleased] = useState<number | null>(null); // pointer px at the last release
  const [touched, setTouched] = useState(false);
  const tokens = useTokens();
  const reduced = useReducedMotion();

  const stage = useRef<HTMLCanvasElement>(null);
  const plot = useRef<HTMLCanvasElement>(null);
  const stageSize = useCanvasSize(stage);
  const plotSize = useCanvasSize(plot);
  const d = stageSize?.w ?? 0;
  const dShown = d || 400;

  const xPx = u * d;
  const yPx = band(xPx, d || 1, c);

  useEffect(() => {
    if (stage.current && stageSize && tokens) drawStage(stage.current, stageSize, tokens, xPx, yPx);
  }, [stageSize, tokens, xPx, yPx]);
  useEffect(() => {
    if (plot.current && plotSize && tokens) drawPlot(plot.current, plotSize, tokens, d, c, xPx, released);
  }, [plotSize, tokens, d, c, xPx, released]);

  // letting go: the site's spring brings the sheet back to the edge. It runs while any part of the
  // experiment is on screen, so a Let go pressed below the stage still finishes.
  const root = useRef<HTMLDivElement>(null);
  const spring = useRef(new Spring(0, RETURN));
  useFrame(
    (dt) => {
      const s = spring.current;
      const moving = s.step(dt);
      // the engine rests at a hundredth of a pixel; a quarter pixel, slowing, already draws as 0
      if (!moving || !d || (Math.abs(s.value) < 0.25 && Math.abs(s.velocity) < 5)) {
        setU(0);
        setMode("rest");
        return false;
      }
      setU(unband(s.value, d, c) / d);
    },
    mode === "return",
    root,
  );
  const letGo = () => {
    if (!d) return;
    setTouched(true);
    setReleased(xPx);
    if (reduced || Math.abs(yPx) < 0.5) {
      setU(0);
      setMode("rest");
      return;
    }
    spring.current.snap(yPx);
    spring.current.target = 0;
    setMode("return");
  };

  const drag = useRef<{ id: number; x: number; u: number } | null>(null);
  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if ((e.pointerType === "mouse" && e.button !== 0) || !d) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    // picking up a sheet on its way back: start from the pointer offset that explains where it is
    drag.current = { id: e.pointerId, x: e.clientX, u };
    setTouched(true);
    setMode("drag");
  };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const g = drag.current;
    if (!g || g.id !== e.pointerId) return;
    setU(g.u + (e.clientX - g.x) / d);
  };
  const onUp = (e: PointerEvent<HTMLCanvasElement>) => {
    const g = drag.current;
    if (!g || g.id !== e.pointerId) return;
    drag.current = null;
    letGo();
  };

  const limit = Math.round(SPAN * dShown);
  const pull = (v: number) => {
    setTouched(true);
    setMode("held");
    setU(v / dShown);
  };

  /**
   * The one button never disables, so keyboard focus stays on it: Let go
   * while held, Catch while the sheet springs back (the keyboard's way to
   * grab it mid-return), Pull again at rest (back to the last pull).
   */
  const act = () => {
    if (mode === "return") {
      setTouched(true);
      setMode("held");
      return;
    }
    if (Math.abs(xPx) < 0.5) {
      setTouched(true);
      setMode("held");
      setU(released !== null && d && Math.abs(released) > 0.5 ? released / d : SAMPLE);
      return;
    }
    letGo();
  };

  const k = slope(xPx, d || 1, c);
  const side = xPx >= 0 ? "left" : "right";

  return (
    <div ref={root} className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <canvas
          ref={stage}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          className="block h-40 w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
          role="img"
          aria-label={
            Math.abs(xPx) > 0.5
              ? `A panel ${Math.round(d)} pixels wide. The pointer is ${Math.round(Math.abs(xPx))} pixels past its ${side} edge and the sheet has moved ${Math.round(Math.abs(yPx))} pixels.`
              : `A panel ${Math.round(d)} pixels wide with its sheet at rest. Drag the sheet left or right, or use the pointer offset slider.`
          }
        />
        <div className="grid border-t border-rule lg:grid-cols-[minmax(0,1fr)_15rem]">
          <canvas
            ref={plot}
            className="block h-[clamp(15rem,38vw,27rem)] w-full"
            role="img"
            aria-label={`Sheet offset against pointer offset for c ${c.toFixed(2)} and d ${Math.round(dShown)} pixels. The curve starts with slope ${c.toFixed(2)}, reaches half of d at ${Math.round(dShown / c)} pixels and never reaches d.${Math.abs(xPx) > 0.5 ? ` Now: pointer ${Math.round(Math.abs(xPx))} pixels, sheet ${Math.round(Math.abs(yPx))} pixels.` : ""}`}
          />
          <div className="grid grid-cols-2 content-start gap-6 border-t border-rule p-4 sm:grid-cols-4 lg:grid-cols-1 lg:border-l lg:border-t-0">
            <Readout label="Pointer offset" value={d ? `${px(xPx)} px` : "none"} />
            <Readout label="Sheet offset" value={d ? `${px(yPx)} px` : "none"} />
            <Readout label="Sheet px per pointer px" value={k.toFixed(3)} />
            <Readout label="Half the limit at pointer" value={d ? `${Math.round(d / c)} px` : "none"} />
          </div>
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          <span className="t-mono normal-case text-ink">sheet = (1 − 1 / (x · c / d + 1)) · d</span>, where <span className="normal-case">x</span> is the pointer&apos;s
          offset past the edge and <span className="normal-case">d</span> the panel width. Dotted: <span className="normal-case">x · c</span>, the same start with no
          limit. Dashed: 1 : 1, no resistance.
        </figcaption>
      </figure>

      <div className="space-y-4">
        <Controls label="Rubber band">
          <Slider label="Constant c" value={c} min={0.1} max={1} step={0.01} onChange={setC} format={(v) => v.toFixed(2)} />
          <Slider
            label="Pointer offset"
            value={clamp(Math.round(u * dShown), -limit, limit)}
            min={-limit}
            max={limit}
            step={1}
            onChange={pull}
            format={(v) => `${px(v)} px`}
            width="w-56"
          />
          <Button onClick={act}>{mode === "return" ? "Catch" : Math.abs(xPx) < 0.5 ? "Pull again" : "Let go"}</Button>
        </Controls>
        <Hint>
          {touched
            ? reduced
              ? "Reduced motion is on: letting go puts the sheet straight back at the edge."
              : "Grab the sheet while it springs back, or press Catch: the pull picks up from the pointer offset that explains where the sheet is."
            : `Shown: a sample pull of ${Math.round(SAMPLE * dShown)} px past the left edge, held. Drag the sheet past either edge, or use the slider and press Let go.`}
        </Hint>
      </div>
    </div>
  );
}
