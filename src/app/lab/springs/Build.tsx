"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Spring, springs, type SpringConfig } from "@/lib/spring";
import { useCanvasSize, useFrame, useReducedMotion, useTokens } from "@/lab/kit";
import { Button, Controls, Readout, Select, Slider } from "@/lab/ui";

const DURATION = 1.6; // seconds stepped for the per-frame drift readout

/** The plotted span: half as long again as the spring takes to rest, in 0.2 s steps, 0.6 to 3.2 s. */
const spanFor = (settle: number) => Math.min(3.2, Math.max(0.6, Math.ceil((settle * 1.5) / 0.2) * 0.2));
const RATES = [30, 60, 144] as const;

/** Not used on the site: stiff enough that stepping once per frame visibly drifts. */
const STIFF: Required<SpringConfig> = { stiffness: 600, damping: 24, mass: 1 };

type Preset = keyof typeof springs | "stiff" | "custom";
const presetOptions = [
  { value: "stiff", label: "Stiff (not used on this site)" },
  { value: "aperture", label: "Aperture (the lens opening)" },
  { value: "glass", label: "Glass (following the pointer)" },
  { value: "flood", label: "Flood (lens to full screen)" },
  { value: "custom", label: "Custom" },
] as const satisfies readonly { value: Preset; label: string }[];

/** The engine: a fresh Spring from 0 to 1, stepped at `hz` for `span` seconds. */
function engineTrace(cfg: SpringConfig, hz: number, span = DURATION) {
  const s = new Spring(0, cfg);
  s.target = 1;
  const pts: number[] = [0];
  for (let i = 1; i <= Math.round(span * hz); i++) {
    s.step(1 / hz);
    pts.push(s.value);
  }
  return pts;
}

/** The same spring advanced once per frame (no fixed sub-steps): what most hand-rolled loops do. */
function frameTrace(cfg: SpringConfig, hz: number, span = DURATION) {
  const { stiffness: k, damping: c, mass: m = 1 } = cfg;
  const dt = 1 / hz;
  let x = 0;
  let v = 0;
  const pts: number[] = [0];
  for (let i = 1; i <= Math.round(span * hz); i++) {
    v += ((-k * (x - 1) - c * v) / m) * dt;
    x += v * dt;
    pts.push(x);
  }
  return pts;
}

/** Overshoot and the time until the engine reports rest, measured by running it. */
function character(cfg: SpringConfig) {
  const s = new Spring(0, cfg);
  s.target = 1;
  let peak = 0;
  let t = 0;
  while (s.step(1 / 240) && t < 10) {
    t += 1 / 240;
    peak = Math.max(peak, s.value);
  }
  return { overshoot: Math.max(0, peak - 1), settle: t };
}

