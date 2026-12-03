"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useCanvasSize, useTokens } from "@/lab/kit";
import { Button, Controls, Readout, Select, Slider } from "@/lab/ui";
import { css, ease, easeOptions, layers, reach, shadowOf, stackAt, type Ease, type Layer } from "./shadow";

/** The specimen card, in CSS pixels; the falloff is computed for exactly this box. */
const CARD_W = 160;
const CARD_H = 104;
const CARD_TOP = 48;
/** The faintest opacity counted as still visible. */
const FAINT = 0.02;

/**
 * The specimens stay on day paper in both themes: a dark shadow on a dark
 * page all but disappears, so at night they are a pinned sample of the
 * light sheet. The theme's own tokens, overridden inside the specimen only.
 */
const DAY = {
  "--paper": "#f5f2ec",
  "--paper-2": "#ebe6dd",
  "--ink-3": "#6e685f",
  "--rule": "rgb(28 27 25 / 0.14)",
  "--rule-strong": "rgb(28 27 25 / 0.32)",
  "--mark": "#a8402a",
} as CSSProperties;

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
const pxs = (v: number) => `${Math.round(v)} px`;

/** A tick step near `span / count` from the 1, 2, 5 series. */
function niceStep(span: number, count: number) {
  const raw = span / count;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}

/** Two values, layered first, each named. */
function Pair({ a, b }: { a: string; b: string }) {
  return (
    <span className="block">
      {a} <span className="text-ink-3">layered</span>
      <br />
      {b} <span className="text-mark">single</span>
    </span>
  );
}

