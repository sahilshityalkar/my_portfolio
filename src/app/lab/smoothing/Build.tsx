"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useCanvasSize, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Slider } from "@/lab/ui";
import { alphaFor, ema, LEN, meanDelay, reach, sd, signal, sma, STEP_AT, stepResponse, unitNoise } from "./series";

const FIRST_SEED = 51;
const truth = signal();
const f1 = (v: number) => v.toFixed(1);
const plus = (v: number) => (Number.isFinite(v) ? `+${v}` : "never");

function line(ctx: CanvasRenderingContext2D, xs: (i: number) => number, ys: ArrayLike<number>, Y: (v: number) => number) {
  ctx.beginPath();
  let pen = false;
  for (let i = 0; i < ys.length; i++) {
    const v = ys[i]!;
    if (Number.isNaN(v)) {
      pen = false;
      continue;
    }
    if (pen) ctx.lineTo(xs(i), Y(v));
    else ctx.moveTo(xs(i), Y(v));
    pen = true;
  }
  ctx.stroke();
}

const px = (v: number) => Math.round(v) + 0.5;

function hline(ctx: CanvasRenderingContext2D, a: number, b: number, y: number) {
  ctx.beginPath();
  ctx.moveTo(a, px(y));
  ctx.lineTo(b, px(y));
  ctx.stroke();
}

