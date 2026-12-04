"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from "react";
import { clamp, useTokens } from "@/lab/kit";
import { Button, Controls, Hint, Select, Slider } from "@/lab/ui";
import { drawPicture, H, LAMP, W } from "./picture";

type Fit = "cover" | "contain" | "none";
type Mode = "focal" | "centred" | "default";
type Box = { w: number; h: number };
type Pt = { x: number; y: number };

const fits = [
  { value: "cover", label: "cover" },
  { value: "contain", label: "contain" },
  { value: "none", label: "none" },
] as const satisfies readonly { value: Fit; label: string }[];

const modes = [
  { value: "focal", label: "The focal point, as percentages" },
  { value: "centred", label: "Centred on the focal point" },
  { value: "default", label: "The default, 50% 50%" },
] as const satisfies readonly { value: Mode; label: string }[];

/** The three frames, each with its aspect ratio, its stroke on the picture and the corner its tag sits in. */
const CROPS = [
  { key: "square", name: "Square", ratio: "1:1", aspect: 1, dash: "", corner: "tl" },
  { key: "wide", name: "Wide", ratio: "12:5", aspect: 12 / 5, dash: "7 4", corner: "bl" },
  { key: "tall", name: "Tall", ratio: "9:16", aspect: 9 / 16, dash: "2 3", corner: "tr" },
] as const;

const pct = (v: number) => `${+(v * 100).toFixed(1)}%`;

/**
 * What the browser does with object-fit and object-position, written out:
 * the picture is scaled by the fit, then placed so that the point p across
 * the picture lines up with the point p across the box.
 */
function geometry(fit: Fit, box: Box, pos: Pt, focal: Pt) {
  const s = fit === "cover" ? Math.max(box.w / W, box.h / H) : fit === "contain" ? Math.min(box.w / W, box.h / H) : 1;
  const rw = W * s;
  const rh = H * s;
  const rx = (box.w - rw) * pos.x;
  const ry = (box.h - rh) * pos.y;
  // the part of the picture inside the box, as fractions of the picture
  const u0 = clamp(-rx / rw, 0, 1);
  const u1 = clamp((box.w - rx) / rw, 0, 1);
  const v0 = clamp(-ry / rh, 0, 1);
  const v1 = clamp((box.h - ry) / rh, 0, 1);
  const fx = rx + focal.x * rw;
  const fy = ry + focal.y * rh;
  const inside = fx >= 0 && fx <= box.w && fy >= 0 && fy <= box.h;
  return { s, rw, rh, rx, ry, u0, u1, v0, v1, fx, fy, inside };
}

/** The object-position that puts the focal point at the box's centre, held back where the picture would leave the box. */
function centredOn(fit: Fit, box: Box, focal: Pt): Pt {
  const { rw, rh } = geometry(fit, box, { x: 0.5, y: 0.5 }, focal);
  const axis = (f: number, r: number, b: number) => (Math.abs(r - b) < 0.01 ? 0.5 : clamp((f * r - b / 2) / (r - b), 0, 1));
  return { x: axis(focal.x, rw, box.w), y: axis(focal.y, rh, box.h) };
}

