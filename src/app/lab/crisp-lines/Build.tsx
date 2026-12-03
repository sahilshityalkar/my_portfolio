"use client";

import { useEffect, useRef, useState } from "react";
import { useCanvasSize, useTokens, type Tokens } from "@/lab/kit";
import { Controls, Hint, Readout, Slider } from "@/lab/ui";
import { fmt, rasterise, snap, verdict, WINDOW, type Raster } from "./raster";

const RATIOS = [1, 1.5, 2, 3];
const X = 10;
const COLUMNS = [
  { key: "whole", title: "Whole pixel", sub: `x = ${X}` },
  { key: "half", title: "Half pixel", sub: `x = ${X + 0.5}` },
  { key: "snap", title: "Snapped", sub: "to device pixels" },
] as const;

type Cell = { x: number; width: number; raster: Raster };
type Row = { dpr: number; cells: Cell[] };

function measureAll(ratios: number[], width: number): Row[] {
  return ratios.map((dpr) => {
    const s = snap(X, width, dpr);
    const lines = [
      { x: X, width },
      { x: X + 0.5, width },
      { x: s.x, width: s.width },
    ];
    return { dpr, cells: lines.map((l) => ({ ...l, raster: rasterise(l.x, l.width, dpr) })) };
  });
}

function describe(c: Cell) {
  const v = verdict(c.raster);
  if (v.crisp) return `Crisp: ${v.columns} device px at full ink`;
  return `Blurred: ${v.columns} device px, ${v.partial} partly painted, darkest ${Math.round(v.peak * 100)}%`;
}

