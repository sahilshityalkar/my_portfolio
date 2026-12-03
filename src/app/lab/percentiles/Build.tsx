"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { clamp, useCanvasSize, useTokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import { draws, FAST_MEDIAN, latencies, ms, N, percentile, shareBelow, stats } from "./sample";

type Axis = "linear" | "log";
const axisOptions = [
  { value: "linear", label: "Linear" },
  { value: "log", label: "Logarithmic" },
] as const satisfies readonly { value: Axis; label: string }[];

const FIRST_SEED = 53;
const pct = (v: number, d = 1) => `${(v * 100).toFixed(d)}%`;
const num = (v: number) => v.toLocaleString("en-GB");

/** A round number at or above v: 1, 2 or 5 times a power of ten. */
function niceCeil(v: number) {
  const e = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * e >= v) return m * e;
  return 10 * e;
}
function niceStep(span: number, count: number) {
  const raw = span / Math.max(1, count);
  const e = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 5, 10]) if (m * e >= raw) return m * e;
  return 10 * e;
}

/**
 * Where everything sits for a canvas of w by h: the axes, the bins and the
 * magnification of the tail. Kept out of the drawing so the legend can say
 * whether the tail is magnified at this size.
 */
function plotLayout(w: number, h: number, axis: Axis, sorted: Float64Array, s: ReturnType<typeof stats>) {
  const narrow = w < 480;
  const pad = { l: narrow ? 34 : 48, r: narrow ? 34 : 44, t: 66, b: 38 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;
  const bottom = pad.t + ph;

  // the x axis: linear from 0, or logarithmic from a round number under the fastest requests
  const xmax = niceCeil(s.p999 * 1.08);
  const xmin = axis === "log" ? 10 ** Math.floor(Math.log10(Math.max(1, percentile(sorted, 0.001)))) : 0;
  const X =
    axis === "log"
      ? (v: number) => pad.l + ((Math.log(Math.max(v, xmin)) - Math.log(xmin)) / (Math.log(xmax) - Math.log(xmin))) * pw
      : (v: number) => pad.l + (v / xmax) * pw;
  const fromX = axis === "log" ? (f: number) => xmin * (xmax / xmin) ** f : (f: number) => f * xmax;
  const xticks: number[] = [];
  if (axis === "log") {
    for (let e = xmin; e <= xmax * 1.0001; e *= 10) for (const m of [1, 2, 5]) if (m * e >= xmin && m * e <= xmax * 1.0001) xticks.push(m * e);
  } else {
    const step = niceStep(xmax, Math.floor(pw / (narrow ? 64 : 80)));
    for (let v = 0; v <= xmax + 1e-9; v += step) xticks.push(v);
  }

  // histogram: equal widths on screen, so equal steps in v or in log v
  const bins = Math.max(24, Math.min(120, Math.round(pw / 5)));
  const counts = new Array<number>(bins).fill(0);
  let beyond = 0;
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i]! > xmax) {
      beyond++;
      continue;
    }
    counts[clamp(Math.floor(((X(sorted[i]!) - pad.l) / pw) * bins), 0, bins - 1)]!++;
  }
  const cmax = niceCeil(Math.max(...counts));
  const Yc = (c: number) => bottom - (c / cmax) * ph;
  const Yp = (p: number) => bottom - p * ph;

  // past p95 the counts are too small to see at this scale, so they are also
  // drawn magnified, by the largest round factor that keeps them under half height
  const bw = pw / bins;
  const mids = counts.map((_, i) => fromX((i + 0.5) / bins));
  const tailMax = Math.max(0, ...counts.filter((_, i) => mids[i]! > s.p95));
  const zoom = tailMax ? ([5, 10, 20, 50, 100, 200, 500].filter((z) => tailMax * z <= cmax * 0.45).pop() ?? 1) : 1;
  return { pad, pw, ph, bottom, xmax, X, fromX, xticks, counts, beyond, cmax, Yc, Yp, bw, mids, zoom };
}

