"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { Button, Controls, Readout, Select } from "@/lab/ui";
import {
  DAYS,
  LABEL,
  ORDER,
  RANGE,
  dayRule,
  describe,
  never,
  nextClockChange,
  nextRuns,
  offsetAt,
  offsetText,
  parseCron,
  YEARS,
  type FieldName,
  type Run,
} from "./cron";

type Example = "first-monday" | "weekdays" | "working" | "night" | "star" | "leap" | "weekly" | "custom";
const examples: Record<Exclude<Example, "custom">, string> = {
  "first-monday": "0 9 1-7 * 1",
  weekdays: "0 9 * * 1-5",
  working: "*/15 9-17 * * 1-5",
  night: "30 2 * * *",
  star: "0 0 */2 * 5",
  leap: "0 0 29 2 *",
  weekly: "@weekly",
};
const exampleOptions = [
  { value: "first-monday", label: "The first Monday? 0 9 1-7 * 1" },
  { value: "weekdays", label: "Weekdays at nine" },
  { value: "working", label: "Every 15 minutes, working hours" },
  { value: "night", label: "Daily at 02:30 (clock changes)" },
  { value: "star", label: "Odd days, Fridays only (the * rule)" },
  { value: "leap", label: "Leap day" },
  { value: "weekly", label: "@weekly" },
  { value: "custom", label: "Your own" },
] as const satisfies readonly { value: Example; label: string }[];

const SHORT_MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n: number) => String(n).padStart(2, "0");
const dateText = (y: number, mo: number, d: number) => `${DAYS[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()]!.slice(0, 3)} ${d} ${SHORT_MON[mo - 1]} ${y}`;

/** A span of time in words; a span already past reads "ago". */
function span(ms: number) {
  return ms < 0 ? `${fromNow(-ms)} ago` : `in ${fromNow(ms)}`;
}

