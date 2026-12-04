"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { clamp, useCanvasSize, useTokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import { analyse, css, EMPTY, examples, load, MAX, NAMES, templateValue, type Cells, type Example, type Name } from "./areas";

const BRUSHES: readonly Name[] = [...NAMES, EMPTY];
const exampleOptions = [
  ...(Object.keys(examples) as Example[]).map((k) => ({ value: k, label: examples[k].label })),
  { value: "custom", label: "Custom" },
] as const satisfies readonly { value: Example | "custom"; label: string }[];

const PAD = { l: 24, r: 10, t: 22, b: 10 };
const start = load("page");

export default function Build() {
  const [example, setExample] = useState<Example | "custom">("page");
  const [cells, setCells] = useState<Cells>(start.cells);
  const [rows, setRows] = useState<number>(start.rows);
  const [cols, setCols] = useState<number>(start.cols);
  const [gap, setGap] = useState(8);
  const [brush, setBrush] = useState<Name>("main");
  const [cursor, setCursor] = useState({ r: 1, c: 1 });
  const [focused, setFocused] = useState(false);
  const [supported, setSupported] = useState<boolean | null>(null);
  const [sizes, setSizes] = useState<Record<string, [number, number]>>({});
  const [copied, setCopied] = useState(false);
  const [said, setSaid] = useState("");
  const tokens = useTokens();

  const areas = useMemo(() => analyse(cells, rows, cols), [cells, rows, cols]);
  const broken = areas.filter((a) => !a.rect);
  const valid = broken.length === 0;
  const value = useMemo(() => templateValue(cells, rows, cols), [cells, rows, cols]);
  const code = useMemo(() => css(cells, rows, cols, gap, areas), [cells, rows, cols, gap, areas]);
  const empties = useMemo(() => {
    let n = 0;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (cells[r]![c] === EMPTY) n++;
    return n;
  }, [cells, rows, cols]);

  const choose = (e: Example | "custom") => {
    setExample(e);
    if (e === "custom") return;
    const l = load(e);
    setCells(l.cells);
    setRows(l.rows);
    setCols(l.cols);
    setCursor((p) => ({ r: Math.min(p.r, l.rows - 1), c: Math.min(p.c, l.cols - 1) }));
  };
  const paint = (list: { r: number; c: number }[], name: Name = brush) => {
    setCells((prev) => {
      if (list.every(({ r, c }) => prev[r]![c] === name)) return prev;
      const next = prev.map((row) => row.slice());
      for (const { r, c } of list) next[r]![c] = name;
      return next;
    });
    setExample("custom");
  };
  const resize = (dim: "rows" | "cols", n: number) => {
    setExample("custom");
    if (dim === "rows") setRows(n);
    else setCols(n);
    setCursor((p) => (dim === "rows" ? { ...p, r: Math.min(p.r, n - 1) } : { ...p, c: Math.min(p.c, n - 1) }));
  };

  // the browser's own verdict on the value
  useEffect(() => {
    const id = requestAnimationFrame(() => setSupported(CSS.supports("grid-template-areas", value)));
    return () => cancelAnimationFrame(id);
  }, [value]);

  // the painter
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useCanvasSize(canvas);
  const geo = useMemo(() => {
    if (!box) return null;
    const pw = box.w - PAD.l - PAD.r;
    const ph = box.h - PAD.t - PAD.b;
    return { cw: pw / cols, ch: ph / rows, pw, ph };
  }, [box, rows, cols]);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !box || !tokens || !geo) return;
    const { w, h, dpr } = box;
    const { cw, ch, pw, ph } = geo;
    const t = tokens;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const snap = (v: number) => (Math.round(v * dpr) + 0.5) / dpr;
    const X = (c: number) => PAD.l + c * cw;
    const Y = (r: number) => PAD.t + r * ch;
    const at = (r: number, c: number) => (r < 0 || c < 0 || r >= rows || c >= cols ? null : cells[r]![c]!);
    const bad = new Set(broken.map((a) => a.name));

    // cells: named ones on paper, the brush's own tinted, empty ones left bare with a dot
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const n = cells[r]![c]!;
        if (n === EMPTY) continue;
        ctx.fillStyle = n === brush ? t.markSoft : t.paper;
        ctx.fillRect(X(c), Y(r), cw, ch);
      }
    // hairlines between every track
    ctx.strokeStyle = t.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 0; c <= cols; c++) {
      ctx.moveTo(snap(X(c)), PAD.t);
      ctx.lineTo(snap(X(c)), PAD.t + ph);
    }
    for (let r = 0; r <= rows; r++) {
      ctx.moveTo(PAD.l, snap(Y(r)));
      ctx.lineTo(PAD.l + pw, snap(Y(r)));
    }
    ctx.stroke();

    // area outlines: an edge is drawn where the name changes
    ctx.lineWidth = 1.5;
    ctx.lineCap = "square";
    for (const strokeBad of [false, true]) {
      ctx.strokeStyle = strokeBad ? t.mark : t.ink;
      ctx.beginPath();
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          const n = at(r, c)!;
          if (n === EMPTY || bad.has(n) !== strokeBad) continue;
          const x0 = X(c);
          const y0 = Y(r);
          const x1 = X(c + 1);
          const y1 = Y(r + 1);
          const edge = (ax: number, ay: number, bx: number, by: number) => {
            ctx.moveTo(ax, ay);
            ctx.lineTo(bx, by);
          };
          if (at(r - 1, c) !== n) edge(x0, y0, x1, y0);
          if (at(r + 1, c) !== n) edge(x0, y1, x1, y1);
          if (at(r, c - 1) !== n) edge(x0, y0, x0, y1);
          if (at(r, c + 1) !== n) edge(x1, y0, x1, y1);
        }
      ctx.stroke();
    }

    // a broken area's bounding box: the rectangle it would have to fill
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = t.mark;
    ctx.lineWidth = 1;
    for (const a of broken) ctx.strokeRect(snap(X(a.c0 - 1) + 3), snap(Y(a.r0 - 1) + 3), (a.c1 - a.c0) * cw - 6, (a.r1 - a.r0) * ch - 6);
    ctx.setLineDash([]);

    // labels
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const fit = (s: string, room: number) => {
      let out = s;
      while (out.length > 1 && ctx.measureText(out).width > room) out = out.slice(0, -1);
      return out;
    };
    ctx.font = `11px ${t.mono}`;
    for (const a of areas) {
      if (!a.rect) continue;
      const cx = (X(a.c0 - 1) + X(a.c1 - 1)) / 2;
      const cy = (Y(a.r0 - 1) + Y(a.r1 - 1)) / 2;
      ctx.fillStyle = a.name === brush ? t.mark : t.ink;
      ctx.fillText(fit(a.name, (a.c1 - a.c0) * cw - 8), cx, cy);
    }
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const n = cells[r]![c]!;
        const cx = X(c) + cw / 2;
        const cy = Y(r) + ch / 2;
        if (n === EMPTY) {
          // the dot of grid-template-areas, drawn as a dot rather than a glyph so it reads at any size
          ctx.fillStyle = t.ink3;
          ctx.beginPath();
          ctx.arc(cx, cy, 1.75, 0, Math.PI * 2);
          ctx.fill();
        } else if (bad.has(n)) {
          ctx.fillStyle = t.mark;
          ctx.fillText(fit(n, cw - 6), cx, cy);
        }
      }

    // grid line numbers, as grid-row and grid-column count them
    ctx.font = `10px ${t.mono}`;
    ctx.fillStyle = t.ink3;
    for (let c = 0; c <= cols; c++) ctx.fillText(String(c + 1), clamp(X(c), PAD.l + 4, PAD.l + pw - 4), PAD.t - 11);
    ctx.textAlign = "right";
    for (let r = 0; r <= rows; r++) ctx.fillText(String(r + 1), PAD.l - 7, clamp(Y(r), PAD.t + 5, PAD.t + ph - 5));

    // the keyboard cursor
    if (focused) {
      ctx.strokeStyle = t.mark;
      ctx.lineWidth = 2;
      ctx.strokeRect(X(cursor.c) + 3, Y(cursor.r) + 3, cw - 6, ch - 6);
    }
  }, [box, tokens, geo, cells, rows, cols, brush, areas, broken, cursor, focused]);

  // painting by pointer, with the cells between two samples filled in
  const last = useRef<{ r: number; c: number } | null>(null);
  const cellAt = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!geo) return null;
    const rect = e.currentTarget.getBoundingClientRect();
    const c = Math.floor((e.clientX - rect.left - PAD.l) / geo.cw);
    const r = Math.floor((e.clientY - rect.top - PAD.t) / geo.ch);
    return { r: clamp(r, 0, rows - 1), c: clamp(c, 0, cols - 1), inside: r >= 0 && c >= 0 && r < rows && c < cols };
  };
  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const p = cellAt(e);
    if (!p?.inside) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus({ preventScroll: true });
    last.current = p;
    setCursor({ r: p.r, c: p.c });
    paint([p]);
  };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const from = last.current;
    const p = cellAt(e);
    if (!from || !p || (p.r === from.r && p.c === from.c)) return;
    const steps = Math.max(Math.abs(p.r - from.r), Math.abs(p.c - from.c));
    const list = Array.from({ length: steps }, (_, i) => ({
      r: Math.round(from.r + ((p.r - from.r) * (i + 1)) / steps),
      c: Math.round(from.c + ((p.c - from.c) * (i + 1)) / steps),
    }));
    last.current = p;
    setCursor({ r: p.r, c: p.c });
    paint(list);
  };
  const onUp = () => {
    last.current = null;
  };
  const onKey = (e: KeyboardEvent<HTMLCanvasElement>) => {
    const d = ({ ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] } as Record<string, [number, number]>)[e.key];
    if (d) {
      e.preventDefault();
      const next = { r: clamp(cursor.r + d[0], 0, rows - 1), c: clamp(cursor.c + d[1], 0, cols - 1) };
      setCursor(next);
      // a keyboard stroke, like a drag, covers the cell it starts on as well as the one it reaches
      if (e.shiftKey) paint([cursor, next]);
      setSaid(`Row ${next.r + 1}, column ${next.c + 1}: ${cells[next.r]![next.c] === EMPTY && !e.shiftKey ? "empty" : e.shiftKey ? brush : cells[next.r]![next.c]}`);
      return;
    }
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      paint([cursor]);
      setSaid(`Painted row ${cursor.r + 1}, column ${cursor.c + 1} ${brush === EMPTY ? "empty" : brush}`);
      return;
    }
    const k = Number(e.key);
    if (k >= 1 && k <= BRUSHES.length) {
      e.preventDefault();
      setBrush(BRUSHES[k - 1]!);
      setSaid(`Brush: ${BRUSHES[k - 1] === EMPTY ? "empty cell" : BRUSHES[k - 1]}`);
    }
  };

  // the preview: a real grid, with each item's box measured
  const preview = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = preview.current;
    if (!el) return;
    const measure = () => {
      const out: Record<string, [number, number]> = {};
      el.querySelectorAll<HTMLElement>("[data-area]").forEach((item) => {
        const r = item.getBoundingClientRect();
        out[item.dataset.area!] = [r.width, r.height];
      });
      setSizes(out);
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    const id = requestAnimationFrame(measure);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(id);
    };
  }, [value, gap, supported]);

  // copying the CSS
  const codeEl = useRef<HTMLElement>(null);
  const copiedTimer = useRef(0);
  useEffect(() => () => clearTimeout(copiedTimer.current), []);
  const copy = () => {
    const done = () => {
      setCopied(true);
      clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopied(false), 1600);
    };
    const select = () => {
      const el = codeEl.current;
      const sel = getSelection();
      if (!el || !sel) return;
      const r = document.createRange();
      r.selectNodeContents(el);
      sel.removeAllRanges();
      sel.addRange(r);
    };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(code).then(done, select);
    else select();
  };

  const rowsText = Array.from({ length: rows }, (_, r) => `Row ${r + 1}: ${cells[r]!.slice(0, cols).join(" ")}.`).join(" ");
  const painterLabel = `Area painter, ${cols} columns by ${rows} rows. ${rowsText} ${valid ? "Every area is a rectangle." : `Not a rectangle: ${broken.map((a) => a.name).join(", ")}.`} Brush: ${brush === EMPTY ? "empty cell" : brush}. Cursor at row ${cursor.r + 1}, column ${cursor.c + 1}.`;
  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
  const accepted = supported ?? valid;

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="grid lg:grid-cols-2">
          <div className="min-w-0 p-3 sm:p-4">
            <p className="t-meta mb-2 text-ink-3">Template · paint the cells</p>
            <canvas
              ref={canvas}
              tabIndex={0}
              role="application"
              aria-roledescription="area painter"
              aria-label={painterLabel}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              onKeyDown={onKey}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              className="block h-[clamp(15rem,38vw,20rem)] w-full cursor-crosshair touch-none"
            />
            <p className="sr-only" aria-live="polite">
              {said}
            </p>
          </div>
          <div className="min-w-0 border-t border-rule p-3 sm:p-4 lg:border-l lg:border-t-0">
            <p className="t-meta mb-2 flex flex-wrap justify-between gap-x-3 text-ink-3">
              <span>Preview · a real grid</span>
              <span className={accepted ? "" : "text-mark"}>{accepted ? "Declaration accepted" : "Declaration dropped"}</span>
            </p>
            <div className="relative h-[clamp(15rem,38vw,20rem)] overflow-hidden border border-(--rule-strong) bg-paper">
              <div
                ref={preview}
                className="grid h-full w-full p-2"
                style={{
                  gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                  gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
                  gap,
                  // a stylesheet drops an invalid declaration and falls back to none: do the same
                  gridTemplateAreas: accepted ? value : "none",
                }}
              >
                {Array.from({ length: rows * cols }, (_, i) => (
                  <div
                    key={`cell-${i}`}
                    aria-hidden="true"
                    className="border border-dashed border-rule"
                    style={{ gridRow: Math.floor(i / cols) + 1, gridColumn: (i % cols) + 1 }}
                  />
                ))}
                {areas.map((a) => {
                  const s = sizes[a.name];
                  return (
                    <div
                      key={a.name}
                      data-area={a.name}
                      className={`relative flex min-h-0 min-w-0 flex-col items-center justify-center overflow-hidden border bg-paper-2 px-1 text-center ${a.name === brush ? "border-mark" : "border-ink"}`}
                      style={{ gridArea: a.name }}
                    >
                      {a.name === brush ? <span aria-hidden="true" className="absolute inset-0 bg-(--mark-soft)" /> : null}
                      <span className={`t-mono relative leading-tight ${a.name === brush ? "text-mark" : "text-ink"}`}>{a.name}</span>
                      {s ? (
                        <span className="t-meta relative tabular-nums leading-tight text-ink-3">
                          <span className="inline-block">{fmt(s[0])}</span> <span className="inline-block">× {fmt(s[1])}</span>
                        </span>
                      ) : null}
                    </div>
                  );
                })}
              </div>
              {accepted ? null : (
                <p className="t-meta absolute left-3 top-3 max-w-[calc(100%-1.5rem)] bg-paper px-1 text-mark">
                  grid-template-areas: none. All {areas.length} items point at names that no longer exist and stack in one implicit cell past the grid, bottom right; only the last shows.
                </p>
              )}
            </div>
          </div>
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          {valid ? (
            <>Heavy line: an area&apos;s edge · tinted: the brush · dot: an empty cell · numbers: grid lines</>
          ) : (
            <span className="text-mark">
              {broken.map((a) => `${a.name}: ${a.count} cells in a ${a.r1 - a.r0} by ${a.c1 - a.c0} box`).join(" · ")}. Each name must fill one rectangle, so the browser drops the whole declaration.
            </span>
          )}
        </figcaption>
      </figure>

      <div className="space-y-5">
        <Controls label="Brush">
          {BRUSHES.map((b, i) => (
            <Button key={b} pressed={brush === b} onClick={() => setBrush(b)} label={`${b === EMPTY ? "Empty cell" : b}, key ${i + 1}`}>
              <span className="text-ink-3">{i + 1}</span> {b === EMPTY ? ". empty" : b}
            </Button>
          ))}
        </Controls>
        <Controls label="Grid">
          <Select label="Example" value={example} options={exampleOptions} onChange={choose} />
          <Slider label="Columns" value={cols} min={1} max={MAX} onChange={(v) => resize("cols", v)} width="w-32" />
          <Slider label="Rows" value={rows} min={1} max={MAX} onChange={(v) => resize("rows", v)} width="w-32" />
          <Slider label="Gap" value={gap} min={0} max={24} onChange={setGap} format={(v) => `${v} px`} width="w-32" />
        </Controls>
        <Hint>Drag across the template to paint with the brush. On the keyboard: arrows move, Space paints, Shift and an arrow paints as it moves, 1 to 6 pick a brush.</Hint>
      </div>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Areas" value={areas.length} />
        <Readout label="Empty cells" value={empties} />
        <Readout label="Every area a rectangle" value={valid ? "Yes" : `No, ${broken.length}`} />
        <Readout label="CSS.supports()" value={supported === null ? "..." : String(supported)} live />
      </div>

      <div className="grid gap-8 border-t border-rule pt-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-2">
          <p className="t-meta text-ink-3">CSS</p>
          <pre className="t-mono overflow-x-auto border border-rule bg-paper-2 px-3 py-2.5 text-ink">
            <code ref={codeEl}>{code}</code>
          </pre>
          <div className="flex items-center gap-3">
            <Button onClick={copy}>Copy CSS</Button>
            <span className="t-meta text-mark" aria-live="polite">
              {copied ? "Copied" : ""}
            </span>
          </div>
        </div>
        <div className="min-w-0 space-y-2">
          <p className="t-meta text-ink-3">What each name resolves to</p>
          <table className="t-mono w-full border-collapse text-left tabular-nums">
            <thead>
              <tr className="t-meta text-ink-3">
                <th scope="col" className="border-b border-rule py-2 pr-3 font-normal">
                  Area
                </th>
                <th scope="col" className="border-b border-rule py-2 pr-3 font-normal">
                  grid-row
                </th>
                <th scope="col" className="border-b border-rule py-2 pr-3 font-normal">
                  grid-column
                </th>
                <th scope="col" className="hidden border-b border-rule py-2 font-normal sm:table-cell">
                  Box, px
                </th>
              </tr>
            </thead>
            <tbody>
              {areas.map((a) => {
                const s = sizes[a.name];
                return (
                  <tr key={a.name} className={a.rect ? "text-ink" : "text-mark"}>
                    <th scope="row" className="border-b border-rule py-2 pr-3 font-normal">
                      {a.name}
                    </th>
                    {a.rect ? (
                      <>
                        <td className="border-b border-rule py-2 pr-3">
                          {a.r0} / {a.r1}
                        </td>
                        <td className="border-b border-rule py-2 pr-3">
                          {a.c0} / {a.c1}
                        </td>
                      </>
                    ) : (
                      <td colSpan={2} className="border-b border-rule py-2 pr-3">
                        not a rectangle
                      </td>
                    )}
                    <td className="hidden border-b border-rule py-2 text-ink-2 sm:table-cell">{s ? `${fmt(s[0])} × ${fmt(s[1])}` : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="t-meta pt-2 text-ink-3">The box is measured from the preview with getBoundingClientRect.</p>
        </div>
      </div>
    </div>
  );
}
