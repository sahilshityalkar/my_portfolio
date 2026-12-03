"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Button, Controls, Readout, Select } from "@/lab/ui";
import { bytes, cls, ms, PHASES, phaseTotal, readMarks, tickStep, toRow, type Marks, type Phase, type Row, type Shift } from "./timing";

type Snapshot = { rows: Row[]; marks: Marks; navType: string; navPath: string; soft: boolean; ttfb: number | null };
type Lcp = { t: number; what: string; size: number };
type Support = { timing: boolean; lcp: boolean; cls: boolean };

type Sort = "start" | "duration" | "size";
const sortOptions = [
  { value: "start", label: "Start time" },
  { value: "duration", label: "Duration" },
  { value: "size", label: "Bytes transferred" },
] as const satisfies readonly { value: Sort; label: string }[];

const PHASE_CLASS: Record<Phase, string> = {
  queue: "h-px bg-ink-3",
  connect: "h-2.5 border border-ink-2 bg-paper",
  wait: "h-2.5 bg-ink-3",
  download: "h-2.5 bg-ink",
};

const LANE = 14;
// one lane per marker, so even four markers bunched together never overlap
const LANES = 4;
const AXIS_TOP = 20; // below the tick labels
// .t-meta is 11px IBM Plex Mono (0.6em advance) with 0.04em tracking
const CHAR = 11 * 0.64;

function describeLcp(e: PerformanceEntry): Lcp {
  const x = e as PerformanceEntry & { element?: Element | null; url?: string; size?: number };
  let what = "an element no longer in the page";
  if (x.url) what = `the image ${new URL(x.url, location.href).pathname.split("/").pop()}`;
  else if (x.element) {
    const text = (x.element.textContent ?? "").replace(/\s+/g, " ").trim();
    what = `the ${x.element.tagName.toLowerCase()} "${text.length > 48 ? text.slice(0, 47) + "…" : text}"`;
  }
  return { t: e.startTime, what, size: x.size ?? 0 };
}