function Specimen({ title, ls, reachPx }: { title: string; ls: Layer[]; reachPx: number }) {
  const shown = Math.min(reachPx, 320 - CARD_TOP - CARD_H - 24);
  return (
    <div className="min-w-0">
      <p className="t-meta border-b border-rule px-4 py-3 text-ink-3">{title}</p>
      <div className="relative h-80 overflow-hidden bg-paper-2" style={DAY}>
        <div
          className="absolute left-1/2 -translate-x-1/2 bg-paper"
          style={{ top: CARD_TOP, width: CARD_W, height: CARD_H, boxShadow: ls.map(shadowOf).join(", ") }}
        >
          <span className="t-meta absolute bottom-2 left-2.5 text-ink-3" aria-hidden="true">
            {CARD_W} × {CARD_H}
          </span>
        </div>
        {/* the line the falloff is measured along, down to where it fades out */}
        <div aria-hidden="true" className="absolute left-1/2" style={{ top: CARD_TOP + CARD_H, height: shown }}>
          <div className="absolute inset-y-0 left-0 border-l border-dashed border-(--rule-strong)" />
          <div className="absolute bottom-0 left-[-5px] w-[11px] border-t border-mark" />
          <span className="t-meta absolute bottom-[-6px] left-2.5 whitespace-nowrap text-mark">
            {reachPx > shown ? `2% past ${pxs(shown)}` : `2% at ${pxs(reachPx)}`}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function Build() {
  const [n, setN] = useState(5);
  const [kind, setKind] = useState<Ease>("doubling");
  const [y, setY] = useState(24);
  const [blur, setBlur] = useState(48);
  const [opacity, setOpacity] = useState(0.3);
  const [copied, setCopied] = useState(false);
  const tokens = useTokens();

  const stack = useMemo(() => layers(kind, n, y, blur, opacity), [kind, n, y, blur, opacity]);
  const single = useMemo(() => layers(kind, 1, y, blur, opacity), [kind, y, blur, opacity]);
  const fLayered = useMemo(() => (d: number) => stackAt(stack, d, CARD_W, CARD_H), [stack]);
  const fSingle = useMemo(() => (d: number) => stackAt(single, d, CARD_W, CARD_H), [single]);
  const reachL = reach(fLayered, FAINT);
  const reachS = reach(fSingle, FAINT);
  const edgeL = fLayered(0);
  const edgeS = fSingle(0);
  const deep = 1 - stack.reduce((t, l) => t * (1 - l.alpha), 1);
  const text = css(stack);

  // the falloff plot
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens) return;
    const { w, h, dpr } = size;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const narrow = w < 480;
    const pad = { l: 44, r: 16, t: narrow ? 58 : 44, b: 40 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    const span = Math.max(reachL, reachS, 8) * 1.15;
    const xStep = niceStep(span, narrow ? 4 : 8);
    const xMax = Math.ceil(span / xStep) * xStep;
    const peak = Math.max(edgeL, edgeS, deep * 0.5, 0.05);
    const yStep = niceStep(peak * 1.1, 4);
    const yMax = Math.ceil((peak * 1.1) / yStep) * yStep;
    const X = (d: number) => pad.l + (d / xMax) * pw;
    const Y = (v: number) => pad.t + (1 - v / yMax) * ph;

    ctx.font = `10px ${tokens.mono}`;
    ctx.lineWidth = 1;
    ctx.strokeStyle = tokens.rule;
    ctx.fillStyle = tokens.ink3;
    ctx.textAlign = "center";
    for (let d = 0; d <= xMax + 1e-9; d += xStep) {
      const x = Math.round(X(d)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, pad.t);
      ctx.lineTo(x, pad.t + ph);
      ctx.stroke();
      ctx.fillText(String(Math.round(d)), x, pad.t + ph + 14);
    }
    ctx.fillText("PX BELOW THE CARD'S EDGE", pad.l + pw / 2, h - 8);
    ctx.textAlign = "right";
    for (let v = 0; v <= yMax + 1e-9; v += yStep) {
      const yy = Math.round(Y(v)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(pad.l, yy);
      ctx.lineTo(pad.l + pw, yy);
      ctx.stroke();
      ctx.fillText(`${Math.round(v * 100)}%`, pad.l - 6, yy + 3);
    }
    // the visibility floor
    const yf = Math.round(Y(FAINT)) + 0.5;
    ctx.strokeStyle = tokens.ruleStrong;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(pad.l, yf);
    ctx.lineTo(pad.l + pw, yf);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.textAlign = "right";
    ctx.fillText("2%", pad.l + pw - 2, yf - 4);

    const curve = (f: (d: number) => number) => {
      ctx.beginPath();
      for (let px = 0; px <= pw; px++) {
        const d = (px / pw) * xMax;
        const yy = Y(Math.min(f(d), yMax));
        if (px) ctx.lineTo(pad.l + px, yy);
        else ctx.moveTo(pad.l + px, yy);
      }
      ctx.stroke();
    };
    // each layer alone, faint
    if (stack.length > 1) {
      ctx.strokeStyle = tokens.ruleStrong;
      ctx.lineWidth = 1;
      for (const l of stack) curve((d) => stackAt([l], d, CARD_W, CARD_H));
    }
    ctx.strokeStyle = tokens.mark;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    curve(fSingle);
    ctx.setLineDash([]);
    ctx.strokeStyle = tokens.ink;
    ctx.lineWidth = 1.75;
    curve(fLayered);

    // where each fades under 2%
    const marker = (d: number, color: string) => {
      const x = X(d);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, Y(FAINT), 3, 0, Math.PI * 2);
      ctx.fill();
    };
    marker(reachS, tokens.mark);
    marker(reachL, tokens.ink);

    // legend
    ctx.textAlign = "left";
    let lx = pad.l + 8;
    let ly = 16;
    const item = (label: string, color: string, dash: number[], width: number) => {
      const tw = ctx.measureText(label).width;
      if (lx + 28 + tw > w - 8) {
        lx = pad.l + 8;
        ly += 16;
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      ctx.beginPath();
      ctx.moveTo(lx, ly - 3.5);
      ctx.lineTo(lx + 20, ly - 3.5);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = color === tokens.ruleStrong ? tokens.ink3 : color;
      ctx.fillText(label, lx + 26, ly);
      lx += 26 + tw + 18;
    };
    item(`LAYERED · ${stack.length}`, tokens.ink, [], 1.75);
    item("SINGLE", tokens.mark, [6, 4], 1.5);
    if (stack.length > 1) item("EACH LAYER ALONE", tokens.ruleStrong, [], 1);
  }, [size, tokens, stack, fLayered, fSingle, reachL, reachS, edgeL, edgeS, deep]);

  const copiedTimer = useRef(0);
  useEffect(() => () => clearTimeout(copiedTimer.current), []);
  const code = useRef<HTMLElement>(null);
  const copy = () => {
    const done = () => {
      setCopied(true);
      clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopied(false), 1600);
    };
    const select = () => {
      const node = code.current;
      const sel = getSelection();
      if (!node || !sel) return;
      const r = document.createRange();
      r.selectNodeContents(node);
      sel.removeAllRanges();
      sel.addRange(r);
    };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, select);
    else select();
  };

  const kindLabel = easeOptions.find((o) => o.value === kind)!.label.toLowerCase();

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="grid divide-y divide-rule sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          <Specimen title={`Layered · ${n} ${n === 1 ? "layer" : "layers"} · ${kindLabel.split(" (")[0]}`} ls={stack} reachPx={reachL} />
          <Specimen title={`Single box-shadow · 0 ${y}px ${blur}px`} ls={single} reachPx={reachS} />
        </div>
        <div className="border-t border-rule">
          <canvas
            ref={canvas}
            className="block h-[clamp(15rem,36vw,20rem)] w-full"
            role="img"
            aria-label={`Shadow opacity against distance below the card's bottom edge. Layered: ${pct(edgeL)} at the edge, under 2% after ${pxs(reachL)}. Single: ${pct(edgeS)} at the edge, under 2% after ${pxs(reachS)}.`}
          />
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Opacity along the card&apos;s centre line (the dashed line above), from the box-shadow blur definition: a Gaussian with a standard deviation of half the blur
          {tokens?.night ? ". The specimens stay on day paper at night: on a dark page a dark shadow all but disappears." : ""}
        </figcaption>
      </figure>

      <Controls label="Shadow">
        <Slider label="Layers" value={n} min={1} max={10} onChange={setN} />
        <Select label="Curve" value={kind} options={easeOptions} onChange={setKind} />
        <Slider label="Largest offset" value={y} min={0} max={48} onChange={setY} format={(v) => `${v} px`} />
        <Slider label="Largest blur" value={blur} min={0} max={96} step={2} onChange={setBlur} format={(v) => `${v} px`} />
        <Slider label="Opacity" value={opacity} min={0.05} max={0.5} step={0.01} onChange={setOpacity} format={(v) => v.toFixed(2)} />
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Each layer" value={`${stack[0]!.alpha} opacity`} />
        <Readout label="At the edge" value={<Pair a={pct(edgeL)} b={pct(edgeS)} />} />
        <Readout label="Under 2% after" value={<Pair a={pxs(reachL)} b={pxs(reachS)} />} />
        <Readout label="Fully overlapped" value={pct(deep)} />
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div className="min-w-0 space-y-3">
          <p className="t-meta text-ink-3">The layers</p>
          <table className="t-mono w-full border-collapse text-left tabular-nums">
            <thead>
              <tr className="t-meta text-ink-3">
                <th scope="col" className="pb-2 font-normal">
                  #
                </th>
                <th scope="col" className="pb-2 text-right font-normal">
                  Curve
                </th>
                <th scope="col" className="pb-2 text-right font-normal">
                  Offset
                </th>
                <th scope="col" className="pb-2 text-right font-normal">
                  Blur
                </th>
                <th scope="col" className="pb-2 text-right font-normal">
                  Opacity
                </th>
              </tr>
            </thead>
            <tbody>
              {stack.map((l, i) => (
                <tr key={i} className="border-t border-rule">
                  <td className="py-1.5 text-ink-3">{i + 1}</td>
                  <td className="py-1.5 text-right text-ink-2">{ease(kind, i + 1, n).toFixed(3)}</td>
                  <td className="py-1.5 text-right text-ink">{l.y} px</td>
                  <td className="py-1.5 text-right text-ink">{l.blur} px</td>
                  <td className="py-1.5 text-right text-ink">{l.alpha}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="min-w-0 space-y-3">
          <div className="flex items-end justify-between gap-4">
            <p className="t-meta text-ink-3">The CSS, layered</p>
            <div className="flex items-center gap-3">
              <span className="t-meta text-mark" aria-live="polite">
                {copied ? "Copied" : ""}
              </span>
              <Button onClick={copy}>Copy CSS</Button>
            </div>
          </div>
          <pre className="t-mono overflow-x-auto border border-rule bg-paper-2 p-4 leading-relaxed text-ink">
            <code ref={code}>{text}</code>
          </pre>
          <p className="t-mono text-[0.75rem] text-ink-3">Single, for comparison: box-shadow: {shadowOf(single[0]!)};</p>
        </div>
      </div>
    </div>
  );
}
