import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "percentiles",
  index: "053",
  title: "Percentiles",
  summary:
    "Give a simulated service a slow path and watch the mean, p50, p95 and p99 of its latency move, or not move, as the slow requests grow.",
  blurb: "Grow a slow path in a simulated service and see which percentiles move.",
  tech: "TypeScript · Canvas 2D · Float64Array",
  category: "Data",
  notes: [
    "The sample is 20,000 simulated requests. Most take a fast path, log-normal around 48 ms; a share you choose takes a slow path, log-normal around a median you choose. The random draws are fixed per sample, so moving a slider moves the same requests rather than drawing new ones.",
    "A percentile is read straight off the sorted sample: p99 is the smallest latency with at least 99% of requests at or below it (the nearest-rank definition). The solid curve is that share for every latency, and each dashed leader runs from 50, 95 or 99% on the right axis across to the curve and down to the latency it marks. Past p95 the bars are a few requests each, usually too short to see beside the fast path; when they are, they are drawn again magnified by a round factor, printed on the plot and in the legend.",
    "Raise the slow share from 0 to 4% and the median barely moves, while the mean climbs and p99 jumps from the fast path to the slow one. The mean sits where most requests are faster than it and still says nothing about how slow the slowest are: it is a sum divided by a count, and a few slow requests are averaged into the many fast ones.",
    "The fan-out line is why the tail matters. If a page makes ten calls and each is independently slower than p99 one time in a hundred, about one page load in ten waits on at least one of them. At that point the tail is no longer rare for the people using the page.",
  ],
  controls: [
    "Sliders: arrow keys step, Page Up and Page Down jump",
    "Latency axis: linear shows how far out the tail is, logarithmic shows both paths",
    "New sample: draw 20,000 fresh requests",
  ],
  added: "2026-12-03",
};
