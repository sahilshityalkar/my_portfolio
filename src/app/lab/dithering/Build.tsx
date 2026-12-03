"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { useCanvasSize, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import { bayer, dither, fromImage, generated, kernels, light, toneError, type Method } from "./dither";

const methods = [
  { value: "threshold", label: "Threshold" },
  { value: "bayer", label: "Ordered Bayer" },
  { value: "floyd", label: "Floyd and Steinberg" },
  { value: "atkinson", label: "Atkinson" },
] as const satisfies readonly { value: Method; label: string }[];
const sizes = [
  { value: "2", label: "2 × 2" },
  { value: "4", label: "4 × 4" },
  { value: "8", label: "8 × 8" },
] as const;

const pct = (v: number, d = 1) => `${(v * 100).toFixed(d)}%`;
const nameOf = (m: Method) => methods.find((x) => x.value === m)!.label;

type Picture = { img: HTMLImageElement; name: string };

/** A CSS colour as r, g, b, whatever notation the theme uses. */
function rgbOf(color: string): [number, number, number] {
  const c = document.createElement("canvas");
  c.width = c.height = 1;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);
  const d = ctx.getImageData(0, 0, 1, 1).data;
  return [d[0]!, d[1]!, d[2]!];
}

/**
 * Paint w by h values (0 to 1) onto a canvas, each as a square of `dev`
 * device pixels, mixing between the theme's dark and light so the picture
 * reads the right way round by Day and by Night. Working in device pixels
 * keeps every dithered pixel the same size at a ratio like 1.25 or 1.5,
 * where CSS pixels would land on uneven runs and print a false pattern.
 */
function paint(canvas: HTMLCanvasElement, t: Tokens, values: ArrayLike<number>, w: number, h: number, dev: number) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const dark = rgbOf(t.night ? t.paper : t.ink);
  const lite = rgbOf(t.night ? t.ink : t.paper);
  const img = new ImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const v = values[i]!;
    img.data[i * 4] = dark[0] + (lite[0] - dark[0]) * v;
    img.data[i * 4 + 1] = dark[1] + (lite[1] - dark[1]) * v;
    img.data[i * 4 + 2] = dark[2] + (lite[2] - dark[2]) * v;
    img.data[i * 4 + 3] = 255;
  }
  const off = document.createElement("canvas");
  off.width = w;
  off.height = h;
  off.getContext("2d")!.putImageData(img, 0, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  const ox = Math.floor((canvas.width - w * dev) / 2);
  const oy = Math.floor((canvas.height - h * dev) / 2);
  ctx.drawImage(off, 0, 0, w, h, ox, oy, w * dev, h * dev);
}

