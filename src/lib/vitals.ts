// The title block's web vitals as pure functions, so they can be tested and
// so docs/tools/verify-site.cjs measures CLS by the same definition (it loads
// this file into the page). Plain functions only: no imports.

export type Shift = { startTime: number; value: number; hadRecentInput: boolean };

/**
 * CLS as browsers define it: the largest session window, where a window
 * collects shifts less than 1 s apart and spans at most 5 s. Shifts just after
 * an input, or after `until` (the visitor left the first page), do not count.
 */
export function sessionCls(shifts: readonly Shift[], until = Infinity): number {
  let best = 0;
  let value = 0;
  let start = 0;
  let last = 0;
  for (const e of shifts) {
    if (e.hadRecentInput || e.startTime > until) continue;
    if (value && e.startTime - last < 1000 && e.startTime - start < 5000) value += e.value;
    else {
      value = e.value;
      start = e.startTime;
    }
    last = e.startTime;
    best = Math.max(best, value);
  }
  return best;
}

/** The LCP: the last candidate painted before `until` (first input, or leaving), else null. */
export function lastPaint(entries: readonly { startTime: number }[], until = Infinity): number | null {
  let t: number | null = null;
  for (const e of entries) if (e.startTime < until) t = e.startTime;
  return t;
}

type Sized = { startTime?: number; transferSize?: number; encodedBodySize?: number };

/**
 * Kilobytes the first page fetched over the network: the document and every
 * request started before it finished loading. -1 when it all came from the
 * cache (a reload transfers nothing, which is not "0 KB"); null when the
 * browser does not report sizes.
 */
export function firstPageKb(nav: Sized | undefined, resources: readonly Sized[], loadEnd: number): number | null {
  if (!nav || typeof nav.transferSize !== "number") return null;
  let bytes = nav.transferSize;
  let body = nav.encodedBodySize || 0;
  for (const r of resources) {
    if ((r.startTime ?? 0) > loadEnd) continue;
    bytes += r.transferSize || 0;
    body += r.encodedBodySize || 0;
  }
  if (bytes < 1024 && body > 0) return -1;
  return Math.round(bytes / 1024);
}
