"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { clamp, useCanvasSize, useTokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Slider } from "@/lab/ui";
import { createRenderer, type Renderer } from "./gl";
import { fringeAt, HEIGHT_MM, material, optics } from "./optics";
import { paintPlate, plateScale } from "./plate";
import { drawSection } from "./section";

/** The lens radius in CSS px for a stage of w by h. */
const lensRadius = (w: number, h: number) => Math.round(Math.min(120, w * 0.24, h * 0.38));

/** A filled label in the site's tag style, kept inside the stage. */
function tag(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, h: number, fill: string, ink: string) {
  const tw = ctx.measureText(text).width + 10;
  const X = clamp(x, 2, w - tw - 2);
  const Y = clamp(y, 17, h - 2);
  ctx.fillStyle = fill;
  ctx.fillRect(X, Y - 15, tw, 15);
  ctx.fillStyle = ink;
  ctx.fillText(text, X + 5, Y - 4);
}

export default function Build() {
  const [power, setPower] = useState(10);
  const [dispersion, setDispersion] = useState(1 / 30);
  const [construction, setConstruction] = useState(true);
  // the lens centre as a fraction of the stage, so a resize keeps it in place
  // starts low enough that the lens clears the ruler and its label on a phone
  const [pos, setPos] = useState({ x: 0.36, y: 0.52 });
  const [support, setSupport] = useState<"unknown" | "yes" | "no">("unknown");
  const [fonts, setFonts] = useState(0);
  const [generation, setGeneration] = useState(0);
  const tokens = useTokens();
  const o = useMemo(() => optics(power, dispersion), [power, dispersion]);

  const stage = useRef<HTMLDivElement>(null);
  const glCanvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const glSize = useCanvasSize(glCanvas);
  const size = useCanvasSize(overlay);
  const renderer = useRef<Renderer | null>(null);
  const plate = useRef<HTMLCanvasElement | null>(null);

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

  // repaint the plate once the site's fonts have arrived
  useEffect(() => {
    let on = true;
    const bump = () => on && setFonts((f) => f + 1);
    document.fonts.ready.then(bump);
    document.fonts.addEventListener("loadingdone", bump);
    return () => {
      on = false;
      document.fonts.removeEventListener("loadingdone", bump);
    };
  }, []);

  // the plate: sample text drawn on a 2D canvas, uploaded as a texture
  useEffect(() => {
    const r = renderer.current;
    if (!r || !glSize || !tokens || support !== "yes") return;
    const { w, h, dpr } = glSize;
    plate.current ??= document.createElement("canvas");
    paintPlate(plate.current, w, h, plateScale(w, h, dpr), tokens);
    r.upload(plate.current);
  }, [glSize, tokens, fonts, support, generation]);

  // the lens: one draw call whenever anything changes, nothing while idle
  const radius = size ? lensRadius(size.w, size.h) : 0;
  useEffect(() => {
    const r = renderer.current;
    if (!r || !glSize || !tokens || support !== "yes") return;
    const { w, h } = glSize;
    r.draw({ w, h, cx: pos.x * w, cy: pos.y * h, radius: lensRadius(w, h), mag: o.mag });
  }, [glSize, tokens, fonts, support, generation, pos, o]);

  // the drafting layer: rim, centre, the page the lens shows, labels
  useEffect(() => {
    const el = overlay.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens) return;
    const { w, h, dpr } = size;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (support !== "yes") return;
    const R = lensRadius(w, h);
    const cx = pos.x * w;
    const cy = pos.y * h;
    ctx.font = `10px ${tokens.mono}`;

    ctx.strokeStyle = tokens.ink;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = tokens.mark;
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy);
    ctx.lineTo(cx + 6, cy);
    ctx.moveTo(cx, cy - 6);
    ctx.lineTo(cx, cy + 6);
    ctx.stroke();
    if (!construction) return;

    // the circle of page the lens actually shows: radius R / M
    const seen = R / o.mag[1];
    if (o.mag[1] > 1.02) {
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(cx, cy, seen, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // a leader from the rim to the label, on whichever side has room
    const text = `×${o.mag[1].toFixed(2)} · FRINGE ${fringeAt(o, R).toFixed(1)} PX`;
    const tw = ctx.measureText(text).width + 10;
    const sides = [
      { a: -Math.PI / 4, dx: 1, dy: -1 },
      { a: (-3 * Math.PI) / 4, dx: -1, dy: -1 },
      { a: Math.PI / 4, dx: 1, dy: 1 },
      { a: (3 * Math.PI) / 4, dx: -1, dy: 1 },
    ];
    const fits = (s: (typeof sides)[number]) => {
      const ex = cx + Math.cos(s.a) * R + s.dx * 14;
      const ey = cy + Math.sin(s.a) * R + s.dy * 14;
      return (s.dx > 0 ? ex + tw <= w - 2 : ex - tw >= 2) && (s.dy < 0 ? ey - 15 >= 2 : ey + 15 <= h - 2);
    };
    const side = sides.find(fits) ?? sides[0]!;
    const sx = cx + Math.cos(side.a) * R;
    const sy = cy + Math.sin(side.a) * R;
    const ex = sx + side.dx * 14;
    const ey = sy + side.dy * 14;
    ctx.strokeStyle = tokens.mark;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    tag(ctx, text, side.dx > 0 ? ex : ex - tw, side.dy < 0 ? ey : ey + 15, w, h, tokens.mark, tokens.paper);
    if (o.mag[1] > 1.02) {
      const label = `PAGE SEEN · r ${seen.toFixed(0)} OF ${R} PX`;
      const lw = ctx.measureText(label).width + 10;
      tag(ctx, label, cx - lw / 2, cy + seen + 16 <= h - 2 ? cy + seen + 16 : cy - seen - 2, w, h, tokens.paper, tokens.mark);
    }
  }, [size, tokens, support, pos, o, construction]);

  // the section: the same optics drawn side on
  const section = useRef<HTMLCanvasElement>(null);
  const sectionSize = useCanvasSize(section);
  useEffect(() => {
    const el = section.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !sectionSize || !tokens) return;
    const { w, h, dpr } = sectionSize;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawSection(ctx, w, h, o, tokens);
  }, [sectionSize, tokens, o]);

  // dragging: grab the lens where you hold it, or jump it to where you press
  const grab = useRef<{ id: number; dx: number; dy: number } | null>(null);
  const local = (e: PointerEvent) => {
    const r = stage.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height };
  };
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (support !== "yes" || e.button !== 0) return;
    const p = local(e);
    const cx = pos.x * p.w;
    const cy = pos.y * p.h;
    const inside = Math.hypot(p.x - cx, p.y - cy) <= lensRadius(p.w, p.h);
    grab.current = { id: e.pointerId, dx: inside ? cx - p.x : 0, dy: inside ? cy - p.y : 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (!inside) setPos({ x: clamp(p.x / p.w, 0, 1), y: clamp(p.y / p.h, 0, 1) });
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const g = grab.current;
    if (!g || g.id !== e.pointerId) return;
    const p = local(e);
    setPos({ x: clamp((p.x + g.dx) / p.w, 0, 1), y: clamp((p.y + g.dy) / p.h, 0, 1) });
  };
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (grab.current?.id === e.pointerId) grab.current = null;
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 40 : 8;
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d || !size) return;
    e.preventDefault();
    setPos((p) => ({ x: clamp(p.x + (d[0]! * step) / size.w, 0, 1), y: clamp(p.y + (d[1]! * step) / size.h, 0, 1) }));
  };

  const mat = material(o.abbe);
  const fringe = size ? fringeAt(o, radius) : 0;
  const where = size ? `${Math.round(pos.x * size.w)}, ${Math.round(pos.y * size.h)} px` : "";
  const label =
    support === "yes"
      ? `A lens of ${radius} px radius at ${where} over sample text about reading glasses. ${o.power} dioptres, held ${HEIGHT_MM} mm above the text, magnifying ${o.mag[1].toFixed(2)} times; the colour fringe at its rim is ${fringe.toFixed(1)} px.`
      : "Sample text about reading glasses.";

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        {support === "no" ? (
          <p className="t-meta px-4 py-10 text-ink-3">
            This browser does not offer WebGL2, so the lens cannot be drawn here. The section below still works.
          </p>
        ) : null}
        <div
          ref={stage}
          tabIndex={support === "no" ? -1 : 0}
          role="group"
          aria-roledescription="movable lens"
          aria-label="Lens over sample text. Drag it, or use the arrow keys; Shift moves further."
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onKeyDown={onKeyDown}
          className={`relative h-[clamp(27rem,40vw,30rem)] w-full cursor-grab touch-none select-none active:cursor-grabbing ${support === "no" ? "hidden" : ""}`}
        >
          <canvas ref={glCanvas} className="absolute inset-0 block h-full w-full" aria-hidden="true" />
          <canvas ref={overlay} className="absolute inset-0 block h-full w-full" role="img" aria-label={label} />
        </div>
        <figcaption className={`t-meta border-t border-rule px-4 py-3 text-ink-3 ${support === "no" ? "hidden" : ""}`}>
          Sample text drawn into a WebGL2 texture, under a thin lens {HEIGHT_MM} mm above it. Dashed: the part of the page the lens shows.
        </figcaption>
      </figure>

      <Controls label="Lens">
        <Slider label="Power" value={power} min={0} max={16} step={0.5} onChange={setPower} format={(v) => `${v.toFixed(1)} D`} />
        <Slider
          label="Dispersion"
          value={dispersion}
          min={0}
          max={0.07}
          step={0.001}
          onChange={setDispersion}
          format={(v) => (v > 0 ? `V ${Math.round(1 / v)}` : "none")}
        />
        {support !== "no" ? (
          <Button pressed={construction} onClick={() => setConstruction((c) => !c)}>
            Construction
          </Button>
        ) : null}
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
        <Readout label="Focal length" value={Number.isFinite(o.focal) ? `${o.focal.toFixed(1)} mm` : "∞"} />
        <Readout label="Magnification" value={`${o.mag[1].toFixed(2)}×`} />
        <Readout label="Red to blue" value={`${o.mag[0].toFixed(3)} to ${o.mag[2].toFixed(3)}×`} />
        <Readout label="Abbe number" value={Number.isFinite(o.abbe) ? `${o.abbe.toFixed(0)}${mat ? `, near ${mat.name}` : ""}` : "∞, no dispersion"} />
        {support !== "no" ? <Readout label="Fringe at the rim" value={`${fringe.toFixed(1)} px of ${radius}`} /> : null}
      </div>

      <Hint>
        {support === "no"
          ? "The sliders still drive the section below."
          : "Drag the lens or press on the text to move it there. Focus the plate and use the arrow keys; Shift moves 40 px."}
      </Hint>

      <figure className="border border-rule bg-paper-2">
        <canvas
          ref={section}
          className="block h-[clamp(15rem,28vw,19rem)] w-full"
          role="img"
          aria-label={`Side section: the page ${HEIGHT_MM} mm in front of the lens, focal point ${Number.isFinite(o.focal) ? `${o.focal.toFixed(0)} mm` : "at infinity"} behind it. Two rays from a letter, traced back, meet at the virtual image ${o.image[1].toFixed(0)} mm from the lens, ${o.mag[1].toFixed(2)} times as tall.`}
        />
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          The same lens side on, the eye off to the right: rays in ink, traced back in dashes; C and F mark the red and blue images
        </figcaption>
      </figure>
    </div>
  );
}
