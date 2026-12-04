"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Hint, Readout, Select, Controls } from "@/lab/ui";
import { DAYS, describe, fmt, pct, SERIES, stats, type Stats } from "./data";

type Scale = "own" | "shared" | "zero";
const scaleOptions = [
  { value: "own", label: "Each its own low to high" },
  { value: "zero", label: "Each from zero to its high" },
  { value: "shared", label: "One scale for all" },
] as const satisfies readonly { value: Scale; label: string }[];

const H = 40; // the line's height in CSS pixels, about two lines of text
const PX = 5; // room at the ends for the dots
const PY = 6;

const LH = 11; // the cursor label's box height

/** The line's y at a horizontal position, interpolated between days. */
function lineAt(values: number[], x: number, X: (i: number) => number) {
  const step = X(1) - X(0) || 1;
  const t = Math.max(0, Math.min(DAYS - 1, (x - X(0)) / step));
  const i = Math.min(DAYS - 2, Math.floor(t));
  return values[i]! + (values[i + 1]! - values[i]!) * (t - i);
}

/**
 * Where the cursor's value label sits: right or left of the cursor, at the
 * top or the bottom of the row, whichever the line crosses least (sampled
 * every pixel across the label's box). Ties keep the earlier, more usual spot.
 */
function place(cx: number, lw: number, w: number, yAt: (x: number) => number) {
  const xs = [cx + 4, cx - 4 - lw].filter((x) => x >= 0 && x + lw <= w);
  if (!xs.length) xs.push(Math.max(0, Math.min(w - lw, cx + 4)));
  let best = { x: xs[0]!, y: 0, hits: Infinity };
  for (const x of xs)
    for (const y of [0, H - LH]) {
      let hits = 0;
      for (let px = x; px <= x + lw; px++) {
        const ly = yAt(px);
        if (ly >= y - 1.5 && ly <= y + LH + 1.5) hits++;
      }
      if (hits < best.hits) best = { x, y, hits };
    }
  return best;
}

type Row = { name: string; values: number[]; st: Stats; text: string };

