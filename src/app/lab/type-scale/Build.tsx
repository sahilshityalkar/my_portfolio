"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useCanvasSize, useTokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";

const REM = 16; // px in one rem, the browser default the CSS assumes

const named = [
  { value: "1.067", label: "Minor second, 1.067" },
  { value: "1.125", label: "Major second, 1.125" },
  { value: "1.2", label: "Minor third, 1.2" },
  { value: "1.25", label: "Major third, 1.25" },
  { value: "1.333", label: "Perfect fourth, 1.333" },
  { value: "1.414", label: "Augmented fourth, 1.414" },
  { value: "1.5", label: "Perfect fifth, 1.5" },
  { value: "1.618", label: "Golden ratio, 1.618" },
] as const;
type RatioName = (typeof named)[number]["value"] | "custom";
const ratioOptions = [...named, { value: "custom", label: "Custom" }] as const satisfies readonly { value: RatioName; label: string }[];

type Mode = "values" | "pow";
const modeOptions = [
  { value: "values", label: "Computed values" },
  { value: "pow", label: "With pow()" },
] as const satisfies readonly { value: Mode; label: string }[];

/** A number to at most four decimals, trailing zeros dropped. */
const n4 = (v: number) => String(Number(v.toFixed(4)));
const name = (i: number) => `--step-${i}`; // --step--1 for -1, as Utopia writes it
const signed = (i: number) => (i > 0 ? `+${i}` : i < 0 ? `−${-i}` : "0");

/** What each step is usually for, set at that step's size. */
function sampleFor(i: number) {
  if (i === 0)
    return "Body text sets the base. Every other size is the base times the ratio, raised to the number of the step, so neighbouring sizes always differ by the same proportion.";
  return (
    {
      6: "Poster",
      5: "Display type",
      4: "A page title",
      3: "A section heading",
      2: "A subheading, two steps up",
      1: "A lead paragraph or a small heading, one step above the body",
      [-1]: "Captions and labels, one step down by the same ratio.",
      [-2]: "Footnotes and fine print, two steps down.",
      [-3]: "Three steps down: with a large ratio this is often too small to read.",
    } as Record<number, string>
  )[i];
}

