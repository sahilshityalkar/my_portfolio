"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useCanvasSize, useTokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import { binCounts, N, sample, shapeOptions, summary, type Shape } from "./sample";

const FIRST_SEED = 49;
const WMIN = 0.05;
const WMAX = 2.5;
const f2 = (v: number) => v.toFixed(2);
const round2 = (v: number) => Math.round(v * 100) / 100;

const shapeWords: Record<Shape, string> = {
  "two-peaks": "two peaks",
  "long-tail": "a long right tail",
  bell: "one bell",
  whole: "whole numbers only",
};

const hints: Record<Shape, string> = {
  "two-peaks": "Slide the width down until the bars turn to noise, then up past 1 until the two peaks merge into one. Then move the offset: the same width, shifted, draws a different shape.",
  "long-tail": "The rule spends its width on the crowded left; past 4 the tail is a few lone bars. The rug shows where each of those values really is.",
  bell: "A bell is the shape the rule was made for: near the suggestion the bars trace it, much narrower and every bar is a coin toss.",
  whole: "Every value is a whole number. Below a width of 1 empty bins appear between full ones; at widths between 1 and 2 some bins span two whole numbers and others one, so neighbouring bars differ for no reason in the data.",
};

export default function Build() {
  const [shape, setShape] = useState<Shape>("two-peaks");
  const [seed, setSeed] = useState(FIRST_SEED);
  const values = useMemo(() => sample(shape, seed), [shape, seed]);
  const s = useMemo(() => summary(values), [values]);
  const fd = round2(s.fd);
  // the first sheet opens on a width that is too narrow, so the noise is the first thing you see
  const [width, setWidth] = useState(0.25);
  const [offset, setOffset] = useState(0);
  const bins = useMemo(() => binCounts(values, width, offset), [values, width, offset]);
  const tokens = useTokens();
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens) return;
    const { w, h, dpr } = size;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.font = `10px ${tokens.mono}`;
    ctx.lineWidth = 1;
    const narrow = w < 480;

    // the sheet runs over the sample's whole numbers, and further when a wide bin pokes past either end
    const right = bins.left + bins.counts.length * width;
    const x0 = Math.min(Math.floor(s.min), bins.left);
    const x1 = Math.max(Math.ceil(s.max + 1e-9), right);
    const pad = { l: narrow ? 30 : 40, r: narrow ? 10 : 16, t: 56, b: 82 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    const base = pad.t + ph;
    const X = (v: number) => pad.l + ((v - x0) / (x1 - x0)) * pw;
    const px = (v: number) => Math.round(v) + 0.5;

    // count axis: a round ceiling and two or four steps
    const top = Math.max(2, bins.tallest);
    const stepC = [1, 2, 5, 10, 20, 25, 50, 100].find((m) => top / m <= (ph < 160 ? 4 : 6)) ?? 100;
    const cmax = Math.ceil(top / stepC) * stepC;
    const Y = (c: number) => base - (c / cmax) * ph;
    ctx.textAlign = "right";
    for (let c = 0; c <= cmax; c += stepC) {
      const y = px(Y(c));
      ctx.strokeStyle = tokens.rule;
      ctx.beginPath();
      ctx.moveTo(pad.l - 4, y);
      ctx.lineTo(pad.l + pw, y);
      ctx.stroke();
      ctx.fillStyle = tokens.ink3;
      ctx.fillText(String(c), pad.l - 7, y + 3);
    }
    ctx.textAlign = "left";
    ctx.fillText("VALUES PER BIN", pad.l, pad.t - 8);

    // the bars: a pale fill and an ink outline, one closed step line
    const bw = (width / (x1 - x0)) * pw;
    ctx.fillStyle = tokens.ink3;
    ctx.globalAlpha = 0.2;
    bins.counts.forEach((c, i) => {
      if (!c) return;
      const a = X(bins.left + i * width);
      ctx.fillRect(a, Y(c), bw, base - Y(c));
    });
    ctx.globalAlpha = 1;
    ctx.strokeStyle = tokens.ink;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(X(bins.left), base);
    bins.counts.forEach((c, i) => {
      const a = X(bins.left + i * width);
      ctx.lineTo(a, Y(c));
      ctx.lineTo(a + bw, Y(c));
    });
    ctx.lineTo(X(right), base);
    ctx.stroke();
    // inner edges, so neighbours of equal height still read as two bins
    ctx.lineWidth = 1;
    ctx.strokeStyle = tokens.ink;
    ctx.globalAlpha = 0.35;
    if (bw >= 3) {
      ctx.beginPath();
      for (let i = 1; i < bins.counts.length; i++) {
        const a = px(X(bins.left + i * width));
        ctx.moveTo(a, base);
        ctx.lineTo(a, Y(Math.min(bins.counts[i - 1]!, bins.counts[i]!)));
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // baseline, with a tick at every bin edge (empty bins included)
    ctx.strokeStyle = tokens.ruleStrong;
    ctx.beginPath();
    ctx.moveTo(pad.l, px(base));
    ctx.lineTo(pad.l + pw, px(base));
    ctx.stroke();
    ctx.strokeStyle = tokens.mark;
    ctx.beginPath();
    for (let i = 0; i <= bins.counts.length; i++) {
      const a = px(X(bins.left + i * width));
      ctx.moveTo(a, base);
      ctx.lineTo(a, base + 4);
    }
    ctx.stroke();

    // value axis: whole numbers, thinned when they would collide
    const span = x1 - x0;
    const every = [1, 2, 5].find((m) => (pw / span) * m >= (narrow ? 22 : 28)) ?? 5;
    ctx.fillStyle = tokens.ink3;
    ctx.textAlign = "center";
    for (let v = Math.ceil(x0 / every) * every; v <= x1 + 1e-9; v += every) ctx.fillText(String(v), X(v), base + 16);
    ctx.textAlign = "right";
    ctx.fillText("VALUE", pad.l + pw, h - 6);

    // the rug: one hairline per value, darker where values pile up
    const rug = { t: base + 24, b: base + 42 };
    // stroked one at a time, so lines that land on the same pixel add up
    ctx.strokeStyle = tokens.ink;
    ctx.globalAlpha = 0.28;
    for (const v of values) {
      const a = px(X(v));
      ctx.beginPath();
      ctx.moveTo(a, rug.t);
      ctx.lineTo(a, rug.b);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = tokens.ink3;
    ctx.textAlign = "right";
    ctx.fillText("RUG", pad.l - 6, rug.b - 5);

    // the interquartile range under the rug: what the rule is built from
    const qa = X(s.q1);
    const qb = X(s.q3);
    const qy = px(rug.b + 8);
    ctx.strokeStyle = tokens.ink2;
    ctx.beginPath();
    ctx.moveTo(qa, qy - 4);
    ctx.lineTo(qa, qy + 4);
    ctx.moveTo(qb, qy - 4);
    ctx.lineTo(qb, qy + 4);
    ctx.moveTo(qa, qy);
    ctx.lineTo(qb, qy);
    ctx.stroke();
    const iqrText = `IQR ${f2(s.iqr)}`;
    ctx.fillStyle = tokens.ink2;
    ctx.textAlign = "left";
    const it = ctx.measureText(iqrText).width;
    ctx.fillText(iqrText, Math.min(qb + 6, w - it - 2), qy + 3);

    // two dimension lines above the plot: the chosen width against the suggestion
    const dim = (y: number, len: number, color: string, text: string) => {
      const a = pad.l;
      const b = pad.l + len;
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(px(a), y - 4);
      ctx.lineTo(px(a), y + 4);
      ctx.moveTo(px(b), y - 4);
      ctx.lineTo(px(b), y + 4);
      ctx.moveTo(a, px(y));
      ctx.lineTo(b, px(y));
      ctx.stroke();
      ctx.textAlign = "left";
      ctx.fillText(text, b + 8, y + 3);
    };
    const scale = pw / (x1 - x0);
    dim(14, width * scale, tokens.mark, `BIN WIDTH ${f2(width)}`);
    dim(32, s.fd * scale, tokens.ink, `${narrow ? "FD" : "FREEDMAN AND DIACONIS"} ${f2(s.fd)}`);
  }, [size, tokens, values, s, bins, width]);

  const shownBins = bins.counts.length;
  const label = `Histogram of ${N} sample values with ${shapeWords[shape]}, bin width ${f2(width)}, edges offset ${Math.round(offset * 100)} percent of a bin. ${shownBins} bins from the lowest value to the highest, ${bins.empty} of them empty, the tallest holding ${bins.tallest}. A rug under the axis marks every value. Freedman and Diaconis suggest a width of ${f2(s.fd)}.`;

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <canvas ref={canvas} className="block h-[clamp(20rem,44vw,28rem)] w-full" role="img" aria-label={label} />
        <figcaption className="t-meta flex flex-wrap gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-ink-3">
          <span>Sample data: {N} seeded values</span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-2.5 w-0 border-l border-mark" />
            Bin edges
          </span>
          <span className="flex items-center gap-2">
            <svg aria-hidden="true" width="13" height="10" className="text-ink">
              {[0.5, 3.5, 5.5, 6.5, 9.5, 12.5].map((x) => (
                <line key={x} x1={x} x2={x} y1={0} y2={10} stroke="currentColor" strokeOpacity={0.45} />
              ))}
            </svg>
            Rug, one line per value
          </span>
        </figcaption>
      </figure>

      <Controls label="Bins">
        <Select label="Sample" value={shape} options={shapeOptions} onChange={setShape} />
        <Slider label="Bin width" value={width} min={WMIN} max={WMAX} step={0.01} onChange={setWidth} format={f2} width="w-52" />
        <Slider label="Offset" value={offset} min={0} max={0.95} step={0.05} onChange={setOffset} format={(v) => `${Math.round(v * 100)}% of a bin`} width="w-48" />
        {/* never disabled: a button that disables itself under the keyboard drops focus to the page */}
        <Button onClick={() => setWidth(Math.min(WMAX, Math.max(WMIN, fd)))}>Use Freedman and Diaconis</Button>
        <Button onClick={() => setSeed((v) => v + 1)}>New sample</Button>
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6">
        <Readout label="Values" value={N} />
        <Readout label="Q1 to Q3" value={`${f2(s.q1)} to ${f2(s.q3)}`} />
        <Readout label="IQR" value={f2(s.iqr)} />
        <Readout label="Suggested width" value={f2(s.fd)} />
        <Readout label="Bins drawn" value={`${shownBins}, ${bins.empty} empty`} live />
        <Readout label="Tallest bin" value={bins.tallest} />
      </div>

      <div className="space-y-2">
        <p className="t-mono text-ink-2">
          Freedman and Diaconis: width = 2 × IQR ÷ ∛n = 2 × {f2(s.iqr)} ÷ {s.cube.toFixed(2)} = {f2(s.fd)}
        </p>
        <Hint>{hints[shape]}</Hint>
      </div>
    </div>
  );
}