function fromNow(ms: number) {
  const m = Math.round(ms / 60000);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} h ${m % 60} min`;
  const d = Math.floor(h / 24);
  if (d < 60) return `${d} d ${h % 24} h`;
  if (d < 730) return `${Math.round(d / 30.44)} months`;
  return `${(d / 365.25).toFixed(1)} years`;
}

/** Tick labels under each strip: [value, label, shown on phones too]. */
const ticks: Record<FieldName, [number, string, boolean][]> = {
  minute: Array.from({ length: 12 }, (_, i) => [i * 5, String(i * 5), i % 3 === 0]),
  hour: Array.from({ length: 8 }, (_, i) => [i * 3, String(i * 3), i % 2 === 0]),
  dom: [1, 5, 10, 15, 20, 25, 31].map((v) => [v, String(v), v === 1 || v === 15 || v === 31]),
  month: SHORT_MON.map((m, i) => [i + 1, m[0]!, true]),
  dow: DAYS.map((d, i) => [i, d.slice(0, 2), true]),
};

export default function Build() {
  const id = useId();
  const [example, setExample] = useState<Example>("first-monday");
  const [text, setText] = useState(examples["first-monday"]);
  const [zone, setZone] = useState<string | null>(null);
  const [home, setHome] = useState<string | null>(null);
  const [zones, setZones] = useState<string[]>([]);
  const [now, setNow] = useState<number | null>(null);
  // null: list from now; otherwise from just before the next clock change
  const [from, setFrom] = useState<number | null>(null);
  const [pick, setPick] = useState(0);

  // the reader's clock and zone exist only in the browser: read them after mount
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      let all: string[] = [];
      try {
        all = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone") ?? [];
      } catch {}
      const list = [...new Set(["UTC", tz, ...all])].sort((a, b) => (a === tz ? -1 : b === tz ? 1 : a.localeCompare(b)));
      setHome(tz);
      setZone(tz);
      setZones(list);
      setNow(Date.now());
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  const parsed = useMemo(() => parseCron(text), [text]);
  const cron = parsed.ok ? parsed.cron : null;
  const words = cron ? describe(cron) : null;
  const nope = cron ? never(cron) : null;
  const rule = cron ? dayRule(cron) : null;

  const change = useMemo(() => (zone && now !== null ? nextClockChange(zone, now) : null), [zone, now]);
  const start = from ?? now;
  const result = useMemo(() => (cron && zone && start !== null ? nextRuns(cron, zone, start, 10) : null), [cron, zone, start]);
  const runs = result?.runs ?? [];
  const sel: Run | undefined = runs[Math.min(pick, runs.length - 1)];

  const edit = (v: string, ex: Example = "custom") => {
    setExample(ex);
    setText(v);
    setPick(0);
    setNow(Date.now());
  };
  const toggleFrom = () => {
    const t = Date.now();
    setNow(t);
    setPick(0);
    if (from !== null || !zone) return setFrom(null);
    const c = nextClockChange(zone, t);
    if (c) setFrom(c.at - 2 * 86400000);
  };

  // Vixie cron checks only whether a day field starts with *, so */2 counts as unrestricted
  const starNote = !cron
    ? null
    : cron.fields.dom.star && cron.fields.dom.text !== "*" && cron.fields.dow.text !== "*" && !cron.fields.dow.star
      ? "The day of month starts with *, so cron treats it as unrestricted and requires both day fields to match"
      : cron.fields.dow.star && cron.fields.dow.text !== "*" && cron.fields.dom.text !== "*" && !cron.fields.dom.star
        ? "The day of week starts with *, so cron treats it as unrestricted and requires both day fields to match"
        : null;

  const gaps = runs.slice(1).map((r, i) => r.t - runs[i]!.t);
  const offsetNow = zone && now !== null ? offsetAt(now, zone) : null;

  // which cell of each strip the selected run lands on
  const runValue = (f: FieldName, r: Run) =>
    f === "minute" ? r.wall.mi : f === "hour" ? r.wall.h : f === "dom" ? r.wall.d : f === "month" ? r.wall.mo : new Date(Date.UTC(r.wall.y, r.wall.mo - 1, r.wall.d)).getUTCDay();

  const changeLine = (() => {
    if (!change || !zone) return null;
    const before = new Date(change.at + change.before * 60000);
    const after = new Date(change.at + change.after * 60000);
    const forward = change.after > change.before;
    return `${dateText(before.getUTCFullYear(), before.getUTCMonth() + 1, before.getUTCDate())}: at ${pad(before.getUTCHours())}:${pad(before.getUTCMinutes())} the clocks go ${forward ? "forward" : "back"} to ${pad(after.getUTCHours())}:${pad(after.getUTCMinutes())}, ${offsetText(change.before)} to ${offsetText(change.after)}`;
  })();

  const skipsAt = (k: number) => (result?.skips ?? []).filter((s) => s.after === k);

  return (
    <div className="space-y-8">
      <Controls label="Example and time zone">
        <Select label="Example" value={example} options={exampleOptions} onChange={(v) => (v === "custom" ? setExample(v) : edit(examples[v], v))} />
        <Select
          label="Time zone"
          value={zone ?? ""}
          options={zone ? zones.map((z) => ({ value: z, label: z === home ? `${z} (yours)` : z })) : [{ value: "", label: "Reading your time zone" }]}
          onChange={(z) => {
            setZone(z);
            setFrom(null);
            setPick(0);
            setNow(Date.now());
          }}
        />
        {change || from !== null ? (
          <Button pressed={from !== null} onClick={toggleFrom}>
            Start at the next clock change
          </Button>
        ) : (
          <p className="t-meta self-center text-ink-3">No clock changes in this zone</p>
        )}
      </Controls>

      <div className="border border-rule bg-paper-2">
        {/* the expression and its fields */}
        <div className="space-y-4 border-b border-rule p-4 sm:p-5">
          <label htmlFor={`${id}-expr`} className="t-meta block text-ink-3">
            Cron expression
          </label>
          <input
            id={`${id}-expr`}
            value={text}
            onChange={(e) => edit(e.target.value)}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            aria-describedby={`${id}-words`}
            className="t-mono h-12 w-full border border-(--rule-strong) bg-paper px-3 text-[1.25rem] text-ink caret-mark sm:text-[1.5rem]"
          />
          <div className="grid grid-cols-5 gap-2 sm:gap-4" aria-hidden="true">
            {ORDER.map((f) => {
              const bad = !parsed.ok && parsed.error.field === f;
              return (
                <div key={f} className={`min-w-0 border-t pt-2 ${bad ? "border-mark" : "border-(--rule-strong)"}`}>
                  <p className={`t-mono truncate ${bad ? "text-mark" : "text-ink"}`}>{cron ? cron.fields[f].text : (text.trim().split(/\s+/)[ORDER.indexOf(f)] ?? "")}</p>
                  <p className="t-meta mt-1 text-ink-3">{LABEL[f]}</p>
                  <p className="t-meta text-ink-3">
                    {RANGE[f][0]} to {f === "dow" ? "7" : RANGE[f][1]}
                  </p>
                </div>
              );
            })}
          </div>
          <div id={`${id}-words`} aria-live="polite" className="space-y-2">
            {cron ? (
              <>
                <p className="max-w-[44ch] text-pretty font-serif text-[1.375rem] leading-snug text-ink sm:text-[1.625rem]">{words}</p>
                {cron.macro ? <p className="t-meta text-ink-3">{cron.macro} is short for {Object.values(cron.fields).map((f) => f.text).join(" ")}</p> : null}
                {rule === "or" ? (
                  <p className="t-meta text-mark">Both day fields are restricted, so a day needs to match only one of them: cron joins them with or, not and</p>
                ) : starNote ? (
                  <p className="t-meta text-mark">{starNote}</p>
                ) : null}
              </>
            ) : (
              <p className="t-mono text-mark">
                {!parsed.ok && parsed.error.field ? `${LABEL[parsed.error.field]}: ` : ""}
                {!parsed.ok ? parsed.error.message : ""}
              </p>
            )}
          </div>
        </div>

        {/* the five sets, with the selected run marked */}
        {cron ? (
          <div className="space-y-4 border-b border-rule p-4 sm:p-5">
            <div className="t-meta flex flex-wrap items-center gap-x-5 gap-y-2 text-ink-3">
              <span>The five sets</span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block size-2.5 bg-ink" /> allowed
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block size-2.5 bg-mark" /> run {sel ? pick + 1 : ""}
              </span>
              {rule === "or" ? (
                <span className="flex items-center gap-1.5">
                  <span className="inline-block size-2.5 border-[1.5px] border-mark" /> run, let in by the other day field
                </span>
              ) : null}
            </div>
            {ORDER.map((f) => {
              const field = cron.fields[f];
              const [lo, hi] = RANGE[f];
              const cells = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
              const at = sel ? runValue(f, sel) : null;
              const on = new Set(field.values);
              return (
                <div key={f} className="grid gap-x-4 gap-y-1.5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-start">
                  <p className="t-meta flex items-baseline justify-between gap-3 text-ink-3 sm:block">
                    <span>{LABEL[f]}</span>
                    <span className="text-ink sm:ml-2">
                      {field.values.length} of {cells.length}
                    </span>
                  </p>
                  <div>
                    <p className="sr-only">
                      {LABEL[f]}: {field.values.length === cells.length ? "every value" : field.values.map((v) => (f === "month" ? SHORT_MON[v - 1] : f === "dow" ? DAYS[v] : v)).join(", ")}
                    </p>
                    <div aria-hidden="true" className="grid h-5 gap-px border border-rule bg-(--rule)" style={{ gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))` }}>
                      {cells.map((v) => {
                        const isRun = at === v;
                        const cls = isRun ? (on.has(v) ? "bg-mark" : "bg-paper outline outline-[1.5px] -outline-offset-[1.5px] outline-mark") : on.has(v) ? "bg-ink" : "bg-paper";
                        return <span key={v} className={cls} />;
                      })}
                    </div>
                    <div aria-hidden="true" className="t-meta relative mt-1 h-3.5 text-ink-3">
                      {ticks[f].map(([v, label, phone]) => (
                        <span
                          key={v}
                          className={`absolute -translate-x-1/2 ${phone ? "" : "hidden sm:inline"}`}
                          style={{ left: `${((v - lo + 0.5) / cells.length) * 100}%` }}
                        >
                          {label}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}

        {/* the next runs */}
        <div className="p-4 sm:p-5">
          <div className="t-meta flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <p className="text-ink-3">
              {runs.length && runs.length < 10 ? `Only ${runs.length} ${runs.length === 1 ? "run" : "runs"} in the next ${YEARS} years` : "Next ten runs"}
              {zone ? ` · ${zone}` : ""}
              {from !== null ? " · from two days before the next clock change" : ""}
            </p>
            {from !== null && changeLine ? <p className="text-mark">{changeLine}</p> : null}
          </div>
          {!cron ? (
            <p className="t-meta mt-4 text-ink-3">Fix the expression to see its runs</p>
          ) : start === null || !zone ? (
            <p className="t-meta mt-4 text-ink-3">Reading your clock</p>
          ) : !runs.length ? (
            <p className="t-meta mt-4 text-mark">{nope ? `Never runs: ${nope}` : `No run in the next ${YEARS} years`}</p>
          ) : (
            <ol className="mt-3" aria-label="Next runs">
              {runs.map((r, k) => (
                <li key={r.t}>
                  {skipsAt(k).map((s) => (
                    <p key={`${s.wall.d}-${s.wall.h}-${s.wall.mi}`} className="t-mono border-t border-rule py-2 text-mark">
                      {dateText(s.wall.y, s.wall.mo, s.wall.d)} · {pad(s.wall.h)}:{pad(s.wall.mi)} never shows on the clock: skipped
                    </p>
                  ))}
                  <button
                    type="button"
                    onClick={() => setPick(k)}
                    aria-pressed={pick === k}
                    className={`t-mono grid w-full grid-cols-[1.5rem_minmax(0,1fr)_3.5rem] items-baseline gap-x-3 border-t border-rule py-2 text-left tabular-nums sm:grid-cols-[2rem_11rem_4rem_5.5rem_minmax(0,1fr)_9rem] ${pick === k ? "bg-(--mark-soft)" : "hover:bg-paper"}`}
                  >
                    <span className="pl-1 text-ink-3">{k + 1}</span>
                    <span className="text-ink">{dateText(r.wall.y, r.wall.mo, r.wall.d)}</span>
                    <span className="text-right text-ink sm:text-left">
                      {pad(r.wall.h)}:{pad(r.wall.mi)}
                    </span>
                    <span className="hidden text-ink-3 sm:inline">{offsetText(r.offset)}</span>
                    <span className="col-span-2 col-start-2 text-[0.75rem] text-ink-3 sm:col-span-1 sm:col-start-auto sm:text-[0.8125rem]">
                      {span(r.t - (now ?? start))}
                      {r.repeat ? <span className="text-mark"> · {r.repeat === 1 ? "first" : "second"} pass of a repeated hour</span> : null}
                      <span className="sm:hidden"> · {offsetText(r.offset)}</span>
                    </span>
                    <span className="col-span-2 col-start-2 text-[0.75rem] text-ink-3 sm:col-span-1 sm:col-start-auto sm:text-right sm:text-[0.8125rem]">
                      {rule === "or" ? (r.why.dom && r.why.dow ? "both day fields" : r.why.dom ? `day ${r.wall.d} of month` : DAYS[new Date(Date.UTC(r.wall.y, r.wall.mo - 1, r.wall.d)).getUTCDay()]) : ""}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Next run" value={runs[0] && now !== null ? span(runs[0].t - now) : "none"} />
        <Readout label="Shortest gap" value={gaps.length ? fromNow(Math.min(...gaps)) : "none"} />
        <Readout label="Longest gap" value={gaps.length ? fromNow(Math.max(...gaps)) : "none"} />
        <Readout label="Offset now" value={offsetNow === null ? "reading" : offsetText(offsetNow)} />
      </div>
    </div>
  );
}
