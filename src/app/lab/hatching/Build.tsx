"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { clamp, useCanvasSize, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Slider } from "@/lab/ui";
import { GROUND_LIT, GROUND_SHADOW, LAYERS, geometryInBands, hatch, hatchField, lightDir, lightFromStage, lightOnStage, outline, shade, type Geometry, type Strokes } from "./scene";

const EL_MIN = 6;
const EL_MAX = 88;
const START = { az: -52, el: 36 };

/** Azimuth in words, seen from where the reader sits. */
function from(az: number) {
  const a = Math.abs(az);
  const side = az < 0 ? "left" : "right";
  if (a <= 22.5) return "the front";
  if (a <= 67.5) return `the front ${side}`;
  if (a <= 112.5) return `the ${side}`;
  if (a <= 157.5) return `behind, to the ${side}`;
  return "behind";
}
const deg = (v: number) => `${v < 0 ? "−" : ""}${Math.abs(Math.round(v))}°`;
const wrapAz = (v: number) => ((((v + 180) % 360) + 360) % 360) - 180;

function strokePath(ctx: CanvasRenderingContext2D, segs: Float32Array) {
  ctx.beginPath();
  for (let k = 0; k < segs.length; k += 4) {
    ctx.moveTo(segs[k]!, segs[k + 1]!);
    ctx.lineTo(segs[k + 2]!, segs[k + 3]!);
  }
  ctx.stroke();
}

/** The tone as a continuous grey, under the strokes: an image one pixel per ray, tinted with the ink colour. */
function underlay(ctx: CanvasRenderingContext2D, t: Tokens, tone: Float32Array, nx: number, ny: number, g: number) {
  const off = document.createElement("canvas");
  off.width = nx;
  off.height = ny;
  const o = off.getContext("2d");
  if (!o) return;
  const img = o.createImageData(nx, ny);
  for (let k = 0; k < tone.length; k++) img.data[k * 4 + 3] = Math.round(tone[k]! * 255);
  o.putImageData(img, 0, 0);
  o.globalCompositeOperation = "source-in";
  o.fillStyle = t.ink;
  o.fillRect(0, 0, nx, ny);
  ctx.save();
  ctx.globalAlpha = t.night ? 0.32 : 0.22;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(off, -g / 2, -g / 2, nx * g, ny * g);
  ctx.restore();
}

