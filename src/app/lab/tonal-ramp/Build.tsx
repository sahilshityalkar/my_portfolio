"use client";

import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from "react";
import { useCanvasSize, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import {
  GREY,
  NAMES,
  baseShare,
  buildRamp,
  cut,
  hex,
  matrix,
  maxChroma,
  oklchCss,
  parseDirect,
  rgb8ToOklch,
  ruleChroma,
  stepsApart,
  toRgb8,
  type ChromaRule,
  type RampInput,
  type Spacing,
  type Step,
  type Vec3,
} from "./ramp";

const PRESETS = [
  { value: "pencil", label: "This site's pencil", hex: "#a8402a" },
  { value: "blue", label: "Sample blue", hex: "#2f6fb0" },
  { value: "yellow", label: "Sample yellow", hex: "#e3b505" },
  { value: "green", label: "Sample green", hex: "#2e8b57" },
  { value: "grey", label: "Neutral grey", hex: "#777777" },
] as const;
type PresetKey = (typeof PRESETS)[number]["value"] | "custom";
const presetOptions: { value: PresetKey; label: string }[] = [...PRESETS.map((p) => ({ value: p.value as PresetKey, label: p.label })), { value: "custom", label: "Your own colour" }];

const spacingOptions = [
  { value: "lightness", label: "Even lightness" },
  { value: "contrast", label: "Even contrast" },
] as const satisfies readonly { value: Spacing; label: string }[];
const ruleOptions = [
  { value: "share", label: "Same share of the gamut" },
  { value: "hold", label: "Hold the base chroma" },
] as const satisfies readonly { value: ChromaRule; label: string }[];
type Threshold = "3" | "4.5" | "7";
const thresholdOptions = [
  { value: "3", label: "3:1 large text" },
  { value: "4.5", label: "4.5:1 body text" },
  { value: "7", label: "7:1 AAA body text" },
] as const satisfies readonly { value: Threshold; label: string }[];

const PAIRS = (NAMES.length * (NAMES.length - 1)) / 2;
const PAD = { l: 44, r: 14, t: 26, b: 34 };

/**
 * Any CSS colour: hex and oklch() are read directly; anything else the
 * browser understands is painted into a one-pixel canvas and read back as
 * sRGB. The canvas is asked from two starting colours, so a value it rejects
 * (it keeps the previous fill) is caught.
 */
let probe: CanvasRenderingContext2D | null = null;
function parseColour(s: string): Vec3 | null {
  const direct = parseDirect(s);
  if (direct) return direct;
  const v = s.trim();
  if (typeof document === "undefined" || !v || !CSS.supports("color", v) || /currentcolor|var\(|^(inherit|initial|unset|revert|revert-layer|transparent)$/i.test(v)) return null;
  if (!probe) {
    const c = document.createElement("canvas");
    c.width = c.height = 1;
    probe = c.getContext("2d", { willReadFrequently: true });
  }
  if (!probe) return null;
  probe.fillStyle = "#000";
  probe.fillStyle = v;
  const a = probe.fillStyle;
  probe.fillStyle = "#fff";
  probe.fillStyle = v;
  if (probe.fillStyle !== a) return null;
  probe.clearRect(0, 0, 1, 1);
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
  return rgb8ToOklch([r!, g!, b!]);
}

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

function ColourField({ value, draft, onDraft, onPick }: { value: Vec3; draft: string; onDraft: (s: string) => void; onPick: (hex: string) => void }) {
  const id = useId();
  const valid = !!parseColour(draft);
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="t-meta text-ink-3">
        Base colour
      </label>
      <div className="flex gap-2">
        <input
          type="color"
          aria-label="Base colour, picker"
          value={hex(toRgb8(...value))}
          onChange={(e) => onPick(e.target.value)}
          className="h-9 w-10 shrink-0 cursor-pointer border border-(--rule-strong) bg-paper p-0.5"
        />
        <input
          id={id}
          type="text"
          spellCheck={false}
          autoComplete="off"
          value={draft}
          aria-invalid={!valid}
          aria-describedby={valid ? undefined : `${id}-err`}
          onChange={(e: ChangeEvent<HTMLInputElement>) => onDraft(e.target.value)}
          className="t-mono h-9 w-44 max-w-[calc(100vw-6rem)] border border-(--rule-strong) bg-paper px-2 text-ink aria-invalid:border-mark"
        />
      </div>
      {valid ? null : (
        <span id={`${id}-err`} className="t-meta text-mark">
          Not a colour
        </span>
      )}
    </div>
  );
}

/** The chroma and lightness plane at the ramp's hue: the gamut edges, the rule, the ten steps and the base. */
function drawPlane(ctx: CanvasRenderingContext2D, w: number, h: number, t: Tokens, steps: Step[], input: RampInput) {
  ctx.clearRect(0, 0, w, h);
  const [bL, bC, bH] = input.base;
  const grey = bC < GREY;
  const H = grey ? 0 : bH;
  const pw = w - PAD.l - PAD.r;
  const ph = h - PAD.t - PAD.b;
  const N = 160;
  const srgb: number[] = [];
  const p3: number[] = [];
  for (let i = 0; i <= N; i++) {
    srgb.push(grey ? 0 : maxChroma(i / N, H, "srgb"));
    p3.push(grey ? 0 : maxChroma(i / N, H, "p3"));
  }
  const top = Math.max(...p3, bC, 0.04);
  const cStep = top > 0.2 ? 0.1 : top > 0.08 ? 0.05 : 0.02;
  const cMax = Math.ceil((top * 1.08) / cStep) * cStep;
  const X = (L: number) => PAD.l + L * pw;
  const Y = (C: number) => PAD.t + (1 - C / cMax) * ph;

  ctx.font = `10px ${t.mono}`;
  ctx.lineWidth = 1;
  // grid: lightness every 0.1, chroma every cStep
  ctx.strokeStyle = t.rule;
  ctx.fillStyle = t.ink3;
  ctx.textAlign = "center";
  for (let i = 0; i <= 10; i++) {
    const x = Math.round(X(i / 10)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, PAD.t);
    ctx.lineTo(x, PAD.t + ph);
    ctx.stroke();
    if (i % 2 === 0 || pw > 420) ctx.fillText((i / 10).toFixed(1), x, PAD.t + ph + 14);
  }
  ctx.textAlign = "right";
  for (let c = 0; c <= cMax + 1e-9; c += cStep) {
    const y = Math.round(Y(c)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(PAD.l, y);
    ctx.lineTo(PAD.l + pw, y);
    ctx.stroke();
    ctx.fillText(c.toFixed(2), PAD.l - 6, y + 3);
  }
  ctx.textAlign = "right";
  ctx.fillText("LIGHTNESS L", PAD.l + pw, h - 4);
  ctx.textAlign = "left";
  ctx.fillText("CHROMA C", 6, 12);
  ctx.textAlign = "right";
  ctx.fillText(grey ? "NO HUE · GREY" : `HUE ${H.toFixed(1)}°`, PAD.l + pw, 12);

  // the sRGB gamut, shaded, and the wider P3 edge dashed
  if (!grey) {
    ctx.beginPath();
    ctx.moveTo(X(0), Y(0));
    srgb.forEach((c, i) => ctx.lineTo(X(i / N), Y(c)));
    ctx.lineTo(X(1), Y(0));
    ctx.closePath();
    ctx.fillStyle = t.rule;
    ctx.fill();
    ctx.strokeStyle = t.ink2;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    srgb.forEach((c, i) => (i ? ctx.lineTo(X(i / N), Y(c)) : ctx.moveTo(X(0), Y(c))));
    ctx.stroke();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = t.ink3;
    ctx.lineWidth = 1;
    ctx.beginPath();
    p3.forEach((c, i) => (i ? ctx.lineTo(X(i / N), Y(c)) : ctx.moveTo(X(0), Y(c))));
    ctx.stroke();
    ctx.setLineDash([]);
    // edge labels at the cusps
    const peak = (a: number[]) => a.reduce((b, c, i) => (c > a[b]! ? i : b), 0);
    const ps = peak(srgb);
    const pp = peak(p3);
    ctx.font = `9px ${t.mono}`;
    // sRGB is named inside its own area, under the cusp, clear of the steps
    ctx.textAlign = "center";
    ctx.fillStyle = t.ink2;
    const sw = ctx.measureText("sRGB GAMUT").width;
    ctx.fillText("sRGB GAMUT", Math.min(PAD.l + pw - sw / 2 - 4, Math.max(PAD.l + sw / 2 + 4, X(ps / N))), PAD.t + ph - 6);
    // P3 is named halfway up its rising edge, outside both gamuts, where neither the steps nor the base sit
    const pi = Math.round(pp / 2);
    ctx.fillStyle = t.ink3;
    ctx.textAlign = "right";
    ctx.fillText("P3", X(pi / N) - 5, Y(p3[pi]!) - 4);

    // the rule: what each step asks for before the gamut answers
    const share = baseShare(input.base);
    ctx.strokeStyle = t.ink;
    ctx.lineWidth = 1;
    ctx.setLineDash([1, 3]);
    ctx.beginPath();
    for (let i = 0; i <= N; i++) {
      const L = input.darkest + ((input.lightest - input.darkest) * i) / N;
      const c = Math.min(cMax, ruleChroma(L, input, share));
      if (i) ctx.lineTo(X(L), Y(c));
      else ctx.moveTo(X(L), Y(c));
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // the ramp: a thin line through the steps, each step a dot in its own colour
  ctx.strokeStyle = t.ink;
  ctx.lineWidth = 1;
  ctx.beginPath();
  steps.forEach((s, i) => (i ? ctx.lineTo(X(s.L), Y(s.C)) : ctx.moveTo(X(s.L), Y(s.C))));
  ctx.stroke();
  ctx.font = `9px ${t.mono}`;
  ctx.textAlign = "center";
  let lastX = Infinity;
  let lastUp = false;
  steps.forEach((s) => {
    const x = X(s.L);
    const y = Y(s.C);
    // drop line to the lightness axis
    ctx.strokeStyle = t.rule;
    ctx.beginPath();
    ctx.moveTo(Math.round(x) + 0.5, y + 5);
    ctx.lineTo(Math.round(x) + 0.5, PAD.t + ph);
    ctx.stroke();
    ctx.fillStyle = s.hex;
    ctx.strokeStyle = t.ink;
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // labels alternate above and below when neighbours crowd
    const crowded = Math.abs(lastX - x) < 22;
    // a label that would sit on the base's cross goes under its dot instead
    const onBase = Math.abs(x - X(bL)) < 16 && Math.abs(y - 12 - Y(Math.min(bC, cMax))) < 10;
    const up = crowded ? !lastUp : !onBase;
    ctx.fillStyle = t.ink;
    ctx.fillText(String(s.name), x, up ? y - 9 : y + 16);
    lastX = x;
    lastUp = up;
  });

  // the base colour: the pencil's cross, named in a legend with the rule
  const cross = (x: number, y: number, r: number) => {
    ctx.strokeStyle = t.mark;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x - r, y - r);
    ctx.lineTo(x + r, y + r);
    ctx.moveTo(x + r, y - r);
    ctx.lineTo(x - r, y + r);
    ctx.stroke();
  };
  cross(X(bL), Y(Math.min(bC, cMax)), 6);
  ctx.font = `10px ${t.mono}`;
  ctx.textAlign = "left";
  const lx = PAD.l + 10;
  const ly = PAD.t + 14;
  cross(lx + 4, ly - 3.5, 4);
  ctx.fillStyle = t.mark;
  ctx.fillText("BASE", lx + 14, ly);
  if (!grey) {
    const rx = lx + 14 + ctx.measureText("BASE").width + 14;
    ctx.strokeStyle = t.ink;
    ctx.lineWidth = 1;
    ctx.setLineDash([1, 3]);
    ctx.beginPath();
    ctx.moveTo(rx, ly - 3.5);
    ctx.lineTo(rx + 18, ly - 3.5);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = t.ink2;
    ctx.fillText("RULE", rx + 24, ly);
  }
}

export default function Build() {
  const [preset, setPreset] = useState<PresetKey>("pencil");
  const [base, setBase] = useState<Vec3>(() => parseDirect(PRESETS[0].hex)!);
  const [draft, setDraft] = useState<string>(PRESETS[0].hex);
  const [lightest, setLightest] = useState(0.97);
  const [darkest, setDarkest] = useState(0.25);
  const [spacing, setSpacing] = useState<Spacing>("lightness");
  const [rule, setRule] = useState<ChromaRule>("share");
  const [threshold, setThreshold] = useState<Threshold>("4.5");
  const [copied, setCopied] = useState(false);
  const tokens = useTokens();

  const input = useMemo<RampInput>(() => ({ base, lightest, darkest, rule, spacing }), [base, lightest, darkest, rule, spacing]);
  const steps = useMemo(() => buildRamp(input), [input]);
  const m = useMemo(() => matrix(steps), [steps]);
  const th = Number(threshold);
  const apart = stepsApart(m, th);
  let passing = 0;
  for (let i = 0; i < m.length; i++) for (let j = i + 1; j < m.length; j++) if (m[i]![j]! >= th) passing++;
  const neighbours = steps.slice(1).map((_, i) => m[i]![i + 1]!);
  const grey = base[1] < GREY;
  const nearest = steps.reduce((b, s, i) => (Math.abs(s.L - base[0]) < Math.abs(steps[b]!.L - base[0]) ? i : b), 0);
  const limited = steps.filter((s) => s.limited).length;
  const outside = !grey && base[1] > maxChroma(base[0], base[2]) + 5e-4;

  const css = `:root {\n${steps.map((s) => `  --tone-${s.name}: ${oklchCss(s)}; /* ${s.hex} */`).join("\n")}\n}`;

  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !size || !tokens) return;
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    drawPlane(ctx, size.w, size.h, tokens, steps, input);
  }, [size, tokens, steps, input]);

  const choose = (k: PresetKey) => {
    setPreset(k);
    const p = PRESETS.find((x) => x.value === k);
    if (!p) return;
    setBase(parseDirect(p.hex)!);
    setDraft(p.hex);
  };
  const edit = (s: string) => {
    setDraft(s);
    const c = parseColour(s);
    if (!c) return;
    setBase(c);
    setPreset("custom");
  };
  const pick = (h: string) => {
    setDraft(h);
    setBase(parseDirect(h)!);
    setPreset("custom");
  };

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
      if (el) getSelection()?.selectAllChildren(el);
    };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(css).then(done, select);
    else select();
  };

  const label = `Chroma against lightness at ${grey ? "no hue, a grey ramp" : `hue ${base[2].toFixed(1)} degrees`}. The sRGB gamut edge is drawn solid, the Display P3 edge dashed. The ten steps: ${steps
    .map((s) => `${s.name} at L ${pct(s.L)}, C ${s.C.toFixed(3)}`)
    .join("; ")}. The base colour, L ${pct(base[0])}, C ${base[1].toFixed(3)}, is marked with a cross.`;

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <ol aria-label="The ten steps" className="grid grid-cols-10 border-b border-rule">
          {steps.map((s, i) => (
            <li key={s.name} className={`min-w-0 ${i ? "border-l border-rule" : ""}`}>
              <div className="h-12 sm:h-16" style={{ background: s.hex }} />
              <div className="space-y-0.5 px-0.5 py-2 text-center sm:px-1.5 sm:text-left">
                <p className={`t-meta ${i === nearest ? "text-mark" : "text-ink"}`}>{s.name}</p>
                <p className="font-mono text-[10px] leading-tight tabular-nums text-ink-2">
                  <span className="sr-only">L </span>
                  {(s.L * 100).toFixed(1)}
                </p>
                <p className="hidden font-mono text-[10px] leading-tight tabular-nums text-ink-3 md:block">
                  <span className="sr-only">C </span>
                  {s.C.toFixed(3)}
                </p>
                <p className="hidden font-mono text-[10px] leading-tight text-ink-3 lg:block">{s.hex}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="grid lg:grid-cols-2">
          <canvas ref={canvas} role="img" aria-label={label} className="block h-[clamp(15rem,40vw,24rem)] w-full border-b border-rule lg:h-full lg:min-h-[22rem] lg:border-b-0 lg:border-r" />
          <div className="p-3 sm:p-4">
            <p className="t-meta mb-2 text-ink-3" id="matrix-key">
              Row: background · column: text · filled where the pair reaches {threshold}:1
            </p>
            <table aria-describedby="matrix-key" className="w-full table-fixed border-collapse font-mono text-[10px] tabular-nums sm:text-[11px]">
              <caption className="sr-only">WCAG 2 contrast ratio of every pair of steps, cut to one decimal</caption>
              <thead>
                <tr>
                  <td className="h-6" />
                  {steps.map((s) => (
                    <th key={s.name} scope="col" className="h-6 text-center font-normal text-ink-3">
                      {s.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {steps.map((row, i) => (
                  <tr key={row.name}>
                    <th scope="row" className="pr-1 text-right font-normal text-ink-3">
                      {row.name}
                    </th>
                    {steps.map((col, j) => {
                      const r = m[i]![j]!;
                      if (i === j)
                        return (
                          <td key={col.name} className="h-6 border border-rule text-center text-ink-3 sm:h-7" aria-label="the same step">
                            ·
                          </td>
                        );
                      const ok = r >= th;
                      return (
                        <td
                          key={col.name}
                          className={`h-6 border border-rule text-center sm:h-7 ${ok ? "" : "text-ink-3"}`}
                          style={ok ? { background: row.hex, color: col.hex } : undefined}
                        >
                          {cut(r)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Chroma against lightness at the base hue: sRGB edge solid, P3 dashed, the chroma rule dotted · WCAG 2 contrast of every pair, cut not rounded
        </figcaption>
      </figure>

      <Controls label="Ramp">
        <Select label="Sample colour" value={preset} options={presetOptions} onChange={choose} />
        <ColourField value={base} draft={draft} onDraft={edit} onPick={pick} />
        <Slider label="Lightest L" value={lightest} min={0.85} max={0.99} step={0.005} onChange={setLightest} format={pct} />
        <Slider label="Darkest L" value={darkest} min={0.1} max={0.5} step={0.005} onChange={setDarkest} format={pct} />
        <Select label="Spacing" value={spacing} options={spacingOptions} onChange={setSpacing} />
        <Select label="Chroma" value={rule} options={ruleOptions} onChange={setRule} />
        <Select label="Fill cells from" value={threshold} options={thresholdOptions} onChange={setThreshold} />
      </Controls>
      <Hint>
        Type any CSS colour: hex, rgb(), hsl(), oklch() or a name.{" "}
        {outside ? "This base lies outside sRGB, so the ramp takes the gamut's full chroma." : "The step nearest the base is marked in the strip."}
      </Hint>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3">
        <Readout label={`Every pair at ${threshold}:1`} value={apart === null ? "Never: the ends fall short" : `${apart} or more steps apart`} live />
        <Readout label={`Pairs at ${threshold}:1 or more`} value={`${passing} of ${PAIRS}`} />
        <Readout label="Neighbours" value={`${cut(Math.min(...neighbours))} to ${cut(Math.max(...neighbours))}:1`} />
        <Readout label="Hue" value={grey ? "None, a grey" : `${steps[0]!.H.toFixed(1)}°`} />
        <Readout label="Base nearest" value={`${steps[nearest]!.name} · ΔL ${Math.abs(steps[nearest]!.L - base[0]).toFixed(3)}`} />
        <Readout label="Chroma cut by gamut" value={`${limited} of ${steps.length} steps`} />
      </div>

      <div className="space-y-3">
        <p className="t-meta text-ink-3">CSS custom properties</p>
        <pre className="t-mono overflow-x-auto whitespace-pre-wrap break-words border border-rule bg-paper-2 px-3 py-2.5 text-ink">
          <code ref={code}>{css}</code>
        </pre>
        <div className="flex items-center gap-3">
          <Button onClick={copy}>Copy CSS</Button>
          <span className="t-meta text-mark" aria-live="polite">
            {copied ? "Copied" : ""}
          </span>
        </div>
      </div>
    </div>
  );
}
