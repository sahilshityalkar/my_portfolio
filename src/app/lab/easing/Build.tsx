"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { clamp, useCanvasSize, useFrame, useReducedMotion, useTokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import { bezier, character, type Curve } from "./bezier";

/** The progress range drawn: room for a curve to overshoot or back up. */
const LO = -0.5;
const HI = 1.5;
/** Equal slices of time marked on the curve and the rails. */
const STEPS = 20;
const HOLD_END = 600; // ms the sample rests at the end of a run
const HOLD_START = 250; // and at the start of the next

type Preset = "ease" | "linear" | "ease-in" | "ease-out" | "ease-in-out" | "quick-out" | "back-out" | "back-in" | "custom";
const presets: Record<Exclude<Preset, "custom">, Curve> = {
  ease: [0.25, 0.1, 0.25, 1],
  linear: [0, 0, 1, 1],
  "ease-in": [0.42, 0, 1, 1],
  "ease-out": [0, 0, 0.58, 1],
  "ease-in-out": [0.42, 0, 0.58, 1],
  "quick-out": [0.16, 1, 0.3, 1],
  "back-out": [0.175, 0.885, 0.32, 1.275],
  "back-in": [0.6, -0.28, 0.735, 0.045],
};
/** CSS keywords, so the output says `ease` when the curve is exactly ease. */
const keywords: Preset[] = ["ease", "linear", "ease-in", "ease-out", "ease-in-out"];
const presetOptions = [
  { value: "ease", label: "ease (the CSS default)" },
  { value: "linear", label: "linear" },
  { value: "ease-in", label: "ease-in" },
  { value: "ease-out", label: "ease-out" },
  { value: "ease-in-out", label: "ease-in-out" },
  { value: "quick-out", label: "Quick out" },
  { value: "back-out", label: "Back out (overshoots)" },
  { value: "back-in", label: "Back in (backs up first)" },
  { value: "custom", label: "Custom" },
] as const satisfies readonly { value: Preset; label: string }[];

const num = (v: number) => String(+v.toFixed(3));
const cssOf = (c: Curve) => `cubic-bezier(${c.map(num).join(", ")})`;

/** Where everything sits on the canvas, from its size alone. */
function layout(w: number, h: number) {
  const wide = w >= 580;
  const top = 30;
  const bottom = 36;
  const left = wide ? 40 : 34;
  const railGap = wide ? 30 : 24;
  const railStep = wide ? 44 : 40;
  const span = HI - LO;
  const speedH = 150;
  const U = Math.max(
    60,
    wide
      ? Math.min((h - top - bottom) / span, w * 0.58 - (left + railGap + railStep + 70))
      : Math.min(w - left - railGap - railStep - 36, (h - top - bottom - speedH - 24) / span),
  );
  // side by side, spare height is shared above and below instead of left at the foot
  const y0 = top + (wide ? Math.max(0, (h - top - bottom - span * U) / 2) : 0);
  const X = (t: number) => left + t * U;
  const Y = (p: number) => y0 + (HI - p) * U;
  const railA = X(1) + railGap;
  const railB = railA + railStep;
  const speed = wide
    ? { x0: railB + 74, x1: w - 16, y0: Y(HI), y1: Y(LO) }
    : { x0: left, x1: w - 16, y0: Y(LO) + bottom + 26, y1: h - 30 };
  return { wide, U, X, Y, railA, railB, speed };
}