/** How the chosen method decides each pixel, drawn as the grid it uses. */
function Kernel({ method, level, size, serpentine }: { method: Method; level: number; size: number; serpentine: boolean }) {
  if (method === "threshold")
    return (
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-6">
        <div className="t-mono inline-grid size-16 shrink-0 place-items-center border border-mark text-mark">{level}</div>
        <p className="t-meta max-w-[64ch] text-ink-3">Every pixel on its own: white at {level} or above, black below. Nothing is passed on, so a flat grey becomes one colour.</p>
      </div>
    );
  if (method === "bayer") {
    const m = bayer(size);
    const cell = size === 8 ? "size-7" : size === 4 ? "size-9" : "size-11";
    return (
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-6">
        <div className="inline-grid shrink-0 self-start border-l border-t border-rule" style={{ gridTemplateColumns: `repeat(${size}, auto)` }}>
          {m.flat().map((v, i) => (
            <span key={i} className={`t-mono grid ${cell} place-items-center border-b border-r border-rule text-[0.6875rem] tabular-nums text-ink-2`}>
              {v}
            </span>
          ))}
        </div>
        <p className="t-meta max-w-[64ch] text-ink-3">
          Tiled over the picture: a pixel is white when its value is above (cell + 0.5) / {size * size}. {size * size} thresholds give {size * size + 1} even tones.
        </p>
      </div>
    );
  }
  const k = kernels[method];
  const cols = method === "floyd" ? 3 : 4;
  const rows = method === "floyd" ? 2 : 3;
  const grid: (string | null)[] = new Array(cols * rows).fill(null);
  grid[1] = "x";
  for (const [dx, dy, wt] of k.taps) grid[dy * cols + dx + 1] = `${wt}/${k.divisor}`;
  const kept = k.taps.reduce((s, t) => s + t[2], 0);
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-6">
      <div className="inline-grid shrink-0 self-start border-l border-t border-rule" style={{ gridTemplateColumns: `repeat(${cols}, auto)` }}>
        {grid.map((v, i) => (
          <span
            key={i}
            className={`t-mono grid size-12 place-items-center border-b border-r border-rule text-[0.75rem] tabular-nums ${v === "x" ? "bg-(--mark-soft) text-mark" : v ? "text-ink" : ""}`}
          >
            {v === "x" ? "pixel" : v}
          </span>
        ))}
      </div>
      <p className="t-meta max-w-[64ch] text-ink-3">
        The pixel becomes black or white and its error, the value minus the result, is shared with neighbours not yet visited:{" "}
        {kept === k.divisor ? "all of it is passed on." : `${kept}/${k.divisor} passed on, ${k.divisor - kept}/${k.divisor} dropped.`}{" "}
        {serpentine ? "Rows alternate direction, and the grid is mirrored on rows that run right to left." : "Every row runs left to right."}
      </p>
    </div>
  );
}