export default function Build() {
  const [base, setBase] = useState(16);
  const [ratio, setRatio] = useState(1.25);
  const [up, setUp] = useState(5);
  const [down, setDown] = useState(2);
  const [mode, setMode] = useState<Mode>("values");
  const [powOk, setPowOk] = useState(true);
  const [customPicked, setCustomPicked] = useState(false); // Custom chosen in the select, even on a named ratio
  const [copied, setCopied] = useState(false);
  const tokens = useTokens();

  useEffect(() => {
    const id = requestAnimationFrame(() => setPowOk(CSS.supports("width", "calc(1px * pow(2, 2))")));
    return () => cancelAnimationFrame(id);
  }, []);

  const namedHere = named.find((n) => Math.abs(Number(n.value) - ratio) < 1e-9)?.value;
  const preset: RatioName = customPicked || !namedHere ? "custom" : namedHere;
  const choose = (v: RatioName) => {
    setCustomPicked(v === "custom");
    if (v !== "custom") setRatio(Number(v));
  };
  const slide = (v: number) => {
    setCustomPicked(true);
    setRatio(v);
  };

  // the scale, from the top step down
  const steps = useMemo(() => {
    const out: { i: number; px: number }[] = [];
    for (let i = up; i >= -down; i--) out.push({ i, px: base * ratio ** i });
    return out;
  }, [base, ratio, up, down]);
  const largest = steps[0]!.px;
  const smallest = steps[steps.length - 1]!.px;
  const perDouble = Math.log(2) / Math.log(ratio);
  const gaps = steps.slice(0, -1).map((s, k) => s.px - steps[k + 1]!.px);

  // the CSS: one custom property per step, in either form
  const decls = useMemo(() => {
    const d: [string, string][] = [];
    if (mode === "values") {
      for (const { i, px } of [...steps].reverse()) d.push([name(i), `${n4(px / REM)}rem`]);
      return d;
    }
    // the two numbers first, then every step written from them
    d.push(["--ratio", n4(ratio)], ["--step-0", `${n4(base / REM)}rem`]);
    for (const { i } of [...steps].reverse()) {
      if (i === 0) continue;
      d.push([name(i), i === 1 ? "calc(var(--step-0) * var(--ratio))" : `calc(var(--step-0) * pow(var(--ratio), ${i}))`]);
    }
    return d;
  }, [steps, mode, ratio, base]);
  const css = `:root {\n${decls.map(([k, v]) => `  ${k}: ${v};`).join("\n")}\n}`;
  // the specimen is set with exactly these declarations
  const vars = Object.fromEntries(decls) as CSSProperties;

  // the rulers
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useCanvasSize(canvas);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !box || !tokens) return;
    const t = tokens;
    const { w, h, dpr } = box;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const snap = (v: number) => (Math.round(v * dpr) + 0.5) / dpr;
    ctx.font = `10px ${t.mono}`;
    ctx.lineWidth = 1;
    const narrow = w < 520;
    const x0 = narrow ? 16 : 28;
    const x1 = w - (narrow ? 22 : 34);
    const yLin = 58;
    const yLog = h - 58;

    // the linear rule: 0 to a round number past the largest size
    const unit = [5, 10, 20, 25, 50, 100].find((u) => largest / u <= (narrow ? 5 : 10)) ?? 100;
    const linTop = Math.ceil((largest * 1.04) / unit) * unit;
    const LX = (px: number) => x0 + (px / linTop) * (x1 - x0);
    // the logarithmic rule: equal ratios at equal distances
    const lo = Math.log2(smallest) - 0.25 * Math.log2(ratio) - 0.05;
    const hi = Math.log2(largest) + 0.25 * Math.log2(ratio) + 0.05;
    const GX = (px: number) => x0 + ((Math.log2(px) - lo) / (hi - lo)) * (x1 - x0);

    // rule lines and their names
    ctx.strokeStyle = t.ruleStrong;
    ctx.beginPath();
    ctx.moveTo(x0, snap(yLin));
    ctx.lineTo(x1, snap(yLin));
    ctx.moveTo(x0, snap(yLog));
    ctx.lineTo(x1, snap(yLog));
    ctx.stroke();
    ctx.fillStyle = t.ink3;
    ctx.textAlign = "left";
    ctx.fillText("LINEAR, PX", x0, 14);
    ctx.fillText(`LOGARITHMIC · EVERY STEP ×${n4(ratio)}`, x0, h - 8);

    // px ticks under the linear rule
    ctx.textAlign = "center";
    ctx.beginPath();
    for (let v = 0; v <= linTop + 1e-9; v += unit) {
      ctx.moveTo(snap(LX(v)), yLin);
      ctx.lineTo(snap(LX(v)), yLin + 4);
    }
    ctx.stroke();
    for (let v = 0; v <= linTop + 1e-9; v += unit) ctx.fillText(String(v), LX(v), yLin + 16);

    // doublings of the base on the logarithmic rule
    for (let k = -4; k <= 6; k++) {
      const px = base * 2 ** k;
      if (k === 0 || Math.log2(px) < lo || Math.log2(px) > hi) continue;
      const x = snap(GX(px));
      ctx.strokeStyle = t.ink3;
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      ctx.moveTo(x, yLog - 22);
      ctx.lineTo(x, yLog + 8);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = t.ink3;
      ctx.fillText(k > 0 ? `×${2 ** k}` : `÷${2 ** -k}`, x, yLog - 26);
    }

    // each step: a tick on both rules and the line that joins them
    let lastLin = Infinity;
    let lastLog = Infinity;
    for (const { i, px } of steps) {
      const a = LX(px);
      const g = GX(px);
      const col = i === 0 ? t.mark : t.ink;
      ctx.strokeStyle = i === 0 ? t.mark : t.ruleStrong;
      ctx.beginPath();
      ctx.moveTo(a, yLin);
      ctx.lineTo(g, yLog);
      ctx.stroke();
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(snap(a), yLin - 9);
      ctx.lineTo(snap(a), yLin);
      ctx.moveTo(snap(g), yLog);
      ctx.lineTo(snap(g), yLog + 9);
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.fillStyle = col;
      // the steps run from the largest down: label a tick only when it clears the last label
      const s = signed(i);
      const sw = ctx.measureText(s).width;
      if (lastLin - a > sw + 4) {
        ctx.fillText(s, a, yLin - 14);
        lastLin = a - sw / 2;
      }
      const pxl = px.toFixed(px < 100 ? 1 : 0);
      const pw = ctx.measureText(pxl).width;
      if (lastLog - g > pw / 2 + 6) {
        ctx.fillText(pxl, g, yLog + 21);
        lastLog = g - pw / 2;
      }
    }
  }, [box, tokens, steps, base, ratio, largest, smallest]);

  // copying
  const code = useRef<HTMLElement>(null);
  const copiedTimer = useRef(0);
  useEffect(() => () => clearTimeout(copiedTimer.current), []);
  const copy = () => {
    const done = () => {
      setCopied(true);
      clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopied(false), 1600);
    };
    const select = () => {
      const el = code.current;
      const sel = getSelection();
      if (!el || !sel) return;
      const r = document.createRange();
      r.selectNodeContents(el);
      sel.removeAllRanges();
      sel.addRange(r);
    };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(css).then(done, select);
    else select();
  };

  const label = `Two rules. On the linear one, in px, the steps ${steps
    .map((s) => s.px.toFixed(1))
    .reverse()
    .join(", ")} spread further apart as they grow. On the logarithmic one they sit at equal distances, ${perDouble.toFixed(2)} steps to each doubling.`;

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <canvas ref={canvas} className="block h-56 w-full" role="img" aria-label={label} />
        <div className="border-t border-rule" style={vars}>
          {steps.map(({ i, px }) => (
            <div key={i} className="grid gap-x-6 gap-y-1 border-b border-rule px-4 py-4 last:border-b-0 sm:grid-cols-[13rem_minmax(0,1fr)] sm:items-baseline sm:px-6">
              <p className={`t-meta whitespace-nowrap tabular-nums ${i === 0 ? "text-mark" : "text-ink-3"}`}>
                <span className="inline-block w-8">{signed(i)}</span>
                {px.toFixed(2)} px · {n4(px / REM)}rem
              </p>
              <p
                className={`min-w-0 overflow-hidden font-serif text-ink [overflow-wrap:anywhere] ${i > 0 ? "leading-[1.12] tracking-[-0.01em]" : "max-w-[62ch] leading-normal"}`}
                style={{ fontSize: `var(${name(i)})` }}
              >
                {sampleFor(i)}
              </p>
            </div>
          ))}
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3 sm:px-6">
          Specimen set with the custom properties below · 1rem = {REM} px · base in the pencil
        </figcaption>
      </figure>

      <div className="space-y-4">
        <Controls label="Type scale">
          <Slider label="Base" value={base} min={12} max={24} onChange={setBase} format={(v) => `${v} px`} />
          <Select label="Interval" value={preset} options={ratioOptions} onChange={choose} />
          <Slider label="Ratio" value={ratio} min={1.05} max={1.618} step={0.001} onChange={slide} format={(v) => n4(v)} />
          <Slider label="Steps up" value={up} min={1} max={6} onChange={setUp} width="w-32" />
          <Slider label="Steps down" value={down} min={0} max={3} onChange={setDown} width="w-32" />
        </Controls>
        <Hint>The named ratios are musical intervals: a perfect fifth is a string two thirds as long, a ratio of 1.5.</Hint>
      </div>

      <div className="grid gap-8 border-t border-rule pt-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <p className="t-meta text-ink-3">CSS custom properties</p>
            <Select label="Write as" value={mode} options={modeOptions} onChange={setMode} />
          </div>
          <pre className="t-mono overflow-x-auto whitespace-pre-wrap break-all border border-rule bg-paper-2 px-3 py-2.5 text-ink">
            <code ref={code}>{css}</code>
          </pre>
          <div className="flex items-center gap-3">
            <Button onClick={copy}>Copy CSS</Button>
            <span className="t-meta text-mark" aria-live="polite">
              {copied ? "Copied" : ""}
            </span>
          </div>
          {mode === "pow" && !powOk ? <p className="t-meta text-mark">This browser does not support pow(), so the specimen above falls back to its own font size.</p> : null}
        </div>
        <div className="grid content-start grid-cols-2 gap-x-6 gap-y-5">
          <Readout label="Largest" value={`${largest.toFixed(2)} px`} />
          <Readout label="Largest to smallest" value={`${(largest / smallest).toFixed(2)}×`} />
          <Readout label="Steps per doubling" value={perDouble.toFixed(2)} />
          <Readout label="Gap between steps" value={gaps.length ? `${Math.min(...gaps).toFixed(2)} to ${Math.max(...gaps).toFixed(2)} px` : "..."} />
        </div>
      </div>
    </div>
  );
}