export default function Build() {
  const [light, setLight] = useState(START);
  const [spacing, setSpacing] = useState(5);
  const [tone, setTone] = useState(false);
  const [guide, setGuide] = useState(false);
  const tokens = useTokens();
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);
  const key = useRef<HTMLCanvasElement>(null);
  const keySize = useCanvasSize(key);
  const dragging = useRef(false);

  const w = size?.w ?? 0;
  const h = size?.h ?? 0;
  const g = w && w < 700 ? 2 : 3;
  // Tracing the scene (about 90 ms, in four bands) and its outline (about 60)
  // run as tasks of their own after the page has painted, not inside one long
  // render, so loading never blocks the page for long; the hatching follows.
  const [built, setBuilt] = useState<{ key: string; geo: Geometry; lines: Float32Array | null } | null>(null);
  useEffect(() => {
    if (!w || !h) return;
    const key = `${w}x${h}x${g}`;
    const job = geometryInBands(w, h, g);
    const band = Math.ceil(job.geo.ny / 4);
    let timer = 0;
    const next = () => {
      if (!job.step(band)) {
        timer = window.setTimeout(next, 0);
        return;
      }
      const geo = job.geo;
      setBuilt({ key, geo, lines: null });
      timer = window.setTimeout(() => setBuilt((b) => (b && b.key === key ? { ...b, lines: outline(geo) } : b)), 0);
    };
    timer = window.setTimeout(next, 0);
    return () => clearTimeout(timer);
  }, [w, h, g]);
  const geo = built?.geo ?? null;
  const l = useMemo(() => lightDir(light.az, light.el), [light]);
  const shading = useMemo(() => (geo ? shade(geo, l) : null), [geo, l]);
  // a dark pen on light paper hatches the darkness; at night the pen is light on dark paper, so it hatches the light
  const night = tokens?.night ?? false;
  const field = shading ? (night ? shading.glow : shading.tone) : null;
  const strokes = useMemo(() => (geo && field ? hatch(geo, field, spacing) : null), [geo, field, spacing]);
  const lines = built?.lines ?? null;
  const R = Math.min(w, h) * 0.44;
  const marker = geo ? lightOnStage(geo.cam, l, R) : null;

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens || !geo || !field || !strokes) return;
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    if (tone) underlay(ctx, tokens, field, geo.nx, geo.ny, geo.g);
    ctx.lineCap = "round";
    ctx.strokeStyle = tokens.ink;
    ctx.lineWidth = 0.7;
    strokePath(ctx, strokes.segs);
    ctx.lineWidth = 1.4;
    if (lines) strokePath(ctx, lines);

    const m = lightOnStage(geo.cam, l, R);
    // the trackball the light rides on, while it is being moved
    if (guide) {
      ctx.strokeStyle = tokens.ruleStrong;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.arc(geo.cam.cx, geo.cam.cy, R, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(geo.cam.cx, geo.cam.cy);
      ctx.lineTo(m.x, m.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // the light: a disc of paper, a ring and eight rays
    ctx.fillStyle = tokens.paper2;
    ctx.beginPath();
    ctx.arc(m.x, m.y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = tokens.mark;
    ctx.lineWidth = 1.5;
    ctx.setLineDash(m.behind ? [2, 2] : []);
    ctx.beginPath();
    ctx.arc(m.x, m.y, 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      ctx.moveTo(m.x + Math.cos(a) * 8, m.y + Math.sin(a) * 8);
      ctx.lineTo(m.x + Math.cos(a) * 11.5, m.y + Math.sin(a) * 11.5);
    }
    ctx.stroke();
    ctx.font = `10px ${tokens.mono}`;
    const text = `LIGHT ${deg(light.el)} UP${m.behind ? " · BEHIND" : ""}`;
    const tw = ctx.measureText(text).width;
    const right = m.x + 22 + tw < size.w - 6;
    const lx = right ? m.x + 22 : m.x - 22 - tw;
    const ly = clamp(m.y + 3.5, 12, size.h - 6);
    ctx.fillStyle = tokens.paper2;
    ctx.fillRect(lx - 3, ly - 10, tw + 6, 14);
    ctx.fillStyle = tokens.mark;
    ctx.fillText(text, lx, ly);
  }, [size, tokens, geo, field, strokes, lines, tone, guide, l, R, light.el]);

  // the key: the same four layers laid over a ramp from paper to full dark
  useEffect(() => {
    const el = key.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !keySize || !tokens) return;
    const { w: kw, h: kh, dpr } = keySize;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, kw, kh);
    const bar = 18;
    const pad = 1;
    const span = kw - 2 * pad;
    const ramp: Strokes = hatchField(span, bar, (x) => x / span, () => 1, spacing);
    ctx.save();
    ctx.translate(pad, 0);
    ctx.strokeStyle = tokens.ink;
    ctx.lineWidth = 0.7;
    ctx.lineCap = "round";
    strokePath(ctx, ramp.segs);
    ctx.restore();
    ctx.strokeStyle = tokens.ruleStrong;
    ctx.lineWidth = 1;
    ctx.strokeRect(pad + 0.5, 0.5, span - 1, bar);
    ctx.font = `10px ${tokens.mono}`;
    ctx.fillStyle = tokens.ink3;
    const marks = [0, ...LAYERS.map((L) => L.from), 1];
    marks.forEach((v, i) => {
      const x = Math.round(pad + v * span) + 0.5;
      ctx.strokeStyle = tokens.ink3;
      ctx.beginPath();
      ctx.moveTo(x, bar);
      ctx.lineTo(x, bar + 5);
      ctx.stroke();
      ctx.textAlign = i === 0 ? "left" : i === marks.length - 1 ? "right" : "center";
      ctx.fillText(`${Math.round(v * 100)}`, x + (i === 0 ? -0.5 : 0), bar + 16);
    });
    // the ground gets one fixed tone: its cast shadow by day, its lit patch at night
    const gx = Math.round(pad + (tokens.night ? GROUND_LIT : GROUND_SHADOW) * span) + 0.5;
    ctx.strokeStyle = tokens.mark;
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, bar);
    ctx.stroke();
    ctx.textAlign = "left";
  }, [keySize, tokens, spacing]);

  const setFrom = (x: number, y: number) => {
    if (!geo) return;
    const { az, el } = lightFromStage(geo.cam, x, y, R);
    setLight({ az: Math.round(az), el: Math.round(clamp(el, EL_MIN, EL_MAX)) });
  };
  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    dragging.current = true;
    setGuide(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    setFrom(e.clientX - r.left, e.clientY - r.top);
  };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!dragging.current) return;
    const r = e.currentTarget.getBoundingClientRect();
    setFrom(e.clientX - r.left, e.clientY - r.top);
  };
  const onUp = () => {
    dragging.current = false;
    setGuide(false);
  };
  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const k = e.shiftKey ? 15 : 5;
    if (e.key === "ArrowLeft") setLight((s) => ({ ...s, az: wrapAz(s.az - k) }));
    else if (e.key === "ArrowRight") setLight((s) => ({ ...s, az: wrapAz(s.az + k) }));
    else if (e.key === "ArrowUp") setLight((s) => ({ ...s, el: clamp(s.el + k, EL_MIN, EL_MAX) }));
    else if (e.key === "ArrowDown") setLight((s) => ({ ...s, el: clamp(s.el - k, EL_MIN, EL_MAX) }));
    else return;
    e.preventDefault();
  };

  const lit = shading ? Math.round(shading.lit * 100) : 0;
  const cast = shading ? Math.round(shading.cast * 100) : 0;
  const count = strokes?.count ?? 0;
  const ink = strokes ? Math.round(strokes.length) : 0;
  const where = `lit from ${from(light.az)}, ${Math.round(light.el)} degrees above the ground`;

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="relative">
          <canvas
            ref={canvas}
            className="block h-[clamp(18rem,44vw,32rem)] w-full cursor-crosshair touch-none"
            role="img"
            aria-label={`Pen drawing of a sphere and a torus standing on the ground, ${where}. They are shaded by ${count} straight hatch strokes in up to four crossing layers; ${lit} percent of their visible surface is lit${cast ? `, ${cast} percent is in a cast shadow` : ""}.${night ? " Drawn in light ink on dark paper, the strokes hatch the light rather than the dark, and the lit ground around the objects is hatched in one layer with the shadows left bare." : " The shadow on the ground is hatched in two layers."}`}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          />
          {marker ? (
            <button
              type="button"
              onKeyDown={onKey}
              onFocus={() => setGuide(true)}
              onBlur={() => setGuide(false)}
              aria-label={`Light, ${where}: azimuth ${Math.round(light.az)} degrees, elevation ${Math.round(light.el)}. Left and right arrows move it around, up and down raise and lower it, Shift for bigger steps.`}
              className="pointer-events-none absolute size-8 -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{ left: marker.x, top: marker.y }}
            />
          ) : null}
        </div>
        <figcaption className="t-meta grid gap-3 border-t border-rule px-4 py-3 text-ink-3 sm:grid-cols-[auto_minmax(0,22rem)] sm:items-center sm:gap-6">
          <span>
            {night
              ? "Light ink on dark paper hatches the light, not the dark. Light, in percent, and the layers it calls for: 45°, then 135°, 0° and 45° again between the first lines. The brass tick is the lit ground."
              : "Darkness, in percent, and the layers it calls for: 45°, then 135°, 0° and 45° again between the first lines. The pencil tick is the ground's shadow."}
          </span>
          <canvas ref={key} aria-hidden="true" className="block h-9 w-full" />
        </figcaption>
      </figure>

      <Controls label="Light and pen">
        <Slider label="Azimuth" value={Math.round(light.az)} min={-180} max={180} step={1} onChange={(v) => setLight((s) => ({ ...s, az: v }))} format={deg} />
        <Slider label="Elevation" value={Math.round(light.el)} min={EL_MIN} max={EL_MAX} onChange={(v) => setLight((s) => ({ ...s, el: v }))} format={deg} />
        <Slider label="Line spacing" value={spacing} min={3} max={10} step={0.5} onChange={setSpacing} format={(v) => `${v} px`} />
        <Button pressed={tone} onClick={() => setTone((v) => !v)}>
          Show tone
        </Button>
        <Button onClick={() => setLight(START)} disabled={light.az === START.az && light.el === START.el}>
          Reset light
        </Button>
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Lit surface" value={`${lit}%`} />
        <Readout label="In cast shadow" value={`${cast}%`} />
        <Readout label="Strokes" value={count.toLocaleString("en-GB")} />
        <Readout label="Ink drawn" value={`${ink.toLocaleString("en-GB")} px`} />
      </div>

      <Hint>Drag anywhere on the drawing to move the light, or Tab to the light and use the arrow keys. Show tone puts the continuous shading under the strokes.</Hint>
    </div>
  );
}