export default function Build() {
  const [curve, setCurve] = useState<Curve>(presets.ease);
  const [preset, setPreset] = useState<Preset>("ease");
  const [duration, setDuration] = useState(1000);
  const [x, setX] = useState(0.5); // time, 0 to 1 of the duration
  // null: play unless the reader asked for reduced motion
  const [play, setPlay] = useState<boolean | null>(null);
  const [copied, setCopied] = useState(false);
  const tokens = useTokens();
  const reduced = useReducedMotion();
  // autoplay waits until the motion preference has been read, so a reduced
  // motion reader never sees even a few frames of it
  const [auto, setAuto] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setAuto(!matchMedia("(prefers-reduced-motion: reduce)").matches));
    return () => cancelAnimationFrame(id);
  }, []);
  const playing = play ?? (auto && !reduced);

  const b = useMemo(() => bezier(curve), [curve]);
  const ch = useMemo(() => character(curve), [curve]);
  const fn = cssOf(curve);
  const keyword = keywords.find((k) => presets[k as Exclude<Preset, "custom">].every((v, i) => v === curve[i]));
  const css = `transition: transform ${duration}ms ${keyword ?? fn};`;

  const choose = (p: Preset) => {
    setPreset(p);
    if (p !== "custom") setCurve(presets[p]);
  };
  const setHandle = (i: 0 | 1, hx: number, hy: number) => {
    setPreset("custom");
    const nx = Math.round(clamp(hx, 0, 1) * 100) / 100;
    const ny = Math.round(clamp(hy, LO, HI) * 100) / 100;
    setCurve((c) => (i === 0 ? [nx, ny, c[2], c[3]] : [c[0], c[1], nx, ny]));
  };

  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);
  const L = size ? layout(size.w, size.h) : null;

  // the drawing
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens) return;
    const { w, h, dpr } = size;
    const { X, Y, U, railA, railB, speed, wide } = layout(w, h);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const px = (v: number) => Math.round(v) + 0.5;
    ctx.font = `10px ${tokens.mono}`;
    ctx.lineWidth = 1;
    ctx.textBaseline = "alphabetic";

    // the room outside the unit square, then the square and its quarters
    ctx.strokeStyle = tokens.rule;
    ctx.setLineDash([2, 3]);
    ctx.strokeRect(px(X(0)), px(Y(HI)), Math.round(U), Math.round(Y(LO) - Y(HI)));
    ctx.setLineDash([]);
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(px(X(i / 4)), Y(0));
      ctx.lineTo(px(X(i / 4)), Y(1));
      ctx.moveTo(X(0), px(Y(i / 4)));
      ctx.lineTo(X(1), px(Y(i / 4)));
      ctx.stroke();
    }
    ctx.strokeStyle = tokens.ruleStrong;
    ctx.strokeRect(px(X(0)), px(Y(1)), Math.round(U), Math.round(U));
    // linear, for reference
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(X(0), Y(0));
    ctx.lineTo(X(1), Y(1));
    ctx.stroke();
    ctx.setLineDash([]);

    // axes
    ctx.fillStyle = tokens.ink3;
    ctx.textAlign = "right";
    for (const v of [LO, 0, 0.5, 1, HI]) ctx.fillText(String(v), X(0) - 7, Y(v) + 3.5);
    ctx.textAlign = "center";
    for (const v of [0, 0.25, 0.5, 0.75, 1]) ctx.fillText(String(v), X(v), Y(LO) + 15);
    ctx.fillText("TIME", X(0.5), Y(LO) + 29);
    ctx.textAlign = "left";
    ctx.fillText("PROGRESS", X(0) - 28, Y(HI) - 12);

    // handle arms
    const [x1, y1, x2, y2] = curve;
    ctx.strokeStyle = tokens.mark;
    ctx.beginPath();
    ctx.moveTo(X(0), Y(0));
    ctx.lineTo(X(x1), Y(y1));
    ctx.moveTo(X(1), Y(1));
    ctx.lineTo(X(x2), Y(y2));
    ctx.stroke();

    // the curve, by its parameter
    ctx.strokeStyle = tokens.ink;
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    for (let i = 0; i <= 240; i++) {
      const p = b.point(i / 240);
      if (i) ctx.lineTo(X(p.x), Y(p.y));
      else ctx.moveTo(X(p.x), Y(p.y));
    }
    ctx.stroke();
    ctx.lineWidth = 1;

    // equal slices of time: on the curve, and as ticks on both rails
    ctx.fillStyle = tokens.ink;
    for (let i = 0; i <= STEPS; i++) {
      const t = i / STEPS;
      ctx.beginPath();
      ctx.arc(X(t), Y(b.progress(t)), 2, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const [rx, eased] of [
      [railA, false],
      [railB, true],
    ] as const) {
      ctx.strokeStyle = tokens.rule;
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(px(rx), Y(HI));
      ctx.lineTo(px(rx), Y(LO));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = tokens.ruleStrong;
      ctx.beginPath();
      ctx.moveTo(px(rx), Y(0));
      ctx.lineTo(px(rx), Y(1));
      ctx.stroke();
      ctx.strokeStyle = eased ? tokens.ink : tokens.ink3;
      ctx.beginPath();
      for (let i = 0; i <= STEPS; i++) {
        const y = px(Y(eased ? b.progress(i / STEPS) : i / STEPS));
        ctx.moveTo(rx - 5, y);
        ctx.lineTo(rx + 5, y);
      }
      ctx.stroke();
      ctx.fillStyle = eased ? tokens.ink : tokens.ink3;
      ctx.textAlign = "center";
      ctx.fillText(eased ? "EASED" : "LINEAR", rx, Y(HI) - 12);
    }

    // now: the time, the progress it gives, carried across to the rails
    const yNow = b.progress(x);
    ctx.strokeStyle = tokens.mark;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(px(X(x)), Y(LO));
    ctx.lineTo(px(X(x)), Y(yNow));
    ctx.lineTo(railB, px(Y(yNow)));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = tokens.mark;
    ctx.beginPath();
    ctx.arc(X(x), Y(yNow), 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.textAlign = x > 0.5 ? "right" : "left";
    ctx.fillText(`t ${x.toFixed(2)}`, X(x) + (x > 0.5 ? -5 : 5), Y(LO) - 6);
    ctx.textAlign = "left";
    ctx.fillText(yNow.toFixed(2), railB + 9, Y(yNow) + 3.5);

    // handle coordinates beside the handles, wherever they cover the least:
    // each candidate spot is scored against the curve, the arms, the square's
    // edges, the axis labels and the other handle
    ctx.fillStyle = tokens.mark;
    ctx.textAlign = "left";
    const curvePts = Array.from({ length: 241 }, (_, i) => {
      const q = b.point(i / 240);
      return [X(q.x), Y(q.y)] as const;
    });
    type Box = { x: number; y: number; w: number; h: number };
    const hit = (r: Box, x: number, y: number) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    const meet = (a: Box, c: Box) => a.x < c.x + c.w && c.x < a.x + a.w && a.y < c.y + c.h && c.y < a.y + a.h;
    const placed: Box[] = [];
    const tag = (label: string, hx: number, hy: number, ax: number, ay: number, ox: number, oy: number) => {
      const text = `${label} ${num(hx)}, ${num(hy)}`;
      const tw = ctx.measureText(text).width;
      const hX = X(hx);
      const hY = Y(hy);
      const spots: [number, number][] = [
        [hX + 13, hY + 4],
        [hX - 13 - tw, hY + 4],
        [hX - tw / 2, hY - 13],
        [hX - tw / 2, hY + 21],
        [hX + 10, hY - 11],
        [hX + 10, hY + 19],
        [hX - 10 - tw, hY - 11],
        [hX - 10 - tw, hY + 19],
      ];
      let best = spots[0]!;
      let bestScore = Infinity;
      spots.forEach(([tx, ty], k) => {
        const r = { x: tx - 3, y: ty - 10, w: tw + 6, h: 14 };
        let score = k * 0.5;
        if (r.x < 2 || r.x + r.w > railA - 8 || r.y < Y(HI) + 2 || r.y + r.h > Y(LO) - 4) score += 1000;
        for (const [px2, py2] of curvePts) if (hit(r, px2, py2)) score += 4;
        for (let i = 0; i <= 20; i++) {
          const f = i / 20;
          if (hit(r, X(ax + (hx - ax) * f), Y(ay + (hy - ay) * f))) score += 8;
        }
        for (const v of [0, 1]) {
          if (Y(v) > r.y && Y(v) < r.y + r.h && r.x < X(1) && r.x + r.w > X(0)) score += 6;
          if (X(v) > r.x && X(v) < r.x + r.w && r.y < Y(0) && r.y + r.h > Y(1)) score += 6;
        }
        for (const v of [LO, 0, 0.5, 1, HI]) if (meet(r, { x: X(0) - 32, y: Y(v) - 6, w: 28, h: 12 })) score += 50;
        if (meet(r, { x: X(ox) - 9, y: Y(oy) - 9, w: 18, h: 18 })) score += 60;
        if (meet(r, { x: hX - 9, y: hY - 9, w: 18, h: 18 })) score += 60;
        for (const o of placed) if (meet(r, o)) score += 100;
        if (score < bestScore) {
          bestScore = score;
          best = [tx, ty];
        }
      });
      placed.push({ x: best[0] - 3, y: best[1] - 10, w: tw + 6, h: 14 });
      ctx.fillText(text, best[0], best[1]);
    };
    tag("P1", x1, y1, 0, 0, x2, y2);
    tag("P2", x2, y2, 1, 1, x1, y1);

    // speed against time, as a multiple of linear
    const N = 200;
    const sp: number[] = [];
    for (let i = 0; i <= N; i++) sp.push(b.speed(clamp(i / N, 1e-4, 1 - 1e-4)));
    const finite = sp.filter(Number.isFinite);
    const sMax = clamp(Math.ceil(Math.max(2, ...finite)), 2, 8);
    const sMin = clamp(Math.floor(Math.min(0, ...finite)), -4, 0);
    const { x0, x1: sx1, y0, y1: sy1 } = speed;
    const SX = (t: number) => x0 + t * (sx1 - x0);
    const SY = (v: number) => y0 + ((sMax - clamp(v, sMin - 0.5, sMax + 0.5)) / (sMax - sMin)) * (sy1 - y0);
    const stepV = sMax - sMin > 5 ? 2 : 1;
    // whole multiples of the step, so 0 always has its line, plus both ends
    const levels = new Set([sMin, sMax]);
    for (let v = Math.ceil(sMin / stepV) * stepV; v <= sMax; v += stepV) levels.add(v);
    ctx.lineWidth = 1;
    ctx.textAlign = "right";
    for (const v of [...levels].sort((p, q) => p - q)) {
      ctx.strokeStyle = v === 0 ? tokens.ruleStrong : tokens.rule;
      ctx.beginPath();
      ctx.moveTo(x0, px(SY(v)));
      ctx.lineTo(sx1, px(SY(v)));
      ctx.stroke();
      ctx.fillStyle = tokens.ink3;
      ctx.fillText(`${v}×`, x0 - 7, SY(v) + 3.5);
    }
    ctx.strokeStyle = tokens.ruleStrong;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(x0, px(SY(1)));
    ctx.lineTo(sx1, px(SY(1)));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.textAlign = "center";
    ctx.fillStyle = tokens.ink3;
    for (const v of [0, 0.25, 0.5, 0.75, 1]) {
      ctx.strokeStyle = tokens.rule;
      ctx.beginPath();
      ctx.moveTo(px(SX(v)), sy1);
      ctx.lineTo(px(SX(v)), sy1 + 4);
      ctx.stroke();
      ctx.fillText(String(v), SX(v), sy1 + 15);
    }
    if (wide) ctx.fillText("TIME", (x0 + sx1) / 2, sy1 + 29);
    ctx.textAlign = "left";
    ctx.fillText("SPEED, × LINEAR", x0 - (wide ? 30 : 28), y0 - 12);
    ctx.textAlign = "right";
    ctx.fillText("LINEAR", sx1 - 4, SY(1) - 5);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0 - 2, sx1 - x0, sy1 - y0 + 4);
    ctx.clip();
    ctx.strokeStyle = tokens.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    sp.forEach((v, i) => {
      if (i) ctx.lineTo(SX(i / N), SY(v));
      else ctx.moveTo(SX(i / N), SY(v));
    });
    ctx.stroke();
    ctx.restore();
    // the peak, and now
    const peakY = SY(Math.min(ch.peak, sMax + 0.5));
    ctx.strokeStyle = tokens.ink;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(SX(ch.peakAt), peakY, 3.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = tokens.mark;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(px(SX(x)), y0);
    ctx.lineTo(px(SX(x)), sy1);
    ctx.stroke();
    ctx.setLineDash([]);
    const sNow = b.speed(clamp(x, 1e-4, 1 - 1e-4));
    ctx.fillStyle = tokens.mark;
    ctx.beginPath();
    ctx.arc(SX(x), SY(sNow), 3.5, 0, Math.PI * 2);
    ctx.fill();
    const label = Number.isFinite(sNow) ? `${sNow.toFixed(2)}×` : "vertical";
    ctx.textAlign = x > 0.5 ? "right" : "left";
    ctx.fillText(label, SX(x) + (x > 0.5 ? -7 : 7), Math.max(y0 + 10, Math.min(sy1 - 6, SY(sNow) - 8)));
  }, [size, tokens, curve, b, ch, x]);

  // the sample: two real elements moved by the browser's own easing, through
  // paused Web Animations whose currentTime follows the page's clock
  const eased = useRef<HTMLDivElement>(null);
  const linear = useRef<HTMLDivElement>(null);
  const anims = useRef<Animation[]>([]);
  const xNow = useRef(x);
  useEffect(() => {
    xNow.current = x;
    for (const a of anims.current) a.currentTime = x * 1000;
  }, [x]);
  const travel = L ? L.Y(1) - L.Y(0) : 0;
  useEffect(() => {
    const els = [eased.current, linear.current];
    if (!travel || els.some((e) => !e || typeof e.animate !== "function")) return;
    const list = els.map((el, i) => {
      const a = el!.animate([{ transform: "translateY(0px)" }, { transform: `translateY(${travel}px)` }], {
        duration: 1000,
        easing: i === 0 ? fn : "linear",
        fill: "both",
      });
      a.pause();
      a.currentTime = xNow.current * 1000;
      return a;
    });
    anims.current = list;
    return () => list.forEach((a) => a.cancel());
  }, [travel, fn]);

  // the clock: run, rest at the end, start again
  const rest = useRef(0);
  const figure = useRef<HTMLElement>(null);
  useFrame(
    (dt) => {
      const ms = dt * 1000;
      if (rest.current > 0) {
        rest.current -= ms;
        if (rest.current <= 0 && x >= 1) {
          if (reduced) {
            // one run only when motion is reduced
            setPlay(false);
            return false;
          }
          rest.current = HOLD_START;
          setX(0);
        }
        return;
      }
      const next = Math.min(1, x + ms / duration);
      if (next >= 1) rest.current = HOLD_END;
      setX(next);
    },
    playing,
    figure,
  );
  const toggle = () => {
    if (!playing && x >= 1) {
      setX(0);
      rest.current = HOLD_START;
    }
    setPlay(!playing);
  };
  const scrub = (v: number) => {
    setPlay(false);
    rest.current = 0;
    setX(v);
  };

  // dragging and nudging the handles
  const drag = useRef<0 | 1 | null>(null);
  const onDown = (i: 0 | 1) => (e: PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = i;
  };
  const onMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (drag.current === null || !L) return;
    const r = canvas.current?.getBoundingClientRect();
    if (!r) return;
    setHandle(drag.current, (e.clientX - r.left - L.X(0)) / L.U, (L.Y(0) - (e.clientY - r.top)) / L.U);
  };
  const onUp = () => {
    drag.current = null;
  };
  const onKey = (i: 0 | 1) => (e: KeyboardEvent<HTMLButtonElement>) => {
    const step = e.shiftKey ? 0.1 : 0.01;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
    if (!d) return;
    e.preventDefault();
    setHandle(i, curve[i * 2]! + d[0]!, curve[i * 2 + 1]! + d[1]!);
  };

  const code = useRef<HTMLElement>(null);
  const copiedTimer = useRef(0);
  useEffect(() => () => clearTimeout(copiedTimer.current), []);
  const copy = () => {
    const done = () => {
      setCopied(true);
      clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopied(false), 1600);
    };
    // without the clipboard API, select the line so the reader can copy it
    const select = () => {
      const el = code.current;
      const sel = getSelection();
      if (!el || !sel) return;
      const r = document.createRange();
      r.selectNodeContents(el);
      sel.removeAllRanges();
      sel.addRange(r);
    };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(css).then(done, select);
    else select();
  };

  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const peakText = Number.isFinite(ch.peak) && ch.peak < 100 ? `${ch.peak.toFixed(2)}×` : "vertical";
  const peakWhen = ch.peak <= 1.0001 && ch.peak >= 0.9999 ? "throughout" : ch.peakAt < 0.01 ? "at the start" : ch.peakAt > 0.99 ? "at the end" : `${pct(ch.peakAt)} in`;
  const beyond =
    ch.over > 0.0005 ? `${pct(ch.over)} past the end` : ch.under > 0.0005 ? `${pct(ch.under)} behind the start` : "none";

  const handles = [
    [curve[0], curve[1]],
    [curve[2], curve[3]],
  ] as const;

  return (
    <div className="space-y-8">
      <figure ref={figure} className="border border-rule bg-paper-2">
        <div className="grid lg:grid-cols-[minmax(0,1fr)_21rem]">
          <div className="relative">
            <canvas
              ref={canvas}
              className="block h-[min(calc(200vw-108px),46.75rem)] w-full sm:h-[34rem] lg:h-[36rem]"
              role="img"
              aria-label={`The curve ${fn}, with handles P1 at ${num(curve[0])}, ${num(curve[1])} and P2 at ${num(curve[2])}, ${num(curve[3])}. Progress ${pct(ch.half)} at half time; peak speed ${peakText} linear (${peakWhen}); beyond the range: ${beyond}. Below or beside it, speed against time.`}
            />
            {L
              ? handles.map(([hx, hy], i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={`Handle P${i + 1}: time ${num(hx)}, progress ${num(hy)}. Arrow keys move it, Shift for steps of 0.1.`}
                    onPointerDown={onDown(i as 0 | 1)}
                    onPointerMove={onMove}
                    onPointerUp={onUp}
                    onPointerCancel={onUp}
                    onKeyDown={onKey(i as 0 | 1)}
                    className="group absolute grid size-7 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none place-items-center active:cursor-grabbing"
                    style={{ left: L.X(hx), top: L.Y(hy) }}
                  >
                    <span className="block size-3 border-[1.5px] border-mark bg-paper group-hover:bg-mark" />
                  </button>
                ))
              : null}
            {L ? (
              <>
                <div
                  ref={linear}
                  aria-hidden="true"
                  className="absolute size-3 -translate-x-1/2 -translate-y-1/2 border border-ink-3 bg-paper"
                  style={{ left: L.railA, top: L.Y(0) }}
                />
                <div
                  ref={eased}
                  aria-hidden="true"
                  className="absolute size-3 -translate-x-1/2 -translate-y-1/2 bg-mark"
                  style={{ left: L.railB, top: L.Y(0) }}
                />
              </>
            ) : null}
          </div>

          <div className="flex flex-col gap-6 border-t border-rule p-4 sm:p-5 lg:border-l lg:border-t-0">
            <div className="space-y-2">
              <p className="t-meta text-ink-3">CSS</p>
              <pre className="t-mono overflow-x-auto whitespace-pre-wrap break-all border border-rule bg-paper px-3 py-2.5 text-ink">
                <code ref={code}>{css}</code>
              </pre>
              {keyword ? <p className="t-mono text-[0.75rem] text-ink-3">{keyword} is {fn}</p> : null}
              <div className="flex items-center gap-3">
                <Button onClick={copy}>Copy CSS</Button>
                <span className="t-meta text-mark" aria-live="polite">
                  {copied ? "Copied" : ""}
                </span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-5">
              <Readout label="At half time" value={pct(ch.half)} />
              <Readout label="Peak speed" value={peakText} />
              <Readout label="Peak at" value={peakWhen} />
              <Readout label="Out of range" value={beyond} />
            </div>
          </div>
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Dots: {STEPS} equal slices of time. Where they bunch, the motion is slow.
        </figcaption>
      </figure>

      <div className="space-y-4">
        <Controls label="Easing">
          <Select label="Preset" value={preset} options={presetOptions} onChange={choose} />
          <Slider label="Duration" value={duration} min={200} max={2000} step={50} onChange={setDuration} format={(v) => `${v} ms`} />
          <Slider label="Time" value={Math.round(x * 100) / 100} min={0} max={1} step={0.01} onChange={scrub} format={(v) => v.toFixed(2)} />
          <Button onClick={toggle}>
            {playing ? "Pause" : "Play"}
          </Button>
        </Controls>
        <Hint>Drag P1 and P2, or focus one and use the arrow keys (Shift for steps of 0.1).</Hint>
      </div>
    </div>
  );
}
