import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "page-load",
  index: "088",
  title: "This page’s load",
  summary:
    "See how this very page loaded: every request it made as a waterfall of queueing, connection, waiting and download, with first and largest contentful paint and layout shift marked.",
  blurb: "A waterfall of every request this page made, with paints and layout shift.",
  tech: "Navigation Timing · Resource Timing · PerformanceObserver · Paint Timing",
  category: "Browser",
  notes: [
    "Nothing here is simulated. The browser keeps a timeline of every page load: one `PerformanceNavigationTiming` entry for the document and one `PerformanceResourceTiming` entry for each script, stylesheet, font and image it fetched, all measured in milliseconds from the moment the navigation started. Each entry carries timestamps for the steps of a request, and the bars are the gaps between them: queued (redirects, and any wait before the connection work starts), DNS lookup and TCP and TLS setup, stalled from there until `requestStart` (usually waiting for a free connection; drawn as queued too), waiting from `requestStart` to `responseStart` (the time to first byte), then the download until `responseEnd`.",
    "Two numbers need an observer rather than a lookup. Largest contentful paint is reported to a `PerformanceObserver` as each bigger element paints, and the last report before the first input is the one that counts. Layout shifts are reported one by one; cumulative layout shift is not their plain sum but the largest session window, shifts less than a second apart within five seconds, ignoring those right after input. The `buffered` flag delivers the entries from before this component existed, which is why it can mount late and still see the whole load.",
    "Some bars are dashed: a cross-origin server that does not send `Timing-Allow-Origin` gets only a start and an end, and its sizes read as zero. A row read from the cache has a transfer size of zero and a body size above it. If you arrived here through a link inside the site, the browser did not load this page at all, it swapped the content in, so the navigation entry still describes the first page of the visit; the page says so, and Load again measures this one.",
  ],
  controls: ["List: arrow keys, Home and End move between requests", "Order and Type: sort and filter the rows", "Load again: reload and measure afresh"],
  added: "2026-12-03",
};