export default function Build() {
  const [preset, setPreset] = useState<Preset>("stiff");
  const [cfg, setCfg] = useState<Required<SpringConfig>>(STIFF);
  const [compare, setCompare] = useState(true);
  const tokens = useTokens();
  const reduced = useReducedMotion();

  const choose = (p: Preset) => {
    setPreset(p);
    if (p === "stiff") setCfg(STIFF);
    else if (p !== "custom") setCfg({ ...springs[p], mass: springs[p].mass ?? 1 });
  };
  const tune = (key: keyof SpringConfig, v: number) => {
    setPreset("custom");
    setCfg((c) => ({ ...c, [key]: v }));
  };

  const zeta = cfg.damping / (2 * Math.sqrt(cfg.stiffness * cfg.mass));
  const { overshoot, settle } = useMemo(() => character(cfg), [cfg]);
  const span = spanFor(settle);
  // the overshoot a once-per-frame loop gets at each rate: the drift, as numbers
  const perFrame = useMemo(
    () => RATES.map((hz) => Math.max(0, Math.max(...frameTrace(cfg, hz)) - 1)),
    [cfg],
  );

  // the plot
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens) return;
    const { w, h, dpr } = size;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const pad = { l: 40, r: 16, t: 20, b: 32 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    // y from -0.1 to 1.6 covers a lively overshoot
    const lo = -0.1;
    const hi = 1.6;
    const X = (t: number) => pad.l + (t / span) * pw;
    const Y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * ph;

    ctx.font = `10px ${tokens.mono}`;
    ctx.lineWidth = 1;
    // time ticks every 0.2 s, or 0.4 s on a long span
    ctx.strokeStyle = tokens.rule;
    ctx.fillStyle = tokens.ink3;
    ctx.textAlign = "center";
    const tick = span > 1.6 ? 0.4 : 0.2;
    for (let t = 0; t <= span + 1e-9; t += tick) {
      const x = Math.round(X(t)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, pad.t);
      ctx.lineTo(x, pad.t + ph);
      ctx.stroke();
      ctx.fillText(`${t.toFixed(1)}s`, x, h - 10);
    }
    // the start and the target
    ctx.textAlign = "right";
    for (const [v, label] of [
      [0, "0"],
      [1, "1"],
    ] as const) {
      const y = Math.round(Y(v)) + 0.5;
      ctx.strokeStyle = v === 1 ? tokens.ruleStrong : tokens.rule;
      ctx.setLineDash(v === 1 ? [4, 3] : []);
      ctx.beginPath();
      ctx.moveTo(pad.l, y);
      ctx.lineTo(pad.l + pw, y);
      ctx.stroke();
      ctx.fillText(label, pad.l - 8, y + 3);
    }
    ctx.setLineDash([]);

    const plot = (pts: number[], hz: number) => {
      ctx.beginPath();
      pts.forEach((v, i) => {
        const x = X(i / hz);
        const y = Y(Math.max(lo - 0.5, Math.min(hi + 0.5, v)));
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      });
      ctx.stroke();
    };

    ctx.save();
    ctx.beginPath();
    ctx.rect(pad.l, pad.t, pw, ph);
    ctx.clip();
    if (compare) {
      ctx.strokeStyle = tokens.mark;
      ctx.lineWidth = 1.25;
      RATES.forEach((hz, i) => {
        ctx.setLineDash([[2, 3], [6, 3], [12, 4]][i]!);
        plot(frameTrace(cfg, hz, span), hz);
      });
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = tokens.ink;
    ctx.lineWidth = 1.75;
    for (const hz of RATES) plot(engineTrace(cfg, hz, span), hz);
    ctx.restore();

    // legend
    ctx.textAlign = "left";
    ctx.fillStyle = tokens.ink;
    ctx.fillText("ENGINE · 30 / 60 / 144 HZ", pad.l + 8, pad.t + 12);
    if (compare) {
      // a swatch of each dash beside its frame rate
      ctx.fillStyle = tokens.mark;
      ctx.strokeStyle = tokens.mark;
      ctx.lineWidth = 1.25;
      let x = pad.l + 8;
      ctx.fillText("PER FRAME", x, pad.t + 26);
      x += ctx.measureText("PER FRAME").width + 12;
      RATES.forEach((hz, i) => {
        ctx.setLineDash([[2, 3], [6, 3], [12, 4]][i]!);
        ctx.beginPath();
        ctx.moveTo(x, pad.t + 22.5);
        ctx.lineTo(x + 24, pad.t + 22.5);
        ctx.stroke();
        x += 30;
        ctx.fillText(String(hz), x, pad.t + 26);
        x += ctx.measureText(String(hz)).width + 12;
      });
      ctx.setLineDash([]);
    }
  }, [size, tokens, cfg, compare, span]);

  // the plate: one spring driving a real element
  const track = useRef<HTMLDivElement>(null);
  const puck = useRef<HTMLDivElement>(null);
  const live = useRef(new Spring(0, cfg));
  const [running, setRunning] = useState(false);
  const [side, setSide] = useState<0 | 1>(0);
  useEffect(() => {
    live.current.config = cfg;
  }, [cfg]);
  const place = (v: number) => {
    const t = track.current;
    const p = puck.current;
    if (!t || !p) return;
    p.style.transform = `translateX(${v * (t.clientWidth - p.offsetWidth)}px)`;
  };
  useFrame(
    (dt) => {
      const moving = live.current.step(dt);
      place(live.current.value);
      if (!moving) setRunning(false);
      return moving;
    },
    running,
    track,
  );
  // keep the puck at its end when the track resizes
  useEffect(() => {
    const t = track.current;
    if (!t) return;
    const ro = new ResizeObserver(() => place(live.current.value));
    ro.observe(t);
    return () => ro.disconnect();
  }, []);
  const play = () => {
    const to = side ? 0 : 1;
    setSide(to);
    live.current.target = to;
    if (reduced) {
      live.current.snap(to);
      place(to);
      return;
    }
    setRunning(true);
  };

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <canvas
          ref={canvas}
          className="block h-[clamp(15rem,42vw,26rem)] w-full"
          role="img"
          aria-label={`Spring position over ${span.toFixed(1)} seconds, stiffness ${cfg.stiffness}, damping ${cfg.damping}, mass ${cfg.mass}. Damping ratio ${zeta.toFixed(2)}, overshoot ${Math.round(overshoot * 100)} percent, at rest after ${settle.toFixed(2)} seconds.`}
        />
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Position from 0 to the target 1, over {span.toFixed(1)} seconds
        </figcaption>
      </figure>

      <Controls label="Spring">
        <Select label="Preset" value={preset} options={presetOptions} onChange={choose} />
        <Slider label="Stiffness" value={cfg.stiffness} min={20} max={600} step={5} onChange={(v) => tune("stiffness", v)} />
        <Slider label="Damping" value={cfg.damping} min={1} max={80} onChange={(v) => tune("damping", v)} />
        <Slider label="Mass" value={cfg.mass} min={0.2} max={5} step={0.1} onChange={(v) => tune("mass", v)} format={(v) => v.toFixed(1)} />
        <Button pressed={compare} onClick={() => setCompare((c) => !c)}>
          Compare per frame
        </Button>
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
        <Readout label="Damping ratio" value={zeta.toFixed(2)} />
        <Readout label="Character" value={zeta < 0.98 ? "Rings" : zeta <= 1.02 ? "Critical" : "Creeps"} />
        <Readout label="Overshoot" value={`${Math.round(overshoot * 100)}%`} />
        <Readout label="At rest after" value={`${settle.toFixed(2)} s`} />
        <Readout label="Per frame at 30, 60, 144 Hz" value={perFrame.map((o) => `${Math.round(o * 100)}%`).join(" · ")} />
      </div>

      <div className="space-y-3">
        <div ref={track} className="relative h-14 border border-rule bg-paper-2">
          <div ref={puck} className="absolute left-0 top-0 grid h-full w-14 place-items-center border-r border-(--rule-strong) bg-paper">
            <span className="t-meta text-mark" aria-hidden="true">
              {side ? "1" : "0"}
            </span>
          </div>
        </div>
        <Button onClick={play}>{side ? "Play back to 0" : "Play to 1"}</Button>
      </div>
    </div>
  );
}