export default function Build() {
  const [win, setWin] = useState(12);
  const [noise, setNoise] = useState(6);
  const [seed, setSeed] = useState(FIRST_SEED);
  const tokens = useTokens();
  const alpha = alphaFor(win);

  const unit = useMemo(() => unitNoise(seed), [seed]);
  const series = useMemo(() => truth.map((v, t) => v + noise * unit[t]!), [unit, noise]);
  const s = useMemo(() => sma(series, win), [series, win]);
  const e = useMemo(() => ema(series, alpha), [series, alpha]);

  // the step, alone and without noise: where the lag is measured
  const step = useMemo(() => {
    const n90 = Math.ceil(Math.log(0.1) / Math.log(1 - alpha));
    const r = stepResponse(win, Math.max(win, n90) + 6);
    return {
      ...r,
      half: { s: reach(r.s, r.pre, 0.5), e: reach(r.e, r.pre, 0.5) },
      ninety: { s: reach(r.s, r.pre, 0.9), e: reach(r.e, r.pre, 0.9) },
    };
  }, [win, alpha]);
  // measured from each filter's impulse response; the formulas say (n - 1) / 2 and (1 - alpha) / alpha
  const delay = useMemo(
    () => ({ s: meanDelay((x) => sma(x, win), win, alpha), e: meanDelay((x) => ema(x, alpha), win, alpha) }),
    [win, alpha],
  );

  // the noise each line keeps: the filters are linear, so filtering the noise alone measures it
  const left = useMemo(() => {
    const scaled = unit.map((v) => v * noise);
    const from = Math.min(LEN - 20, 2 * win);
    return { s: sd(sma(scaled, win), from), e: sd(ema(scaled, alpha), from), input: sd(scaled) };
  }, [unit, noise, win, alpha]);

  // the series
  const main = useRef<HTMLCanvasElement>(null);
  const mainSize = useCanvasSize(main);
  useEffect(() => {
    const ctx = main.current?.getContext("2d");
    if (!ctx || !mainSize || !tokens) return;
    const { w, h, dpr } = mainSize;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.font = `10px ${tokens.mono}`;
    ctx.lineWidth = 1;
    const narrow = w < 480;
    const pad = { l: narrow ? 28 : 36, r: narrow ? 8 : 14, t: 22, b: 30 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    // 0 to 100, widened in steps of 20 when loud noise throws a sample past either end
    let lo = 0;
    let hi = 100;
    for (const v of series) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    lo = Math.floor(lo / 20) * 20;
    hi = Math.ceil(hi / 20) * 20;
    const X = (t: number) => pad.l + (t / (LEN - 1)) * pw;
    const Y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * ph;

    ctx.textAlign = "right";
    for (let v = lo; v <= hi; v += 20) {
      ctx.strokeStyle = tokens.rule;
      hline(ctx, pad.l, pad.l + pw, Y(v));
      ctx.fillStyle = tokens.ink3;
      ctx.fillText(String(v), pad.l - 6, Y(v) + 3);
    }
    ctx.textAlign = "center";
    for (let t = 0; t < LEN; t += narrow ? 100 : 50) ctx.fillText(String(t), X(t), h - 14);
    ctx.textAlign = "right";
    ctx.fillText("SAMPLE", pad.l + pw, h - 3);

    // where the step happens
    ctx.strokeStyle = tokens.ruleStrong;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(px(X(STEP_AT)), pad.t);
    ctx.lineTo(px(X(STEP_AT)), pad.t + ph);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = tokens.ink3;
    ctx.textAlign = "left";
    ctx.fillText("STEP", X(STEP_AT) + 4, pad.t - 8);

    // the noisy samples
    ctx.fillStyle = tokens.ink3;
    ctx.globalAlpha = 0.75;
    const dot = narrow ? 1.5 : 2;
    for (let t = 0; t < LEN; t++) ctx.fillRect(X(t) - dot / 2, Y(series[t]!) - dot / 2, dot, dot);
    ctx.globalAlpha = 1;

    // the signal under the noise
    ctx.strokeStyle = tokens.ink2;
    ctx.setLineDash([4, 3]);
    line(ctx, X, truth, Y);
    ctx.setLineDash([]);

    ctx.lineWidth = 1.75;
    ctx.strokeStyle = tokens.ink;
    line(ctx, X, s, Y);
    ctx.strokeStyle = tokens.mark;
    line(ctx, X, e, Y);
    ctx.lineWidth = 1;
  }, [mainSize, tokens, series, s, e]);

  // the close-up of the step
  const close = useRef<HTMLCanvasElement>(null);
  const closeSize = useCanvasSize(close);
  useEffect(() => {
    const ctx = close.current?.getContext("2d");
    if (!ctx || !closeSize || !tokens) return;
    drawStep(ctx, closeSize.w, closeSize.h, closeSize.dpr, tokens, step, delay.s);
  }, [closeSize, tokens, step, delay.s]);

  const mainLabel = `${LEN} samples of sample data: a level of 30 that steps to 60 at sample ${STEP_AT}, then a slow wave, with noise of standard deviation ${noise}. Over it a ${win}-sample simple moving average and an exponential moving average with alpha ${alpha.toFixed(3)}. Both trail the signal by a mean delay of ${f1(delay.s)} samples.`;
  const closeLabel = `Close-up of a clean step from 0 to 1. The simple moving average reaches half the step ${step.half.s} samples after it and 90 percent after ${step.ninety.s}. The exponential moving average reaches half after ${step.half.e} and 90 percent after ${step.ninety.e}.`;

  const rows: [string, string, string][] = [
    ["Mean delay, samples", f1(delay.s), f1(delay.e)],
    ["Half the step after", plus(step.half.s), plus(step.half.e)],
    ["90% of the step after", plus(step.ninety.s), plus(step.ninety.e)],
    ["Noise left, SD", f1(left.s), f1(left.e)],
  ];

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <canvas ref={main} className="block h-[clamp(16rem,36vw,24rem)] w-full" role="img" aria-label={mainLabel} />
        <figcaption className="t-meta flex flex-wrap gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-ink-3">
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block size-1.5 bg-ink-3" />
            Sample data, signal plus noise
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-0 w-5 border-t border-dashed border-ink-2" />
            Signal
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-0.5 w-5 bg-ink" />
            Simple, last {win}
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-0.5 w-5 bg-mark" />
            Exponential, alpha {alpha.toFixed(3)}
          </span>
        </figcaption>
      </figure>

      <Controls label="Smoothing">
        <Slider label="Window" value={win} min={2} max={60} onChange={setWin} format={(v) => `${v} samples`} width="w-56" />
        <Slider label="Noise, SD" value={noise} min={0} max={15} step={0.5} onChange={setNoise} format={f1} width="w-44" />
        <Button onClick={() => setSeed((v) => v + 1)}>New noise</Button>
      </Controls>

      <div className="grid gap-8 lg:grid-cols-[3fr_2fr]">
        <figure className="border border-rule bg-paper-2">
          <canvas ref={close} className="block h-[clamp(14rem,28vw,18rem)] w-full" role="img" aria-label={closeLabel} />
          <figcaption className="t-meta flex flex-wrap gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-ink-3">
            <span>The lag on a clean step from 0 to 1, one dot per sample</span>
            <span className="flex items-center gap-2">
              <span aria-hidden="true" className="inline-block h-0.5 w-5 bg-ink" />
              Simple
            </span>
            <span className="flex items-center gap-2">
              <span aria-hidden="true" className="inline-block h-0.5 w-5 bg-mark" />
              Exponential
            </span>
          </figcaption>
        </figure>

        <div className="space-y-4">
          <table className="t-mono w-full border-collapse text-left tabular-nums">
            <caption className="t-meta pb-3 text-left text-ink-3">
              Window {win}, alpha = 2 ÷ ({win} + 1) = {alpha.toFixed(3)}
            </caption>
            <thead>
              <tr className="t-meta text-ink-3">
                <th scope="col" className="border-b border-rule py-2 pr-3 font-normal">
                  Measure
                </th>
                <th scope="col" className="border-b border-rule py-2 pr-3 text-right font-normal">
                  Simple
                </th>
                <th scope="col" className="border-b border-rule py-2 text-right font-normal text-mark">
                  Exponential
                </th>
              </tr>
            </thead>
            <tbody aria-live="polite">
              {rows.map(([k, a, b]) => (
                <tr key={k}>
                  <th scope="row" className="t-meta border-b border-rule py-2 pr-3 font-normal text-ink-3">
                    {k}
                  </th>
                  <td className="border-b border-rule py-2 pr-3 text-right text-ink">{a}</td>
                  <td className="border-b border-rule py-2 text-right text-ink">{b}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Hint>
            Input noise SD {f1(left.input)}; both averages should keep about SD ÷ √{win} = {f1(left.input / Math.sqrt(win))}. Same delay, same noise: the difference is the shape of the lag.
          </Hint>
        </div>
      </div>
    </div>
  );
}

type Step = ReturnType<typeof stepResponse> & { half: { s: number; e: number }; ninety: { s: number; e: number } };

function drawStep(ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number, tokens: Tokens, step: Step, meanDelay: number) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.font = `10px ${tokens.mono}`;
  ctx.lineWidth = 1;
  const narrow = w < 420;
  const pad = { l: narrow ? 30 : 38, r: 12, t: 30, b: 30 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;
  const last = step.s.length - 1 - step.pre;
  const X = (i: number) => pad.l + ((i + step.pre) / (last + step.pre)) * pw;
  const Y = (v: number) => pad.t + (1 - v) * ph;

  // guides at 0, half, 90% and the full step
  ctx.textAlign = "right";
  for (const [v, label] of [
    [0, "0"],
    [0.5, "50%"],
    [0.9, "90%"],
    [1, "1"],
  ] as const) {
    ctx.strokeStyle = v === 0.5 || v === 0.9 ? tokens.ruleStrong : tokens.rule;
    ctx.setLineDash(v === 0.5 || v === 0.9 ? [3, 3] : []);
    hline(ctx, pad.l, pad.l + pw, Y(v));
    ctx.fillStyle = tokens.ink3;
    ctx.fillText(label, pad.l - 5, Y(v) + 3);
  }
  ctx.setLineDash([]);

  // the sample axis, counted from the step
  const every = [1, 2, 5, 10, 20].find((m) => (pw / (last + step.pre)) * m >= 26) ?? 20;
  ctx.textAlign = "center";
  ctx.fillStyle = tokens.ink3;
  for (let i = 0; i <= last; i += every) ctx.fillText(i ? `+${i}` : "0", X(i), h - 14);
  ctx.textAlign = "right";
  ctx.fillText("SAMPLES AFTER THE STEP", pad.l + pw, h - 3);

  // the clean step itself
  ctx.strokeStyle = tokens.ink2;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(X(-step.pre), Y(0));
  ctx.lineTo(X(0), Y(0));
  ctx.lineTo(X(0), Y(1));
  ctx.lineTo(X(last), Y(1));
  ctx.stroke();
  ctx.setLineDash([]);

  const spacing = pw / (last + step.pre);
  const trace = (resp: number[], color: string) => {
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.5;
    // held from one sample to the next, like the step itself, so nothing appears to rise before sample 0
    ctx.beginPath();
    resp.forEach((v, k) => {
      const x = X(k - step.pre);
      if (!k) return ctx.moveTo(x, Y(v));
      ctx.lineTo(x, Y(resp[k - 1]!));
      ctx.lineTo(x, Y(v));
    });
    ctx.stroke();
    ctx.lineWidth = 1;
    if (spacing >= 4) resp.forEach((v, k) => ctx.fillRect(X(k - step.pre) - 1.25, Y(v) - 1.25, 2.5, 2.5));
  };
  trace(step.s, tokens.ink);
  trace(step.e, tokens.mark);

  // ringed crossings, labelled with how many samples late they are
  // each label sits on the side its own curve and the other one leave clear
  type Side = "below-right" | "above-left" | "left";
  const ring = (i: number, v: number, color: string, label: string, side: Side) => {
    if (!Number.isFinite(i)) return;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(X(i), Y(v), 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.textAlign = side === "below-right" ? "left" : "right";
    const dy = side === "below-right" ? 13 : side === "above-left" ? -6 : 3;
    ctx.fillText(label, X(i) + (side === "below-right" ? 7 : -7), Y(v) + dy);
  };
  ring(step.half.s, step.s[step.half.s + step.pre]!, tokens.ink, `+${step.half.s}`, "below-right");
  ring(step.half.e, step.e[step.half.e + step.pre]!, tokens.mark, `+${step.half.e}`, "above-left");
  ring(step.ninety.s, step.s[step.ninety.s + step.pre]!, tokens.ink, `+${step.ninety.s}`, "left");
  ring(step.ninety.e, step.e[step.ninety.e + step.pre]!, tokens.mark, `+${step.ninety.e}`, "below-right");

  // the mean delay both share, as a dimension on top
  const y = 12;
  ctx.strokeStyle = tokens.ink2;
  ctx.fillStyle = tokens.ink2;
  ctx.beginPath();
  ctx.moveTo(px(X(0)), y - 4);
  ctx.lineTo(px(X(0)), y + 4);
  ctx.moveTo(px(X(meanDelay)), y - 4);
  ctx.lineTo(px(X(meanDelay)), y + 4);
  ctx.moveTo(X(0), px(y));
  ctx.lineTo(X(meanDelay), px(y));
  ctx.stroke();
  ctx.textAlign = "left";
  ctx.fillText(`MEAN DELAY ${meanDelay.toFixed(1)}, BOTH`, X(meanDelay) + 6, y + 3);
}
