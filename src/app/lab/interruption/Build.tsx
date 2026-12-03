"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { springs } from "@/lib/spring";
import { clamp, useCanvasSize, useFrame, useReducedMotion, useTokens, type CanvasSize, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import { example, rerun, Sim, type Ease, type Retarget } from "./sim";

/** Seconds of velocity on the plot at least; a longer episode widens it, so its start never scrolls away. */
const MIN_WINDOW = 1.6;
const SLOW = 5;

type Preset = keyof typeof springs;
const presetOptions = [
  { value: "aperture", label: "Aperture · 170 / 19" },
  { value: "glass", label: "Glass · 260 / 30" },
  { value: "flood", label: "Flood · 90 / 18" },
] as const satisfies readonly { value: Preset; label: string }[];
const easeOptions = [
  { value: "ease-in-out", label: "ease-in-out" },
  { value: "ease-out", label: "ease-out" },
  { value: "linear", label: "linear" },
] as const satisfies readonly { value: Ease; label: string }[];

type Summary = {
  retargets: number;
  last: Retarget | null;
  target: number;
  rest: { tween: number; spring: number } | null;
};

function summarize(sim: Sim): Summary {
  const mid = sim.events.slice(1);
  let spring = 0;
  for (const s of sim.samples) if (Math.abs(s.sv) > 1e-9) spring = s.t;
  return {
    retargets: mid.length,
    last: mid.at(-1) ?? null,
    target: sim.events.at(-1)?.target ?? sim.spring.target,
    rest: sim.atRest ? { tween: sim.seg.start + sim.seg.dur, spring } : null,
  };
}

const signed = (v: number, digits = 0) => {
  const s = Math.abs(v) < 0.5 * 10 ** -digits ? 0 : v;
  return `${s < 0 ? "−" : s > 0 ? "+" : ""}${Math.abs(s).toFixed(digits)}`;
};

/** A round step for about n ticks across a span. */
function niceStep(span: number, n: number) {
  const raw = span / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}

function drawLanes(el: HTMLCanvasElement, size: CanvasSize, k: Tokens, sim: Sim) {
  const ctx = el.getContext("2d");
  if (!ctx) return;
  const { w, h, dpr } = size;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const L = 16;
  const R = w - 16;
  const X = (p: number) => L + (p / 100) * (R - L);
  const rails = [36, 82];
  ctx.font = `10px ${k.mono}`;
  ctx.lineWidth = 1;

  // scale: a tick every 10, numbers at the ends
  ctx.strokeStyle = k.rule;
  for (let p = 0; p <= 100; p += 10) {
    const x = Math.round(X(p)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, rails[1]! + 10);
    ctx.lineTo(x, rails[1]! + (p % 50 ? 14 : 18));
    ctx.stroke();
  }
  // the target, and the one before it
  const ev = sim.events;
  const target = ev.at(-1)?.target ?? sim.spring.target;
  const prev = ev.length > 1 ? ev.at(-2)!.target : null;
  if (prev !== null && prev !== target) {
    const x = Math.round(X(prev)) + 0.5;
    ctx.strokeStyle = k.ink3;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x, rails[0]! - 12);
    ctx.lineTo(x, rails[1]! + 8);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const tx = Math.round(X(target)) + 0.5;
  ctx.strokeStyle = k.ink2;
  ctx.beginPath();
  ctx.moveTo(tx, rails[0]! - 12);
  ctx.lineTo(tx, rails[1]! + 8);
  ctx.stroke();
  ctx.fillStyle = k.ink2;
  ctx.beginPath();
  ctx.moveTo(tx, rails[1]! + 10);
  ctx.lineTo(tx - 4, rails[1]! + 17);
  ctx.lineTo(tx + 4, rails[1]! + 17);
  ctx.closePath();
  ctx.fill();

  const label = `TARGET ${Math.round(target)}`;
  const lw = ctx.measureText(label).width;
  const lx = clamp(tx - lw / 2, L - 4, R + 4 - lw);
  const ly = h - 8;
  ctx.textAlign = "left";
  ctx.fillStyle = k.ink;
  ctx.fillText(label, lx, ly);
  ctx.fillStyle = k.ink3;
  if (lx > L + 14) ctx.fillText("0", L - 3, ly);
  if (lx + lw < R - 24) {
    ctx.textAlign = "right";
    ctx.fillText("100", R + 4, ly);
  }

  // the two rails and their riders
  const tw = sim.tween();
  const rows = [
    { name: "TWEEN", x: tw.x, v: tw.v, color: k.ink },
    { name: "SPRING", x: sim.spring.value, v: sim.spring.velocity, color: k.mark },
  ];
  rows.forEach((r, i) => {
    const y = rails[i]!;
    ctx.strokeStyle = k.ruleStrong;
    ctx.beginPath();
    ctx.moveTo(L, Math.round(y) + 0.5);
    ctx.lineTo(R, Math.round(y) + 0.5);
    ctx.stroke();
    ctx.textAlign = "left";
    ctx.fillStyle = r.color;
    ctx.fillText(r.name, L - 3, y - 14);
    // the target rule runs through this line: a paper ground keeps it legible
    const read = `X ${r.x.toFixed(1)} · V ${signed(r.v)} %/s`;
    const rw = ctx.measureText(read).width;
    ctx.fillStyle = k.paper2;
    ctx.fillRect(R + 4 - rw - 3, y - 24, rw + 6, 13);
    ctx.textAlign = "right";
    ctx.fillStyle = k.ink3;
    ctx.fillText(read, R + 4, y - 14);
    const x = X(clamp(r.x, -4, 104));
    ctx.fillStyle = r.color;
    ctx.fillRect(Math.round(x) - 4, y - 7, 8, 15);
  });
}

function drawPlot(el: HTMLCanvasElement, size: CanvasSize, k: Tokens, sim: Sim) {
  const ctx = el.getContext("2d");
  if (!ctx) return;
  const { w, h, dpr } = size;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const pad = { l: 44, r: 14, t: 30, b: 30 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;
  const t0 = 0;
  const t1 = Math.max(MIN_WINDOW, sim.t + 0.05);
  const WINDOW = t1 - t0;
  // the range fits the data on each side of zero, with at least one step below
  let hiV = 100;
  let loV = 0;
  for (const s of sim.samples) {
    hiV = Math.max(hiV, s.tv, s.sv);
    loV = Math.min(loV, s.tv, s.sv);
  }
  const vstep = niceStep(hiV - loV, 4);
  const top = Math.ceil((hiV * 1.06) / vstep) * vstep;
  const bottom = -Math.max(vstep, Math.ceil((-loV * 1.06) / vstep) * vstep);
  const X = (t: number) => pad.l + ((t - t0) / WINDOW) * pw;
  const Y = (v: number) => pad.t + ((top - v) / (top - bottom)) * ph;

  ctx.font = `10px ${k.mono}`;
  ctx.lineWidth = 1;
  // time: a rule at least 24px apart, a number at least 44px apart
  const pxPerS = pw / WINDOW;
  const ruleStep = [0.1, 0.2, 0.5, 1, 2].find((s) => s * pxPerS >= 24) ?? 5;
  const every = [0.2, 0.4, 0.5, 1, 2, 5].find((s) => s * pxPerS >= 44 && Math.abs(s / ruleStep - Math.round(s / ruleStep)) < 1e-6) ?? 10;
  ctx.textAlign = "center";
  for (let i = Math.ceil(t0 / ruleStep - 1e-6); i * ruleStep <= t1 + 1e-6; i++) {
    const t = i * ruleStep;
    const x = Math.round(X(t)) + 0.5;
    ctx.strokeStyle = k.rule;
    ctx.beginPath();
    ctx.moveTo(x, pad.t);
    ctx.lineTo(x, pad.t + ph);
    ctx.stroke();
    if (Math.abs(t / every - Math.round(t / every)) < 1e-6) {
      ctx.fillStyle = k.ink3;
      ctx.fillText(`${t.toFixed(1)}s`, x, h - 10);
    }
  }
  // velocity
  ctx.textAlign = "right";
  for (let v = bottom; v <= top + 1e-6; v += vstep) {
    const y = Math.round(Y(v)) + 0.5;
    ctx.strokeStyle = Math.abs(v) < 1e-6 ? k.ruleStrong : k.rule;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(pad.l + pw, y);
    ctx.stroke();
    ctx.fillStyle = k.ink3;
    ctx.fillText(signed(v), pad.l - 6, y + 3);
  }
  ctx.textAlign = "left";
  ctx.fillText(w < 420 ? "VELOCITY, %/S" : "VELOCITY, % OF TRACK PER S", 8, 14);

  ctx.save();
  ctx.beginPath();
  ctx.rect(pad.l, pad.t - 2, pw, ph + 4);
  ctx.clip();
  // the retargets, each label on the first row where it does not touch the one before
  const rowEnd = [-Infinity, -Infinity, -Infinity];
  sim.events.forEach((e, i) => {
    if (e.t < t0 - 0.01) return;
    const x = Math.round(X(e.t)) + 0.5;
    ctx.strokeStyle = k.ink3;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(x, pad.t);
    ctx.lineTo(x, pad.t + ph);
    ctx.stroke();
    ctx.setLineDash([]);
    const text = `${i === 0 ? "GO" : "RETARGET"} → ${Math.round(e.target)}`;
    const tw = ctx.measureText(text).width;
    const row = Math.max(0, rowEnd.findIndex((end) => end < x));
    rowEnd[row] = x + 4 + tw + 6;
    ctx.strokeStyle = k.paper2;
    ctx.lineWidth = 3;
    ctx.strokeText(text, x + 4, pad.t + 10 + row * 13);
    ctx.lineWidth = 1;
    ctx.fillStyle = k.ink2;
    ctx.fillText(text, x + 4, pad.t + 10 + row * 13);
  });
  const trace = (key: "tv" | "sv", color: string, width: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    let first = true;
    for (const s of sim.samples) {
      if (s.t < t0 - 0.05) continue;
      if (first) ctx.moveTo(X(s.t), Y(s[key]));
      else ctx.lineTo(X(s.t), Y(s[key]));
      first = false;
    }
    ctx.stroke();
  };
  trace("tv", k.ink, 1.5);
  trace("sv", k.mark, 1.75);
  ctx.restore();

  // each mid-flight retarget: what happened to each velocity at that instant
  ctx.lineWidth = 1;
  sim.events.slice(1).forEach((e) => {
    if (e.t < t0) return;
    const x = X(e.t);
    const dv = e.tvAfter - e.tvBefore;
    const yMid = Y((e.tvAfter + e.tvBefore) / 2);
    const text = `JOLT ${signed(dv)}`;
    const tw = ctx.measureText(text).width;
    const right = x + 8 + tw < pad.l + pw;
    ctx.textAlign = right ? "left" : "right";
    ctx.strokeStyle = k.paper2;
    ctx.lineWidth = 3;
    ctx.strokeText(text, right ? x + 6 : x - 6, yMid + 3);
    ctx.fillStyle = k.ink;
    ctx.fillText(text, right ? x + 6 : x - 6, yMid + 3);
    // the spring's velocity at the same instant: one dot, unbroken
    ctx.fillStyle = k.mark;
    ctx.beginPath();
    ctx.arc(x, Y(e.svAfter), 2.5, 0, Math.PI * 2);
    ctx.fill();
  });

  // legend
  ctx.textAlign = "right";
  let x = pad.l + pw;
  for (const [name, color] of [
    ["SPRING", k.mark],
    ["TWEEN", k.ink],
  ] as const) {
    ctx.fillStyle = color;
    ctx.fillText(name, x, 14);
    x -= ctx.measureText(name).width + 6;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    ctx.moveTo(x - 16, 10.5);
    ctx.lineTo(x, 10.5);
    ctx.stroke();
    x -= 28;
  }
}

export default function Build() {
  const [preset, setPreset] = useState<Preset>("aperture");
  const [ease, setEase] = useState<Ease>("ease-in-out");
  const [dur, setDur] = useState(0.6);
  const [slow, setSlow] = useState(false);
  const [running, setRunning] = useState(false);
  const [initial] = useState(() => example(springs.aperture, 0.6, "ease-in-out", true));
  const [summary, setSummary] = useState(() => summarize(initial));
  const sim = useRef(initial);
  const tokens = useTokens();
  const reduced = useReducedMotion();

  const stage = useRef<HTMLDivElement>(null);
  const lanes = useRef<HTMLCanvasElement>(null);
  const plot = useRef<HTMLCanvasElement>(null);
  const laneSize = useCanvasSize(lanes);
  const plotSize = useCanvasSize(plot);

  const draw = () => {
    if (!tokens) return;
    if (lanes.current && laneSize) drawLanes(lanes.current, laneSize, tokens, sim.current);
    if (plot.current && plotSize) drawPlot(plot.current, plotSize, tokens, sim.current);
  };
  const latestDraw = useRef(draw);
  useEffect(() => {
    latestDraw.current = draw;
  });
  useEffect(() => {
    latestDraw.current();
  }, [tokens, laneSize, plotSize, summary]);

  useFrame(
    (dt) => {
      const s = sim.current;
      const fired = s.step(slow ? dt / SLOW : dt);
      draw();
      if (s.atRest) {
        setRunning(false);
        setSummary(summarize(s));
        return false;
      }
      if (fired) setSummary(summarize(s));
    },
    running,
    stage,
  );

  const settle = (s: Sim) => {
    s.finish();
    setRunning(false);
    setSummary(summarize(s));
    draw();
  };

  const retarget = (target: number) => {
    const s = sim.current;
    s.spring.config = springs[preset];
    s.dur = dur;
    s.ease = ease;
    if (s.atRest || !running) s.newEpisode();
    // the visitor takes over: a scripted retarget still to come is dropped
    s.queue = [];
    s.script = "visitor";
    s.retarget(target);
    if (reduced) return settle(s);
    setSummary(summarize(s));
    setRunning(true);
    draw();
  };

  const replay = () => {
    const s = example(springs[preset], dur, ease, false);
    sim.current = s;
    if (reduced) return settle(s);
    setSummary(summarize(s));
    setRunning(true);
    draw();
  };

  /** At rest, a new setting runs the same retargets again at once; while moving, it applies from the next one. */
  const apply = (p: Preset, d: number, e: Ease) => {
    if (running) {
      sim.current.spring.config = springs[p];
      return;
    }
    sim.current = rerun(sim.current, springs[p], d, e);
    setSummary(summarize(sim.current));
  };
  const choosePreset = (p: Preset) => {
    setPreset(p);
    apply(p, dur, ease);
  };
  const chooseEase = (e: Ease) => {
    setEase(e);
    apply(preset, dur, e);
  };
  const chooseDur = (d: number) => {
    setDur(d);
    apply(preset, d, ease);
  };

  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const p = ((e.clientX - r.left - 16) / (r.width - 32)) * 100;
    retarget(Math.round(clamp(p, 0, 100)));
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const t = summary.target;
    const next: Record<string, number> = {
      ArrowLeft: t - 10,
      ArrowDown: t - 10,
      ArrowRight: t + 10,
      ArrowUp: t + 10,
      PageDown: t - 25,
      PageUp: t + 25,
      Home: 0,
      End: 100,
    };
    if (!(e.key in next)) return;
    e.preventDefault();
    retarget(Math.round(clamp(next[e.key]!, 0, 100)));
  };

  const last = summary.last;
  const fmt = (v: number) => `${signed(v)} %/s`;
  const plotLabel = `Velocity of the tween and the spring over time. ${summary.retargets} retarget${summary.retargets === 1 ? "" : "s"} mid-flight.${
    last
      ? ` At the last one, at ${last.t.toFixed(2)} seconds, the tween's velocity jumped from ${signed(last.tvBefore)} to ${signed(last.tvAfter)} percent of the track per second; the spring's stayed at ${signed(last.svAfter)}.`
      : ""
  }`;

  return (
    <div className="space-y-8">
      <figure ref={stage} className="border border-rule bg-paper-2">
        <div
          role="slider"
          tabIndex={0}
          aria-label="Target on the track: click a point, or use the arrow keys"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={summary.target}
          aria-valuetext={`Target ${summary.target}`}
          onClick={onClick}
          onKeyDown={onKey}
          className="cursor-crosshair touch-manipulation border-b border-rule"
        >
          <canvas ref={lanes} className="block h-[7.75rem] w-full" aria-hidden="true" />
        </div>
        <canvas ref={plot} className="block h-[clamp(15rem,36vw,22rem)] w-full" role="img" aria-label={plotLabel} />
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Click the track while they move. Dotted: a retarget. Ink: the tween. Pencil: the spring.
        </figcaption>
      </figure>

      <div className="space-y-4">
        <Controls label="Tween and spring">
          <Select label="Tween easing" value={ease} options={easeOptions} onChange={chooseEase} />
          <Slider label="Tween duration" value={dur} min={0.3} max={1.2} step={0.05} onChange={chooseDur} format={(v) => `${Math.round(v * 1000)} ms`} />
          <Select label="Spring · stiffness / damping" value={preset} options={presetOptions} onChange={choosePreset} />
        </Controls>
        <Controls label="Playback">
          <Button onClick={replay}>Replay the example</Button>
          <Button pressed={slow} onClick={() => setSlow((s) => !s)}>
            Slow motion ×{SLOW}
          </Button>
        </Controls>
        <Hint>
          {reduced
            ? "Reduced motion is on: each retarget is computed to rest at once. The example shows one made mid-flight."
            : "The example sends both to 50, then on to 100 halfway through the tween. Click the track or use the arrow keys on it to retarget. At rest, a new setting reruns the same retargets."}
        </Hint>
      </div>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Last retarget" value={last ? `${last.t.toFixed(2)} s · to ${Math.round(last.target)}` : "none yet"} />
        <Readout label="Tween Δv" value={last ? fmt(last.tvAfter - last.tvBefore) : "none"} />
        <Readout label="Spring Δv" value={last ? fmt(last.svAfter - last.svBefore) : "none"} />
        <Readout
          label="At rest · tween / spring"
          value={summary.rest ? `${summary.rest.tween.toFixed(2)} / ${summary.rest.spring.toFixed(2)} s` : running ? "moving" : "none"}
        />
      </div>
    </div>
  );
}