/** One magnified window of device pixels, from the read-back coverage. */
function Loupe({ cell, dpr, tokens, label }: { cell: Cell; dpr: number; tokens: Tokens | null; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(ref);
  useEffect(() => {
    const el = ref.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens) return;
    const { w, h, dpr: screen } = size;
    ctx.setTransform(screen, 0, 0, screen, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const [a, b] = WINDOW;
    const band = 14; // CSS px labels along the top
    const s = w / (b - a); // loupe px per CSS px
    const sx = (css: number) => (css - a) * s;
    const cellW = s / dpr;

    // each device pixel column, painted with the ink the browser gave it
    const { first, cov } = cell.raster;
    ctx.fillStyle = tokens.ink;
    cov.forEach((c, k) => {
      const x0 = Math.max(0, sx((first + k) / dpr));
      const x1 = Math.min(w, sx((first + k + 1) / dpr));
      ctx.globalAlpha = c;
      ctx.fillRect(x0, band, x1 - x0, h - band);
    });
    ctx.globalAlpha = 1;

    // device pixel grid: hairlines
    ctx.strokeStyle = tokens.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = Math.ceil(a * dpr); i <= b * dpr; i++) {
      const x = Math.round(sx(i / dpr)) + 0.5;
      ctx.moveTo(x, band);
      ctx.lineTo(x, h);
    }
    for (let y = band; y <= h; y += cellW) {
      ctx.moveTo(0, Math.round(y) + 0.5);
      ctx.lineTo(w, Math.round(y) + 0.5);
    }
    ctx.stroke();

    // CSS pixel boundaries: stronger, numbered
    ctx.strokeStyle = tokens.ruleStrong;
    ctx.fillStyle = tokens.ink3;
    ctx.font = `9px ${tokens.mono}`;
    ctx.textAlign = "center";
    for (let i = Math.ceil(a); i <= b; i++) {
      const x = Math.round(sx(i)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, band - 3);
      ctx.lineTo(x, h);
      ctx.stroke();
      ctx.fillText(String(i), Math.min(w - 8, Math.max(8, x)), 9);
    }

    // where the line should be: its two edges, in the pencil
    ctx.strokeStyle = tokens.mark;
    ctx.setLineDash([3, 2]);
    ctx.beginPath();
    for (const e of [cell.x - cell.width / 2, cell.x + cell.width / 2]) {
      const x = Math.round(sx(e)) + 0.5;
      if (x < 0 || x > w) continue;
      ctx.moveTo(x, band);
      ctx.lineTo(x, h);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // the coverage of each column, where there is room to print it
    if (cellW >= 18) {
      ctx.font = `9px ${tokens.mono}`;
      cov.forEach((c, k) => {
        if (c < 0.005) return;
        const x0 = Math.max(0, sx((first + k) / dpr));
        const x1 = Math.min(w, sx((first + k + 1) / dpr));
        if (x1 - x0 < 16) return;
        // on a small paper tab, so the figure reads over any shade and any dashed edge
        const text = String(Math.round(c * 100));
        const tw = ctx.measureText(text).width + 4;
        const mx = (x0 + x1) / 2;
        ctx.fillStyle = tokens.paper;
        ctx.fillRect(Math.round(mx - tw / 2), h - 15, Math.round(tw), 12);
        ctx.fillStyle = tokens.ink;
        ctx.fillText(text, mx, h - 6);
      });
    }
  }, [size, tokens, cell, dpr]);

  return <canvas ref={ref} className="block h-16 w-full sm:h-20 lg:h-24" role="img" aria-label={label} />;
}

/**
 * The strip's canvas box in CSS px. Both sides are whole numbers of device
 * px at the common ratios and zoom levels (0.8, 0.9, 1, 1.1, 1.25, 1.5,
 * 1.75, 2, 3), so its backing store maps onto the screen one to one.
 */
const STRIP = { w: 80, h: 40, lines: 10, gap: 8 };

/** Lines at real size on this screen, so the eye can check what the loupes claim. */
function Actual({ kind, width, dpr, tokens, title }: { kind: "whole" | "half" | "snap"; width: number; dpr: number | null; tokens: Tokens | null; title: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  // a canvas whose left edge falls between device pixels is resampled as a
  // whole, and then even snapped lines blur: nudge it onto the grid, again
  // whenever the layout or the pixel ratio moves it
  useEffect(() => {
    const el = ref.current;
    if (!el || !dpr) return;
    const place = () => {
      el.style.translate = "";
      const left = el.getBoundingClientRect().left * dpr;
      el.style.translate = `${(Math.round(left) - left) / dpr}px 0`;
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(document.body);
    window.addEventListener("resize", place);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", place);
    };
  }, [dpr]);
  // the backing store follows this screen's ratio exactly (no cap), so one
  // canvas pixel is one device pixel
  useEffect(() => {
    const el = ref.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !dpr || !tokens) return;
    el.width = Math.round(STRIP.w * dpr);
    el.height = Math.round(STRIP.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, STRIP.w, STRIP.h);
    ctx.strokeStyle = tokens.ink;
    for (let k = 0; k < STRIP.lines; k++) {
      const x = 4 + k * STRIP.gap + (kind === "half" ? 0.5 : 0);
      const line = kind === "snap" ? snap(x, width, dpr) : { x, width };
      ctx.lineWidth = line.width;
      ctx.beginPath();
      ctx.moveTo(line.x, 0);
      ctx.lineTo(line.x, STRIP.h);
      ctx.stroke();
    }
  }, [dpr, tokens, kind, width]);
  return (
    <div className="flex flex-col gap-2">
      <div className="w-fit border-y border-rule bg-paper">
        <canvas
          ref={ref}
          className="block"
          style={{ width: STRIP.w, height: STRIP.h }}
          role="img"
          aria-label={`${title}: ten real lines of ${fmt(width)} px at actual size`}
        />
      </div>
      <span className="t-meta text-ink-3">{title}</span>
    </div>
  );
}

export default function Build() {
  const [width, setWidth] = useState(1);
  const [yours, setYours] = useState<number | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const tokens = useTokens();

  // this screen's ratio; it changes with browser zoom and when the window
  // moves to another screen, which a resolution media query reports
  useEffect(() => {
    let mq: MediaQueryList | null = null;
    const read = () => {
      const dpr = window.devicePixelRatio || 1;
      setYours(Math.round(dpr * 1000) / 1000);
      mq?.removeEventListener("change", read);
      mq = matchMedia(`(resolution: ${dpr}dppx)`);
      mq.addEventListener("change", read);
    };
    const id = requestAnimationFrame(read);
    window.addEventListener("resize", read);
    return () => {
      cancelAnimationFrame(id);
      mq?.removeEventListener("change", read);
      window.removeEventListener("resize", read);
    };
  }, []);

  const ratios = yours && !RATIOS.includes(yours) ? [...RATIOS, yours].sort((a, b) => a - b) : RATIOS;
  const key = ratios.join(",");
  useEffect(() => {
    const id = requestAnimationFrame(() => setRows(measureAll(key.split(",").map(Number), width)));
    return () => cancelAnimationFrame(id);
  }, [key, width]);

  const mine = yours ?? 1;
  const s = snap(X, width, mine);

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="grid grid-cols-3 gap-x-2 gap-y-3 p-3 sm:grid-cols-[4.5rem_repeat(3,minmax(0,1fr))] sm:gap-x-5 sm:p-6">
          <div className="hidden sm:block" />
          {COLUMNS.map((c) => (
            <div key={c.key} className="t-meta">
              <span className="block text-ink">{c.title}</span>
              <span className="block text-ink-3">{c.sub}</span>
            </div>
          ))}
          {(rows ?? ratios.map((dpr) => ({ dpr, cells: null }))).map((row) => (
            <RowView key={row.dpr} dpr={row.dpr} cells={row.cells} yours={row.dpr === yours} tokens={tokens} />
          ))}
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          A {fmt(width)} CSS px vertical line, stroked at each device pixel ratio and read back pixel by pixel. Dashed: where its edges should be. Numbers: percent of ink per device pixel column.
        </figcaption>
      </figure>

      <Controls label="Line">
        <Slider label="Line width" value={width} min={0.5} max={2} step={0.25} onChange={setWidth} format={(v) => `${fmt(v)} px`} />
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Your pixel ratio" value={yours ? `${fmt(yours)}×` : "…"} />
        <Readout label="1 CSS px here" value={yours ? `${fmt(mine)} device px` : "…"} />
        <Readout label={`Snapped, from x = ${X}`} value={yours ? `x ${fmt(s.x)}, width ${fmt(s.width)}` : "…"} />
        <Readout label="Width in device px" value={yours ? `${fmt(width * mine)}, snapped ${s.device}` : "…"} />
      </div>

      <div className="space-y-3">
        <p className="t-meta text-ink-3">At actual size on this screen</p>
        <div className="flex flex-wrap gap-6">
          <Actual title="Whole" kind="whole" width={width} dpr={yours} tokens={tokens} />
          <Actual title="Half" kind="half" width={width} dpr={yours} tokens={tokens} />
          <Actual title="Snapped" kind="snap" width={width} dpr={yours} tokens={tokens} />
        </div>
        <Hint>Change the line width to see which ratios can draw it crisply at all.</Hint>
      </div>
    </div>
  );
}

