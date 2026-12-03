"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { clamp, useCanvasSize, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select } from "@/lab/ui";
import { createRenderer, type Renderer } from "./gl";
import { sampler, type Stats } from "./march";
import { KEY_MAX, MAX_STEPS, orbit, parts, project, type Camera, type V3 } from "./scene";

type View = "ink" | "steps" | "shadow";
const views = [
  { value: "ink", label: "Ink drawing" },
  { value: "steps", label: "Steps, camera rays" },
  { value: "shadow", label: "Steps, shadow rays" },
] as const satisfies readonly { value: View; label: string }[];

const START = { az: 38, el: 24 };
const EL = [6, 72] as const;
const wrap = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;

/** "#rrggbb" or "#rrggbbaa" (laid over `under`) as three floats for a uniform. */
function rgb(c: string, under?: string): number[] {
  const h = c.trim().replace("#", "");
  const full = h.length <= 4 ? [...h].map((d) => d + d).join("") : h;
  const v = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
  const a = full.length >= 8 ? parseInt(full.slice(6, 8), 16) / 255 : 1;
  if (a >= 1 || !under) return v;
  const u = rgb(under);
  return v.map((x, i) => u[i]! + (x - u[i]!) * a);
}

function tag(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, t: Tokens) {
  const tw = ctx.measureText(text).width + 10;
  ctx.fillStyle = t.paper;
  ctx.fillRect(x, y - 15, tw, 15);
  ctx.strokeStyle = t.ruleStrong;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y - 14.5, tw - 1, 14);
  ctx.fillStyle = t.ink;
  ctx.fillText(text, x + 5, y - 4);
  return tw;
}

type Rect = { x0: number; y0: number; x1: number; y1: number };
const overlap = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

/** The screen box round a world box, from its eight corners. */
function screenBox(cam: Camera, lo: V3, hi: V3, w: number, h: number): Rect | null {
  const r = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (let k = 0; k < 8; k++) {
    const q = project(cam, [k & 1 ? hi[0] : lo[0], k & 2 ? hi[1] : lo[1], k & 4 ? hi[2] : lo[2]], w, h);
    if (!q) return null;
    r.x0 = Math.min(r.x0, q.x);
    r.y0 = Math.min(r.y0, q.y);
    r.x1 = Math.max(r.x1, q.x);
    r.y1 = Math.max(r.y1, q.y);
  }
  return r;
}

/**
 * Put each part's label (`widths` wide, 15 px tall) at whichever of six
 * places round its anchor covers least of the other parts and of the labels
 * already placed: above right first, then above left, higher, and below.
 */
function placeLabels(cam: Camera, w: number, h: number, widths: number[]) {
  const boxes = parts.map((p) => screenBox(cam, p.lo, p.hi, w, h));
  const out: (Rect & { i: number; ax: number; ay: number })[] = [];
  parts.forEach((part, i) => {
    const at = project(cam, part.anchor, w, h);
    if (!at) return;
    const tw = widths[i]!;
    let best: Rect | null = null;
    let bestScore = Infinity;
    [-24, -46, 30].forEach((dy, row) =>
      [1, -1].forEach((side, col) => {
        const x = side > 0 ? at.x + 16 : at.x - 16 - tw;
        const y = at.y + dy;
        const cx = clamp(x, 4, w - tw - 4);
        const cy = clamp(y, 18, h - 4);
        const r = { x0: cx, y0: cy - 15, x1: cx + tw, y1: cy };
        let score = (row * 2 + col) * 40 + Math.hypot(cx - x, cy - y) * 8;
        boxes.forEach((b, j) => {
          if (b) score += overlap(r, b) * (j === i ? 0.25 : 1);
        });
        for (const p of out) score += overlap(r, p) * 50;
        if (score < bestScore) {
          bestScore = score;
          best = r;
        }
      }),
    );
    if (best) out.push({ ...(best as Rect), i, ax: at.x, ay: at.y });
  });
  return out;
}