export default function Build() {
  const [seed, setSeed] = useState(FIRST_SEED);
  const [slowShare, setSlowShare] = useState(4);
  const [slowMedian, setSlowMedian] = useState(650);
  const [calls, setCalls] = useState(10);
  const [axis, setAxis] = useState<Axis>("linear");
  const tokens = useTokens();
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);

  const base = useMemo(() => draws(seed), [seed]);
  const sorted = useMemo(() => latencies(base, slowShare / 100, slowMedian), [base, slowShare, slowMedian]);
  const s = useMemo(() => stats(sorted), [sorted]);
  const pageHit = 1 - 0.99 ** calls;
  const plot = useMemo(() => (size ? plotLayout(size.w, size.h, axis, sorted, s) : null), [size, axis, sorted, s]);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens || !plot) return;
    const { w, h, dpr } = size;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.font = `10px ${tokens.mono}`;
    ctx.lineWidth = 1;

    const { pad, pw, ph, bottom, xmax, X, fromX, xticks, counts, beyond, cmax, Yc, Yp, bw, mids, zoom } = plot;

    // grid: x ticks
    ctx.strokeStyle = tokens.rule;
    ctx.fillStyle = tokens.ink3;
    ctx.textAlign = "center";
    let lastRight = -Infinity;
    for (const v of xticks) {
      const x = Math.round(X(v)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, pad.t);
      ctx.lineTo(x, bottom + 4);
      ctx.stroke();
      const text = v >= 1000 ? `${v / 1000}s` : `${v}`;
      const tw = ctx.measureText(text).width;
      if (x - tw / 2 > lastRight + 6) {
        ctx.fillText(text, x, bottom + 16);
        lastRight = x + tw / 2;
      }
    }
    ctx.textAlign = "right";
    ctx.fillText("LATENCY, MS", pad.l + pw, h - 6);

    // left axis: requests per bin
    ctx.textAlign = "right";
    for (const c of [0, cmax / 2, cmax]) {
      const y = Math.round(Yc(c)) + 0.5;
      ctx.strokeStyle = tokens.rule;
      ctx.beginPath();
      ctx.moveTo(pad.l - 4, y);
      ctx.lineTo(pad.l, y);
      ctx.stroke();
      ctx.fillStyle = tokens.ink3;
      ctx.fillText(c >= 1000 ? `${c / 1000}k` : String(c), pad.l - 7, y + 3);
    }
    // right axis: share of requests at or below
    ctx.textAlign = "left";
    for (const p of [0, 0.25, 0.5, 0.75, 1]) {
      const y = Math.round(Yp(p)) + 0.5;
      ctx.strokeStyle = tokens.rule;
      ctx.beginPath();
      ctx.moveTo(pad.l, y);
      ctx.lineTo(pad.l + pw + 4, y);
      ctx.stroke();
      ctx.fillStyle = tokens.ink3;
      ctx.fillText(`${p * 100}%`, pad.l + pw + 7, y + 3);
    }
    // frame
    ctx.strokeStyle = tokens.ruleStrong;
    ctx.strokeRect(pad.l + 0.5, pad.t + 0.5, pw - 1, ph);

    // bars, with the tail past p99 in the pencil colour
    counts.forEach((c, i) => {
      if (!c) return;
      const x0 = pad.l + i * bw;
      const tail = mids[i]! > s.p99;
      const y = Yc(c);
      ctx.globalAlpha = tail ? 0.7 : 0.28;
      ctx.fillStyle = tail ? tokens.mark : tokens.ink3;
      ctx.fillRect(x0 + 0.5, Math.min(y, bottom - 1), Math.max(1, bw - 1), Math.max(1, bottom - y));
      ctx.globalAlpha = 1;
    });
    if (zoom > 1) {
      ctx.strokeStyle = tokens.ink2;
      ctx.beginPath();
      let first = -1;
      counts.forEach((c, i) => {
        if (mids[i]! <= s.p95) return;
        const x0 = pad.l + i * bw;
        const y = Math.round(Yc(Math.min(cmax, c * zoom))) + 0.5;
        if (mids[i]! > s.p99 && c) {
          ctx.globalAlpha = 0.42;
          ctx.fillStyle = tokens.mark;
          ctx.fillRect(x0, y, bw, bottom - y);
          ctx.globalAlpha = 1;
        }
        if (first < 0) {
          first = i;
          ctx.moveTo(x0, bottom);
        }
        ctx.lineTo(x0, y);
        ctx.lineTo(x0 + bw, y);
      });
      if (first >= 0) {
        ctx.lineTo(pad.l + pw, bottom);
        ctx.stroke();
        // set right-aligned, above whatever magnified bars run under it
        const text = `PAST P95, HEIGHTS \u00d7${zoom}`;
        const tw = ctx.measureText(text).width;
        const tx = pad.l + pw - tw - 6;
        let under = 0;
        counts.forEach((c, i) => {
          const x0 = pad.l + i * bw;
          if (mids[i]! > s.p95 && x0 + bw >= tx - 2) under = Math.max(under, Math.min(cmax, c * zoom));
        });
        const ty = Math.max(pad.t + 30, Yc(under) - 8);
        ctx.fillStyle = tokens.paper2;
        ctx.fillRect(tx - 2, ty - 9, tw + 4, 12);
        ctx.fillStyle = tokens.ink2;
        ctx.textAlign = "left";
        ctx.fillText(text, tx, ty);
      }
    }

    // the cumulative share: where it crosses 50, 95 and 99% is the percentile
    ctx.strokeStyle = tokens.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let px = 0; px <= pw; px += 1) {
      const v = fromX(px / pw);
      const p = shareBelow(sorted, v);
      const y = Yp(p);
      if (px) ctx.lineTo(pad.l + px, y);
      else ctx.moveTo(pad.l + px, y);
    }
    ctx.stroke();
    ctx.lineWidth = 1;

    // leaders: from the right axis across to the curve, then down to the latency
    const marks = [
      { key: "P50", v: s.p50, p: 0.5 },
      { key: "P95", v: s.p95, p: 0.95 },
      { key: "P99", v: s.p99, p: 0.99 },
    ];
    ctx.strokeStyle = tokens.mark;
    ctx.setLineDash([3, 3]);
    for (const m of marks) {
      const x = Math.round(X(m.v)) + 0.5;
      const y = Math.round(Yp(m.p)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(pad.l + pw, y);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // the markers' labels above the plot, stacked when they would collide
    type L = { text: string; x: number; color: string; dash: boolean; row?: number; y?: number; lx?: number; tw?: number };
    const labels: L[] = [
      { text: `MEAN ${ms(s.mean)}`, x: X(s.mean), color: tokens.ink, dash: false },
      ...marks.map((m) => ({ text: `${m.key} ${ms(m.v)}`, x: X(m.v), color: tokens.mark, dash: true })),
    ].sort((a, b) => a.x - b.x);
    const rowsEnd: number[] = [];
    for (const lb of labels) {
      const tw = ctx.measureText(lb.text).width;
      const lx = clamp(lb.x - tw / 2, 2, w - tw - 2);
      let row = rowsEnd.findIndex((end) => lx > end + 8);
      if (row < 0) row = rowsEnd.length;
      rowsEnd[row] = lx + tw;
      lb.row = row;
      lb.y = pad.t - 10 - row * 14;
      lb.lx = lx;
      lb.tw = tw;
    }
    for (const lb of labels) {
      const x = Math.round(lb.x) + 0.5;
      ctx.strokeStyle = lb.color;
      ctx.lineWidth = lb.dash ? 1 : 1.5;
      ctx.setLineDash(lb.dash ? [3, 3] : []);
      ctx.beginPath();
      ctx.moveTo(x, lb.y! + 3);
      ctx.lineTo(x, bottom);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.lineWidth = 1;
    ctx.textAlign = "left";
    for (const lb of labels) {
      ctx.fillStyle = tokens.paper2;
      ctx.fillRect(lb.lx! - 3, lb.y! - 9, lb.tw! + 6, 12);
      ctx.fillStyle = lb.color;
      ctx.fillText(lb.text, lb.lx!, lb.y!);
    }

    // dots where each percentile meets the curve
    for (const m of marks) {
      ctx.beginPath();
      ctx.arc(X(m.v), Yp(m.p), 3, 0, Math.PI * 2);
      ctx.fillStyle = tokens.mark;
      ctx.fill();
    }

    if (beyond) {
      ctx.fillStyle = tokens.ink3;
      ctx.textAlign = "left";
      ctx.fillText(`+${beyond} PAST ${ms(xmax).toUpperCase()}`, pad.l, h - 6);
    }
  }, [size, tokens, sorted, s, plot]);

  const changed = seed !== FIRST_SEED || slowShare !== 4 || slowMedian !== 650 || calls !== 10 || axis !== "linear";
  const reset = () => {
    setSeed(FIRST_SEED);
    setSlowShare(4);
    setSlowMedian(650);
    setCalls(10);
    setAxis("linear");
  };

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <canvas
          ref={canvas}
          className="block h-[clamp(19rem,46vw,30rem)] w-full"
          role="img"
          aria-label={`Histogram of ${num(N)} simulated request latencies on a ${axis === "log" ? "logarithmic" : "linear"} axis, with the cumulative share of requests drawn over it. ${slowShare}% of requests take a slow path around ${slowMedian} ms. Mean ${ms(s.mean)}, p50 ${ms(s.p50)}, p95 ${ms(s.p95)}, p99 ${ms(s.p99)}. ${pct(s.belowMean)} of requests are faster than the mean.`}
        />
        <figcaption className="t-meta flex flex-wrap gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-ink-3">
          <span>Sample data: {num(N)} simulated requests</span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-0.5 w-5 bg-ink" />
            Share at or below, right axis
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-0 w-5 border-t border-dashed border-mark" />
            Percentiles
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block size-2.5 bg-mark opacity-45" />
            Slower than p99
          </span>
          {plot && plot.zoom > 1 ? (
            <span className="flex items-center gap-2">
              <span aria-hidden="true" className="inline-block h-2.5 w-5 border-x border-t border-ink-2" />
              Past p95, magnified {plot.zoom} times
            </span>
          ) : null}
        </figcaption>
      </figure>

      <Controls label="Traffic">
        <Slider label="Slow requests" value={slowShare} min={0} max={10} step={0.5} onChange={setSlowShare} format={(v) => `${v}%`} width="w-44" />
        <Slider label="Slow path median" value={slowMedian} min={150} max={2000} step={50} onChange={setSlowMedian} format={ms} width="w-44" />
        <Select label="Latency axis" value={axis} options={axisOptions} onChange={setAxis} />
        <Button onClick={() => setSeed((v) => v + 1)}>New sample</Button>
        <Button onClick={reset} disabled={!changed}>
          Reset
        </Button>
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Mean" value={ms(s.mean)} />
        <Readout label="p50, the median" value={ms(s.p50)} />
        <Readout label="p95" value={ms(s.p95)} />
        <Readout label="p99" value={ms(s.p99)} />
        <Readout label="Faster than the mean" value={pct(s.belowMean)} />
        <Readout label="p99 over mean" value={`${(s.p99 / s.mean).toFixed(1)} times`} />
        <Readout label="Time in slowest 1%" value={pct(s.tailShare)} />
        <Readout label="Slowest request" value={ms(s.max)} />
      </div>

      <div className="space-y-4 border-t border-rule pt-6">
        <Controls label="Fan-out">
          <Slider label="Calls per page" value={calls} min={1} max={60} onChange={setCalls} width="w-52" />
          <Readout label="Pages that wait on a p99 call" value={pct(pageHit)} live />
        </Controls>
        <Hint>
          A page that makes {calls} independent {calls === 1 ? "call" : "calls"} meets at least one slower than p99 with chance 1 minus 0.99 to the power {calls}. The fast path sits
          around {FAST_MEDIAN} ms.
        </Hint>
      </div>
    </div>
  );
}