function RowView({ dpr, cells, yours, tokens }: { dpr: number; cells: Cell[] | null; yours: boolean; tokens: Tokens | null }) {
  return (
    <>
      <div className="t-meta col-span-3 mt-2 flex items-baseline gap-2 sm:col-span-1 sm:mt-0 sm:block sm:pt-4">
        <span className="block text-ink">{fmt(dpr)}×</span>
        {yours ? <span className="block text-mark">Yours</span> : null}
      </div>
      {COLUMNS.map((c, i) => {
        const cell = cells?.[i];
        return (
          <div key={c.key} className="min-w-0 space-y-1.5">
            <div className="border border-rule bg-paper">
              {cell ? (
                <Loupe cell={cell} dpr={dpr} tokens={tokens} label={`${c.title} at ${fmt(dpr)}×, line at x ${fmt(cell.x)}, width ${fmt(cell.width)}: ${describe(cell)}.`} />
              ) : (
                <div className="h-16 sm:h-20 lg:h-24" />
              )}
            </div>
            <p className="t-meta min-h-[2.8em] text-ink-3">
              {cell ? (
                <>
                  <span className={`block ${verdict(cell.raster).crisp ? "text-ink" : "text-mark"}`}>{verdict(cell.raster).crisp ? "Crisp" : "Blurred"}</span>
                  <span className="block whitespace-nowrap">{verdict(cell.raster).columns} device px</span>
                  {c.key === "snap" ? (
                    <span className="block text-ink-2">
                      at {fmt(cell.x)}, {fmt(cell.width)} wide
                    </span>
                  ) : null}
                </>
              ) : null}
            </p>
          </div>
        );
      })}
    </>
  );
}