export default function Build() {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [lcp, setLcp] = useState<Lcp | null>(null);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [support, setSupport] = useState<Support | null>(null);
  const [sort, setSort] = useState<Sort>("start");
  const [kind, setKind] = useState("all");
  const [selected, setSelected] = useState<string | null>(null);
  const [trackW, setTrackW] = useState(600);
  const list = useRef<HTMLDivElement>(null);
  const axis = useRef<HTMLDivElement>(null);

  // the navigation and resource entries, read again whenever more arrive
  useEffect(() => {
    const types = typeof PerformanceObserver !== "undefined" ? (PerformanceObserver.supportedEntryTypes ?? []) : [];
    const timing = types.includes("navigation") && types.includes("resource");
    const first = requestAnimationFrame(() =>
      setSupport({ timing, lcp: types.includes("largest-contentful-paint"), cls: types.includes("layout-shift") }),
    );
    if (!timing) return () => cancelAnimationFrame(first);
    let raf = 0;
    const read = () => {
      raf = 0;
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      const res = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
      const rows = [...(nav ? [toRow(nav, true, 0)] : []), ...res.map((e, i) => toRow(e, false, i + 1))];
      const navPath = nav ? new URL(nav.name).pathname : location.pathname;
      setSnap({
        rows,
        marks: readMarks(nav),
        navType: nav?.type ?? "unknown",
        navPath,
        soft: navPath !== location.pathname,
        ttfb: nav ? nav.responseStart : null,
      });
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    schedule();
    const onLoad = () => setTimeout(schedule, 0);
    if (document.readyState !== "complete") addEventListener("load", onLoad, { once: true });
    const obs = new PerformanceObserver(schedule);
    obs.observe({ type: "resource" });
    const paint = new PerformanceObserver(schedule);
    if (types.includes("paint")) paint.observe({ type: "paint", buffered: true });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(raf);
      removeEventListener("load", onLoad);
      obs.disconnect();
      paint.disconnect();
    };
  }, []);

  // largest contentful paint and layout shifts, buffered from the start of the load
  useEffect(() => {
    const types = typeof PerformanceObserver !== "undefined" ? (PerformanceObserver.supportedEntryTypes ?? []) : [];
    const observers: PerformanceObserver[] = [];
    if (types.includes("largest-contentful-paint")) {
      const o = new PerformanceObserver((l) => {
        const last = l.getEntries().at(-1);
        if (last) setLcp(describeLcp(last));
      });
      o.observe({ type: "largest-contentful-paint", buffered: true });
      observers.push(o);
    }
    if (types.includes("layout-shift")) {
      const all: Shift[] = [];
      const o = new PerformanceObserver((l) => {
        for (const e of l.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) {
          if (!e.hadRecentInput) all.push({ t: e.startTime, value: e.value });
        }
        setShifts([...all]);
      });
      o.observe({ type: "layout-shift", buffered: true });
      observers.push(o);
    }
    return () => observers.forEach((o) => o.disconnect());
  }, []);

  // the track's width in pixels, to keep marker labels from overlapping
  useEffect(() => {
    const el = axis.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setTrackW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const rows = useMemo(() => snap?.rows ?? [], [snap]);
  const kinds = useMemo(() => [...new Set(rows.filter((r) => !r.doc).map((r) => r.kind))].sort(), [rows]);
  const shown = useMemo(() => {
    const doc = rows.filter((r) => r.doc);
    const rest = rows.filter((r) => !r.doc && (kind === "all" || r.kind === kind));
    const by = sort === "start" ? (a: Row, b: Row) => a.start - b.start : sort === "duration" ? (a: Row, b: Row) => b.end - b.start - (a.end - a.start) : (a: Row, b: Row) => b.transfer - a.transfer;
    return [...doc, ...rest.sort(by)];
  }, [rows, kind, sort]);

  const marks = snap?.marks;
  const markers = [
    { key: "FCP", t: marks?.fcp ?? null, strong: false },
    { key: "DCL", t: marks?.dcl ?? null, strong: false },
    { key: "LCP", t: lcp?.t ?? null, strong: true },
    { key: "Load", t: marks?.load ?? null, strong: false },
  ].filter((m): m is { key: string; t: number; strong: boolean } => m.t !== null);
  // markers at the same moment (FCP and LCP often are) share one label
  const merged = markers
    .slice()
    .sort((a, b) => a.t - b.t)
    .reduce<{ key: string; t: number; strong: boolean }[]>((acc, m) => {
      const prev = acc.at(-1);
      if (prev && ms(prev.t) === ms(m.t)) acc[acc.length - 1] = { key: `${prev.key} · ${m.key}`, t: prev.t, strong: prev.strong || m.strong };
      else acc.push({ ...m });
      return acc;
    }, []);
  const tEnd = Math.max(1, ...rows.map((r) => r.end), ...markers.map((m) => m.t)) * 1.04;
  const step = tickStep(tEnd, Math.max(2, Math.floor(trackW / 80)));
  const ticks: number[] = [];
  if (snap) for (let i = 0; i * step <= tEnd; i++) ticks.push(i * step);
  const P = (t: number) => `${((t / tEnd) * 100).toFixed(3)}%`;

  // stack marker labels into lanes so none overlap
  const laid = (() => {
    const ends = Array<number>(LANES).fill(-Infinity);
    return merged.map((m) => {
        const label = `${m.key} ${ms(m.t)}`;
        const w = label.length * CHAR + 6;
        const x = (m.t / tEnd) * trackW;
        const left = x + w + 3 > trackW;
        const l = left ? x - w - 3 : x + 3;
        let lane = ends.findIndex((e) => e < l);
        if (lane < 0) lane = ends.indexOf(Math.min(...ends));
        ends[lane] = l + w + 4;
        return { ...m, label, lane, left };
      });
  })();

  const sel = shown.find((r) => r.id === selected) ?? shown[0] ?? null;
  const clsValue = cls(shifts);
  const transferred = rows.reduce((s, r) => s + r.transfer, 0);
  const cached = rows.filter((r) => r.cache === "cache").length;

  const move = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = shown.findIndex((r) => r.id === sel?.id);
    const to = e.key === "ArrowDown" ? i + 1 : e.key === "ArrowUp" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? shown.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    const r = shown[Math.max(0, Math.min(shown.length - 1, to))];
    if (!r) return;
    setSelected(r.id);
    const el = list.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(r.id)}"]`);
    el?.focus();
    el?.scrollIntoView({ block: "nearest" });
  };

  const reading = support === null || (support.timing && !snap);
  const value = (v: number | null | undefined, f: (n: number) => string, missing = "Not yet") => (reading ? "Reading" : v == null ? missing : f(v));

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="First byte" value={value(snap?.ttfb, ms)} />
        <Readout label="First contentful paint" value={value(marks?.fcp, ms, "Not reported")} />
        <Readout label="Largest contentful paint" value={support && !support.lcp ? "Not in this browser" : value(lcp?.t, ms)} />
        <Readout label="Cumulative layout shift" value={support && !support.cls ? "Not in this browser" : reading ? "Reading" : clsValue.toFixed(3)} />
        <Readout label="DOM content loaded" value={value(marks?.dcl, ms)} />
        <Readout label="Load event" value={value(marks?.load, ms)} />
        <Readout label="Requests" value={reading ? "Reading" : `${rows.length} · ${cached} from cache`} />
        <Readout label="Transferred" value={reading ? "Reading" : bytes(transferred)} />
      </div>

      <figure className="border border-rule bg-paper-2">
        {support && !support.timing ? (
          <p className="t-meta p-6 text-ink-3">This browser does not expose navigation and resource timing to PerformanceObserver, so there is nothing to draw.</p>
        ) : (
          <div className="relative h-[28rem] overflow-y-auto [--label:0px] sm:h-[32rem] sm:[--label:15rem]">
            {/* the time axis and the marker labels, pinned while the rows scroll */}
            <div className="sticky top-0 z-10 border-b border-rule bg-paper-2">
              <div className="flex">
                <span className="t-meta hidden w-(--label) shrink-0 self-end px-3 pb-1.5 text-ink-3 sm:block">Request</span>
                <div ref={axis} className="relative mx-3 flex-1" style={{ height: AXIS_TOP + LANES * LANE + 2 }}>
                  {ticks.map((t) => (
                    <span
                      key={t}
                      className={`t-meta absolute top-1 whitespace-nowrap text-ink-3 ${t === 0 ? "" : t / tEnd > 0.94 ? "-translate-x-full" : "-translate-x-1/2"}`}
                      style={{ left: P(t) }}
                    >
                      {t === 0 ? "0" : t >= 1000 ? `${+(t / 1000).toFixed(2)} s` : `${t} ms`}
                    </span>
                  ))}
                  {laid.map((m) => (
                    <span
                      key={m.key}
                      className={`t-meta absolute whitespace-nowrap leading-none ${m.strong ? "text-mark" : "text-ink-2"}`}
                      style={{ top: AXIS_TOP + m.lane * LANE, left: m.left ? undefined : `calc(${P(m.t)} + 3px)`, right: m.left ? `calc(100% - ${P(m.t)} + 3px)` : undefined }}
                    >
                      {m.label}
                    </span>
                  ))}
                  {shifts.map((s, i) => (
                    <span key={i} className="absolute bottom-0 h-1.5 border-l-2 border-mark" style={{ left: P(s.t) }} title={`Layout shift ${s.value.toFixed(4)} at ${ms(s.t)}`} />
                  ))}
                </div>
              </div>
            </div>

            <div className="relative">
              {/* tick and marker lines through every row */}
              <div className="pointer-events-none absolute inset-y-0 right-3 left-[calc(var(--label)+0.75rem)]" aria-hidden="true">
                {ticks.map((t) => (
                  <span key={t} className="absolute inset-y-0 border-l border-rule" style={{ left: P(t) }} />
                ))}
                {markers.map((m) => (
                  <span key={m.key} className={`absolute inset-y-0 border-l ${m.strong ? "border-mark" : "border-dashed border-ink-3"}`} style={{ left: P(m.t) }} />
                ))}
              </div>
              <div ref={list} role="listbox" aria-label="Requests of this page's load" onKeyDown={move}>
                {shown.map((r) => {
                  const on = r.id === sel?.id;
                  return (
                    <div
                      key={r.id}
                      data-row={r.id}
                      role="option"
                      aria-selected={on}
                      tabIndex={on ? 0 : -1}
                      aria-label={`${r.name}, ${r.kind}, starts at ${ms(r.start)}, takes ${ms(r.end - r.start)}${r.hidden ? ", phases hidden by the server" : ""}`}
                      onClick={() => setSelected(r.id)}
                      className={`relative flex cursor-pointer flex-col py-1 focus-visible:outline-offset-[-2px] sm:h-6 sm:flex-row sm:items-center sm:py-0 ${on ? "bg-(--mark-soft)" : "hover:bg-(--rule)"}`}
                    >
                      <span className="flex w-full min-w-0 items-baseline gap-2 px-3 sm:w-(--label) sm:shrink-0">
                        <span className={`t-mono min-w-0 truncate text-[0.75rem] ${r.doc ? "text-mark" : "text-ink"}`} title={r.url}>
                          {r.name}
                        </span>
                        <span className="t-meta ml-auto shrink-0 text-ink-3">{r.kind}</span>
                      </span>
                      <span className="relative mx-3 block h-4 shrink-0 sm:h-full sm:flex-1 sm:shrink">
                        {r.hidden ? (
                          <span className="absolute top-1/2 h-2.5 -translate-y-1/2 border border-dashed border-ink-3" style={{ left: P(r.start), width: P(r.end - r.start) }} />
                        ) : (
                          r.phases.map((p, i) => (
                            <span
                              key={i}
                              className={`absolute top-1/2 -translate-y-1/2 ${p.key === "download" && r.doc ? "h-2.5 bg-mark" : PHASE_CLASS[p.key]}`}
                              style={{ left: P(p.from), width: `max(1px, ${P(p.to - p.from)})` }}
                            />
                          ))
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
        <figcaption className="t-meta flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-ink-3">
          {PHASES.map((p) => (
            <span key={p.key} className="flex items-center gap-2">
              <span className={`inline-block w-5 ${PHASE_CLASS[p.key]}`} aria-hidden="true" />
              {p.label}
            </span>
          ))}
          <span className="flex items-center gap-2">
            <span className="inline-block h-2.5 w-5 border border-dashed border-ink-3" aria-hidden="true" />
            Hidden by the server
          </span>
          <span className="flex items-center gap-2">
            <span className="inline-block h-3 border-l border-mark" aria-hidden="true" />
            LCP
          </span>
          <span className="flex items-center gap-2">
            <span className="inline-block h-3 border-l border-dashed border-ink-3" aria-hidden="true" />
            FCP, DCL, Load
          </span>
        </figcaption>
      </figure>

      <p className="t-meta min-h-[2.8em] text-ink-3" aria-live="polite">
        {snap?.soft
          ? `You arrived here by a client-side navigation, so these timings belong to ${snap.navPath}, the page this tab last loaded in full. Load again to measure this one.`
          : lcp
            ? `Largest contentful paint: ${lcp.what}, ${Math.round(lcp.size).toLocaleString("en-GB")} px² of it painted at ${ms(lcp.t)}. ${shifts.length} layout shift${shifts.length === 1 ? "" : "s"} without recent input.`
            : snap
              ? `This load was a ${snap.navType.replace("_", " ")}. Click a row, or use the arrow keys in the list, to see its phases.`
              : ""}
      </p>

      <Controls label="Waterfall">
        <Select label="Order" value={sort} options={sortOptions} onChange={setSort} />
        <Select label="Type" value={kind} options={[{ value: "all", label: "Every type" }, ...kinds.map((k) => ({ value: k, label: k }))]} onChange={setKind} />
        <Button onClick={() => location.reload()}>Load again</Button>
      </Controls>

      <section aria-label="The selected request" className="border border-rule">
        <div className="flex items-baseline justify-between gap-4 border-b border-rule px-4 py-3">
          <p className="t-mono min-w-0 truncate text-ink" title={sel?.url}>
            {sel ? sel.url : "Reading"}
          </p>
          <p className="t-meta shrink-0 text-ink-3">{sel ? `${sel.kind} · ${sel.protocol || "protocol hidden"}` : ""}</p>
        </div>
        <div className="grid gap-x-8 gap-y-5 px-4 py-4 sm:grid-cols-2">
          <dl className="grid grid-cols-[auto_1fr] content-start gap-x-6 gap-y-1.5">
            {PHASES.map((p) => {
              return (
                <div key={p.key} className="contents">
                  <dt className="t-meta flex items-center gap-2 text-ink-3">
                    <span className={`inline-block w-4 ${PHASE_CLASS[p.key]}`} aria-hidden="true" />
                    {p.label}
                  </dt>
                  <dd className="t-mono text-right tabular-nums text-ink">{!sel ? "" : sel.hidden ? "hidden" : ms(phaseTotal(sel, p.key))}</dd>
                </div>
              );
            })}
            <div className="col-span-2 mt-1 border-t border-rule" />
            <dt className="t-meta text-ink-3">Start to end</dt>
            <dd className="t-mono text-right tabular-nums text-ink">{sel ? `${ms(sel.start)} to ${ms(sel.end)}` : ""}</dd>
          </dl>
          <dl className="grid grid-cols-[auto_1fr] content-start gap-x-6 gap-y-1.5">
            <dt className="t-meta text-ink-3">Over the wire</dt>
            <dd className="t-mono text-right tabular-nums text-ink">{sel ? bytes(sel.transfer) : ""}</dd>
            <dt className="t-meta text-ink-3">Body, encoded</dt>
            <dd className="t-mono text-right tabular-nums text-ink">{sel ? bytes(sel.encoded) : ""}</dd>
            <dt className="t-meta text-ink-3">Body, decoded</dt>
            <dd className="t-mono text-right tabular-nums text-ink">{sel ? bytes(sel.decoded) : ""}</dd>
            <dt className="t-meta text-ink-3">Came from</dt>
            <dd className="t-mono text-right text-ink">{!sel ? "" : sel.cache === "network" ? "network" : sel.cache === "cache" ? "cache" : "not exposed"}</dd>
            <dt className="t-meta text-ink-3">Render blocking</dt>
            <dd className="t-mono text-right text-ink">{!sel ? "" : sel.blocking === null ? "not reported" : sel.blocking === "blocking" ? "yes" : "no"}</dd>
          </dl>
        </div>
      </section>
    </div>
  );
}
