"use client";

import { useMemo, useRef, useState, type CSSProperties, type FocusEvent, type KeyboardEvent, type PointerEvent } from "react";
import { clamp } from "@/lab/kit";
import { Controls, Hint, Readout, Select } from "@/lab/ui";
import { datasets, days, DAYS, levels, longDate, monthStart, MONTHS, shortDate, summary, WEEKDAYS, YEAR, type Dataset } from "./data";

type WeekStart = "1" | "0";
const datasetOptions = [
  { value: "tickets", label: "Support tickets per day" },
  { value: "pages", label: "Pages read per day" },
] as const satisfies readonly { value: Dataset; label: string }[];
const weekOptions = [
  { value: "1", label: "Monday" },
  { value: "0", label: "Sunday" },
] as const satisfies readonly { value: WeekStart; label: string }[];

/** Weeks per band at each width: four bands on a phone, two on a tablet, the whole year in one row from lg up. */
const BANDS = [14, 27, 53] as const;
// grid-cols must be literal for Tailwind; 2026 spans 53 week columns from either week start
const COLS = "grid-cols-[2.25rem_repeat(14,minmax(0,1fr))] sm:grid-cols-[2.25rem_repeat(27,minmax(0,1fr))] lg:grid-cols-[2.25rem_repeat(53,minmax(0,1fr))]";
const PLACED = "[grid-row:var(--r0)] [grid-column:var(--c0)] sm:[grid-row:var(--r1)] sm:[grid-column:var(--c1)] lg:[grid-row:var(--r2)] lg:[grid-column:var(--c2)]";
const SHOWN = "[display:var(--d0)] sm:[display:var(--d1)] lg:[display:var(--d2)]";
const SHADE = ["", "25%", "50%", "75%", "100%"];

/** CSS variables that place an item at (row, col) of the year in each band layout. Row -1 is the month row. */
function place(row: number, col: number) {
  const v: Record<string, string | number> = {};
  BANDS.forEach((b, k) => {
    const band = Math.floor(col / b);
    v[`--r${k}`] = band * 8 + 2 + row;
    v[`--c${k}`] = (col % b) + 2;
  });
  return v as CSSProperties;
}
const fill = (lv: number) => (lv ? { background: `color-mix(in oklab, var(--mark) ${SHADE[lv]}, var(--paper))` } : undefined);