/** A box's CSS size, kept current. */
function useBox(ref: RefObject<HTMLElement | null>): Box | null {
  const [box, setBox] = useState<Box | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      // hidden (a zero box): keep the last measurement
      if (r.width < 2 || r.height < 2) return;
      setBox((b) => (b && Math.abs(b.w - r.width) < 0.01 && Math.abs(b.h - r.height) < 0.01 ? b : { w: r.width, h: r.height }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return box;
}

export default function Build() {
  const tokens = useTokens();
  const [focal, setFocal] = useState<Pt>(LAMP);
  const [fit, setFit] = useState<Fit>("cover");
  const [mode, setMode] = useState<Mode>("focal");
  const [src, setSrc] = useState<string | null>(null);

  // the picture, drawn in the current theme and handed to real img elements as a file
  useEffect(() => {
    if (!tokens) return;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    drawPicture(ctx, tokens);
    let url: string | null = null;
    let live = true;
    c.toBlob((b) => {
      if (!b || !live) return;
      url = URL.createObjectURL(b);
      setSrc(url);
    });
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [tokens]);

  const source = useRef<HTMLDivElement>(null);
  const sq = useRef<HTMLDivElement>(null);
  const wide = useRef<HTMLDivElement>(null);
  const tall = useRef<HTMLDivElement>(null);
  const sBox = useBox(source);
  const boxes = [useBox(sq), useBox(wide), useBox(tall)];
  const refs = [sq, wide, tall];

  const frames = CROPS.map((c, i) => {
    const box = boxes[i] ?? { w: 300, h: 300 / c.aspect };
    const pos = mode === "default" ? { x: 0.5, y: 0.5 } : mode === "focal" ? focal : centredOn(fit, box, focal);
    return { ...c, box, measured: !!boxes[i], pos, g: geometry(fit, box, pos, focal) };
  });

  // dragging the focal point on the picture
  const handle = useRef<HTMLDivElement>(null);
  const dragging = useRef<number | null>(null);
  const fromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setFocal({
      x: Math.round(clamp((e.clientX - r.left) / r.width, 0, 1) * 1000) / 1000,
      y: Math.round(clamp((e.clientY - r.top) / r.height, 0, 1) * 1000) / 1000,
    });
  };
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragging.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    handle.current?.focus();
    fromPointer(e);
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (dragging.current === e.pointerId) fromPointer(e);
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    if (dragging.current === e.pointerId) dragging.current = null;
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 0.1 : 0.01;
    const d: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const m = d[e.key];
    if (!m) return;
    e.preventDefault();
    setFocal((f) => ({
      x: Math.round(clamp(f.x + m[0], 0, 1) * 1000) / 1000,
      y: Math.round(clamp(f.y + m[1], 0, 1) * 1000) / 1000,
    }));
  };

  const css =
    mode === "centred"
      ? [`img {\n  object-fit: ${fit};\n}`, ...frames.map((f) => `.${f.key} img {\n  object-position: ${pct(f.pos.x)} ${pct(f.pos.y)};\n}`)].join("\n")
      : `img {\n  object-fit: ${fit};\n  object-position: ${mode === "default" ? "50% 50%" : `${pct(focal.x)} ${pct(focal.y)}`};\n}`;

  const sw = sBox?.w ?? 0;
  const sh = sBox?.h ?? 0;
  const labelRight = focal.x > 0.62;
  const focalText = `${pct(focal.x)} · ${pct(focal.y)}`;

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="grid gap-6 p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
          <div className="min-w-0">
            <p className="t-meta mb-2 flex flex-wrap justify-between gap-x-3 text-ink-3">
              <span className="whitespace-nowrap">The picture · {W} × {H}</span>
              <span className="whitespace-nowrap text-mark">Focal {focalText}</span>
            </p>
            <div
              ref={source}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              className="relative aspect-[3/2] w-full cursor-crosshair touch-none select-none border border-(--rule-strong) bg-paper"
            >
              {src ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={src} alt="Sample picture: a lighthouse on a headland, a boat and the moon, drawn in ink" className="block h-full w-full" draggable={false} />
              ) : null}
              {sBox ? (
                <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" viewBox={`0 0 ${sw} ${sh}`} aria-hidden="true">
                  {/* what each frame shows of the picture */}
                  {frames.map((f) => {
                    const x0 = f.g.u0 * sw;
                    const x1 = f.g.u1 * sw;
                    const y0 = f.g.v0 * sh;
                    const y1 = f.g.v1 * sh;
                    const tw = f.ratio.length * 6.6 + 8;
                    const tx = f.corner === "tr" ? x1 - tw - 3 : x0 + 3;
                    const ty = f.corner === "bl" ? y1 - 17 : y0 + 3;
                    return (
                      <g key={f.key}>
                        <rect x={x0 + 1} y={y0 + 1} width={Math.max(0, x1 - x0 - 2)} height={Math.max(0, y1 - y0 - 2)} fill="none" stroke="var(--ink)" strokeWidth={1.5} strokeDasharray={f.dash} />
                        <rect x={tx} y={ty} width={tw} height={14} fill="var(--ink)" />
                        <text x={tx + tw / 2} y={ty + 10.5} textAnchor="middle" fill="var(--paper)" fontSize={10.5} style={{ fontFamily: "var(--mono)" }}>
                          {f.ratio}
                        </text>
                      </g>
                    );
                  })}
                  {/* ticks every tenth along the top and left edges */}
                  <g stroke="var(--ink-3)" strokeWidth={1}>
                    {Array.from({ length: 9 }, (_, k) => (k + 1) / 10).map((t) => (
                      <g key={t}>
                        <line x1={t * sw} x2={t * sw} y1={0} y2={t === 0.5 ? 9 : 5} />
                        <line x1={0} x2={t === 0.5 ? 9 : 5} y1={t * sh} y2={t * sh} />
                      </g>
                    ))}
                  </g>
                  {/* the focal point and its guides */}
                  <g stroke="var(--mark)" strokeWidth={1}>
                    <line x1={0} x2={sw} y1={focal.y * sh} y2={focal.y * sh} strokeDasharray="3 4" />
                    <line x1={focal.x * sw} x2={focal.x * sw} y1={0} y2={sh} strokeDasharray="3 4" />
                    <circle cx={focal.x * sw} cy={focal.y * sh} r={9} fill="none" strokeWidth={1.75} />
                  </g>
                </svg>
              ) : null}
              <div
                ref={handle}
                role="slider"
                tabIndex={0}
                aria-label="Focal point: arrow keys move it, Shift for larger steps"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(focal.x * 1000) / 10}
                aria-valuetext={`${pct(focal.x)} across, ${pct(focal.y)} down`}
                onKeyDown={onKey}
                className="absolute h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full outline-offset-2"
                style={{ left: `${focal.x * 100}%`, top: `${focal.y * 100}%` }}
              >
                <span
                  aria-hidden="true"
                  className={`t-meta absolute top-1/2 hidden -translate-y-1/2 whitespace-nowrap bg-paper px-1 text-mark sm:block ${labelRight ? "right-full mr-1" : "left-full ml-1"}`}
                >
                  {focalText}
                </span>
              </div>
            </div>
          </div>

          <div className="min-w-0 space-y-3">
            <p className="t-meta text-ink-3">The rule</p>
            <pre className="t-mono overflow-x-auto whitespace-pre border border-rule bg-paper p-3 text-[0.8125rem] leading-relaxed text-ink">{css}</pre>
            <p className="max-w-[40ch] text-[0.9375rem] leading-snug text-ink-2">
              {mode === "focal"
                ? "The point that far across the picture is pinned to the point that far across each box, so the focal point stays in frame but is not centred."
                : mode === "centred"
                  ? "Each box gets its own value, worked out from its size, that brings the focal point to the centre until the picture's edge stops it."
                  : "The picture's centre is pinned to each box's centre, wherever the subject is."}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,0.5625fr)] gap-4 border-t border-rule p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,2.4fr)_minmax(0,0.5625fr)] sm:p-6">
          {frames.map((f, i) => (
            <div key={f.key} className={`min-w-0 ${f.key === "wide" ? "order-last col-span-2 sm:order-none sm:col-span-1" : ""}`}>
              <p className="t-meta mb-2 truncate text-ink-3">
                <span className="text-ink">{f.ratio}</span>
                <span className="hidden sm:inline"> {f.name}</span>
              </p>
              <div ref={refs[i]} className={`${f.key} relative w-full overflow-hidden border border-(--rule-strong) bg-paper`} style={{ aspectRatio: String(f.aspect) }}>
                {src ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={src}
                    alt={`The picture in the ${f.ratio} frame, focal point ${f.g.inside ? "in view" : "out of frame"}`}
                    className="absolute inset-0 block h-full w-full"
                    style={{ objectFit: fit, objectPosition: `${pct(f.pos.x)} ${pct(f.pos.y)}` }}
                    draggable={false}
                  />
                ) : null}
                {f.measured ? (
                  <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${f.box.w} ${f.box.h}`} aria-hidden="true">
                    {/* the picture's own edge, where it does not fill the box */}
                    {f.g.rw < f.box.w - 0.5 || f.g.rh < f.box.h - 0.5 ? (
                      <rect x={f.g.rx + 0.5} y={f.g.ry + 0.5} width={f.g.rw - 1} height={f.g.rh - 1} fill="none" stroke="var(--ink-3)" strokeDasharray="4 3" />
                    ) : null}
                    {/* the box's centre */}
                    <g stroke="var(--ink-3)" strokeWidth={1}>
                      <line x1={f.box.w / 2 - 6} x2={f.box.w / 2 + 6} y1={f.box.h / 2} y2={f.box.h / 2} />
                      <line x1={f.box.w / 2} x2={f.box.w / 2} y1={f.box.h / 2 - 6} y2={f.box.h / 2 + 6} />
                    </g>
                    {f.g.inside ? (
                      <g stroke="var(--mark)" fill="none">
                        <circle cx={f.g.fx} cy={f.g.fy} r={7} strokeWidth={1.75} />
                        <line x1={f.g.fx} x2={f.g.fx} y1={f.g.fy - 12} y2={f.g.fy + 12} />
                        <line x1={f.g.fx - 12} x2={f.g.fx + 12} y1={f.g.fy} y2={f.g.fy} />
                      </g>
                    ) : (
                      // an arrow on the edge nearest the lost focal point
                      <OffFrame box={f.box} at={{ x: f.g.fx, y: f.g.fy }} />
                    )}
                  </svg>
                ) : null}
              </div>
            </div>
          ))}
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3 sm:px-6">
          Sample picture, drawn on a canvas · outlines: what each frame shows · ring: the focal point · cross: each frame&apos;s centre
        </figcaption>
      </figure>

      <Controls label="Focal point">
        <Select label="object-position" value={mode} options={modes} onChange={setMode} />
        <Select label="object-fit" value={fit} options={fits} onChange={setFit} />
        <Slider label="Focal across" value={+(focal.x * 100).toFixed(1)} min={0} max={100} step={0.5} onChange={(v) => setFocal((f) => ({ ...f, x: v / 100 }))} format={(v) => `${v}%`} />
        <Slider label="Focal down" value={+(focal.y * 100).toFixed(1)} min={0} max={100} step={0.5} onChange={(v) => setFocal((f) => ({ ...f, y: v / 100 }))} format={(v) => `${v}%`} />
        <Button onClick={() => setFocal(LAMP)}>Back to the lamp</Button>
      </Controls>

      <div className="grid gap-6 sm:grid-cols-3">
        {frames.map((f) => (
          <dl key={f.key} className="t-mono space-y-1.5 border-t border-rule pt-3 text-[0.875rem]">
            <dt className="t-meta text-ink-3">
              {f.ratio} {f.name} · {Math.round(f.box.w)} × {Math.round(f.box.h)} px
            </dt>
            <dd className="tabular-nums text-ink">
              position {pct(f.pos.x)} {pct(f.pos.y)}
            </dd>
            <dd className="tabular-nums text-ink-2">
              scale {f.g.s.toFixed(3)} · shows {pct(f.g.u1 - f.g.u0)} × {pct(f.g.v1 - f.g.v0)}
            </dd>
            <dd className={`tabular-nums ${f.g.inside ? "text-ink-2" : "text-mark"}`} aria-live="polite">
              {f.g.inside ? `focal at ${pct(f.g.fx / f.box.w)} · ${pct(f.g.fy / f.box.h)} of the box` : "focal point out of frame"}
            </dd>
          </dl>
        ))}
      </div>
      <Hint>Drag on the picture, or focus the ring and use the arrow keys (Shift for steps of 10%).</Hint>
    </div>
  );
}

/** A pencil arrow at the frame's edge, pointing to where the focal point went. */
function OffFrame({ box, at }: { box: Box; at: Pt }) {
  const x = clamp(at.x, 10, box.w - 10);
  const y = clamp(at.y, 10, box.h - 10);
  const a = Math.atan2(at.y - y, at.x - x);
  const p = (d: number, t: number) => `${x + Math.cos(a + t) * d},${y + Math.sin(a + t) * d}`;
  return <polygon points={`${p(7, 0)} ${p(7, 2.4)} ${p(7, -2.4)}`} fill="var(--mark)" />;
}
