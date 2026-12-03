"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useCanvasSize, useFrame, useReducedMotion, useTokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select } from "@/lab/ui";
import { advance, band, MAX, points, SIGMA, start, type Sim, Z95 } from "./sim";

const FIRST_SEED = 59;
const FIRST_N = 1000;
/** Points drawn on the square; past this the square is dense and the count still runs. */
const DRAWN = 20_000;
const LOG_MAX = Math.log10(MAX);

type View = "estimate" | "error";
const viewOptions = [
  { value: "estimate", label: "Estimate, linear" },
  { value: "error", label: "Error, log scale" },
] as const satisfies readonly { value: View; label: string }[];

const num = (v: number) => v.toLocaleString("en-GB");
const nShort = (v: number) => (v >= 1e6 ? `${v / 1e6}M` : v >= 1e3 ? `${v / 1e3}k` : String(v));
const initial = (seed: number) => advance(start(seed), FIRST_N);

export default function Build() {
  const [sim, setSim] = useState<Sim>(() => initial(FIRST_SEED));
  const [running, setRunning] = useState(false);
  const [view, setView] = useState<View>("estimate");
  const tokens = useTokens();
  const reduced = useReducedMotion();

  const est = (4 * sim.k) / sim.n;
  const err = est - Math.PI;
  const se = SIGMA / Math.sqrt(sim.n);
  const done = sim.n >= MAX;

  // the run: each frame adds 2.5% more points, so every decade takes the same time
  const stage = useRef<HTMLDivElement>(null);
  useFrame(
    () => {
      if (sim.n >= MAX) {
        setRunning(false);
        return false;
      }
      setSim((s) => advance(s, Math.max(1, Math.ceil(s.n * 0.025))));
    },
    running,
    stage,
  );
  const run = () => {
    if (running) return setRunning(false);
    if (reduced) return setSim((s) => advance(s, MAX));
    // at the end the same button runs the seed again from the start
    if (done) setSim(initial(sim.seed));
    setRunning(true);
  };
  const tenfold = () => setSim((s) => advance(s, s.n * 9));
  const restart = (seed: number) => {
    setRunning(false);
    setSim(initial(seed));
  };

  // a button that disables itself under the keyboard (Ten times at a million, Back at 1,000) would
  // drop focus to the page: hand it to the first button still enabled
  const panel = useRef<HTMLDivElement>(null);
  const lastFocus = useRef<Element | null>(null);
  useEffect(() => {
    const el = panel.current;
    if (!el) return;
    const note = (e: FocusEvent) => {
      lastFocus.current = e.target as Element;
    };
    const leave = (e: FocusEvent) => {
      // focus moved on by the reader, not lost to a disabled button
      if (!(e.target instanceof HTMLButtonElement && e.target.disabled)) lastFocus.current = null;
    };
    el.addEventListener("focusin", note);
    el.addEventListener("focusout", leave);
    return () => {
      el.removeEventListener("focusin", note);
      el.removeEventListener("focusout", leave);
    };
  }, []);
  const atStart = sim.n === FIRST_N && !running;
  useEffect(() => {
    const last = lastFocus.current;
    if (!(last instanceof HTMLButtonElement) || !last.disabled) return;
    const now = document.activeElement;
    if (now && now !== document.body && now !== last) return;
    panel.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
  }, [done, atStart, reduced]);

  // the square
  const sq = useRef<HTMLCanvasElement>(null);
  const sqSize = useCanvasSize(sq);
  const drawn = Math.min(sim.n, DRAWN);
  const pts = useMemo(() => points(sim.seed, drawn), [sim.seed, drawn]);
  useEffect(() => {
    const ctx = sq.current?.getContext("2d");
    if (!ctx || !sqSize || !tokens) return;
    const { w, h, dpr } = sqSize;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.font = `10px ${tokens.mono}`;
    const pad = { l: 26, r: 12, t: 12, b: 26 };
    const side = Math.min(w - pad.l - pad.r, h - pad.t - pad.b);
    const X = (x: number) => pad.l + x * side;
    const Y = (y: number) => pad.t + (1 - y) * side;

    // the points, inside in the pencil colour
    const dot = drawn > 5000 ? 1 : drawn > 1500 ? 1.5 : 2;
    const inside = new Path2D();
    const outside = new Path2D();
    for (let i = 0; i < drawn; i++) {
      const x = pts[2 * i]!;
      const y = pts[2 * i + 1]!;
      (x * x + y * y <= 1 ? inside : outside).rect(X(x) - dot / 2, Y(y) - dot / 2, dot, dot);
    }
    ctx.fillStyle = tokens.mark;
    ctx.globalAlpha = 0.8;
    ctx.fill(inside);
    ctx.fillStyle = tokens.ink3;
    ctx.fill(outside);
    ctx.globalAlpha = 1;

    // the square and the quarter circle
    ctx.lineWidth = 1;
    ctx.strokeStyle = tokens.ruleStrong;
    ctx.strokeRect(Math.round(X(0)) + 0.5, Math.round(Y(1)) + 0.5, Math.round(side), Math.round(side));
    ctx.strokeStyle = tokens.ink;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(X(0), Y(0), side, -Math.PI / 2, 0);
    ctx.stroke();
    ctx.lineWidth = 1;

    ctx.fillStyle = tokens.ink3;
    ctx.textAlign = "center";
    ctx.fillText("0", X(0), Y(0) + 14);
    ctx.fillText("1", X(1), Y(0) + 14);
    ctx.textAlign = "right";
    ctx.fillText("1", X(0) - 6, Y(1) + 4);
  }, [sqSize, tokens, pts, drawn]);

  // the convergence plot
  const cv = useRef<HTMLCanvasElement>(null);
  const cvSize = useCanvasSize(cv);
  useEffect(() => {
    const ctx = cv.current?.getContext("2d");
    if (!ctx || !cvSize || !tokens) return;
    const { w, h, dpr } = cvSize;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.font = `10px ${tokens.mono}`;
    ctx.lineWidth = 1;
    const narrow = w < 440;
    const pad = { l: narrow ? 44 : 52, r: 14, t: 26, b: 32 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    const X = (n: number) => pad.l + (Math.log10(n) / LOG_MAX) * pw;
    const px = (v: number) => Math.round(v) + 0.5;
    const isErr = view === "error";
    // estimate: pi plus or minus 1.2; error: 0.00001 to 1, both on log steps
    const Y = isErr ? (e: number) => pad.t + ((0 - Math.log10(Math.max(1e-6, e))) / 5) * ph : (v: number) => pad.t + ((Math.PI + 1.2 - v) / 2.4) * ph;

    // n ticks, one per decade
    ctx.textAlign = "center";
    for (let d = 0; d <= LOG_MAX; d++) {
      const x = px(X(10 ** d));
      ctx.strokeStyle = tokens.rule;
      ctx.beginPath();
      ctx.moveTo(x, pad.t);
      ctx.lineTo(x, pad.t + ph + 4);
      ctx.stroke();
      ctx.fillStyle = tokens.ink3;
      if (!narrow || d % 2 === 0 || d === LOG_MAX) ctx.fillText(nShort(10 ** d), x, pad.t + ph + 16);
    }
    ctx.textAlign = "right";
    ctx.fillText("POINTS, LOG SCALE", pad.l + pw, h - 3);

    // value ticks
    const yticks = isErr ? [1, 0.1, 0.01, 0.001, 0.0001, 0.00001] : [2.2, 2.6, 3.0, 3.4, 3.8, 4.2];
    for (const v of yticks) {
      const y = px(Y(v));
      ctx.strokeStyle = tokens.rule;
      ctx.beginPath();
      ctx.moveTo(pad.l - 4, y);
      ctx.lineTo(pad.l + pw, y);
      ctx.stroke();
      ctx.fillStyle = tokens.ink3;
      ctx.fillText(isErr ? (v >= 0.001 ? String(v) : `1e${Math.round(Math.log10(v))}`) : v.toFixed(1), pad.l - 7, y + 3);
    }
    ctx.textAlign = "left";
    ctx.fillText(isErr ? "ERROR, |ESTIMATE − π|" : "ESTIMATE OF π", pad.l, pad.t - 12);

    ctx.save();
    ctx.beginPath();
    ctx.rect(pad.l, pad.t, pw, ph);
    ctx.clip();

    // the 95% band, sampled along n
    const steps = Math.max(60, Math.round(pw / 3));
    const ns = Array.from({ length: steps + 1 }, (_, i) => 10 ** ((i / steps) * LOG_MAX));
    if (isErr) {
      ctx.strokeStyle = tokens.mark;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ns.forEach((n, i) => (i ? ctx.lineTo(X(n), Y(band(n))) : ctx.moveTo(X(n), Y(band(n)))));
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.fillStyle = tokens.markSoft;
      ctx.beginPath();
      ns.forEach((n, i) => (i ? ctx.lineTo(X(n), Y(Math.PI + band(n))) : ctx.moveTo(X(n), Y(Math.PI + band(n)))));
      for (let i = ns.length - 1; i >= 0; i--) ctx.lineTo(X(ns[i]!), Y(Math.PI - band(ns[i]!)));
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = tokens.mark;
      ctx.globalAlpha = 0.6;
      for (const sgn of [1, -1]) {
        ctx.beginPath();
        ns.forEach((n, i) => (i ? ctx.lineTo(X(n), Y(Math.PI + sgn * band(n))) : ctx.moveTo(X(n), Y(Math.PI + sgn * band(n)))));
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // pi itself
      ctx.strokeStyle = tokens.ink2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(pad.l, px(Y(Math.PI)));
      ctx.lineTo(pad.l + pw, px(Y(Math.PI)));
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // the run so far: checkpoints, then the current count
    const tr = sim.trace;
    if (isErr) {
      ctx.fillStyle = tokens.ink;
      for (let i = 0; i < tr.length; i += 2) {
        const e = Math.abs(tr[i + 1]! - Math.PI);
        ctx.fillRect(X(tr[i]!) - 1, Y(e) - 1, 2, 2);
      }
    } else {
      ctx.strokeStyle = tokens.ink;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (let i = 0; i < tr.length; i += 2) {
        const x = X(tr[i]!);
        const y = Y(tr[i + 1]!);
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.lineTo(X(sim.n), Y(est));
      ctx.stroke();
      ctx.lineWidth = 1;
    }
    ctx.restore();

    // where the run is now
    const cx = X(sim.n);
    const cy = Math.max(pad.t, Math.min(pad.t + ph, Y(isErr ? Math.abs(err) : est)));
    ctx.strokeStyle = tokens.mark;
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.stroke();

    // labels, kept off the band's narrow end
    ctx.fillStyle = tokens.mark;
    ctx.textAlign = "right";
    if (isErr) {
      ctx.fillText("95% BAND, SLOPE −1/2", pad.l + pw - 4, Y(band(MAX)) - 8);
    } else {
      ctx.fillText(`95% BAND ±${band(sim.n).toFixed(sim.n >= 1e4 ? 4 : 3)}`, pad.l + pw - 4, Y(Math.PI + 1.2) + 12);
      ctx.fillStyle = tokens.ink2;
      ctx.fillText("π", pad.l + pw - 4, Y(Math.PI) - 5);
    }
  }, [cvSize, tokens, sim, est, err, view]);

  const inside = sim.k;
  const z = err / se;
  const squareLabel = `A unit square with ${num(drawn)} of ${num(sim.n)} random points drawn. ${num(inside)} points fall inside the quarter circle, ${num(sim.n - inside)} outside.`;
  const plotLabel =
    view === "estimate"
      ? `The estimate of pi against the number of points on a log scale, inside a 95% band that narrows as one over the square root of n. After ${num(sim.n)} points the estimate is ${est.toFixed(5)}, ${Math.abs(z).toFixed(2)} standard errors from pi.`
      : `The absolute error of the estimate against the number of points, both on log scales; the 95% band is a straight line of slope minus one half. The error now is ${Math.abs(err).toExponential(2)}.`;

  return (
    <div ref={stage} className="space-y-8">
      <div className="grid gap-6 lg:grid-cols-[2fr_3fr]">
        <figure className="border border-rule bg-paper-2">
          <canvas ref={sq} className="block aspect-square w-full" role="img" aria-label={squareLabel} />
          <figcaption className="t-meta flex flex-wrap gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-ink-3">
            <span className="flex items-center gap-2">
              <span aria-hidden="true" className="inline-block size-2 bg-mark" />
              Inside {num(inside)}
            </span>
            <span className="flex items-center gap-2">
              <span aria-hidden="true" className="inline-block size-2 bg-ink-3" />
              Outside {num(sim.n - inside)}
            </span>
            {sim.n > DRAWN ? <span>First {num(DRAWN)} drawn</span> : null}
          </figcaption>
        </figure>

        <figure className="flex flex-col border border-rule bg-paper-2">
          <div className="relative min-h-[16rem] flex-1">
            <canvas ref={cv} className="absolute inset-0 block h-full w-full" role="img" aria-label={plotLabel} />
          </div>
          <figcaption className="t-meta flex flex-wrap gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-ink-3">
            <span className="flex items-center gap-2">
              <span aria-hidden="true" className={view === "estimate" ? "inline-block h-0.5 w-5 bg-ink" : "inline-block size-1 bg-ink"} />
              {view === "estimate" ? "4 × inside ÷ points" : "Error at each checkpoint"}
            </span>
            <span className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className={
                  view === "estimate"
                    ? "inline-block h-2.5 w-5 bg-(--mark-soft) border-y border-mark"
                    : "inline-block h-0 w-5 border-t border-dashed border-mark"
                }
              />
              95% band at each n
            </span>
          </figcaption>
        </figure>
      </div>

      <div ref={panel}>
        <Controls label="Sampling">
          <Button onClick={run} pressed={running} disabled={done && reduced}>
            {running ? "Pause" : done ? "Run again" : reduced ? `Jump to ${nShort(MAX)}` : `Run to ${nShort(MAX)}`}
          </Button>
          <Button onClick={tenfold} disabled={done}>
            Ten times the points
          </Button>
          <Button onClick={() => restart(sim.seed)} disabled={atStart}>
            Back to {num(FIRST_N)}
          </Button>
          <Button onClick={() => restart(sim.seed + 1)}>New seed</Button>
          <Select label="Plot" value={view} options={viewOptions} onChange={setView} />
        </Controls>
      </div>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6">
        <Readout label="Points" value={num(sim.n)} />
        <Readout label="Inside" value={num(inside)} />
        <Readout label="4 × inside ÷ points" value={est.toFixed(5)} />
        <Readout label="Error" value={`${err >= 0 ? "+" : "−"}${Math.abs(err).toFixed(5)}`} />
        <Readout label="Standard error" value={se.toFixed(5)} />
        <Readout label="Error ÷ SE" value={`${z >= 0 ? "+" : "−"}${Math.abs(z).toFixed(2)}`} />
      </div>

      <Hint>
        The band is{" "}
        <span className="normal-case">
          π ± {Z95.toFixed(2)} × {SIGMA.toFixed(3)} ÷ √n
        </span>
        . Ten times the points narrows it by √10, about 3.16: each extra correct digit costs a hundred times the samples.
      </Hint>
    </div>
  );
}
