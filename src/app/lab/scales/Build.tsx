"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { clamp, useCanvasSize, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import { DAYS, decades, fmt, scales, series, shapeOptions, share, weeklyRate, whole, type Kind, type Scale, type Shape } from "./series";

const titles: Record<Kind, { name: string; formula: string }> = {
  linear: { name: "Linear", formula: "y ∝ v" },
  log: { name: "Log", formula: "y ∝ log v" },
  sqrt: { name: "Square root", formula: "y ∝ √v" },
};
const KINDS: Kind[] = ["linear", "log", "sqrt"];
const HALF = DAYS / 2 - 1;
const pct = (x: number) => `${Math.round(x * 100)}%`;
const PAD = { l: 34, r: 40, t: 30, b: 30 };

type PanelProps = {
  scale: Scale;
  bands: [number, number][];
  values: number[];
  day: number;
  rate: number;
  project: boolean;
  tokens: Tokens | null;
  onDay: (d: number) => void;
};

function Panel({ scale, bands, values, day, rate, project, tokens, onDay }: PanelProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens) return;
    const { w, h, dpr } = size;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const pw = w - PAD.l - PAD.r;
    const ph = h - PAD.t - PAD.b;
    const base = PAD.t + ph;
    const X = (d: number) => PAD.l + (d / (DAYS - 1)) * pw;
    const Y = (v: number) => base - scale.t(v) * ph;
    const px = (v: number) => Math.round(v) + 0.5;
    ctx.font = `10px ${tokens.mono}`;
    ctx.lineWidth = 1;

    // the decades, shaded in turn, each with its share of the height in the right margin
    bands.forEach(([a, b], i) => {
      const s = share(scale, a, b);
      const y0 = Y(Math.max(a, scale.lo || a));
      const y1 = Y(Math.min(b, scale.hi));
      if (i % 2 === 0) {
        ctx.fillStyle = tokens.ink3;
        ctx.globalAlpha = 0.08;
        ctx.fillRect(PAD.l, y1, pw, y0 - y1);
        ctx.globalAlpha = 1;
      }
      // a dimension bracket: ticks at both ends, a line between
      const x = PAD.l + pw + 8;
      ctx.strokeStyle = tokens.mark;
      ctx.beginPath();
      ctx.moveTo(x - 3, px(y0));
      ctx.lineTo(x + 3, px(y0));
      ctx.moveTo(x - 3, px(y1));
      ctx.lineTo(x + 3, px(y1));
      ctx.moveTo(px(x), y0);
      ctx.lineTo(px(x), y1);
      ctx.stroke();
      if (y0 - y1 >= 12) {
        ctx.fillStyle = tokens.mark;
        ctx.textAlign = "left";
        ctx.fillText(pct(s), x + 6, (y0 + y1) / 2 + 3);
      }
    });

    // value ticks, kept at least 14px apart, from the top down
    ctx.textAlign = "right";
    // the lowest tick always, then from the top down whatever leaves room
    const floor = scale.ticks[0]!;
    const kept = [floor];
    let last = -Infinity;
    for (const v of [...scale.ticks].reverse()) {
      const y = Y(v);
      if (v === floor || y - last < 14 || Y(floor) - y < 14) continue;
      kept.push(v);
      last = y;
    }
    for (const v of kept) {
      const y = Y(v);
      ctx.strokeStyle = tokens.rule;
      ctx.beginPath();
      ctx.moveTo(PAD.l - 4, px(y));
      ctx.lineTo(PAD.l + pw, px(y));
      ctx.stroke();
      ctx.fillStyle = tokens.ink3;
      ctx.fillText(fmt(v), PAD.l - 7, y + 3);
    }
    ctx.strokeStyle = tokens.ruleStrong;
    ctx.beginPath();
    for (const v of scale.minor) {
      const y = px(Y(v));
      ctx.moveTo(PAD.l - 3, y);
      ctx.lineTo(PAD.l, y);
    }
    ctx.moveTo(px(PAD.l), PAD.t);
    ctx.lineTo(px(PAD.l), base);
    ctx.moveTo(PAD.l, px(base));
    ctx.lineTo(PAD.l + pw, px(base));
    ctx.stroke();

    // days
    ctx.textAlign = "center";
    ctx.fillStyle = tokens.ink3;
    for (let d = 0; d < DAYS; d += 10) {
      const x = px(X(d));
      ctx.strokeStyle = tokens.ruleStrong;
      ctx.beginPath();
      ctx.moveTo(x, base);
      ctx.lineTo(x, base + 4);
      ctx.stroke();
      ctx.fillText(String(d), x, base + 15);
    }
    ctx.textAlign = "right";
    ctx.fillText("DAY", PAD.l + pw, h - 4);

    // title
    ctx.textAlign = "left";
    ctx.fillStyle = tokens.ink;
    ctx.fillText(titles[scale.kind].name.toUpperCase(), PAD.l, 16);
    ctx.textAlign = "right";
    ctx.fillStyle = tokens.ink3;
    ctx.fillText(titles[scale.kind].formula, PAD.l + pw, 16);

    ctx.save();
    ctx.beginPath();
    ctx.rect(PAD.l, PAD.t - 2, pw + 1, ph + 2);
    ctx.clip();
    // the rate at the cursor carried across every day: straight only on the log axis
    if (project) {
      ctx.strokeStyle = tokens.mark;
      ctx.lineWidth = 1.25;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      const vc = values[day]!;
      for (let i = 0; i <= 4 * (DAYS - 1); i++) {
        const d = i / 4;
        const v = vc * (1 + rate) ** (d - day);
        const y = clamp(Y(Math.max(v, scale.kind === "log" ? scale.lo / 10 : 0)), PAD.t - 50, base + 50);
        if (i) ctx.lineTo(X(d), y);
        else ctx.moveTo(X(d), y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // the series
    ctx.strokeStyle = tokens.ink;
    ctx.lineWidth = 1.5;
    ctx.lineJoin = "round";
    ctx.beginPath();
    values.forEach((v, d) => (d ? ctx.lineTo(X(d), Y(v)) : ctx.moveTo(X(d), Y(v))));
    ctx.stroke();
    ctx.restore();

    // the cursor
    const cx = px(X(day));
    const cy = Y(values[day]!);
    ctx.strokeStyle = tokens.mark;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, PAD.t);
    ctx.lineTo(cx, base);
    ctx.stroke();
    ctx.fillStyle = tokens.mark;
    ctx.strokeStyle = tokens.paper2;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fill();
    const label = whole(values[day]!);
    const lw = ctx.measureText(label).width;
    const right = cx + 8 + lw < PAD.l + pw;
    const ly = clamp(cy - 8, PAD.t + 10, base - 6);
    ctx.fillStyle = tokens.paper2;
    ctx.fillRect(right ? cx + 5 : cx - 9 - lw, ly - 9, lw + 4, 12);
    ctx.fillStyle = tokens.mark;
    ctx.textAlign = right ? "left" : "right";
    ctx.fillText(label, right ? cx + 7 : cx - 7, ly);
  }, [size, tokens, scale, bands, values, day, rate, project]);

  const dragging = useRef(false);
  const pick = (e: RPointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const d = ((e.clientX - r.left - PAD.l) / (r.width - PAD.l - PAD.r)) * (DAYS - 1);
    onDay(clamp(Math.round(d), 0, DAYS - 1));
  };

  const top = bands.at(-1)!;
  const first = scale.t(values[HALF]!) - scale.t(Math.max(values[0]!, scale.kind === "log" ? scale.lo : 0));
  return (
    <figure className="min-w-0 border-rule bg-paper-2 [&+&]:border-t md:[&+&]:border-l md:[&+&]:border-t-0">
      <canvas
        ref={canvas}
        className="block h-[clamp(15rem,26vw,22rem)] w-full touch-pan-y"
        role="img"
        aria-label={`${titles[scale.kind].name} axis from ${whole(scale.lo)} to ${whole(scale.hi)}. Day ${day}: ${whole(values[day]!)}. The decade ${fmt(top[0])} to ${fmt(top[1])} takes ${pct(share(scale, top[0], top[1]))} of the height; days 0 to ${HALF} climb ${pct(first)} of it.`}
        onPointerDown={(e) => {
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          pick(e);
        }}
        onPointerMove={(e) => dragging.current && pick(e)}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
      />
      <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
        Days 0 to {HALF} climb <span className="tabular-nums text-ink">{pct(first)}</span> of the height
      </figcaption>
    </figure>
  );
}

