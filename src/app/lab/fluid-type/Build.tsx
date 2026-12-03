"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { clamp, useCanvasSize, useTokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import { fluid, n4, REM, type Spec } from "./fluid";

const XMAX = 1920; // the graph's widest viewport
const V_LO = 240; // the narrowest simulated viewport
const GAP = 40; // the two viewports never come closer than this
const S_LO = 8;
const S_HI = 120;

type Example = "heading" | "body" | "display" | "custom";
const examples: Record<Exclude<Example, "custom">, Spec> = {
  heading: { minS: 24, maxS: 48, minV: 375, maxV: 1280 },
  body: { minS: 16, maxS: 20, minV: 375, maxV: 1280 },
  display: { minS: 40, maxS: 112, minV: 400, maxV: 1600 },
};
const exampleOptions = [
  { value: "heading", label: "Heading, 24 to 48 px" },
  { value: "body", label: "Body, 16 to 20 px" },
  { value: "display", label: "Display, 40 to 112 px" },
  { value: "custom", label: "Custom" },
] as const satisfies readonly { value: Example; label: string }[];

/** The top of the size axis and its tick step, chosen from the largest size. */
function sizeAxis(largest: number) {
  const tops = [
    [16, 4],
    [24, 4],
    [32, 8],
    [48, 8],
    [64, 16],
    [80, 16],
    [96, 16],
    [128, 32],
    [160, 32],
  ] as const;
  return tops.find(([t]) => t >= largest * 1.2) ?? tops[tops.length - 1]!;
}

const px = (v: number) => `${v.toFixed(v < 100 ? 2 : 1)} px`;

