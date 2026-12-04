"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent, type PointerEvent } from "react";
import { clamp, useCanvasSize, useTokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select } from "@/lab/ui";
import { blank, colourTypeName, fill, line, N, PALETTE, readPng, rgba, sample, type PngInfo } from "./pixels";

type Tool = "pencil" | "fill";
const toolOptions = [
  { value: "pencil", label: "Pencil" },
  { value: "fill", label: "Fill" },
] as const satisfies readonly { value: Tool; label: string }[];

type Png = { url: string; info: PngInfo | null };
const PAD = { l: 22, t: 18 };
const n2 = (v: number) => String(Number(v.toFixed(2)));
const slotName = (palette: readonly (string | null)[], s: number) => (s === 0 ? "transparent" : palette[s]!);

export default function Build() {
  const [px, setPx] = useState<number[]>(sample);
  const [palette, setPalette] = useState<(string | null)[]>(() => [...PALETTE]);
  const [past, setPast] = useState<number[][]>([]);
  const [slot, setSlot] = useState(5);
  const [tool, setTool] = useState<Tool>("pencil");
  const [cursor, setCursor] = useState({ x: 7, y: 7 });
  const [focused, setFocused] = useState(false);
  const [smooth, setSmooth] = useState(false);
  const [dpr, setDpr] = useState(1);
  const [png, setPng] = useState<{ one: Png | null; two: Png | null }>({ one: null, two: null });
  const [said, setSaid] = useState("");
  const tokens = useTokens();

  const filled = px.filter((s) => s !== 0).length;
  const used = useMemo(() => new Set(px.filter((s) => s !== 0)).size, [px]);
  const under = px[cursor.y * N + cursor.x]!;

  // the screen's pixel ratio, read after hydration and followed live
  useEffect(() => {
    let mq: MediaQueryList | null = null;
    const read = () => {
      setDpr(window.devicePixelRatio || 1);
      mq?.removeEventListener("change", read);
      mq = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
      mq.addEventListener("change", read);
    };
    const id = requestAnimationFrame(read);
    return () => {
      cancelAnimationFrame(id);
      mq?.removeEventListener("change", read);
    };
  }, []);

  // the PNGs: encoded by the browser from the pixels, at 16 and 32 px, then read back byte by byte.
  // A data URL holds the very bytes, so the previews, the sizes and the saved file are one thing.
  useEffect(() => {
    const encode = (scale: number): Png | null => {
      const c = document.createElement("canvas");
      c.width = c.height = N * scale;
      const ctx = c.getContext("2d");
      if (!ctx) return null;
      ctx.putImageData(new ImageData(rgba(px, palette, scale), N * scale, N * scale), 0, 0);
      const url = c.toDataURL("image/png");
      const bin = atob(url.slice(url.indexOf(",") + 1));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return { url, info: readPng(bytes.buffer) };
    };
    const id = requestAnimationFrame(() => setPng({ one: encode(1), two: encode(2) }));
    return () => cancelAnimationFrame(id);
  }, [px, palette]);

  // editing, with one undo step per stroke
  const commit = (next: number[]) => {
    if (next === px || next.every((v, i) => v === px[i])) return;
    setPast((p) => [...p.slice(-99), px]);
    setPx(next);
  };
  const paintCells = (base: number[], cells: [number, number][], s: number) => {
    let next = base;
    for (const [x, y] of cells) {
      if (next[y * N + x] === s) continue;
      if (next === base) next = base.slice();
      next[y * N + x] = s;
    }
    return next;
  };
  // the button stays enabled when there is nothing left, so pressing it never drops keyboard focus
  const undo = () => {
    if (!past.length) return setSaid("Nothing to undo");
    setPx(past[past.length - 1]!);
    setPast((p) => p.slice(0, -1));
    setSaid("Undone");
  };

  // the editor
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useCanvasSize(canvas);
  const cell = box ? Math.min((box.w - PAD.l - 2) / N, (box.h - PAD.t - 2) / N) : 0;

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !box || !tokens || !cell) return;
    const t = tokens;
    const { w, h, dpr: d } = box;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const snap = (v: number) => (Math.round(v * d) + 0.5) / d;
    const X = (x: number) => PAD.l + x * cell;
    const Y = (y: number) => PAD.t + y * cell;
    const size = N * cell;

    // transparent cells: a fine checker, the usual sign for alpha 0. At night it
    // is a middle grey, so the icon's own dark and light pixels both stay visible.
    ctx.fillStyle = t.night ? "#77716a" : t.paper;
    ctx.fillRect(PAD.l, PAD.t, size, size);
    ctx.fillStyle = t.night ? "#68635c" : t.rule;
    const half = cell / 2;
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        if (px[y * N + x] !== 0) continue;
        ctx.fillRect(X(x), Y(y), half, half);
        ctx.fillRect(X(x) + half, Y(y) + half, half, half);
      }
    // the pixels themselves
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const c = palette[px[y * N + x]!];
        if (!c) continue;
        ctx.fillStyle = c;
        ctx.fillRect(X(x), Y(y), cell + 0.5, cell + 0.5);
      }
    // hairlines between pixels, heavier on the quarters and the centre
    ctx.lineWidth = 1;
    for (const heavy of [false, true]) {
      ctx.strokeStyle = heavy ? t.ruleStrong : t.rule;
      ctx.beginPath();
      for (let i = 0; i <= N; i++) {
        if ((i % 4 === 0) !== heavy) continue;
        ctx.moveTo(snap(X(i)), PAD.t);
        ctx.lineTo(snap(X(i)), PAD.t + size);
        ctx.moveTo(PAD.l, snap(Y(i)));
        ctx.lineTo(PAD.l + size, snap(Y(i)));
      }
      ctx.stroke();
    }
    ctx.strokeStyle = t.ink;
    ctx.strokeRect(snap(PAD.l), snap(PAD.t), Math.round(size), Math.round(size));

    // pixel numbers along the top and the left, 0 to 15
    ctx.font = `9px ${t.mono}`;
    ctx.fillStyle = t.ink3;
    ctx.textBaseline = "middle";
    const every = cell >= 17 ? 1 : 2;
    ctx.textAlign = "center";
    for (let i = 0; i < N; i += every) ctx.fillText(String(i), X(i) + cell / 2, PAD.t / 2);
    ctx.textAlign = "right";
    for (let i = 0; i < N; i += every) ctx.fillText(String(i), PAD.l - 5, Y(i) + cell / 2);

    // the keyboard cursor
    if (focused) {
      ctx.strokeStyle = t.mark;
      ctx.lineWidth = 2;
      ctx.strokeRect(X(cursor.x) + 1, Y(cursor.y) + 1, cell - 2, cell - 2);
    }
  }, [box, tokens, cell, px, palette, cursor, focused]);

  // pointer: a stroke interpolates between samples so a fast drag leaves no gaps,
  // and becomes one undo step when it ends
  const stroke = useRef<{ x: number; y: number; base: number[]; work: number[] } | null>(null);
  const cellAt = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.floor((e.clientX - r.left - PAD.l) / cell);
    const y = Math.floor((e.clientY - r.top - PAD.t) / cell);
    return { x: clamp(x, 0, N - 1), y: clamp(y, 0, N - 1), inside: x >= 0 && y >= 0 && x < N && y < N };
  };
  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 || !cell) return;
    const p = cellAt(e);
    if (!p.inside) return;
    e.preventDefault();
    e.currentTarget.focus({ preventScroll: true });
    setCursor({ x: p.x, y: p.y });
    if (e.altKey) return pick(p.x, p.y);
    if (tool === "fill") return commit(fill(px, p.x, p.y, slot));
    e.currentTarget.setPointerCapture(e.pointerId);
    const work = paintCells(px, [[p.x, p.y]], slot);
    stroke.current = { x: p.x, y: p.y, base: px, work };
    if (work !== px) setPx(work);
  };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const s = stroke.current;
    if (!s) return;
    const p = cellAt(e);
    if (p.x === s.x && p.y === s.y) return;
    const work = paintCells(s.work, line(s.x, s.y, p.x, p.y), slot);
    stroke.current = { ...s, x: p.x, y: p.y, work };
    setCursor({ x: p.x, y: p.y });
    if (work !== s.work) setPx(work);
  };
  const onUp = () => {
    const s = stroke.current;
    stroke.current = null;
    if (s && s.work !== s.base) setPast((h) => [...h.slice(-99), s.base]);
  };

  const pick = (x: number, y: number) => {
    const s = px[y * N + x]!;
    setSlot(s);
    setSaid(`Picked slot ${s}, ${slotName(palette, s)}`);
  };
  const choose = (s: number) => {
    setSlot(s);
    setSaid(`Slot ${s}, ${slotName(palette, s)}`);
  };

  const onKey = (e: KeyboardEvent<HTMLCanvasElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      undo();
      return;
    }
    const d = ({ ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] } as Record<string, [number, number]>)[e.key];
    if (d) {
      e.preventDefault();
      const next = { x: clamp(cursor.x + d[0], 0, N - 1), y: clamp(cursor.y + d[1], 0, N - 1) };
      setCursor(next);
      if (e.shiftKey) commit(paintCells(px, [[next.x, next.y]], slot));
      const s = e.shiftKey ? slot : px[next.y * N + next.x]!;
      setSaid(`x ${next.x}, y ${next.y}: ${slotName(palette, s)}`);
      return;
    }
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      commit(tool === "fill" ? fill(px, cursor.x, cursor.y, slot) : paintCells(px, [[cursor.x, cursor.y]], slot));
      setSaid(`${tool === "fill" ? "Filled from" : "Painted"} x ${cursor.x}, y ${cursor.y} ${slotName(palette, slot)}`);
      return;
    }
    const k = e.key.toLowerCase();
    if (k === "f") {
      e.preventDefault();
      commit(fill(px, cursor.x, cursor.y, slot));
      setSaid(`Filled from x ${cursor.x}, y ${cursor.y} ${slotName(palette, slot)}`);
      return;
    }
    if (k === "i") {
      e.preventDefault();
      pick(cursor.x, cursor.y);
      return;
    }
    const n = Number(e.key);
    if (e.key.length === 1 && n >= 0 && n < palette.length) {
      e.preventDefault();
      choose(n);
    }
  };

  const recolour = (e: ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value;
    setPalette((p) => p.map((c, i) => (i === slot ? v : c)));
  };

  const download = (p: Png | null, size: number) => {
    if (!p) return;
    const a = document.createElement("a");
    a.href = p.url;
    a.download = `icon-${size}.png`;
    a.click();
    setSaid(`Saved icon-${size}.png, ${p.info?.bytes ?? 0} bytes`);
  };

  const rendering = smooth ? "auto" : "pixelated";
  const label = `A 16 by 16 pixel icon, ${filled} of 256 pixels filled with ${used} colours, the rest transparent. Cursor at x ${cursor.x}, y ${cursor.y}: ${slotName(palette, under)}. Tool: ${tool}, slot ${slot}, ${slotName(palette, slot)}.`;
  const info = png.one?.info;

  // three ways to show the icon at a size, each on a fixed light and dark ground taken from the palette:
  // the 16 px file at 16 CSS px, the same file stretched to 32 CSS px by the browser, and the 32 px file
  const VIEWS = [
    { file: 16, css: 16, name: "16 px file at 16" },
    { file: 16, css: 32, name: "16 px file at 32" },
    { file: 32, css: 32, name: "32 px file at 32" },
  ] as const;
  const GROUNDS = [
    { name: "light", colour: PALETTE[4]! },
    { name: "dark", colour: PALETTE[1]! },
  ] as const;
  const preview = (v: (typeof VIEWS)[number], g: (typeof GROUNDS)[number]) => {
    const p = v.file === 16 ? png.one : png.two;
    return (
      <div key={`${v.name}-${g.name}`} className="grid h-16 place-items-center border border-rule" style={{ background: g.colour }}>
        {p ? (
          // the exported file itself, at a CSS size
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={p.url}
            alt={`The ${v.file} px PNG at ${v.css} CSS pixels on a ${g.name} ground`}
            width={v.css}
            height={v.css}
            style={{ imageRendering: rendering, width: v.css, height: v.css }}
            draggable={false}
          />
        ) : null}
      </div>
    );
  };
  /** Device pixels per image pixel: 1 means nothing is scaled, and image-rendering changes nothing. */
  const factor = (v: (typeof VIEWS)[number]) => (v.css * dpr) / v.file;

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="grid lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0 p-3 sm:p-5">
            <canvas
              ref={canvas}
              tabIndex={0}
              role="application"
              aria-roledescription="pixel editor"
              aria-label={label}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              onKeyDown={onKey}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              className="mx-auto block aspect-square w-full max-w-[30rem] cursor-crosshair touch-none"
            />
            <p className="sr-only" aria-live="polite">
              {said}
            </p>
          </div>
          <div className="min-w-0 space-y-5 border-t border-rule p-4 sm:p-5 lg:border-l lg:border-t-0">
            <p className="t-meta text-ink-3">The exported PNG, as an img shows it</p>
            <div className="grid grid-cols-3 gap-x-3 gap-y-2">
              {GROUNDS.map((g) => VIEWS.map((v) => preview(v, g)))}
              {VIEWS.map((v) => (
                <p key={v.name} className="t-meta leading-snug text-ink-3">
                  {v.file} px file
                  <br />
                  at {v.css} css px
                  <br />
                  <span className={factor(v) === 1 ? "" : "text-mark"}>{factor(v) === 1 ? "not scaled" : `scaled ${n2(factor(v))}x`}</span>
                </p>
              ))}
            </div>
            <p className="t-meta text-ink-3">
              image-rendering: <span className="text-mark">{rendering}</span> · screen at {n2(dpr)}x
            </p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4 border-t border-rule pt-4">
              <Readout label="PNG, 16 px" value={png.one?.info ? `${png.one.info.bytes} bytes` : "..."} />
              <Readout label="PNG, 32 px" value={png.two?.info ? `${png.two.info.bytes} bytes` : "..."} />
              <Readout label="Raw RGBA, 16 px" value={`${N * N * 4} bytes`} />
              <Readout label="IHDR" value={info ? `${info.width}×${info.height}, ${info.depth}-bit ${colourTypeName(info.colourType)}` : "..."} />
            </div>
            <p className="t-meta text-ink-3">Chunks: {info ? info.chunks.join(" · ") : "..."}</p>
            <div className="flex flex-wrap gap-3">
              <Button onClick={() => download(png.one, 16)} disabled={!png.one}>
                Save PNG 16
              </Button>
              <Button onClick={() => download(png.two, 32)} disabled={!png.two}>
                Save PNG 32
              </Button>
            </div>
          </div>
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Sample data: a pencil · checker: transparent · heavy lines every 4 pixels
        </figcaption>
      </figure>

      <div className="space-y-5">
        <Controls label="Palette">
          {palette.map((c, i) => (
            <Button key={i} pressed={slot === i} onClick={() => choose(i)} label={`Slot ${i}, ${c ?? "transparent"}, key ${i}`}>
              <span className="flex items-center gap-2">
                <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4 border border-(--rule-strong)">
                  {c ? <rect width="16" height="16" fill={c} /> : <path d="M0 16L16 0" stroke="currentColor" strokeWidth="1.5" className="text-mark" />}
                </svg>
                {i}
              </span>
            </Button>
          ))}
        </Controls>
        <Controls label="Tools">
          <Select label="Tool" value={tool} options={toolOptions} onChange={setTool} />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="pixel-slot-colour" className="t-meta text-ink-3">
              Slot {slot} colour
            </label>
            <input
              id="pixel-slot-colour"
              type="color"
              value={palette[slot] ?? "#000000"}
              disabled={slot === 0}
              onChange={recolour}
              className="h-9 w-20 border border-(--rule-strong) bg-paper p-1 disabled:opacity-40"
            />
          </div>
          <Button onClick={undo} label={`Undo, ${past.length} ${past.length === 1 ? "step" : "steps"} left`}>
            Undo <span className="text-ink-3">{past.length}</span>
          </Button>
          <Button onClick={() => commit(blank())}>Clear</Button>
          <Button onClick={() => commit(sample())}>Sample</Button>
          <Button pressed={smooth} onClick={() => setSmooth((s) => !s)}>
            Smooth scaling
          </Button>
        </Controls>
        <Hint>
          Drag to draw, Alt and click to pick a colour. On the keyboard: arrows move, Space paints, Shift and an arrow paints as it moves, F fills, I picks, 0 to 8 choose a slot, Ctrl Z undoes.
        </Hint>
      </div>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Cursor" value={`x ${cursor.x}, y ${cursor.y}`} />
        <Readout label="Under cursor" value={under === 0 ? "transparent" : `${under} · ${palette[under]}`} />
        <Readout label="Pixels filled" value={`${filled} of 256`} />
        <Readout label="Colours used" value={used} />
      </div>
    </div>
  );
}