export default function Build() {
  const [az, setAz] = useState(START.az);
  const [el, setEl] = useState(START.el);
  const [shadows, setShadows] = useState(true);
  const [view, setView] = useState<View>("ink");
  const [support, setSupport] = useState<"unknown" | "yes" | "no">("unknown");
  const [generation, setGeneration] = useState(0);
  const [stats, setStats] = useState<Stats | null>(null);
  const tokens = useTokens();

  const stage = useRef<HTMLDivElement>(null);
  const glCanvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const glSize = useCanvasSize(glCanvas, 1.5);
  const size = useCanvasSize(overlay);
  const renderer = useRef<Renderer | null>(null);
  const aspect = glSize ? glSize.w / glSize.h : 16 / 9;
  const cam = useMemo(() => orbit(az, el, aspect), [az, el, aspect]);

  // WebGL2, created once (and again if the context is lost and restored)
  useEffect(() => {
    const c = glCanvas.current;
    if (!c) return;
    const r = createRenderer(c);
    renderer.current = r;
    const id = requestAnimationFrame(() => setSupport(r ? "yes" : "no"));
    const lost = (e: Event) => e.preventDefault();
    const restored = () => setGeneration((g) => g + 1);
    c.addEventListener("webglcontextlost", lost);
    c.addEventListener("webglcontextrestored", restored);
    return () => {
      cancelAnimationFrame(id);
      c.removeEventListener("webglcontextlost", lost);
      c.removeEventListener("webglcontextrestored", restored);
      r?.dispose();
      renderer.current = null;
    };
  }, [generation]);

  // one frame whenever something changes; the step counts are read back once it settles
  useEffect(() => {
    const r = renderer.current;
    if (!r || !glSize || !tokens || support !== "yes") return;
    r.draw({
      w: glSize.w,
      h: glSize.h,
      dpr: glSize.dpr,
      cam,
      shadows,
      view: view === "ink" ? 0 : view === "steps" ? 1 : 2,
      night: tokens.night,
      colours: { paper: rgb(tokens.paper2), ink: rgb(tokens.ink), mark: rgb(tokens.mark), rule: rgb(tokens.ruleStrong, tokens.paper2) },
    });
    // count the steps once the view has settled, on every fourth pixel or so, a few rows per task
    const run = sampler(cam, glSize.w, glSize.h, shadows, Math.min(320, Math.round(glSize.w / 4)));
    const slice = () => {
      const s = run.step(6);
      if (s) setStats(s);
      else timer = window.setTimeout(slice, 0);
    };
    let timer = window.setTimeout(slice, 160);
    return () => clearTimeout(timer);
  }, [glSize, tokens, cam, shadows, view, support, generation]);

  // the drafting layer: each part named with its distance function; the key for the step view
  useEffect(() => {
    const el = overlay.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens) return;
    const { w, h, dpr } = size;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (support !== "yes") return;
    ctx.font = `10px ${tokens.mono}`;
    ctx.textBaseline = "alphabetic";
    if (view === "ink") {
      const short = w < 560;
      const texts = parts.map((part) => (short ? part.name : `${part.name} · ${part.sdf}`));
      for (const lb of placeLabels(cam, w, h, texts.map((t) => ctx.measureText(t).width + 10))) {
        ctx.strokeStyle = tokens.mark;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(lb.ax, lb.ay, 2, 0, Math.PI * 2);
        ctx.moveTo(lb.ax, lb.ay);
        ctx.lineTo(lb.x0 < lb.ax ? lb.x1 : lb.x0, lb.y1 - 7);
        ctx.stroke();
        tag(ctx, texts[lb.i]!, lb.x0, lb.y1, tokens);
      }
    } else {
      // the key: paper for one step, ink for the most a ray may take
      const bw = Math.min(180, w - 24);
      const x0 = 12;
      const y0 = h - 30;
      const title = view === "steps" ? "STEPS PER CAMERA RAY" : shadows ? "STEPS PER SHADOW RAY" : "SHADOWS OFF: NO SHADOW RAYS";
      ctx.fillStyle = tokens.paper;
      ctx.fillRect(x0 - 6, y0 - 18, Math.max(bw, ctx.measureText(title).width) + 12, 44);
      for (let i = 0; i < bw; i++) {
        const v = Math.pow(i / (bw - 1), 0.75);
        ctx.globalAlpha = v;
        ctx.fillStyle = tokens.ink;
        ctx.fillRect(x0 + i, y0, 1, 8);
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = tokens.ruleStrong;
      ctx.strokeRect(x0 + 0.5, y0 + 0.5, bw - 1, 7);
      ctx.fillStyle = tokens.ink2;
      ctx.textAlign = "left";
      ctx.fillText(title, x0, y0 - 6);
      ctx.fillText("0", x0, y0 + 20);
      ctx.textAlign = "right";
      ctx.fillText(`${KEY_MAX} OR MORE`, x0 + bw, y0 + 20);
      ctx.textAlign = "left";
    }
  }, [size, tokens, cam, view, shadows, support]);

  // orbit: drag across to turn, up and down to rise
  const drag = useRef<{ id: number; x: number; y: number; az: number; el: number } | null>(null);
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (support !== "yes" || e.button !== 0) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, az, el };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    setAz(Math.round(wrap(d.az - (e.clientX - d.x) * 0.4)));
    setEl(Math.round(clamp(d.el + (e.clientY - d.y) * 0.3, EL[0], EL[1])));
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id === e.pointerId) drag.current = null;
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const k = e.shiftKey ? 15 : 5;
    if (e.key === "ArrowLeft") setAz((a) => wrap(a + k));
    else if (e.key === "ArrowRight") setAz((a) => wrap(a - k));
    else if (e.key === "ArrowUp") setEl((v) => clamp(v + k, EL[0], EL[1]));
    else if (e.key === "ArrowDown") setEl((v) => clamp(v - k, EL[0], EL[1]));
    else return;
    e.preventDefault();
  };

  const fmt = (n: number, d = 1) => n.toFixed(d);
  const label =
    support === "yes"
      ? `A sphere, a rounded box and a torus on a round plate, raymarched and drawn in ink: outlines where neighbouring pixels see a different object, facing or depth, and hatching where the light is low. Seen from azimuth ${az} degrees, ${el} degrees above the plate; shadows ${shadows ? "on" : "off"}.${view === "steps" ? " Shown as the number of march steps each pixel's camera ray took, darker for more." : view === "shadow" ? " Shown as the number of steps each pixel's shadow ray took toward the light, darker for more." : ""}${stats ? ` On average ${fmt(stats.mean)} steps per camera ray, at most ${stats.max}.` : ""}`
      : "";

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        {support === "no" ? (
          <p className="t-meta px-4 py-10 text-ink-3">This browser does not offer WebGL2 with three render targets, so the scene cannot be marched here.</p>
        ) : null}
        <div
          ref={stage}
          tabIndex={support === "no" ? -1 : 0}
          role="group"
          aria-roledescription="orbit view"
          aria-label="Raymarched scene. Drag to orbit, or use the arrow keys: left and right turn, up and down rise and sink; Shift for bigger steps."
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onKeyDown={onKey}
          className={`relative h-[clamp(18rem,46vw,32rem)] w-full cursor-grab touch-none select-none active:cursor-grabbing ${support === "no" ? "hidden" : ""}`}
        >
          <canvas ref={glCanvas} className="absolute inset-0 block h-full w-full" aria-hidden="true" />
          <canvas ref={overlay} className="absolute inset-0 block h-full w-full" role="img" aria-label={label} />
        </div>
        <figcaption className={`t-meta border-t border-rule px-4 py-3 text-ink-3 ${support === "no" ? "hidden" : ""}`}>
          {view === "ink"
            ? "One ray per pixel, sphere traced through the distance field · outlines from neighbouring pixels · hatching from the light"
            : view === "steps"
              ? `Each pixel's camera ray: darker for more steps, full ink at ${KEY_MAX} · dark halos where rays creep past an edge · in the pencil, rays that ran out of steps`
              : `Each lit point's ray toward the light: darker for more steps, full ink at ${KEY_MAX} · rays that escape walk out in steps of at most half a unit; rays an object blocks stop early`}
        </figcaption>
      </figure>

      <Controls label="Scene">
        <Select label="Show" value={view} options={views} onChange={setView} />
        <Button pressed={shadows} onClick={() => setShadows((s) => !s)} disabled={support === "no"}>
          Shadows
        </Button>
        <Button
          onClick={() => {
            setAz(START.az);
            setEl(START.el);
          }}
          disabled={support === "no" || (az === START.az && el === START.el)}
        >
          Reset view
        </Button>
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6">
        <Readout label="Azimuth" value={`${az}°`} />
        <Readout label="Elevation" value={`${el}°`} />
        <Readout label="Steps per ray" value={stats ? fmt(stats.mean) : "…"} />
        <Readout label="Most steps" value={stats ? `${stats.max} of ${MAX_STEPS}` : "…"} />
        <Readout label="Shadow steps per lit point" value={!shadows ? "off" : stats ? fmt(stats.shadowMean) : "…"} />
        <Readout label="Rays on a surface" value={stats ? `${Math.round(stats.hit * 100)}%` : "…"} />
      </div>

      <Hint>
        {support === "no"
          ? "Nothing to orbit without WebGL2."
          : "Drag the drawing to orbit, or focus it and use the arrow keys; Shift turns 15 degrees. The step counts come from the same march run in JavaScript on every fourth pixel once the view settles."}
      </Hint>
    </div>
  );
}
