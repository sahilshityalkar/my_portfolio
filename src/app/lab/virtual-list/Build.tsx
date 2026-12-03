"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { useCanvasSize, useTokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Slider } from "@/lab/ui";
import { ESTIMATE, Engine, grouped, type Snapshot } from "./engine";
import { ROWS } from "./rows";

const px = (v: number) => `${grouped(Math.round(v))} px`;
const rowName = (i: number) => `#${String(i).padStart(6, "0")}`;

/** A run of rows as words: "4 rows, 4,206 to 4,209". */
function run(items: Snapshot["items"], where: string) {
  const list = items.filter((it) => it.where === where);
  if (!list.length) return "none";
  const a = list[0]!.i;
  const b = list[list.length - 1]!.i;
  return `${list.length} ${list.length === 1 ? "row" : "rows"} · ${grouped(a)}${b !== a ? ` to ${grouped(b)}` : ""}`;
}

export default function Build() {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [overscan, setOverscan] = useState(4);
  const prefix = useId();
  const scroller = useRef<HTMLDivElement>(null);
  const sizer = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | null>(null);

  // the engine owns the rows; React never renders children into the sizer
  useEffect(() => {
    const sc = scroller.current;
    const sz = sizer.current;
    if (!sc || !sz) return;
    const eng = new Engine(sc, sz, `${prefix}row`, setSnap);
    engine.current = eng;
    const raf = requestAnimationFrame(() => eng.paint());
    const onScroll = () => eng.paint();
    sc.addEventListener("scroll", onScroll, { passive: true });
    let pending = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(() => eng.relayout());
    });
    ro.observe(sc);
    // the mono face may arrive after the first rows were measured with a fallback
    let alive = true;
    document.fonts?.ready.then(() => alive && eng.relayout(true));
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      cancelAnimationFrame(pending);
      sc.removeEventListener("scroll", onScroll);
      ro.disconnect();
      eng.destroy();
      engine.current = null;
    };
  }, [prefix]);

  useEffect(() => {
    const eng = engine.current;
    if (!eng) return;
    eng.overscan = overscan;
    eng.paint();
  }, [overscan]);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const eng = engine.current;
    if (!eng) return;
    const moves: Record<string, () => number> = {
      ArrowDown: () => eng.active + 1,
      ArrowUp: () => eng.active - 1,
      PageDown: () => eng.active + eng.page(),
      PageUp: () => eng.active - eng.page(),
      Home: () => 0,
      End: () => ROWS - 1,
    };
    const to = moves[e.key];
    if (!to) return;
    e.preventDefault();
    eng.setActive(to());
  };

  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-i]");
    if (el) engine.current?.setActive(Number(el.dataset.i));
  };

  const jump = (i: number) => {
    engine.current?.setActive(i);
    scroller.current?.focus({ preventScroll: true });
  };

  // the window, drawn to scale
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);
  const tokens = useTokens();
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens || !snap) return;
    const { w, h, dpr } = size;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const win = snap.items.filter((it) => it.where !== "kept");
    if (!win.length) return;
    const y0 = Math.min(win[0]!.top, snap.scrollTop);
    const y1 = Math.max(win[win.length - 1]!.top + win[win.length - 1]!.h, snap.scrollTop + snap.viewport);
    const pad = { t: 12, b: 12 };
    const k = (h - pad.t - pad.b) / Math.max(1, y1 - y0);
    const Y = (v: number) => pad.t + (v - y0) * k;
    const x0 = 64;
    const x1 = Math.max(x0 + 40, w - 112);

    ctx.font = `10px ${tokens.mono}`;
    ctx.lineWidth = 1;
    for (const it of win) {
      const top = Math.round(Y(it.top)) + 0.5;
      const bot = Math.round(Y(it.top + it.h)) + 0.5;
      ctx.fillStyle = it.where === "visible" ? tokens.paper : "transparent";
      if (it.where === "visible") ctx.fillRect(x0, top, x1 - x0, bot - top);
      ctx.strokeStyle = it.where === "visible" ? tokens.ink2 : tokens.ink3;
      ctx.setLineDash(it.where === "visible" ? [] : [3, 3]);
      ctx.strokeRect(x0 + 0.5, top, x1 - x0 - 1, bot - top);
      if (it.i === snap.active) {
        ctx.fillStyle = tokens.markSoft;
        ctx.fillRect(x0 + 1, top + 0.5, x1 - x0 - 2, bot - top - 1);
      }
    }
    ctx.setLineDash([]);

    // row numbers at the edges of each run
    ctx.textAlign = "right";
    ctx.fillStyle = tokens.ink3;
    const ends = new Map<number, number>();
    const label = (i: number, y: number) => {
      for (const prev of ends.values()) if (Math.abs(prev - y) < 11) return;
      ends.set(i, y);
      ctx.fillText(grouped(i), x0 - 12, y + 3.5);
    };
    const firstVisible = win.find((it) => it.where === "visible");
    const lastVisible = [...win].reverse().find((it) => it.where === "visible");
    for (const it of [win[0]!, firstVisible, lastVisible, win[win.length - 1]!]) if (it) label(it.i, Y(it.top + it.h / 2));

    // the viewport
    const vt = Math.round(Y(snap.scrollTop)) + 0.5;
    const vb = Math.round(Y(snap.scrollTop + snap.viewport)) + 0.5;
    ctx.strokeStyle = tokens.mark;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x0 - 6, vt, x1 - x0 + 12, vb - vt);
    ctx.lineWidth = 1;
    ctx.textAlign = "left";
    ctx.fillStyle = tokens.mark;
    ctx.fillText("VIEWPORT", x1 + 12, vt + 10);
    ctx.fillText(px(snap.viewport), x1 + 12, vt + 23);

    // overscan brackets
    ctx.strokeStyle = tokens.ink3;
    ctx.fillStyle = tokens.ink3;
    const bracket = (a: number, b: number, text: string) => {
      if (b - a < 4) return;
      const x = x1 + 8;
      ctx.beginPath();
      ctx.moveTo(x - 3, a + 0.5);
      ctx.lineTo(x + 0.5, a + 0.5);
      ctx.lineTo(x + 0.5, b - 0.5);
      ctx.lineTo(x - 3, b - 0.5);
      ctx.stroke();
      ctx.fillText(text, x + 6, (a + b) / 2 + 3.5);
    };
    const above = win.filter((it) => it.where === "overscan" && it.i < snap.first);
    const below = win.filter((it) => it.where === "overscan" && it.i > snap.last);
    if (above.length) bracket(Y(above[0]!.top), Math.min(vt, Y(above[above.length - 1]!.top + above[above.length - 1]!.h)), `${above.length} ABOVE`);
    if (below.length) bracket(Math.max(vb, Y(below[0]!.top)), Y(below[below.length - 1]!.top + below[below.length - 1]!.h), `${below.length} BELOW`);
  }, [size, tokens, snap]);

  const inDom = snap?.items.length ?? 0;
  const perRow = snap && inDom ? (snap.elements - 1) / inDom : 0;
  const kept = snap?.items.find((it) => it.where === "kept");

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
          <div className="min-w-0 p-3 sm:p-4">
            <div
              ref={scroller}
              role="listbox"
              tabIndex={0}
              aria-label={`Sample log, ${grouped(ROWS)} rows`}
              aria-activedescendant={snap ? `${prefix}row-${snap.active}` : undefined}
              onKeyDown={onKey}
              onClick={onClick}
              className="relative h-[clamp(20rem,58vh,32rem)] overflow-y-auto overscroll-contain border border-rule bg-paper [overflow-anchor:none]"
            >
              <div ref={sizer} className="relative w-full" style={{ height: ROWS * ESTIMATE }} />
            </div>
          </div>

          <div className="min-w-0 border-t border-rule p-4 lg:border-l lg:border-t-0">
            <p className="t-meta text-ink-3">The DOM right now, to scale</p>
            <canvas
              ref={canvas}
              className="mt-3 block h-56 w-full"
              role="img"
              aria-label={
                snap
                  ? `${inDom} rows in the DOM: rows ${grouped(snap.first)} to ${grouped(snap.last)} visible in a ${Math.round(snap.viewport)} pixel viewport, with ${overscan} rows of overscan on each side.`
                  : "The rows in the DOM, drawn to scale."
              }
            />
            <dl className="t-mono mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[0.75rem]">
              <dt className="text-ink-3">overscan above</dt>
              <dd className="text-ink">{snap ? run(snap.items.filter((it) => it.i < snap.first), "overscan") : "..."}</dd>
              <dt className="text-ink-3">visible</dt>
              <dd className="text-mark">{snap ? run(snap.items, "visible") : "..."}</dd>
              <dt className="text-ink-3">overscan below</dt>
              <dd className="text-ink">{snap ? run(snap.items.filter((it) => it.i > snap.last), "overscan") : "..."}</dd>
              <dt className="text-ink-3">kept for focus</dt>
              <dd className="text-ink">{kept ? `row ${grouped(kept.i)}, the active one` : "none"}</dd>
              <dt className="text-ink-3">scrollTop</dt>
              <dd className="text-ink">{snap ? px(snap.scrollTop) : "..."}</dd>
            </dl>
          </div>
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Sample data: {grouped(ROWS)} generated log lines, each made from its row number when it scrolls into view
        </figcaption>
      </figure>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Rows in the list" value={grouped(ROWS)} />
        <Readout label="Rows in the DOM" value={snap ? inDom : "..."} />
        <Readout label="Elements in the scroller" value={snap ? grouped(snap.elements) : "..."} />
        <Readout label="If every row were drawn" value={snap && perRow ? grouped(Math.round(perRow * ROWS + 1)) : "..."} />
        <Readout label="Rows measured" value={snap ? grouped(snap.measured) : "..."} />
        <Readout label="Mean height" value={snap ? `${snap.meanHeight.toFixed(1)} px` : "..."} />
        <Readout label="Scroll height" value={snap ? px(snap.total) : "..."} />
        <Readout label="Active row" value={snap ? rowName(snap.active) : "..."} live />
      </div>

      <Controls label="Virtual list">
        <Slider label="Overscan rows" value={overscan} min={0} max={20} onChange={setOverscan} />
        <Button onClick={() => jump(0)}>First row</Button>
        <Button onClick={() => jump(ROWS / 2)}>Row 50,000</Button>
        <Button onClick={() => jump(ROWS - 1)}>Last row</Button>
      </Controls>

      <Hint>
        Focus the list: Up and Down move one row · Page Up and Page Down move a screen · Home and End jump to the ends · or click a row
      </Hint>
    </div>
  );
}
