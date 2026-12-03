"use client";

import { useEffect, useRef, useState } from "react";
import { useCanvasSize, useFrame, useReducedMotion, useTokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import { drawMap, type Last } from "./draw";
import { crossedAt, ratioOf, rootSpan, type Geo } from "./geometry";

/** Sample targets: heights in CSS pixels. Number 06 is taller than the scroller. */
const HEIGHTS = [96, 140, 72, 220, 110, 380, 84, 150, 64, 120];
const START_AT = 150;
const SWEEP_SPEED = 260; // px per second
const pad2 = (i: number) => String(i + 1).padStart(2, "0");

type Preset = "zero" | "halves" | "quarters" | "tenths";
const presets: Record<Preset, number[]> = {
  zero: [0],
  halves: [0, 0.5, 1],
  quarters: [0, 0.25, 0.5, 0.75, 1],
  tenths: Array.from({ length: 11 }, (_, i) => i / 10),
};
const presetOptions = [
  { value: "zero", label: "[0] (the default)" },
  { value: "halves", label: "[0, 0.5, 1]" },
  { value: "quarters", label: "[0, 0.25, 0.5, 0.75, 1]" },
  { value: "tenths", label: "0 to 1 by 0.1" },
] as const satisfies readonly { value: Preset; label: string }[];

type Row = { n: number; i: number; t: number; ratio: number; isIn: boolean; crossed: number | null; first: boolean };
type Log = { callbacks: number; entries: number; rows: Row[]; last: Last[]; past: number; judged: number };
const emptyLog = (): Log => ({ callbacks: 0, entries: 0, rows: [], last: HEIGHTS.map(() => null), past: 0, judged: 0 });

export default function Build() {
  const tokens = useTokens();
  const reduced = useReducedMotion();
  const [preset, setPreset] = useState<Preset>("quarters");
  const [margin, setMargin] = useState(-40);
  const [geo, setGeo] = useState<Geo | null>(null);
  const [top, setTop] = useState(START_AT);
  const [log, setLog] = useState<Log>(emptyLog);
  const [missing, setMissing] = useState(false);
  const [sweep, setSweep] = useState<1 | -1 | null>(null);

  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const targets = useRef<(HTMLDivElement | null)[]>([]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const figure = useRef<HTMLElement>(null);
  const size = useCanvasSize(canvas);
  const thresholds = presets[preset];

  // measure the scroller and every target's place in its content; arrive part way down
  useEffect(() => {
    const el = scroller.current;
    const inner = content.current;
    if (!el || !inner) return;
    el.scrollTop = START_AT;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const ts = targets.current.map((t) => {
        const b = t!.getBoundingClientRect();
        return { top: b.top - r.top - el.clientTop + el.scrollTop, h: b.height };
      });
      setGeo({ port: el.clientHeight, content: el.scrollHeight, targets: ts });
      setTop(el.scrollTop);
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    ro.observe(inner);
    let raf = 0;
    const onScroll = () => {
      if (!raf)
        raf = requestAnimationFrame(() => {
          raf = 0;
          setTop(el.scrollTop);
        });
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  // the observer: options are fixed at construction, so a change builds a new one
  useEffect(() => {
    const root = scroller.current;
    if (!root) return;
    if (typeof IntersectionObserver === "undefined") {
      const id = requestAnimationFrame(() => setMissing(true));
      return () => cancelAnimationFrame(id);
    }
    const T = presets[preset];
    const prev: ({ r: number; in: boolean } | null)[] = HEIGHTS.map(() => null);
    const born = performance.now();
    // entries already queued when this observer is replaced must not land in the new log
    let live = true;
    const io = new IntersectionObserver(
      (entries) => {
        if (!live) return;
        const rows: Row[] = [];
        let past = 0;
        let judged = 0;
        for (const e of entries) {
          const i = Number((e.target as HTMLElement).dataset.i);
          const p = prev[i];
          const crossed = p ? crossedAt(p.r, e.intersectionRatio, p.in, e.isIntersecting, T) : null;
          if (crossed !== null) {
            past += Math.abs(e.intersectionRatio - crossed);
            judged++;
          }
          prev[i] = { r: e.intersectionRatio, in: e.isIntersecting };
          rows.push({ n: 0, i, t: e.time - born, ratio: e.intersectionRatio, isIn: e.isIntersecting, crossed, first: !p });
        }
        setLog((l) => {
          const numbered = rows.map((r, j) => ({ ...r, n: l.entries + j + 1 }));
          const last = [...l.last];
          for (const r of numbered) last[r.i] = { ratio: r.ratio, isIn: r.isIn, n: r.n };
          return {
            callbacks: l.callbacks + 1,
            entries: l.entries + numbered.length,
            rows: [...numbered.reverse(), ...l.rows].slice(0, 8),
            last,
            past: l.past + past,
            judged: l.judged + judged,
          };
        });
      },
      { root, rootMargin: `${margin}px 0px`, threshold: T },
    );
    targets.current.forEach((t) => t && io.observe(t));
    return () => {
      live = false;
      io.disconnect();
    };
  }, [preset, margin]);

  // a sweep: the scroller driven through its range at a steady speed
  useFrame(
    (dt) => {
      const el = scroller.current;
      if (!el || sweep === null) return false;
      const max = el.scrollHeight - el.clientHeight;
      const next = Math.max(0, Math.min(max, el.scrollTop + sweep * SWEEP_SPEED * dt));
      el.scrollTop = next;
      if (next <= 0 || next >= max) {
        setSweep(null);
        return false;
      }
    },
    sweep !== null,
    // the whole figure: on a phone the button sits below the drawing, with the list above the fold
    figure,
  );
  const startSweep = () => {
    const el = scroller.current;
    if (!el) return;
    if (sweep !== null) {
      setSweep(null);
      return;
    }
    const max = el.scrollHeight - el.clientHeight;
    const dir = el.scrollTop > max / 2 ? -1 : 1;
    if (reduced) el.scrollTop = dir > 0 ? max : 0;
    else setSweep(dir);
  };

  useEffect(() => {
    if (canvas.current && size && tokens && geo) drawMap(canvas.current, size, tokens, geo, top, margin, thresholds, log.last);
  }, [size, tokens, geo, top, margin, thresholds, log.last]);

  const rebuild = () => setLog(emptyLog());
  const span = geo ? rootSpan(top, geo.port, margin) : null;
  const nowRatios = geo && span ? geo.targets.map((t) => ratioOf(t, span)) : [];
  const inCount = log.last.filter((l) => l?.isIn).length;
  const max = geo ? geo.content - geo.port : 0;
  const mapLabel = geo
    ? `The scroller to scale with its ${geo.targets.length} targets, scrolled to ${Math.round(top)} of ${Math.round(max)} pixels, rootMargin ${margin} pixels. Ratios now: ${nowRatios.map((r, i) => `${pad2(i)} ${r.toFixed(2)}`).join(", ")}. Last reported: ${log.last.map((l, i) => `${pad2(i)} ${l ? l.ratio.toFixed(2) : "none"}`).join(", ")}.`
    : "The scroller to scale.";

  return (
    <div className="space-y-8">
      <figure ref={figure} className="border border-rule bg-paper-2">
        <div className="grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="p-4">
            <div className="relative">
              <div
                ref={scroller}
                tabIndex={0}
                role="region"
                aria-label="Scroller of sample targets, the observer's root. Use the arrow keys or Page Up and Page Down to scroll it."
                className="relative h-80 overflow-y-auto overscroll-contain border border-(--rule-strong) bg-paper"
              >
                <div ref={content} className="space-y-3 px-3 py-3">
                  {HEIGHTS.map((h, i) => {
                    const L = log.last[i];
                    return (
                      <div
                        key={i}
                        data-i={i}
                        ref={(el) => {
                          targets.current[i] = el;
                        }}
                        style={{ height: h }}
                        className={`flex flex-col justify-between border px-3 py-2 ${L?.isIn ? "border-mark bg-(--mark-soft)" : "border-rule"}`}
                      >
                        <div className="t-meta flex items-baseline justify-between gap-2">
                          <span className={L?.isIn ? "text-mark" : "text-ink-2"}>Target {pad2(i)}</span>
                          <span className="tabular-nums text-ink-3">{h} px</span>
                        </div>
                        <div className="t-meta flex items-baseline justify-between gap-2 tabular-nums text-ink-3">
                          <span>{L ? `entry ${L.n}` : "no entry"}</span>
                          <span className={L?.isIn ? "text-mark" : undefined}>{L ? `${L.ratio.toFixed(3)} · ${L.isIn ? "in" : "out"}` : ""}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              {/* a negative rootMargin pulls the root inside the scroller: draw its edges there */}
              {margin < 0 ? (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 border-y border-dashed border-mark"
                  style={{ top: Math.min(120, -margin) + 1, bottom: Math.min(120, -margin) + 1 }}
                />
              ) : null}
            </div>
          </div>
          <canvas
            ref={canvas}
            className="block h-96 w-full border-t border-rule lg:h-full lg:min-h-96 lg:border-l lg:border-t-0"
            role="img"
            aria-label={mapLabel}
          />
        </div>
        <figcaption className="t-meta flex flex-wrap gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-ink-3">
          <span className="flex items-center gap-2">
            <svg width="16" height="10" aria-hidden="true">
              <rect x="1" y="1" width="14" height="8" fill="none" stroke="var(--ink)" strokeWidth="1.5" />
            </svg>
            Scrollport
          </span>
          <span className="flex items-center gap-2">
            <svg width="16" height="10" aria-hidden="true">
              <rect x="0.5" y="0.5" width="15" height="9" fill="none" stroke="var(--mark)" strokeDasharray="4 3" />
            </svg>
            Root after rootMargin
          </span>
          <span className="flex items-center gap-2">
            <svg width="10" height="10" aria-hidden="true">
              <path d="M5.5 0v10" stroke="var(--mark)" />
            </svg>
            Threshold
          </span>
          <span className="flex items-center gap-2">
            <svg width="16" height="10" aria-hidden="true">
              <rect x="0" y="2.5" width="12" height="5" fill="var(--ink)" />
            </svg>
            Ratio now, from the layout
          </span>
          <span className="flex items-center gap-2">
            <svg width="10" height="10" aria-hidden="true">
              <path d="M5 2l4 7H1z" fill="var(--mark)" />
            </svg>
            Ratio in the last entry
          </span>
          <span>Sample targets</span>
        </figcaption>
      </figure>

      <div className="space-y-4">
        <Controls label="Intersection observer">
          <Select
            label="threshold"
            value={preset}
            options={presetOptions}
            onChange={(v) => {
              setPreset(v);
              rebuild();
            }}
          />
          <Slider
            label="rootMargin, top and bottom"
            value={margin}
            min={-120}
            max={120}
            step={10}
            width="w-64"
            onChange={(v) => {
              setMargin(v);
              rebuild();
            }}
            format={(v) => `${v}px`}
          />
          <Button pressed={sweep !== null} onClick={startSweep}>
            {sweep !== null ? "Stop" : "Sweep the scroller"}
          </Button>
        </Controls>
        <Hint>
          {missing
            ? "This browser has no IntersectionObserver, so only the drawing from the layout is shown."
            : "Scroll the list. The bar moves every frame; the triangle moves only when the observer reports, which is when a ratio crosses a threshold."}
        </Hint>
      </div>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Callbacks · entries" value={`${log.callbacks} · ${log.entries}`} />
        <Readout label="Intersecting, by entries" value={`${inCount} of ${HEIGHTS.length}`} />
        <Readout label="Mean past the threshold" value={log.judged ? `${(log.past / log.judged).toFixed(3)} · ${log.judged} reports` : "none yet"} />
        <Readout label="Root rectangle" value={span ? `${Math.round(span[0])} to ${Math.round(span[1])} px` : "none"} />
      </div>

      <div>
        <h3 className="t-meta text-ink-3">Latest entries</h3>
        <div className="mt-3 overflow-x-auto">
          <table className="t-mono w-full whitespace-nowrap text-left text-[0.75rem] tabular-nums sm:text-[0.8125rem]">
            <thead className="t-meta text-ink-3">
              <tr className="border-b border-rule">
                <th className="py-1.5 pr-3 font-normal">#</th>
                <th className="py-1.5 pr-3 font-normal">ms</th>
                <th className="py-1.5 pr-3 font-normal">Target</th>
                <th className="py-1.5 pr-3 font-normal">Ratio</th>
                <th className="py-1.5 font-normal">Why</th>
              </tr>
            </thead>
            <tbody>
              {log.rows.map((r) => (
                <tr key={r.n} className="border-b border-rule text-ink-2">
                  <td className="py-1.5 pr-3 text-ink-3">{r.n}</td>
                  <td className="py-1.5 pr-3">{Math.round(r.t)}</td>
                  <td className="py-1.5 pr-3">{pad2(r.i)}</td>
                  <td className={`py-1.5 pr-3 ${r.isIn ? "text-mark" : ""}`}>
                    {r.ratio.toFixed(3)} {r.isIn ? "in" : "out"}
                  </td>
                  <td className="py-1.5">
                    {r.first ? "first report" : r.crossed === null ? "no threshold" : `crossed ${r.crossed}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