export default function Build() {
  const [shape, setShape] = useState<Shape>("two-rates");
  const [day, setDay] = useState(20);
  const [project, setProject] = useState(true);
  const tokens = useTokens();
  const values = useMemo(() => series(shape), [shape]);
  const sc = useMemo(() => scales(values), [values]);
  const rate = weeklyRate(values, day);
  const doubling = rate > 0 ? Math.log(2) / Math.log(1 + rate) : Infinity;
  const bands = useMemo(() => decades(sc.log), [sc]);

  return (
    <div className="space-y-8">
      <div className="grid border border-rule md:grid-cols-3">
        {KINDS.map((k) => (
          <Panel key={k} scale={sc[k]} bands={bands} values={values} day={day} rate={rate} project={project} tokens={tokens} onDay={setDay} />
        ))}
      </div>

      <Controls label="Scales">
        <Select label="Sample series" value={shape} options={shapeOptions} onChange={setShape} />
        <Slider label="Day" value={day} min={0} max={DAYS - 1} onChange={setDay} width="w-56" />
        <Button pressed={project} onClick={() => setProject((p) => !p)}>
          Project the rate
        </Button>
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Day" value={day} />
        <Readout label="Value" value={whole(values[day]!)} />
        <Readout label="Daily growth, 7 days" value={`${(rate * 100).toFixed(1)}%`} />
        <Readout label="Doubles in" value={Number.isFinite(doubling) ? `${doubling.toFixed(1)} days` : "never"} />
      </div>

      <div className="grid gap-8 lg:grid-cols-[3fr_2fr]">
        <table className="t-mono w-full border-collapse text-left tabular-nums">
          <caption className="t-meta pb-3 text-left text-ink-3">Share of the height each decade gets; linear and square root stop at their top value</caption>
          <thead>
            <tr className="t-meta text-ink-3">
              <th scope="col" className="border-b border-rule py-2 pr-3 font-normal">
                Values
              </th>
              {KINDS.map((k) => (
                <th key={k} scope="col" className={`border-b border-rule py-2 pr-3 text-right font-normal last:pr-0 ${k === "log" ? "text-mark" : ""}`}>
                  {titles[k].name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...bands].reverse().map(([a, b]) => (
              <tr key={a}>
                <th scope="row" className="t-meta border-b border-rule py-2 pr-3 font-normal text-ink-3">
                  {fmt(a)} to {fmt(b)}
                </th>
                {KINDS.map((k) => (
                  <td key={k} className="border-b border-rule py-2 pr-3 text-right text-ink last:pr-0">
                    {pct(share(sc[k], a, b))}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="space-y-3">
          <Hint>Drag across any panel or move the Day slider.</Hint>
          <p className="max-w-[48ch] text-pretty font-serif text-[1.0625rem] leading-relaxed text-ink-2">
            The dashed line carries the growth rate at the cursor across all sixty days. Only on the log axis is it straight, so only there does a change of rate show as a bend you can see.
          </p>
        </div>
      </div>
    </div>
  );
}