export default function Build() {
  const [scale, setScale] = useState<Scale>("own");
  const [day, setDay] = useState<number | null>(null);
  const [active, setActive] = useState(SERIES.length - 1);
  const [w, setW] = useState(0);
  const uid = useId();

  const rows: Row[] = useMemo(
    () =>
      SERIES.map((s) => {
        const st = stats(s.values);
        return { ...s, st, text: describe(s.name, st) };
      }),
    [],
  );
  const lo = Math.min(...rows.map((r) => r.st.min));
  const hi = Math.max(...rows.map((r) => r.st.max));
  const domain = (r: Row): [number, number] => (scale === "shared" ? [lo, hi] : scale === "zero" ? [0, r.st.max] : [r.st.min, r.st.max]);

  // every line has the same width: measure the first one's cell
  const cell = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = cell.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.round(el.getBoundingClientRect().width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const X = (i: number) => PX + (i / (DAYS - 1)) * (w - 2 * PX);
  const dayAt = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(DAYS - 1, Math.round(((e.clientX - r.left - PX) / (r.width - 2 * PX)) * (DAYS - 1))));
  };
  const onKey = (e: KeyboardEvent<HTMLElement>, i: number) => {
    const at = day ?? DAYS - 1;
    const to = { ArrowLeft: at - 1, ArrowDown: at - 1, ArrowRight: at + 1, ArrowUp: at + 1, PageDown: at - 7, PageUp: at + 7, Home: 0, End: DAYS - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setActive(i);
    setDay(Math.max(0, Math.min(DAYS - 1, to)));
  };

  const a = rows[active]!;
  // the calmest line, the one an independent scale exaggerates most
  const swingOf = (r: Row) => (r.st.max - r.st.min) / r.st.mean;
  const flat = rows.reduce((m, r) => (swingOf(r) < swingOf(m) ? r : m));
  const flatSwing = swingOf(flat);
  const [dlo, dhi] = domain(a);
  const swing = swingOf(a);
  const drawn = (a.st.max - a.st.min) / (dhi - dlo || 1);
  const cols = "sm:grid-cols-[6.5rem_minmax(0,1fr)_repeat(5,4.25rem)] lg:grid-cols-[8rem_minmax(0,1fr)_repeat(5,5rem)]";

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2 px-4 pb-4 pt-3 sm:px-5">
        <div aria-hidden="true" className={`t-meta hidden gap-x-4 border-b border-rule pb-2 text-ink-3 sm:grid ${cols}`}>
          <span>Page</span>
          <span>Daily visits, day 1 to {DAYS}</span>
          <span className="text-right">First</span>
          <span className="text-right">Last</span>
          <span className="text-right text-mark">Low</span>
          <span className="text-right text-mark">High</span>
          <span className="text-right">Trend</span>
        </div>
        <ul className="divide-y divide-(--rule)" onPointerLeave={() => setDay(null)}>
          {rows.map((r, i) => {
            const [d0, d1] = domain(r);
            const Y = (v: number) => PY + (1 - (v - d0) / (d1 - d0 || 1)) * (H - 2 * PY);
            const path = r.values.map((v, j) => `${j ? "L" : "M"}${X(j).toFixed(1)} ${Y(v).toFixed(1)}`).join("");
            const shown = day ?? DAYS - 1;
            const descId = `${uid}-d${i}`;
            const dot = (j: number, cls: string, filled: boolean) => (
              <circle cx={X(j)} cy={Y(r.values[j]!)} r={2.5} className={cls} fill={filled ? "currentColor" : "var(--paper-2)"} stroke="currentColor" strokeWidth={1.25} />
            );
            const cx = day === null ? 0 : X(day);
            const label = day === null ? "" : fmt(r.values[day]!);
            const lw = label.length * 6.2 + 4;
            // the value label goes in whichever corner beside the cursor the line crosses least
            const spot = day === null ? null : place(cx, lw, w, (x) => Y(lineAt(r.values, x, X)));
            return (
              <li key={r.name} className={`grid grid-cols-4 items-center gap-x-4 gap-y-1.5 py-3 sm:gap-y-0 sm:py-2 ${cols}`}>
                <span className={`col-span-3 font-serif text-lg leading-tight sm:col-span-1 ${i === active ? "text-mark" : "text-ink"}`}>{r.name}</span>
                <div
                  ref={i === 0 ? cell : undefined}
                  role="slider"
                  tabIndex={0}
                  aria-label={`${r.name}, daily visits`}
                  aria-valuemin={1}
                  aria-valuemax={DAYS}
                  aria-valuenow={shown + 1}
                  aria-valuetext={`Day ${shown + 1} of ${DAYS}: ${fmt(r.values[shown]!)} visits`}
                  aria-describedby={descId}
                  onKeyDown={(e) => onKey(e, i)}
                  onFocus={() => {
                    setActive(i);
                    // show the cursor where the keys will start, so focus has something to point at
                    setDay((d) => d ?? DAYS - 1);
                  }}
                  onPointerMove={(e) => {
                    setActive(i);
                    setDay(dayAt(e));
                  }}
                  onPointerDown={(e) => {
                    setActive(i);
                    setDay(dayAt(e));
                  }}
                  className="order-3 col-span-4 h-10 touch-pan-y sm:order-none sm:col-span-1"
                >
                  {w > 0 ? (
                    <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} aria-hidden="true" className="block overflow-visible">
                      {scale === "zero" ? <line x1={0} x2={w} y1={Y(0) + 0.5} y2={Y(0) + 0.5} stroke="var(--rule-strong)" strokeWidth={1} /> : null}
                      <path d={path} fill="none" stroke="var(--ink)" strokeWidth={1.25} strokeLinejoin="round" />
                      {dot(0, "text-ink", false)}
                      {dot(DAYS - 1, "text-ink", true)}
                      {dot(r.st.minDay, "text-mark", true)}
                      {dot(r.st.maxDay, "text-mark", true)}
                      {day !== null ? (
                        <g>
                          <line x1={Math.round(cx) + 0.5} x2={Math.round(cx) + 0.5} y1={0} y2={H} stroke="var(--rule-strong)" strokeWidth={1} />
                          <circle cx={cx} cy={Y(r.values[day]!)} r={3.5} fill="none" stroke="var(--ink)" strokeWidth={1} />
                          <rect x={spot!.x} y={spot!.y} width={lw} height={LH} fill="var(--paper-2)" fillOpacity={0.85} />
                          <text x={spot!.x + 2} y={spot!.y + 9} fill="var(--ink)" className="font-mono text-[10px]">
                            {label}
                          </text>
                        </g>
                      ) : null}
                    </svg>
                  ) : null}
                </div>
                <dl className="contents">
                  {(
                    [
                      ["First", fmt(r.st.first), "text-ink", "order-4"],
                      ["Last", fmt(r.st.last), "text-ink", "order-5"],
                      ["Low", fmt(r.st.min), "text-mark", "order-6"],
                      ["High", fmt(r.st.max), "text-mark", "order-7"],
                      ["Trend", pct(r.st.trend), "text-ink-2", "order-2 sm:order-none text-right"],
                    ] as const
                  ).map(([k, v, tone, place]) => (
                    <div key={k} className={`${place} flex flex-col sm:order-none sm:text-right`}>
                      <dt className={`t-meta sm:sr-only ${k === "Low" || k === "High" ? "text-mark" : "text-ink-3"}`}>{k}</dt>
                      <dd className={`t-mono tabular-nums text-sm ${tone}`}>{v}</dd>
                    </div>
                  ))}
                </dl>
                <p id={descId} className="sr-only">
                  {r.text}
                </p>
              </li>
            );
          })}
        </ul>
        <figcaption className="t-meta mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-rule pt-3 text-ink-3">
          <span>Sample data: daily visits to eight pages of an imaginary site</span>
          <span className="flex items-center gap-1.5">
            <svg width="8" height="8" aria-hidden="true">
              <circle cx="4" cy="4" r="2.5" fill="var(--paper-2)" stroke="var(--ink)" strokeWidth="1.25" />
            </svg>
            First
          </span>
          <span className="flex items-center gap-1.5">
            <svg width="8" height="8" aria-hidden="true">
              <circle cx="4" cy="4" r="2.5" fill="var(--ink)" stroke="var(--ink)" strokeWidth="1.25" />
            </svg>
            Last
          </span>
          <span className="flex items-center gap-1.5 text-mark">
            <svg width="8" height="8" aria-hidden="true">
              <circle cx="4" cy="4" r="2.5" fill="currentColor" />
            </svg>
            Low and high
          </span>
          <span>Trend: last week&apos;s mean against the first week&apos;s</span>
        </figcaption>
      </figure>

      <Controls label="Sparklines">
        <Select label="Vertical scale" value={scale} options={scaleOptions} onChange={setScale} />
      </Controls>

      <section aria-label={`${a.name}, in numbers and in words`} className="grid gap-6 border-t border-rule pt-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="grid grid-cols-2 content-start gap-6">
          <Readout label="Line" value={a.name} />
          <Readout label="Scale" value={`${fmt(dlo)} to ${fmt(dhi)}`} />
          <Readout label="Real swing" value={`${Math.round(swing * 100)}% of its mean`} />
          <Readout label="Drawn swing" value={`${Math.round(drawn * 100)}% of the row`} />
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="t-meta text-ink-3">Its description for screen readers</span>
          <p className="max-w-[60ch] font-serif text-[1.0625rem] leading-relaxed text-ink-2">
            {a.text}
          </p>
        </div>
      </section>

      <Hint>
        Hover a line, or Tab to it and use the arrow keys, to read any day across all eight at once. Page Up and Page Down move a week. Switch the scale and watch {flat.name}: a {Math.round(flatSwing * 100)}% wobble that its own scale draws as tall as a spike.
      </Hint>
    </div>
  );
}