export default function Build() {
  const [set, setSet] = useState<Dataset>("tickets");
  const [ws, setWs] = useState<WeekStart>("1");
  const data = datasets[set];
  const values = data.values;
  const stats = useMemo(() => summary(values), [values]);
  const lv = useMemo(() => levels(values), [values]);
  const [focusIdx, setFocusIdx] = useState(() => summary(datasets.tickets.values).top);
  const [hover, setHover] = useState<number | null>(null);
  const [said, setSaid] = useState("");
  const cells = useRef<(HTMLDivElement | null)[]>([]);

  const start = Number(ws);
  const rowOf = (i: number) => (days[i]!.weekday - start + 7) % 7;
  const offset = rowOf(0);
  const colOf = (i: number) => Math.floor((i + offset) / 7);
  const cols = colOf(DAYS - 1) + 1;
  const unit = (v: number) => `${v} ${v === 1 ? data.one : data.unit}`;
  const rank = (i: number) => 1 + values.filter((v) => v > values[i]!).length;

  const monthLine = (m: number) => {
    const s = stats.months[m]!;
    return `${MONTHS[m]}: ${unit(s.total)} on ${s.active} of ${(monthStart[m + 1] ?? DAYS) - monthStart[m]!} days, the most on ${shortDate(days[s.peak]!)}.`;
  };

  // the grid is one Tab stop; arrows move like the drawing: up and down a day, left and right a week
  const move = (to: number) => {
    const next = clamp(to, 0, DAYS - 1);
    if (days[next]!.month !== days[focusIdx]!.month) setSaid(monthLine(days[next]!.month));
    setFocusIdx(next);
    cells.current[next]?.focus();
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = focusIdx;
    const d = days[i]!;
    const r = rowOf(i);
    let to: number | null = null;
    if (e.key === "ArrowUp") to = i - 1;
    else if (e.key === "ArrowDown") to = i + 1;
    else if (e.key === "ArrowLeft") to = i - 7;
    else if (e.key === "ArrowRight") to = i + 7;
    else if (e.key === "Home") to = e.ctrlKey || e.metaKey ? 0 : i - r;
    else if (e.key === "End") to = e.ctrlKey || e.metaKey ? DAYS - 1 : i + (6 - r);
    else if (e.key === "PageUp" || e.key === "PageDown") {
      const m = clamp(d.month + (e.key === "PageUp" ? -1 : 1), 0, 11);
      const len = (monthStart[m + 1] ?? DAYS) - monthStart[m]!;
      to = monthStart[m]! + Math.min(d.date, len) - 1;
    }
    if (to === null) return;
    e.preventDefault();
    // an arrow past either end of the year stays put rather than landing on another weekday
    if (e.key.startsWith("Arrow") && (to < 0 || to >= DAYS)) return;
    move(to);
  };
  const dayAt = (el: EventTarget) => {
    const v = (el as HTMLElement).dataset?.i;
    return v === undefined ? null : Number(v);
  };
  const onFocus = (e: FocusEvent<HTMLDivElement>) => {
    const i = dayAt(e.target);
    if (i !== null) setFocusIdx(i);
  };
  // the 2px gaps between days keep the last day rather than flicking back to the focused one
  const onOver = (e: PointerEvent<HTMLDivElement>) => {
    const i = dayAt(e.target);
    if (i !== null) setHover(i);
  };

  const shown = hover ?? focusIdx;
  const sd = days[shown]!;
  const weekFrom = shown - rowOf(shown);
  const weekTotal = values.slice(Math.max(0, weekFrom), Math.min(DAYS, weekFrom + 7)).reduce((a, b) => a + b, 0);
  const order = Array.from({ length: 7 }, (_, k) => (k + start) % 7);
  const meanMax = Math.max(...stats.weekdayMeans);
  const busiestWd = stats.weekdayMeans.indexOf(meanMax);

  const choose = (v: Dataset) => {
    setSet(v);
    const s = summary(datasets[v].values);
    setSaid(`Showing ${datasets[v].label.toLowerCase()}: ${s.total} ${datasets[v].unit} in ${YEAR}, on ${s.active} days.`);
  };
  const chooseWs = (v: WeekStart) => {
    setWs(v);
    setSaid(`Weeks now start on ${WEEKDAYS[Number(v)]}.`);
  };

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="p-3 sm:p-5">
          <div
            role="grid"
            aria-label={`${data.label} per day in ${YEAR}, sample data. Rows are weekdays from ${WEEKDAYS[start]}, columns are weeks.`}
            aria-rowcount={7}
            aria-colcount={cols}
            onKeyDown={onKey}
            onFocus={onFocus}
            onPointerOver={onOver}
            onPointerLeave={() => setHover(null)}
            className={`grid ${COLS} gap-[2px]`}
          >
            {MONTHS.map((m, k) => {
              const col = colOf(monthStart[k]!);
              // the month row of every band after the first carries the space between bands
              const v = place(-1, col) as Record<string, string | number>;
              BANDS.forEach((b, j) => (v[`--p${j}`] = col >= b ? "0.875rem" : "0"));
              return (
                <div
                  key={m}
                  aria-hidden="true"
                  style={v as CSSProperties}
                  className={`${PLACED} t-meta self-end whitespace-nowrap pb-1 pt-[var(--p0)] text-ink-3 sm:pt-[var(--p1)] lg:pt-[var(--p2)]`}
                >
                  {m.slice(0, 3)}
                </div>
              );
            })}
            {[0, 1, 2, 3].map((band) =>
              [0, 2, 4].map((r) => {
                // a copy of the weekday labels for each band; a band that a layout does not have hides its copy
                const v: Record<string, string | number> = {};
                BANDS.forEach((b, k) => {
                  v[`--r${k}`] = band * 8 + 2 + r;
                  v[`--c${k}`] = 1;
                  v[`--d${k}`] = band < Math.ceil(cols / b) ? "block" : "none";
                });
                return (
                  <div key={`${band}-${r}`} aria-hidden="true" style={v as CSSProperties} className={`${PLACED} ${SHOWN} t-meta self-center text-ink-3`}>
                    {WEEKDAYS[(r + start) % 7]!.slice(0, 3)}
                  </div>
                );
              }),
            )}
            {Array.from({ length: 7 }, (_, r) => (
              <div key={r} role="row" aria-rowindex={r + 1} className="contents">
                {days
                  .filter((d) => rowOf(d.i) === r)
                  .map((d) => {
                    const v = values[d.i]!;
                    const level = lv.level(v);
                    const on = d.i === shown;
                    return (
                      <div
                        key={d.i}
                        ref={(el) => {
                          cells.current[d.i] = el;
                        }}
                        role="gridcell"
                        aria-colindex={colOf(d.i) + 1}
                        aria-label={`${longDate(d)}: ${unit(v)}`}
                        data-i={d.i}
                        tabIndex={d.i === focusIdx ? 0 : -1}
                        style={{ ...place(r, colOf(d.i)), ...fill(level) }}
                        className={`${PLACED} aspect-square ${level ? "" : "border border-rule bg-paper"} ${on ? "shadow-[inset_0_0_0_1.5px_var(--ink)]" : ""}`}
                      />
                    );
                  })}
              </div>
            ))}
          </div>
        </div>
        <figcaption className="t-meta flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-rule px-4 py-3 text-ink-3">
          <span>Sample data · {data.unit} per day</span>
          <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="flex items-center gap-1.5">
              <span aria-hidden="true" className="inline-block size-3 border border-rule bg-paper" />0
            </span>
            {lv.bounds.map(([lo, hi], k) =>
              lo <= hi ? (
                <span key={k} className="flex items-center gap-1.5 tabular-nums">
                  <span aria-hidden="true" className="inline-block size-3" style={fill(k + 1)} />
                  {lo === hi ? lo : `${lo} to ${hi}`}
                </span>
              ) : null,
            )}
          </span>
          <span>Steps at the quartiles of the days above zero</span>
        </figcaption>
      </figure>
      <p className="sr-only" aria-live="polite">
        {said}
      </p>

      <div className="grid gap-8 md:grid-cols-12">
        <section aria-label="The day in view" className="border-l border-mark pl-4 md:col-span-5">
          <p className="t-meta text-ink-3">{hover !== null ? "Under the pointer" : shown === stats.top ? "The busiest day" : "Selected day"}</p>
          <p className="mt-2 font-serif text-2xl leading-tight text-ink">{longDate(sd)}</p>
          <p className="t-mono mt-2 text-mark tabular-nums">{unit(values[shown]!)}</p>
          <dl className="t-mono mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 tabular-nums">
            <dt className="text-ink-3">Rank</dt>
            <dd className="text-ink">
              {values[shown]! > 0 ? `${rank(shown)} of ${DAYS} days` : `one of ${DAYS - stats.active} empty days`}
            </dd>
            <dt className="text-ink-3">Its week</dt>
            <dd className="text-ink">{unit(weekTotal)}</dd>
            <dt className="text-ink-3">{MONTHS[sd.month]}</dt>
            <dd className="text-ink">{unit(stats.months[sd.month]!.total)}</dd>
          </dl>
        </section>

        <div className="md:col-span-7">
          <p className="t-meta text-ink-3">Mean per weekday</p>
          <ul className="mt-3 space-y-1.5">
            {order.map((wd) => (
              <li key={wd} className="t-mono grid grid-cols-[2.5rem_1fr_3.5rem] items-center gap-3 tabular-nums">
                <span className={wd === busiestWd ? "text-mark" : "text-ink-3"}>{WEEKDAYS[wd]!.slice(0, 3)}</span>
                <span className="h-2 bg-paper-2" aria-hidden="true">
                  <span className={`block h-full ${wd === busiestWd ? "bg-mark" : "bg-ink-3"}`} style={{ width: `${(stats.weekdayMeans[wd]! / meanMax) * 100}%` }} />
                </span>
                <span className="text-right text-ink">{stats.weekdayMeans[wd]!.toFixed(1)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <Controls label="Calendar">
        <Select label="Sample data" value={set} options={datasetOptions} onChange={choose} />
        <Select label="Weeks start on" value={ws} options={weekOptions} onChange={chooseWs} />
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label={`Total in ${YEAR}`} value={unit(stats.total)} />
        <Readout label="Days above zero" value={`${stats.active} of ${DAYS}`} />
        <Readout
          label="Longest run"
          value={`${stats.streak.len} days, to ${shortDate(days[stats.streak.end]!)}`}
        />
        <Readout label="Busiest day" value={`${shortDate(days[stats.top]!)}, ${unit(values[stats.top]!)}`} />
      </div>

      <Hint>
        Tab into the year, then arrows: up and down a day, left and right a week. Home and End go to the ends of the week, Page Up and Page Down a month, Ctrl with Home or End the ends of the year.
      </Hint>
    </div>
  );
}
