"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { clamp } from "@/lab/kit";
import { Controls, Hint, Readout, Slider } from "@/lab/ui";

const GAP = 8;
const MIN_BOX = 100; // narrowest container
const START_W = 640;
const MODES = ["flex", "fill", "fit"] as const;
type Mode = (typeof MODES)[number];

type Box = { x: number; y: number; w: number; h: number };
type Seen = { key: string; items: Box[]; tracks: number[] | null; height: number };

const f1 = (v: number) => String(Number(v.toFixed(1)));
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Group boxes into rows by their top edge. */
function rows(items: Box[]) {
  const out: Box[][] = [];
  for (const it of items) {
    const cur = out[out.length - 1];
    if (cur && Math.abs(it.y - cur[0]!.y) < 1) cur.push(it);
    else out.push([it]);
  }
  return out;
}

const containerStyle = (mode: Mode, min: number): CSSProperties =>
  mode === "flex"
    ? { display: "flex", flexWrap: "wrap", gap: GAP }
    : { display: "grid", gap: GAP, gridTemplateColumns: `repeat(${mode === "fill" ? "auto-fill" : "auto-fit"}, minmax(${min}px, 1fr))` };

const declaration = (mode: Mode, min: number) =>
  mode === "flex"
    ? `display: flex; flex-wrap: wrap;\n/* items */ flex: 1 1 ${min}px;`
    : `display: grid;\ngrid-template-columns: repeat(${mode === "fill" ? "auto-fill" : "auto-fit"}, minmax(${min}px, 1fr));`;

const TITLES: Record<Mode, string> = { flex: "Flex, wrapping", fill: "Grid, auto-fill", fit: "Grid, auto-fit" };

