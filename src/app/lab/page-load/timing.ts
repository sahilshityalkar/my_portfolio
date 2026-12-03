/**
 * Reading the browser's own record of this page's load: the navigation
 * entry, every resource entry, the paint entries, and the layout shifts and
 * largest contentful paint reported to PerformanceObserver. Everything here
 * is a plain function of those entries.
 */

export type Phase = "queue" | "connect" | "wait" | "download";
export const PHASES: { key: Phase; label: string }[] = [
  { key: "queue", label: "Queued and stalled" },
  { key: "connect", label: "DNS, connect and TLS" },
  { key: "wait", label: "Waiting for the first byte" },
  { key: "download", label: "Download" },
];

export type Row = {
  id: string;
  name: string;
  url: string;
  kind: string;
  start: number;
  end: number;
  /** Phase spans in ms from navigation start (a phase can appear twice), empty when the server hid them. */
  phases: { key: Phase; from: number; to: number }[];
  /** True when a cross-origin server sent no Timing-Allow-Origin: only start and end are known. */
  hidden: boolean;
  transfer: number;
  encoded: number;
  decoded: number;
  protocol: string;
  cache: "network" | "cache" | "unknown";
  blocking: string | null;
  doc: boolean;
};

const ext = (path: string) => path.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase() ?? "";

function kindOf(e: PerformanceResourceTiming, path: string) {
  const x = ext(path);
  if (x === "js" || x === "mjs") return "script";
  if (x === "css") return "style";
  if (["woff2", "woff", "ttf", "otf"].includes(x)) return "font";
  if (["png", "jpg", "jpeg", "webp", "avif", "gif", "svg", "ico"].includes(x)) return "image";
  if (e.initiatorType === "fetch" || e.initiatorType === "xmlhttprequest") return "fetch";
  if (e.initiatorType === "script") return "script";
  if (e.initiatorType === "img") return "image";
  return e.initiatorType || "other";
}

function shortName(url: URL, doc: boolean) {
  if (doc) return url.pathname + url.search;
  const last = url.pathname.split("/").filter(Boolean).pop();
  return last ? decodeURIComponent(last) : url.host;
}

/** One entry as a row: its span and the four phases, when the browser exposes them. */
export function toRow(e: PerformanceResourceTiming, doc: boolean, i: number): Row {
  let url: URL;
  try {
    url = new URL(e.name, location.href);
  } catch {
    url = new URL(location.href);
  }
  const hidden = e.requestStart === 0 && e.responseStart === 0 && !doc;
  const phases: Row["phases"] = [];
  if (!hidden) {
    const connectFrom = e.domainLookupStart || e.connectStart || e.requestStart;
    const connectTo = Math.min(Math.max(e.domainLookupEnd, e.connectEnd) || e.requestStart, e.requestStart);
    const firstByte = e.responseStart || e.requestStart;
    const push = (key: Phase, from: number, to: number) => {
      if (to > from) phases.push({ key, from, to });
    };
    // queued twice over: before any connection work, and stalled after it
    // until the request goes out (waiting for a free connection, mostly)
    push("queue", e.startTime, Math.min(connectFrom, e.requestStart));
    push("connect", connectFrom, connectTo);
    push("queue", connectTo, e.requestStart);
    push("wait", e.requestStart, firstByte);
    push("download", firstByte, e.responseEnd);
  }
  const cache = e.transferSize > 0 ? "network" : e.decodedBodySize > 0 ? "cache" : "unknown";
  return {
    id: `${i}:${e.name}:${e.startTime}`,
    name: shortName(url, doc),
    url: url.origin === location.origin ? url.pathname + url.search : url.href,
    kind: doc ? "document" : kindOf(e, url.pathname),
    start: e.startTime,
    end: e.responseEnd,
    phases,
    hidden,
    transfer: e.transferSize,
    encoded: e.encodedBodySize,
    decoded: e.decodedBodySize,
    protocol: e.nextHopProtocol,
    cache,
    blocking: (e as PerformanceResourceTiming & { renderBlockingStatus?: string }).renderBlockingStatus ?? null,
    doc,
  };
}

export type Marks = { fcp: number | null; dcl: number | null; load: number | null; interactive: number | null };

export function readMarks(nav: PerformanceNavigationTiming | undefined): Marks {
  const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null;
  return {
    fcp,
    dcl: nav && nav.domContentLoadedEventStart > 0 ? nav.domContentLoadedEventStart : null,
    load: nav && nav.loadEventStart > 0 ? nav.loadEventStart : null,
    interactive: nav && nav.domInteractive > 0 ? nav.domInteractive : null,
  };
}

export type Shift = { t: number; value: number };

/**
 * Cumulative layout shift as browsers report it: shifts grouped into
 * session windows (a gap under 1 s, a window under 5 s), and the largest
 * window's sum.
 */
export function cls(shifts: Shift[]) {
  let best = 0;
  let sum = 0;
  let first = -Infinity;
  let last = -Infinity;
  for (const s of [...shifts].sort((a, b) => a.t - b.t)) {
    if (s.t - last < 1000 && s.t - first < 5000) sum += s.value;
    else {
      sum = s.value;
      first = s.t;
    }
    last = s.t;
    best = Math.max(best, sum);
  }
  return best;
}

/** Total time a row spent in one phase. */
export const phaseTotal = (r: Row, key: Phase) => r.phases.reduce((s, p) => (p.key === key ? s + p.to - p.from : s), 0);

export function ms(v: number) {
  return v >= 100 ? `${Math.round(v)} ms` : `${v.toFixed(1)} ms`;
}

export function bytes(n: number) {
  if (n < 1000) return `${n} B`;
  if (n < 1e6) return `${(n / 1000).toFixed(1)} kB`;
  return `${(n / 1e6).toFixed(2)} MB`;
}

/** A tick step from 1, 2 and 5 times a power of ten, so about `count` ticks fit. */
export function tickStep(span: number, count: number) {
  const raw = span / Math.max(1, count);
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  return [1, 2, 5, 10].map((k) => k * p).find((s) => s >= raw) ?? 10 * p;
}