export default function Build() {
  const [method, setMethod] = useState<Method>("floyd");
  const [level, setLevel] = useState(128);
  const [size, setSize] = useState(4);
  const [serpentine, setSerpentine] = useState(true);
  const [linear, setLinear] = useState(true);
  const [px, setPx] = useState(2);
  const [picture, setPicture] = useState<Picture | null>(null);
  const [fail, setFail] = useState<string | null>(null);
  const tokens = useTokens();
  const srcCanvas = useRef<HTMLCanvasElement>(null);
  const outCanvas = useRef<HTMLCanvasElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const srcSize = useCanvasSize(srcCanvas);
  const outSize = useCanvasSize(outCanvas);

  // each dithered pixel is a whole number of device pixels
  const dev = outSize ? Math.max(1, Math.round(px * outSize.dpr)) : 1;
  const W = outSize ? Math.max(1, Math.floor(Math.round(outSize.w * outSize.dpr) / dev)) : 0;
  const H = outSize ? Math.max(1, Math.floor(Math.round(outSize.h * outSize.dpr) / dev)) : 0;
  const source = useMemo(() => (W && H ? (picture ? fromImage(picture.img, W, H) : generated(W, H)) : null), [W, H, picture]);
  const out = useMemo(() => (source ? dither(source, W, H, { method, level, size, serpentine, linear }) : null), [source, W, H, method, level, size, serpentine, linear]);
  const stats = useMemo(() => (source && out ? { ...light(source, out), tone: toneError(source, out, W, H) } : null), [source, out, W, H]);

  useEffect(() => {
    if (!tokens || !source || !srcCanvas.current || !srcSize) return;
    paint(srcCanvas.current, tokens, source, W, H, dev);
  }, [tokens, source, srcSize, W, H, dev]);
  useEffect(() => {
    if (!tokens || !out || !outCanvas.current || !outSize) return;
    paint(outCanvas.current, tokens, out, W, H, dev);
  }, [tokens, out, outSize, W, H, dev]);

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    // read in this tab only: an object URL points at the file in memory, nothing is uploaded
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.src = url;
    img
      .decode()
      .then(() => {
        setPicture({ img, name: f.name });
        setFail(null);
      })
      .catch(() => setFail(`${f.name} could not be read as a picture.`))
      .finally(() => URL.revokeObjectURL(url));
  };

  const diffusion = method === "floyd" || method === "atkinson";
  const what = picture ? picture.name : "the sample picture";
  const diff = stats ? stats.output - stats.source : 0;

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="grid sm:grid-cols-2">
          <div>
            <p className="t-meta flex justify-between gap-3 border-b border-rule px-4 py-2 text-ink-3">
              <span>Source</span>
              <span>256 greys</span>
            </p>
            <canvas
              ref={srcCanvas}
              className="block aspect-[3/2] w-full"
              role="img"
              aria-label={`The source: ${what} in greys, ${W} by ${H} pixels.`}
            />
          </div>
          <div className="border-t border-rule sm:border-l sm:border-t-0">
            <p className="t-meta flex justify-between gap-3 border-b border-rule px-4 py-2 text-ink-3">
              <span className="text-mark">{nameOf(method)}</span>
              <span>2 tones</span>
            </p>
            <canvas
              ref={outCanvas}
              className="block aspect-[3/2] w-full"
              role="img"
              aria-label={`The result: ${what} dithered to black and white with ${nameOf(method)}${method === "bayer" ? `, ${size} by ${size} matrix` : ""}. ${stats ? `${pct(stats.output)} of pixels are white for ${pct(stats.source)} of the light in the source.` : ""}`}
            />
          </div>
        </div>
        <div className="border-t border-rule px-4 py-4">
          <p className="t-meta mb-3 text-ink-3">How {nameOf(method)} decides</p>
          <Kernel method={method} level={level} size={size} serpentine={serpentine} />
        </div>
        <figcaption className="t-meta flex flex-wrap gap-x-5 gap-y-1 border-t border-rule px-4 py-3 text-ink-3">
          <span>{picture ? `Your picture: ${picture.name}, read on this device only` : "Sample picture, generated from formulas: a lit sphere, a zone plate and a ramp from black to white"}</span>
          <span>
            {W} × {H} pixels, each {dev} × {dev} device {dev === 1 ? "pixel" : "pixels"}
          </span>
        </figcaption>
      </figure>

      <Controls label="Dithering">
        <Select label="Method" value={method} options={methods} onChange={setMethod} />
        {method === "bayer" ? <Select label="Matrix" value={String(size) as "2" | "4" | "8"} options={sizes} onChange={(v) => setSize(Number(v))} /> : null}
        {method === "threshold" ? <Slider label="Threshold" value={level} min={1} max={255} onChange={setLevel} /> : null}
        <Slider label="Pixel size" value={px} min={1} max={6} onChange={setPx} format={(v) => `${v} px`} width="w-32" />
        {diffusion ? (
          <Button pressed={serpentine} onClick={() => setSerpentine((v) => !v)}>
            Serpentine rows
          </Button>
        ) : null}
        {method !== "threshold" ? (
          <Button pressed={linear} onClick={() => setLinear((v) => !v)}>
            Dither in linear light
          </Button>
        ) : null}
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
        <input ref={file} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={onFile} />
      </Controls>
      {/* the live region stays in the page so a failure is announced when it appears */}
      <p className="t-meta text-mark empty:hidden" role="status">
        {fail}
      </p>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Light in the source" value={stats ? pct(stats.source) : ""} />
        <Readout label="White pixels" value={stats ? pct(stats.output) : ""} />
        <Readout label="Difference" value={stats ? `${Math.abs(diff) < 0.0005 ? "" : diff > 0 ? "+" : "\u2212"}${Math.abs(diff * 100).toFixed(1)} points` : ""} />
        <Readout label="Local tone error, 5 × 5" value={stats ? pct(stats.tone) : ""} />
      </div>

      <Hint>
        Light is measured in linear terms, the way a screen emits it: a pixel stored at 50% grey gives about 21% of white&apos;s light. The tone error compares both images averaged over 5 by 5 pixels, roughly what the eye does from a distance. Your picture never leaves this page.
      </Hint>
    </div>
  );
}