export default function Build() {
  const [width, setWidth] = useState<number | null>(null);
  const [track, setTrack] = useState<number | null>(null);
  const [n, setN] = useState(7);
  const [picked, setMin] = useState<number | null>(null); // null: the first state chooses
  const [seen, setSeen] = useState<Record<Mode, Seen> | null>(null);

  const maxW = Math.max(MIN_BOX, (track ?? 700) - 12);
  const W = clamp(width ?? START_W, MIN_BOX, maxW);
  // until the reader picks one: 120 px, or less when the starting width is narrow, so that two columns fit and an
  // orphan shows. It follows the starting width, not the dragged one, so dragging never moves the minimum.
  const W0 = Math.min(START_W, maxW);
  const min = picked ?? (W0 >= 2 * 120 + GAP ? 120 : Math.max(80, Math.floor((W0 - GAP) / 2 / 4) * 4));
  const minItem = Math.min(min, W); // an item wider than the box would overflow it
  const key = `${W}:${n}:${minItem}`;

  const trackEl = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = trackEl.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setTrack(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // read every item's box and the grid's resolved tracks after each layout
  const boxes = useRef<Record<Mode, HTMLDivElement | null>>({ flex: null, fill: null, fit: null });
  useEffect(() => {
    let raf = 0;
    const run = () => {
      raf = 0;
      const out = {} as Record<Mode, Seen>;
      for (const m of MODES) {
        const el = boxes.current[m];
        if (!el) return;
        const r = el.getBoundingClientRect();
        const items = [...el.children].map((c) => {
          const b = c.getBoundingClientRect();
          return { x: b.left - r.left, y: b.top - r.top, w: b.width, h: b.height };
        });
        const gtc = m === "flex" ? null : getComputedStyle(el).gridTemplateColumns;
        out[m] = { key, items, tracks: gtc ? gtc.split(/\s+/).map((t) => parseFloat(t)) : null, height: r.height };
      }
      setSeen(out);
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(run);
    };
    const ro = new ResizeObserver(schedule);
    MODES.forEach((m) => boxes.current[m] && ro.observe(boxes.current[m]!));
    schedule();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [key]);

  // the containers' edges as handles
  const drag = useRef<number | null>(null);
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    drag.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current !== e.pointerId || !trackEl.current) return;
    setWidth(Math.round(clamp(e.clientX - trackEl.current.getBoundingClientRect().left, MIN_BOX, maxW)));
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current === e.pointerId) drag.current = null;
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 20 : 4;
    const next = ({ ArrowLeft: W - step, ArrowDown: W - step, ArrowRight: W + step, ArrowUp: W + step, Home: MIN_BOX, End: maxW } as Record<string, number>)[e.key];
    if (next === undefined) return;
    e.preventDefault();
    setWidth(clamp(next, MIN_BOX, maxW));
  };

  // what the measurements say
  const fresh = seen && seen.flex.key === key ? seen : null;
  const flexRows = fresh ? rows(fresh.flex.items) : [];
  const colW = flexRows[0]?.[0]?.w ?? 0;
  const lastRow = flexRows[flexRows.length - 1] ?? [];
  const orphanRow = flexRows.length > 1 && lastRow.length < flexRows[0]!.length;
  const isOrphan = (b: Box) => orphanRow && lastRow.includes(b) && Math.abs(b.w - colW) > 0.5;
  const fillTracks = fresh?.fill.tracks ?? [];
  const fitTracks = fresh?.fit.tracks ?? [];
  const c = fillTracks.length;
  const collapsed = fitTracks.filter((t) => t === 0).length;

  const explain = (m: Mode): string => {
    if (!fresh) return "";
    if (m === "flex") {
      if (flexRows.length === 1) {
        const share = W - n * minItem - (n - 1) * GAP;
        if (n === 1) return `One item on one line: flex-grow gives it all ${f1(share)} px of leftover space, so it grows from its ${minItem} px basis to ${f1(colW)} px.`;
        return `All ${plural(n, "item")} fit on one line, so they share its ${f1(share)} px of leftover space and grow to ${f1(colW)} px each.`;
      }
      if (flexRows[0]!.length === 1) return `Each line holds a single item at the full width, so there are no columns to line up. Widen the container or lower the minimum width.`;
      if (!orphanRow) return `Every line holds ${plural(flexRows[0]!.length, "item")}, so the columns happen to line up. Change the count or the width and the last line breaks ranks.`;
      const k = lastRow.length;
      const free = W - k * minItem - (k - 1) * GAP;
      return `The last line holds ${plural(k, "item")}, with ${f1(free)} px left over after ${k === 1 ? "its basis" : "their bases and gap"}. flex-grow shares it out, so ${k === 1 ? "it grows" : "each grows"} to ${f1(lastRow[0]!.w)} px against ${f1(colW)} px on the line above. Each line is sized on its own: nothing lines them up.`;
    }
    const tracks = m === "fill" ? fillTracks : fitTracks;
    const used = c * minItem + (c - 1) * GAP;
    const fits = `${plural(c, "track")} ${c === 1 ? "fits" : "fit"}: ${c} × ${minItem} + ${c - 1} × ${GAP} gap = ${used} ≤ ${W} px, and one more would need ${used + minItem + GAP}.`;
    if (m === "fill") {
      const t = tracks[0] ?? 0;
      if (n < c) return `${fits} Only ${plural(n, "item")} for ${c}: the ${plural(c - n, "empty track")} keep their ${f1(t)} px on the right.`;
      const tail = n % c;
      return `${fits} 1fr grows ${c === 1 ? "it" : "each"} to ${f1(t)} px. ${tail ? `The last row has ${plural(tail, "item")} and ${plural(c - tail, "empty cell")}, and ${tail === 1 ? "that item keeps" : "its items keep"} the column width.` : "Every row is full."}`;
    }
    if (collapsed) {
      const w = f1(tracks.find((t) => t > 0) ?? 0);
      return `${plural(collapsed, "track")} of ${c} ${collapsed === 1 ? "is" : "are"} empty in every row and ${collapsed === 1 ? "collapses" : "collapse"} to 0 px, gaps included, so ${n === 1 ? `the one item takes the whole row at ${w} px` : `the ${plural(n, "item")} share the whole row at ${w} px each`}.`;
    }
    if (c === 1) return "A single track, as in auto-fill: one column has nothing to collapse.";
    return `The same ${plural(c, "track")} as auto-fill. auto-fit collapses only tracks that are empty in every row, and each of these has an item in row 1, so nothing collapses and the layout matches auto-fill exactly.`;
  };

  /** Empty grid cells, from the resolved tracks: where an item could go and none does. */
  const empties = (m: Mode): Box[] => {
    const s = fresh?.[m];
    if (!s?.tracks || !s.items.length) return [];
    const xs: number[] = [];
    let x = 0;
    s.tracks.forEach((t) => {
      xs.push(x);
      x += t + (t > 0 ? GAP : 0);
    });
    const cols = s.tracks.length;
    const last = s.items[s.items.length - 1]!;
    const out: Box[] = [];
    for (let i = n; i < Math.ceil(n / cols) * cols; i++) {
      const t = s.tracks[i % cols]!;
      if (t > 0) out.push({ x: xs[i % cols]!, y: last.y, w: t, h: last.h });
    }
    return out;
  };

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div ref={trackEl} className="mx-4 sm:mx-6" aria-hidden="true" />
        {MODES.map((m, i) => {
          const s = fresh?.[m];
          const flexGuides =
            m === "flex" && orphanRow
              ? flexRows[0]!.slice(0, -1).map((b) => b.x + b.w + GAP / 2)
              : [];
          return (
            <section key={m} aria-label={TITLES[m]} className={`px-4 pb-6 pt-5 sm:px-6 ${i ? "border-t border-rule" : ""}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <p className="t-meta text-mark">{TITLES[m]}</p>
                <p className="t-meta tabular-nums text-ink-3">
                  {s ? (m === "flex" ? `${plural(flexRows.length, "line")}` : `${plural(s.tracks!.length, "track")} · ${plural(Math.ceil(n / Math.max(1, s.tracks!.length - (m === "fit" ? collapsed : 0))), "row")}`) : "..."}
                </p>
              </div>
              <pre className="t-mono mt-2 whitespace-pre-wrap break-words text-ink-2">{declaration(m, minItem)}</pre>

              <div className="relative mt-4" style={{ width: W }}>
                <span aria-hidden="true" className="pointer-events-none absolute -inset-1 border border-dashed border-rule" />
                <div
                  ref={(el) => {
                    boxes.current[m] = el;
                  }}
                  className="relative transition-none! [&_*]:transition-none!"
                  style={containerStyle(m, minItem)}
                >
                  {Array.from({ length: n }, (_, k) => {
                    const b = s?.items[k];
                    const orphan = m === "flex" && b ? isOrphan(b) : false;
                    return (
                      <div
                        key={k}
                        className={`flex h-14 min-w-0 flex-col justify-between border px-2 py-1.5 ${orphan ? "border-mark bg-(--mark-soft)" : "border-(--rule-strong) bg-paper"}`}
                        style={m === "flex" ? { flex: `1 1 ${minItem}px` } : undefined}
                      >
                        <span className={`t-meta ${orphan ? "text-mark" : "text-ink-3"}`}>{String(k + 1).padStart(2, "0")}</span>
                        <span className={`t-meta tabular-nums ${orphan ? "text-mark" : "text-ink"}`}>{b ? f1(b.w) : ""}</span>
                      </div>
                    );
                  })}
                </div>

                {/* the first line's column edges, carried down through the orphan row */}
                {flexGuides.map((x) => (
                  <span key={x} aria-hidden="true" className="pointer-events-none absolute -bottom-1 -top-1 border-l border-dashed border-mark" style={{ left: x }} />
                ))}
                {/* grid cells with no item */}
                {m !== "flex" &&
                  empties(m).map((b) => (
                    <span
                      key={`${b.x}:${b.y}`}
                      aria-hidden="true"
                      className="t-meta pointer-events-none absolute grid place-items-center border border-dashed border-(--rule-strong) text-ink-3"
                      style={{ left: b.x, top: b.y, width: b.w, height: b.h }}
                    >
                      empty
                    </span>
                  ))}

                <div
                  role={i === 0 ? "slider" : undefined}
                  tabIndex={i === 0 ? 0 : -1}
                  aria-hidden={i === 0 ? undefined : true}
                  aria-label={i === 0 ? "Container width, all three containers" : undefined}
                  aria-orientation={i === 0 ? "horizontal" : undefined}
                  aria-valuenow={i === 0 ? W : undefined}
                  aria-valuemin={i === 0 ? MIN_BOX : undefined}
                  aria-valuemax={i === 0 ? maxW : undefined}
                  aria-valuetext={i === 0 ? `${W} px` : undefined}
                  onPointerDown={onDown}
                  onPointerMove={onMove}
                  onPointerUp={onUp}
                  onPointerCancel={onUp}
                  onKeyDown={onKey}
                  className="group absolute -bottom-1 -top-1 right-0 w-5 translate-x-1/2 cursor-col-resize touch-none"
                >
                  <span className="absolute left-1/2 top-1/2 h-8 w-2 -translate-x-1/2 -translate-y-1/2 border border-(--rule-strong) bg-paper group-hover:border-mark group-focus-visible:border-mark" />
                </div>
              </div>

              <p className="mt-5 max-w-[68ch] font-serif text-[0.98rem] leading-snug text-ink-2" aria-live={m === "flex" ? "polite" : undefined}>
                {explain(m) || "..."}
              </p>
              {s?.tracks ? (
                <p className="t-meta mt-2 break-words tabular-nums text-ink-3">
                  Computed grid-template-columns: <span className="normal-case text-ink-2">{s.tracks.map((t) => `${f1(t)}px`).join(" ")}</span>
                </p>
              ) : null}
            </section>
          );
        })}
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3 sm:px-6">
          Sample items · gap {GAP} px · every width read from the page · pencil: an item wider than the column above it
        </figcaption>
      </figure>

      <div className="space-y-4">
        <Controls label="Layout">
          <Slider label="Container width" value={W} min={MIN_BOX} max={maxW} onChange={setWidth} format={(v) => `${v} px`} width="w-56" />
          <Slider label="Items" value={n} min={1} max={12} onChange={setN} />
          <Slider label="Minimum item width" value={min} min={80} max={200} step={4} onChange={setMin} format={(v) => `${v} px`} width="w-48" />
        </Controls>
        <Hint>
          Drag a dashed edge, or focus the first one and use the arrow keys. Try 3 items on a wide container to see auto-fill and auto-fit part.
          {minItem < min ? ` The minimum is held at the container width, ${minItem} px, so no item can overflow it.` : ""}
        </Hint>
      </div>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Grid tracks" value={fresh ? String(c) : "..."} />
        <Readout label="Column width" value={fresh ? `${f1(fillTracks[0] ?? 0)} px` : "..."} />
        <Readout label="Flex orphans" value={fresh ? String(fresh.flex.items.filter(isOrphan).length) : "..."} />
        <Readout label="Orphan width" value={fresh && orphanRow ? `${f1(lastRow[0]!.w)} px` : "none"} />
      </div>
    </div>
  );
}