export default function Build() {
  const [example, setExample] = useState<Example>("heading");
  const [spec, setSpec] = useState<Spec>(examples.heading);
  const [viewport, setViewport] = useState(1024);
  const [held, setHeld] = useState<readonly [number, number] | null>(null); // the size axis, kept still while dragging
  const [computed, setComputed] = useState<number | null>(null);
  const [avail, setAvail] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const tokens = useTokens();

  const fl = useMemo(() => fluid(spec), [spec]);
  const size = fl.at(viewport);
  const zoomed = 2 * fl.at(viewport / 2);
  const zoomGain = zoomed / size;

  const choose = (e: Example) => {
    setExample(e);
    if (e !== "custom") setSpec(examples[e]);
  };
  /** Change one of the four numbers, keeping the viewports at least GAP apart. */
  const tune = (patch: Partial<Spec>) => {
    setExample("custom");
    setSpec((s) => {
      const n = { ...s, ...patch };
      n.minS = clamp(Math.round(n.minS), S_LO, S_HI);
      n.maxS = clamp(Math.round(n.maxS), S_LO, S_HI);
      if (patch.minV !== undefined) n.minV = clamp(Math.round(n.minV), V_LO, n.maxV - GAP);
      if (patch.maxV !== undefined) n.maxV = clamp(Math.round(n.maxV), n.minV + GAP, XMAX);
      return n;
    });
  };
  const moveViewport = (v: number) => setViewport(clamp(Math.round(v), V_LO, XMAX));

  // the graph's layout, shared by the drawing and the handles on top of it
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useCanvasSize(canvas);
  const [top, tick] = held ?? sizeAxis(Math.max(spec.minS, spec.maxS));
  const L = useMemo(() => {
    if (!box) return null;
    const narrow = box.w < 520;
    const pad = { l: 44, r: narrow ? 14 : 22, t: 34, b: 38 };
    const pw = box.w - pad.l - pad.r;
    const ph = box.h - pad.t - pad.b;
    return {
      narrow,
      pad,
      pw,
      ph,
      X: (x: number) => pad.l + (x / XMAX) * pw,
      Y: (s: number) => pad.t + (1 - s / top) * ph,
      fromX: (cx: number) => ((cx - pad.l) / pw) * XMAX,
      fromY: (cy: number) => (1 - (cy - pad.t) / ph) * top,
    };
  }, [box, top]);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!ctx || !box || !tokens || !L) return;
    const { w, h, dpr } = box;
    const { pad, pw, ph, X, Y } = L;
    const t = tokens;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const snap = (v: number) => (Math.round(v * dpr) + 0.5) / dpr;
    ctx.font = `10px ${t.mono}`;
    ctx.lineWidth = 1;
    ctx.textBaseline = "alphabetic";
    const bottom = pad.t + ph;
    const right = pad.l + pw;

    // grid and tick labels
    const xStep = L.narrow ? 640 : 320;
    ctx.strokeStyle = t.rule;
    ctx.fillStyle = t.ink3;
    ctx.textAlign = "center";
    for (let x = xStep; x <= XMAX; x += xStep) {
      ctx.beginPath();
      ctx.moveTo(snap(X(x)), pad.t);
      ctx.lineTo(snap(X(x)), bottom);
      ctx.stroke();
      ctx.fillText(String(x), X(x) - (x === XMAX ? 10 : 0), bottom + 15);
    }
    ctx.textAlign = "right";
    for (let s = tick; s <= top; s += tick) {
      ctx.beginPath();
      ctx.moveTo(pad.l, snap(Y(s)));
      ctx.lineTo(right, snap(Y(s)));
      ctx.stroke();
      ctx.fillText(String(s), pad.l - 8, Y(s) + 3.5);
    }
    ctx.fillText("0", pad.l - 8, bottom + 3.5);
    ctx.strokeStyle = t.ruleStrong;
    ctx.beginPath();
    ctx.moveTo(snap(pad.l), pad.t);
    ctx.lineTo(snap(pad.l), snap(bottom));
    ctx.lineTo(right, snap(bottom));
    ctx.stroke();
    // axis names
    ctx.fillStyle = t.ink3;
    ctx.textAlign = "left";
    ctx.fillText("FONT SIZE, PX", pad.l - 36, 14);
    ctx.textAlign = "right";
    ctx.fillText("VIEWPORT WIDTH, PX", right, bottom + 31);

    // the two defining points, dimensioned to both axes
    const pts = [
      [spec.minV, spec.minS],
      [spec.maxV, spec.maxS],
    ] as const;
    ctx.setLineDash([2, 3]);
    ctx.strokeStyle = t.ruleStrong;
    for (const [v, s] of pts) {
      ctx.beginPath();
      ctx.moveTo(snap(X(v)), Y(s));
      ctx.lineTo(snap(X(v)), bottom);
      ctx.moveTo(X(v), snap(Y(s)));
      ctx.lineTo(pad.l, snap(Y(s)));
      ctx.stroke();
    }
    ctx.setLineDash([]);

    ctx.save();
    ctx.beginPath();
    ctx.rect(pad.l, pad.t, pw, ph);
    ctx.clip();
    // the preferred value on its own, before clamp() holds it
    ctx.strokeStyle = t.ink3;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(X(0), Y(fl.b));
    ctx.lineTo(X(XMAX), Y(fl.b + fl.m * XMAX));
    ctx.stroke();
    ctx.setLineDash([]);
    // the clamped curve
    ctx.strokeStyle = t.ink;
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(X(0), Y(fl.at(0)));
    ctx.lineTo(X(spec.minV), Y(spec.minS));
    ctx.lineTo(X(spec.maxV), Y(spec.maxS));
    ctx.lineTo(X(XMAX), Y(fl.at(XMAX)));
    ctx.stroke();
    ctx.restore();

    // the intercept: what the rem term is, read off the size axis
    if (fl.m !== 0 && fl.b > 0 && fl.b < top) {
      ctx.fillStyle = t.ink3;
      ctx.beginPath();
      ctx.arc(X(0), Y(fl.b), 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.textAlign = "left";
      const lbl = `${n4(fl.b / REM)}REM = ${fl.b.toFixed(1)} PX AT 0`;
      const below = Y(fl.b) + 15 < bottom - 4;
      ctx.fillText(lbl, pad.l + 8, below ? Y(fl.b) + 15 : Y(fl.b) - 8);
    }

    // labels on the axes for the two points
    ctx.fillStyle = t.ink;
    ctx.textAlign = "center";
    const vl = [X(spec.minV), X(spec.maxV)];
    if (vl[1]! - vl[0]! < 34) vl[0] = vl[1]! - 34;
    pts.forEach(([v], i) => {
      ctx.fillStyle = t.paper2;
      const s = String(v);
      const tw = ctx.measureText(s).width;
      ctx.fillRect(vl[i]! - tw / 2 - 3, bottom + 5, tw + 6, 13);
      ctx.fillStyle = t.ink;
      ctx.fillText(s, vl[i]!, bottom + 15);
    });
    ctx.textAlign = "right";
    for (const [, s] of pts) {
      const tw = ctx.measureText(String(s)).width;
      ctx.fillStyle = t.paper2;
      ctx.fillRect(pad.l - 10 - tw, Y(s) - 6, tw + 4, 13);
      ctx.fillStyle = t.ink;
      ctx.fillText(String(s), pad.l - 8, Y(s) + 3.5);
    }

    // 200% zoom: the page sees half the viewport, then everything is drawn twice as big
    const zx = X(viewport / 2);
    const zy = Y(fl.at(viewport / 2));
    ctx.strokeStyle = t.ink2;
    ctx.fillStyle = t.paper2;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(zx, zy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // its label sits under the rising line, clear of the viewport line
    ctx.fillStyle = t.ink2;
    ctx.textAlign = "left";
    const room = X(viewport) - zx;
    if (ctx.measureText("AT 200% ZOOM").width + 10 < room) ctx.fillText("AT 200% ZOOM", zx + 7, zy + 16);
    else if (ctx.measureText("200%").width + 10 < room) ctx.fillText("200%", zx + 7, zy + 16);
    else {
      ctx.textAlign = "right";
      ctx.fillText("200%", zx - 7, zy - 8);
    }

    // the simulated viewport
    const vx = snap(X(viewport));
    const vy = Y(size);
    ctx.strokeStyle = t.mark;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(vx, pad.t - 6);
    ctx.lineTo(vx, bottom);
    ctx.stroke();
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(vx, snap(vy));
    ctx.lineTo(pad.l, snap(vy));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = t.mark;
    ctx.beginPath();
    ctx.arc(vx, vy, 4, 0, Math.PI * 2);
    ctx.fill();
    const lbl = `${viewport} PX WIDE · ${size.toFixed(2)} PX`;
    const lw = ctx.measureText(lbl).width;
    const lx = clamp(vx, pad.l + lw / 2 + 4, right - lw / 2 - 4);
    ctx.fillStyle = t.paper2;
    ctx.fillRect(lx - lw / 2 - 4, pad.t - 24, lw + 8, 14);
    ctx.fillStyle = t.mark;
    ctx.textAlign = "center";
    ctx.fillText(lbl, lx, pad.t - 13);
  }, [box, tokens, L, spec, fl, viewport, size, top, tick]);

  // dragging on the graph: the two points move in both axes, anywhere else moves the viewport
  const plot = useRef<HTMLDivElement>(null);
  const drag = useRef<"min" | "max" | "view" | null>(null);
  const local = (e: PointerEvent) => {
    const r = plot.current?.getBoundingClientRect();
    return r ? { x: e.clientX - r.left, y: e.clientY - r.top } : null;
  };
  const apply = (e: PointerEvent) => {
    const p = local(e);
    if (!p || !L || !drag.current) return;
    if (drag.current === "view") return moveViewport(L.fromX(p.x));
    const v = L.fromX(p.x);
    const s = L.fromY(p.y);
    tune(drag.current === "min" ? { minV: v, minS: s } : { maxV: v, maxS: s });
  };
  const onDown = (e: PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    const which = (e.currentTarget.dataset.drag ?? "view") as "min" | "max" | "view";
    e.preventDefault();
    e.stopPropagation();
    drag.current = which;
    e.currentTarget.setPointerCapture(e.pointerId);
    (e.currentTarget as HTMLElement).focus();
    if (which !== "view") setHeld([top, tick]);
    apply(e);
  };
  const onMove = (e: PointerEvent<HTMLElement>) => {
    if (drag.current) apply(e);
  };
  const onUp = () => {
    drag.current = null;
    setHeld(null);
  };
  const onPointKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const which = e.currentTarget.dataset.drag;
    const dv = e.shiftKey ? 50 : 10;
    const ds = e.shiftKey ? 4 : 1;
    const d = ({ ArrowLeft: [-dv, 0], ArrowRight: [dv, 0], ArrowUp: [0, ds], ArrowDown: [0, -ds] } as Record<string, [number, number]>)[e.key];
    if (!d) return;
    e.preventDefault();
    if (which === "min") tune({ minV: spec.minV + d[0], minS: spec.minS + d[1] });
    else tune({ maxV: spec.maxV + d[0], maxS: spec.maxS + d[1] });
  };
  const onViewKey = (e: KeyboardEvent<HTMLElement>) => {
    const step = e.shiftKey ? 100 : 10;
    const next = (
      {
        ArrowLeft: viewport - step,
        ArrowDown: viewport - step,
        ArrowRight: viewport + step,
        ArrowUp: viewport + step,
        PageDown: viewport - 100,
        PageUp: viewport + 100,
        Home: V_LO,
        End: XMAX,
      } as Record<string, number>
    )[e.key];
    if (next === undefined) return;
    e.preventDefault();
    moveViewport(next);
  };

  // the specimen: set with the very clamp() above, 1vw taken from the simulated viewport
  const specimen = useRef<HTMLParagraphElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const simCss = fl.sim(viewport);
  useEffect(() => {
    const el = specimen.current;
    if (!el) return;
    // the site's reduced-motion rule gives every property a 1 ms transition; without this
    // the read below would catch the size the transition starts from, not the new one
    el.style.setProperty("transition", "none", "important");
    const id = requestAnimationFrame(() => setComputed(parseFloat(getComputedStyle(el).fontSize)));
    return () => cancelAnimationFrame(id);
  }, [simCss]);
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setAvail(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const cropped = avail !== null && viewport > avail;
  const edgeDrag = useRef<number | null>(null);
  const onEdgeDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    edgeDrag.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus();
  };
  const onEdgeMove = (e: PointerEvent<HTMLDivElement>) => {
    const f = frame.current;
    if (edgeDrag.current !== e.pointerId || !f) return;
    moveViewport(e.clientX - f.getBoundingClientRect().left);
  };
  const onEdgeUp = () => {
    edgeDrag.current = null;
  };

  // copying the CSS
  const code = useRef<HTMLElement>(null);
  const copiedTimer = useRef(0);
  useEffect(() => () => clearTimeout(copiedTimer.current), []);
  const copy = () => {
    const done = () => {
      setCopied(true);
      clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopied(false), 1600);
    };
    const select = () => {
      const el = code.current;
      const sel = getSelection();
      if (!el || !sel) return;
      const r = document.createRange();
      r.selectNodeContents(el);
      sel.removeAllRanges();
      sel.addRange(r);
    };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(fl.css).then(done, select);
    else select();
  };

  const slope = fl.m * 100;
  const short = zoomGain < 1.995;
  const label = `Font size against viewport width. ${spec.minS} px at ${spec.minV} px wide, rising in a straight line to ${spec.maxS} px at ${spec.maxV} px wide, held flat outside. At the simulated viewport of ${viewport} px the size is ${size.toFixed(2)} px; at 200% zoom it is drawn ${zoomGain.toFixed(2)} times larger.`;

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div ref={plot} className="relative touch-none select-none" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <canvas ref={canvas} className="block h-[clamp(17rem,56vw,26rem)] w-full cursor-crosshair" role="img" aria-label={label} />
          {L ? (
            <>
              <div
                role="slider"
                tabIndex={0}
                aria-label="Simulated viewport width"
                aria-valuemin={V_LO}
                aria-valuemax={XMAX}
                aria-valuenow={viewport}
                aria-valuetext={`${viewport} pixels wide, font size ${size.toFixed(2)} pixels`}
                data-drag="view"
                onPointerDown={onDown}
                onKeyDown={onViewKey}
                className="group absolute w-5 -translate-x-1/2 cursor-col-resize outline-offset-0"
                style={{ left: L.X(viewport), top: L.pad.t, height: L.ph }}
              >
                <span aria-hidden="true" className="absolute -bottom-1.5 left-1/2 block size-3 -translate-x-1/2 rotate-45 border border-mark bg-paper group-hover:bg-mark" />
              </div>
              {(["min", "max"] as const).map((k) => {
                const v = k === "min" ? spec.minV : spec.maxV;
                const s = k === "min" ? spec.minS : spec.maxS;
                return (
                  <button
                    key={k}
                    type="button"
                    aria-label={`${k === "min" ? "Smallest" : "Largest"} point: ${s} pixels at a ${v} pixel viewport. Left and Right move the viewport, Up and Down the size; Shift for bigger steps.`}
                    data-drag={k}
                    onPointerDown={onDown}
                    onKeyDown={onPointKey}
                    className="group absolute grid size-7 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none place-items-center active:cursor-grabbing"
                    style={{ left: L.X(v), top: L.Y(s) }}
                  >
                    <span className="block size-3 border-[1.5px] border-ink bg-paper group-hover:bg-ink" />
                  </button>
                );
              })}
            </>
          ) : null}
        </div>

        <div className="border-t border-rule px-4 pb-5 pt-4 sm:px-6">
          <div ref={strip} className="w-full">
            <div ref={frame} className="relative max-w-full" style={{ width: viewport }}>
              {/* the viewport's width, dimensioned */}
              <div aria-hidden="true" className="t-meta mb-2 flex items-center text-mark">
                <span className="h-2.5 border-l border-mark" />
                <span className="h-px flex-1 bg-mark" />
                <span className="whitespace-nowrap px-2 tabular-nums">
                  {viewport} px viewport{cropped ? `, cut at ${avail} px` : ""}
                </span>
                <span className="h-px flex-1 bg-mark" />
                {cropped ? null : <span className="h-2.5 border-l border-mark" />}
              </div>
              <div className={`overflow-hidden border border-(--rule-strong) bg-paper px-4 py-4 ${cropped ? "border-r-0" : ""}`}>
                <p className="t-meta mb-3 text-ink-3">Sample heading at {size.toFixed(2)} px</p>
                <p ref={specimen} className="font-serif leading-[1.1] tracking-[-0.015em] text-ink [overflow-wrap:anywhere]" style={{ fontSize: simCss }}>
                  Type that grows with the window, and stops
                </p>
              </div>
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Simulated viewport edge"
                aria-valuemin={V_LO}
                aria-valuemax={XMAX}
                aria-valuenow={viewport}
                tabIndex={cropped ? -1 : 0}
                onPointerDown={onEdgeDown}
                onPointerMove={onEdgeMove}
                onPointerUp={onEdgeUp}
                onPointerCancel={onEdgeUp}
                onKeyDown={onViewKey}
                className={`group absolute bottom-0 right-0 top-6 w-4 translate-x-1/2 cursor-col-resize touch-none ${cropped ? "hidden" : ""}`}
              >
                <span aria-hidden="true" className="absolute left-1/2 top-1/2 h-10 w-2 -translate-x-1/2 -translate-y-1/2 border border-(--rule-strong) bg-paper group-hover:border-mark group-focus-visible:border-mark" />
              </div>
            </div>
          </div>
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3 sm:px-6">
          Solid: the clamped size · dashed: the preferred value alone · 1rem = {REM} px
        </figcaption>
      </figure>

      <div className="space-y-4">
        <Controls label="Fluid type">
          <Select label="Example" value={example} options={exampleOptions} onChange={choose} />
          <Slider label="Smallest size" value={spec.minS} min={S_LO} max={S_HI} onChange={(v) => tune({ minS: v })} format={(v) => `${v} px`} />
          <Slider label="Largest size" value={spec.maxS} min={S_LO} max={S_HI} onChange={(v) => tune({ maxS: v })} format={(v) => `${v} px`} />
          <Slider label="From viewport" value={spec.minV} min={V_LO} max={XMAX - GAP} step={5} onChange={(v) => tune({ minV: v })} format={(v) => `${v} px`} />
          <Slider label="To viewport" value={spec.maxV} min={V_LO + GAP} max={XMAX} step={5} onChange={(v) => tune({ maxV: v })} format={(v) => `${v} px`} />
          <Slider label="Viewport" value={viewport} min={V_LO} max={XMAX} onChange={moveViewport} format={(v) => `${v} px`} />
        </Controls>
        <Hint>Drag the two square points on the graph, the viewport line, or the edge of the sample. Focus any of them for the arrow keys.</Hint>
      </div>

      <div className="grid gap-8 border-t border-rule pt-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-2">
          <p className="t-meta text-ink-3">CSS</p>
          <pre className="t-mono overflow-x-auto whitespace-pre-wrap break-all border border-rule bg-paper-2 px-3 py-2.5 text-ink">
            <code ref={code}>{fl.css}</code>
          </pre>
          <div className="flex items-center gap-3">
            <Button onClick={copy}>Copy CSS</Button>
            <span className="t-meta text-mark" aria-live="polite">
              {copied ? "Copied" : ""}
            </span>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-5">
          <Readout label="Slope" value={`${slope >= 0 ? "+" : ""}${slope.toFixed(2)} px per 100 px`} />
          <Readout label="Size here" value={px(size)} />
          <Readout label="Browser computes" value={computed === null ? "..." : px(computed)} />
          <Readout
            label="At 200% zoom"
            value={
              <span className={short ? "text-mark" : undefined}>
                {px(zoomed)} · {zoomGain.toFixed(2)}×
              </span>
            }
          />
        </div>
      </div>
      <Hint>
        {short
          ? `Zooming to 200% makes this text only ${zoomGain.toFixed(2)} times larger at a ${viewport} px window: zoom halves the viewport the page sees, so the vw part shrinks back. WCAG 1.4.4 asks for text that can reach 200%.`
          : zoomGain > 2.005
            ? `At a ${viewport} px window, 200% zoom makes this text ${zoomGain.toFixed(2)} times larger: here the size grows as the viewport narrows.`
            : `At a ${viewport} px window, 200% zoom makes this text twice as large: the size is the same at ${viewport} px and ${viewport / 2} px, so nothing takes the zoom back.`}
      </Hint>
    </div>
  );
}
