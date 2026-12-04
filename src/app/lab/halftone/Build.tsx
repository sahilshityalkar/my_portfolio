"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent, type PointerEvent } from "react";
import { clamp, useCanvasSize, useTokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import {
  ROUND_TOUCH,
  SUB,
  addDot,
  cellAt,
  cellsOver,
  dotSize,
  dotsPath,
  fromImage,
  generated,
  lightAt,
  meanInk,
  samplesOf,
  WEDGE,
  type Screen,
  type Shape,
} from "./screen";

const shapes = [
  { value: "round", label: "Round dots" },
  { value: "square", label: "Square dots" },
  { value: "line", label: "Lines" },
] as const satisfies readonly { value: Shape; label: string }[];

/** The loupe shows this many cells across. */
const LOUPE = 5;
/** Exported PNGs are this many pixels wide. */
const EXPORT_W = 1800;

const pct = (v: number, d = 1) => `${(v * 100).toFixed(d)}%`;
const px = (v: number) => `${v.toFixed(2)} px`;

type Picture = { src: Float32Array; name: string };

export default function Build() {
  const [shape, setShape] = useState<Shape>("round");
  const [angle, setAngle] = useState(45);
  const [cell, setCell] = useState(10);
  const [picture, setPicture] = useState<Picture | null>(null);
  const [fail, setFail] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  // the loupe's centre, as a fraction of the picture: the 80% step of the wedge
  const [at, setAt] = useState({ x: 0.86, y: 0.75 });
  const [printed, setPrinted] = useState<number | null>(null);
  const tokens = useTokens();

  const main = useRef<HTMLCanvasElement>(null);
  const loupe = useRef<HTMLCanvasElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const measure = useRef<HTMLCanvasElement | null>(null);
  const size = useCanvasSize(main);
  const lsize = useCanvasSize(loupe);

  // the sample picture is computed after the first paint, never on the server
  const [sample, setSample] = useState<Float32Array | null>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => setSample(generated()));
    return () => cancelAnimationFrame(id);
  }, []);
  const source = picture?.src ?? sample;
  const sourceInk = useMemo(() => (source ? meanInk(source) : 0), [source]);

  const w = size?.w ?? 0;
  const h = size?.h ?? 0;
  const theta = (angle * Math.PI) / 180;
  const scr: Screen = useMemo(() => ({ s: cell, theta, ox: w / 2, oy: h / 2 }), [cell, theta, w, h]);
  const cells = useMemo(() => (source && w && h ? cellsOver(source, scr, w, h) : null), [source, scr, w, h]);
  const path = useMemo(() => (cells ? dotsPath(cells, shape, cell, theta) : null), [cells, shape, cell, theta]);
  const dots = useMemo(() => {
    if (!cells) return 0;
    let n = 0;
    for (let k = 0; k < cells.n; k++) if (cells.ink[k]! > 0.0005) n++;
    return n;
  }, [cells]);

  // the cell under the loupe, and its numbers
  const centre = useMemo(() => (w && h ? cellAt(scr, at.x * w, at.y * h) : null), [scr, at, w, h]);
  const probe = useMemo(() => {
    if (!centre || !source) return null;
    const pts = samplesOf(scr, centre.x, centre.y);
    const light = pts.reduce((s, [x, y]) => s + lightAt(source, x / w, y / h), 0) / pts.length;
    const ink = clamp(1 - light, 0, 1);
    return { light, ink, size: dotSize(shape, ink, cell) };
  }, [centre, source, scr, shape, cell, w, h]);

  const sheet = tokens ? (tokens.night ? tokens.ink : tokens.paper) : "";
  const ink = tokens ? (tokens.night ? tokens.paper : tokens.ink) : "";

  // the screened picture, then the ink on it counted from its own pixels
  useEffect(() => {
    const el = main.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens || !path) return;
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    ctx.fillStyle = sheet;
    ctx.fillRect(0, 0, size.w, size.h);
    ctx.fillStyle = ink;
    ctx.fill(path);
    // the sample's wedge, labelled in the print's own ink where there is room beside it
    if (!picture && size.w >= 500) {
      ctx.font = `10px ${tokens.mono}`;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      const x = WEDGE.x1 * size.h + 6;
      for (let k = 0; k <= 10; k += 2) {
        const y = (WEDGE.y0 + (k + 0.5) * WEDGE.step) * size.h;
        const text = `${k * 10}%`;
        const tw = ctx.measureText(text).width;
        ctx.fillStyle = sheet;
        ctx.fillRect(x - 2, y - 7, tw + 4, 14);
        ctx.fillStyle = ink;
        ctx.fillText(text, x, y + 0.5);
      }
    }
    const id = requestAnimationFrame(() => {
      // drawn again in black on white on a canvas kept for reading back, so
      // each pixel's ink is simply 1 minus its value
      const m = (measure.current ??= document.createElement("canvas"));
      m.width = el.width;
      m.height = el.height;
      const mc = m.getContext("2d", { willReadFrequently: true });
      if (!mc) return;
      mc.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
      mc.fillStyle = "#ffffff";
      mc.fillRect(0, 0, size.w, size.h);
      mc.fillStyle = "#000000";
      mc.fill(path);
      const d = mc.getImageData(0, 0, m.width, m.height).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += 255 - d[i]!;
      setPrinted(sum / 255 / (d.length / 4));
    });
    return () => cancelAnimationFrame(id);
  }, [size, tokens, path, sheet, ink, picture]);

  // the loupe: LOUPE by LOUPE cells around the centre cell, magnified, with the screen drawn in
  useEffect(() => {
    const el = loupe.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !lsize || !tokens || !cells || !centre || !probe || !w) return;
    const L = lsize.w;
    const k = L / (LOUPE * cell);
    const tx = L / 2 - centre.x * k;
    const ty = lsize.h / 2 - centre.y * k;
    const X = (x: number) => tx + x * k;
    const Y = (y: number) => ty + y * k;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, el.width, el.height);
    ctx.setTransform(lsize.dpr * k, 0, 0, lsize.dpr * k, lsize.dpr * tx, lsize.dpr * ty);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    ctx.fillStyle = sheet;
    ctx.fillRect(0, 0, w, h);
    // only the dots near the loupe
    const near = new Path2D();
    const reach = (LOUPE / 2 + 1.5) * cell;
    for (let i = 0; i < cells.n; i++) {
      if (Math.abs(cells.cx[i]! - centre.x) < reach && Math.abs(cells.cy[i]! - centre.y) < reach)
        addDot(near, shape, cells.cx[i]!, cells.cy[i]!, cells.ink[i]!, cell, theta);
    }
    ctx.fillStyle = ink;
    ctx.fill(near);
    // the cell lattice
    const ux = Math.cos(theta);
    const uy = Math.sin(theta);
    const long = (LOUPE + 4) * cell;
    ctx.beginPath();
    for (let m = -LOUPE; m <= LOUPE; m++) {
      const off = (m + 0.5) * cell;
      // lines along u at v = off, and along v at u = off
      ctx.moveTo(centre.x - long * ux - off * uy, centre.y - long * uy + off * ux);
      ctx.lineTo(centre.x + long * ux - off * uy, centre.y + long * uy + off * ux);
      ctx.moveTo(centre.x + off * ux + long * uy, centre.y + off * uy - long * ux);
      ctx.lineTo(centre.x + off * ux - long * uy, centre.y + off * uy + long * ux);
    }
    ctx.strokeStyle = tokens.mark;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1 / k;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.restore();

    // the centre cell, its samples and the size of its dot, in screen pixels
    ctx.setTransform(lsize.dpr, 0, 0, lsize.dpr, 0, 0);
    const hs = cell / 2;
    const corner = (a: number, b: number) => [X(centre.x + a * hs * ux - b * hs * uy), Y(centre.y + a * hs * uy + b * hs * ux)] as const;
    ctx.beginPath();
    ctx.moveTo(...corner(1, 1));
    ctx.lineTo(...corner(-1, 1));
    ctx.lineTo(...corner(-1, -1));
    ctx.lineTo(...corner(1, -1));
    ctx.closePath();
    ctx.strokeStyle = tokens.mark;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = tokens.mark;
    for (const [sx, sy] of samplesOf(scr, centre.x, centre.y)) {
      ctx.beginPath();
      ctx.arc(X(sx), Y(sy), 1.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // the dimension: radius along the diagonal, side along u, thickness along v
    const cx0 = X(centre.x);
    const cy0 = Y(centre.y);
    const d = probe.size * k;
    let a: [number, number];
    let b: [number, number];
    let label: string;
    if (shape === "round") {
      const dir = theta - (3 * Math.PI) / 4;
      a = [cx0, cy0];
      b = [cx0 + d * Math.cos(dir), cy0 + d * Math.sin(dir)];
      label = `r ${probe.size.toFixed(2)}`;
    } else if (shape === "square") {
      a = [cx0 - (d / 2) * ux, cy0 - (d / 2) * uy];
      b = [cx0 + (d / 2) * ux, cy0 + (d / 2) * uy];
      label = `side ${probe.size.toFixed(2)}`;
    } else {
      a = [cx0 + (d / 2) * uy, cy0 - (d / 2) * ux];
      b = [cx0 - (d / 2) * uy, cy0 + (d / 2) * ux];
      label = `t ${probe.size.toFixed(2)}`;
    }
    if (d > 0.5) {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / len;
      const ny = (b[0] - a[0]) / len;
      ctx.beginPath();
      ctx.moveTo(...a);
      ctx.lineTo(...b);
      for (const p of shape === "round" ? [b] : [a, b]) {
        ctx.moveTo(p[0] - nx * 5, p[1] - ny * 5);
        ctx.lineTo(p[0] + nx * 5, p[1] + ny * 5);
      }
      // a halo in the sheet's colour keeps the dimension legible over ink
      ctx.strokeStyle = sheet;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = tokens.mark;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    // the label sits in the loupe's top left corner, on a chip
    ctx.font = `11px ${tokens.mono}`;
    const text = `${label} px · ink ${pct(probe.ink)}`;
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = tokens.paper;
    ctx.fillRect(8, 8, tw + 12, 20);
    ctx.strokeStyle = tokens.mark;
    ctx.lineWidth = 1;
    ctx.strokeRect(8.5, 8.5, tw + 11, 19);
    ctx.fillStyle = tokens.mark;
    ctx.textBaseline = "middle";
    ctx.fillText(text, 14, 18.5);
  }, [lsize, tokens, cells, centre, probe, w, h, cell, theta, shape, scr, sheet, ink]);

  // moving the loupe
  const moveTo = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setAt({ x: clamp((e.clientX - r.left) / r.width, 0, 1), y: clamp((e.clientY - r.top) / r.height, 0, 1) });
  };
  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    moveTo(e);
  };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) moveTo(e);
  };
  const onKey = (e: KeyboardEvent) => {
    if (!w || !h) return;
    const n = e.shiftKey ? 5 : 1;
    const dx = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    const dy = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
    if (!dx && !dy) return;
    e.preventDefault();
    // step from the centre of the current cell, so every press lands on another cell
    // (from a raw position a turned lattice can round back to the same one)
    setAt((p) => {
      const c = cellAt(scr, p.x * w, p.y * h);
      return { x: clamp((c.x + dx * n * cell) / w, 0, 1), y: clamp((c.y + dy * n * cell) / h, 0, 1) };
    });
  };

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    // an object URL points at the file in this tab's memory: nothing is uploaded
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.src = url;
    img
      .decode()
      .then(() => {
        setPicture({ src: fromImage(img), name: f.name });
        setFail(null);
      })
      .catch(() => setFail(`${f.name} could not be read as a picture.`))
      .finally(() => URL.revokeObjectURL(url));
  };

  const exportPng = () => {
    if (!path || !w || !h) return;
    const k = EXPORT_W / w;
    const c = document.createElement("canvas");
    c.width = EXPORT_W;
    // the stage is 3 by 2; its height in CSS pixels is rounded, the file's is not
    c.height = Math.round((EXPORT_W * 2) / 3);
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.fillStyle = "#000000";
    ctx.fill(path);
    const name = `halftone-${shape}-${angle}deg-${cell}px.png`;
    c.toBlob((blob) => {
      if (!blob) {
        setSaid("This browser could not encode the PNG.");
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setSaid(`Saved ${name}: ${c.width} × ${c.height} pixels, the screen as shown scaled ${k.toFixed(2)} times (cells of ${(cell * k).toFixed(1)} px), ${dots.toLocaleString("en-GB")} inked cells in black on white, ${(blob.size / 1024).toFixed(0)} kB.`);
    }, "image/png");
  };

  const what = picture ? picture.name : "the sample picture";
  const shapeName = shapes.find((s) => s.value === shape)!.label.toLowerCase();
  const merged = shape === "round" && probe && probe.ink > ROUND_TOUCH;
  const sizeLabel = shape === "round" ? "Dot radius" : shape === "square" ? "Dot side" : "Line thickness";
  const across = probe ? (shape === "round" ? (2 * probe.size) / cell : probe.size / cell) : 0;
  const rule =
    shape === "round"
      ? merged
        ? `Past ${pct(ROUND_TOUCH)} a round dot would overlap its four neighbours, so it is clipped to the cell and its radius solved again for the same area.`
        : `The area is the ink, so the radius grows with its square root: r = s × √(ink ÷ π). At ${pct(ROUND_TOUCH)}, π ÷ 4, dots touch.`
      : shape === "square"
        ? "The area is the ink, so the side grows with its square root: side = s × √ink. Squares meet edge to edge only at 100%."
        : "A line has the cell's full length, so its thickness is the ink itself: t = s × ink.";

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="grid lg:grid-cols-[minmax(0,1fr)_17rem]">
          <div className="relative">
            <canvas
              ref={main}
              className="block aspect-[3/2] w-full touch-none"
              role="img"
              aria-label={`A halftone of ${what}: ${shapeName} on a screen of ${cell} pixel cells at ${angle} degrees, ${dots} dots. ${printed !== null ? `${pct(printed)} of the sheet is inked for ${pct(sourceInk)} of ink in the source.` : ""}`}
              onPointerDown={onDown}
              onPointerMove={onMove}
            />
            {centre && w ? (
              <button
                type="button"
                onKeyDown={onKey}
                aria-label={`Loupe, on the cell at ${Math.round((centre.x / w) * 100)}% across and ${Math.round((centre.y / h) * 100)}% down. Arrow keys move it one cell, Shift moves it five.`}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 border border-mark"
                style={{
                  left: `${(centre.x / w) * 100}%`,
                  top: `${(centre.y / h) * 100}%`,
                  width: LOUPE * cell,
                  // the loupe is wider than tall on phones: mark only what it shows
                  height: lsize ? (LOUPE * cell * lsize.h) / lsize.w : LOUPE * cell,
                }}
              />
            ) : null}
          </div>
          <div className="flex flex-col border-t border-rule sm:flex-row lg:flex-col lg:border-l lg:border-t-0">
            <div className="sm:w-64 sm:shrink-0 sm:border-r sm:border-rule lg:w-auto lg:border-r-0">
              <p className="t-meta flex justify-between gap-3 border-b border-rule px-4 py-2 text-ink-3">
                <span className="text-mark">Loupe</span>
                <span>
                  {LOUPE} × {LOUPE} cells{lsize ? `, × ${(lsize.w / (LOUPE * cell)).toFixed(1)}` : ""}
                </span>
              </p>
              <canvas
                ref={loupe}
                className="block aspect-[3/2] w-full sm:aspect-square"
                role="img"
                aria-label={
                  probe
                    ? `Magnified: the marked cell averages ${SUB * SUB} samples to ${pct(probe.light)} light, so it prints ${pct(probe.ink)} ink as a ${shape === "line" ? "line" : "dot"} of ${sizeLabel.toLowerCase().replace("dot ", "")} ${px(probe.size)}.`
                    : "Magnified cells under the loupe."
                }
              />
            </div>
            {probe ? (
              <dl className="grid content-start gap-y-3 border-t border-rule px-4 py-4 sm:border-t-0 lg:border-t">
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="t-meta text-ink-3">Light, mean of {SUB * SUB}</dt>
                  <dd className="t-mono tabular-nums text-ink">{pct(probe.light)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="t-meta text-ink-3">Ink, 1 minus light</dt>
                  <dd className="t-mono tabular-nums text-mark">{pct(probe.ink)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="t-meta text-ink-3">{sizeLabel}</dt>
                  <dd className="t-mono tabular-nums text-ink">{px(probe.size)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="t-meta text-ink-3">{shape === "round" ? "Diameter" : shape === "square" ? "Side" : "Thickness"} ÷ cell</dt>
                  <dd className="t-mono tabular-nums text-ink">{across.toFixed(3)}</dd>
                </div>
                <dd className="t-mono text-[0.75rem] leading-normal text-ink-3">{rule}</dd>
              </dl>
            ) : null}
          </div>
        </div>
        <figcaption className="t-meta flex flex-wrap gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-ink-3">
          <span>
            {picture
              ? `Your picture: ${picture.name}, read on this device only`
              : "Sample picture, generated from formulas: a lit sphere, its shadow and a wedge in steps of 10% ink"}
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block size-2.5 border border-mark" />
            Loupe: drag on the picture, or focus it and use the arrow keys
          </span>
        </figcaption>
      </figure>

      <Controls label="Screen">
        <Select label="Dot" value={shape} options={shapes} onChange={setShape} />
        <Slider label="Angle" value={angle} min={0} max={90} onChange={setAngle} format={(v) => `${v}°`} />
        <Slider label="Cell size" value={cell} min={4} max={32} onChange={setCell} format={(v) => `${v} px`} />
        <Button onClick={() => file.current?.click()}>Choose a picture</Button>
        {/* always rendered, so pressing it never drops keyboard focus */}
        <Button
          pressed={!picture}
          onClick={() => {
            setPicture(null);
            setFail(null);
          }}
        >
          Sample picture
        </Button>
        <Button onClick={exportPng}>Export PNG</Button>
        <input ref={file} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={onFile} />
      </Controls>
      <p className="t-mono text-[0.75rem] text-mark empty:hidden" role="status">
        {fail ?? said}
      </p>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Screen ruling" value={`${(96 / cell).toFixed(1)} lines per inch`} />
        <Readout label="Cells inked" value={dots.toLocaleString("en-GB")} />
        <Readout label="Ink in the source" value={pct(sourceInk)} />
        <Readout label="Ink on the sheet" value={printed !== null ? pct(printed) : ""} />
      </div>

      <Hint>
        Ruling counts cells per CSS inch of 96 pixels. Ink on the sheet is counted pixel by pixel from the dots drawn at this stage&apos;s resolution, edges included; ink in the source is the mean of 1 minus the light of every source pixel. Your picture never leaves this page.
      </Hint>
    </div>
  );
}
