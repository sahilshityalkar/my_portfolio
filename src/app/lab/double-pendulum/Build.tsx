"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useCanvasSize, useFrame, useReducedMotion, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Slider } from "@/lab/ui";
import { bobs, energy, euler, LEN, rk4, type State } from "./engine";

const TRACE_DT = 1 / 120; // seconds between trace points
const TRACE_N = 1800; // points kept: 15 seconds of trace
const HIST_MAX = 3000; // energy samples kept before thinning
const PRE = 6; // seconds simulated before the first frame, so the stage starts with a trace
const BLOWUP = 100; // a run stops once its energy is a hundred times the start (a drift of 10,000%)
const LOG_LO = -10;
const LOG_HI = 4;

type Run = { name: "RK4" | "Euler"; s: State; trace: Float32Array; head: number; count: number; drift: number; stopped: number | null; evals: number };
type Sim = { rk: Run; eu: Run; e0: number; t: number; acc: number; steps: number; nextTrace: number; nextHist: number; histDt: number; hist: { t: number[]; rk: number[]; eu: number[] } };
type Snap = { t: number; rk: number; eu: number; euStop: number | null; rkStop: number | null; rkEvals: number; euEvals: number; apart: number; e0: number };

const rad = (deg: number) => (deg * Math.PI) / 180;

function newRun(name: Run["name"], s: State): Run {
  return { name, s, trace: new Float32Array(TRACE_N * 2), head: 0, count: 0, drift: 0, stopped: null, evals: 0 };
}

function pushTrace(r: Run) {
  const { x2, y2 } = bobs(r.s);
  r.trace[r.head * 2] = x2;
  r.trace[r.head * 2 + 1] = y2;
  r.head = (r.head + 1) % TRACE_N;
  r.count = Math.min(TRACE_N, r.count + 1);
}

function create(a0: number, b0: number): Sim {
  const s: State = [rad(a0), rad(b0), 0, 0];
  const sim: Sim = {
    rk: newRun("RK4", s),
    eu: newRun("Euler", s),
    e0: energy(s),
    t: 0,
    acc: 0,
    steps: 0,
    nextTrace: 0,
    nextHist: 0,
    histDt: 0.05,
    hist: { t: [], rk: [], eu: [] },
  };
  pushTrace(sim.rk);
  pushTrace(sim.eu);
  sim.hist.t.push(0);
  sim.hist.rk.push(0);
  sim.hist.eu.push(0);
  return sim;
}

function stepRun(r: Run, h: number, e0: number, t: number, f: (s: State, h: number) => State, slopes: number) {
  if (r.stopped !== null) return;
  const n = f(r.s, h);
  r.evals += slopes;
  const e = energy(n);
  if (!n.every(Number.isFinite) || !Number.isFinite(e) || (e0 > 0 && e > e0 * BLOWUP)) {
    r.stopped = t;
    return;
  }
  r.s = n;
  r.drift = e0 > 0 ? (e - e0) / e0 : 0;
}

/** Advance both runs by `seconds` of simulated time in fixed steps of h. */
function advance(sim: Sim, seconds: number, h: number) {
  sim.acc += seconds;
  while (sim.acc >= h) {
    sim.acc -= h;
    sim.t += h;
    sim.steps++;
    stepRun(sim.rk, h, sim.e0, sim.t, rk4, 4);
    stepRun(sim.eu, h, sim.e0, sim.t, euler, 1);
    if (sim.t >= sim.nextTrace) {
      sim.nextTrace = sim.t + TRACE_DT;
      if (sim.rk.stopped === null) pushTrace(sim.rk);
      if (sim.eu.stopped === null) pushTrace(sim.eu);
    }
    if (sim.t >= sim.nextHist) {
      sim.nextHist = sim.t + sim.histDt;
      const H = sim.hist;
      H.t.push(sim.t);
      H.rk.push(sim.rk.stopped === null ? sim.rk.drift : NaN);
      H.eu.push(sim.eu.stopped === null ? sim.eu.drift : NaN);
      if (H.t.length > HIST_MAX) {
        // keep every other sample and sample half as often from now on
        for (const k of ["t", "rk", "eu"] as const) H[k] = H[k].filter((_, i) => i % 2 === 0);
        sim.histDt *= 2;
      }
    }
  }
}

function snapOf(sim: Sim): Snap {
  const a = bobs(sim.rk.s);
  const b = bobs(sim.eu.s);
  return {
    t: sim.t,
    rk: sim.rk.drift,
    eu: sim.eu.drift,
    rkStop: sim.rk.stopped,
    euStop: sim.eu.stopped,
    rkEvals: sim.rk.evals,
    euEvals: sim.eu.evals,
    apart: Math.hypot(a.x2 - b.x2, a.y2 - b.y2),
    e0: sim.e0,
  };
}

/** A drift as a signed percentage, readable from 1e-9 % to 10,000 %. */
function pct(f: number) {
  const p = f * 100;
  const sign = p > 0 ? "+" : p < 0 ? "−" : "";
  const a = Math.abs(p);
  if (a === 0) return "0%";
  if (a < 0.001) {
    const [m, e] = a.toExponential(1).split("e");
    return `${sign}${m}e${e}%`;
  }
  return `${sign}${a < 10 ? a.toPrecision(3) : Math.round(a).toLocaleString("en-GB")}%`;
}

const SUP: Record<string, string> = { "-": "⁻", "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" };
const pow10 = (k: number) => `10${String(k).replace(/./g, (c) => SUP[c] ?? c)}`;

function drawStage(ctx: CanvasRenderingContext2D, w: number, h: number, tk: Tokens, sim: Sim) {
  ctx.clearRect(0, 0, w, h);
  const side = w >= 600;
  const panels = side
    ? [
        { x: 0, y: 0, w: w / 2, h },
        { x: w / 2, y: 0, w: w / 2, h },
      ]
    : [
        { x: 0, y: 0, w, h: h / 2 },
        { x: 0, y: h / 2, w, h: h / 2 },
      ];
  // the sheet divided in two
  ctx.strokeStyle = tk.rule;
  ctx.lineWidth = 1;
  ctx.beginPath();
  if (side) {
    ctx.moveTo(Math.round(w / 2) + 0.5, 0);
    ctx.lineTo(Math.round(w / 2) + 0.5, h);
  } else {
    ctx.moveTo(0, Math.round(h / 2) + 0.5);
    ctx.lineTo(w, Math.round(h / 2) + 0.5);
  }
  ctx.stroke();

  ctx.font = `10px ${tk.mono}`;
  [sim.rk, sim.eu].forEach((run, i) => {
    const p = panels[i]!;
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2 + 6;
    const sc = (Math.min(p.w, p.h - 40) / 2 - 8) / (2 * LEN);
    const X = (m: number) => cx + m * sc;
    const Y = (m: number) => cy + m * sc;

    // reach: the circle the lower bob can never leave, and the rest position
    ctx.strokeStyle = tk.rule;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.arc(cx, cy, 2 * LEN * sc, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx, cy + 2 * LEN * sc);
    ctx.stroke();
    ctx.setLineDash([]);

    // the trace of the lower bob, older parts lighter
    const n = run.count;
    if (n > 1) {
      const chunks = 6;
      ctx.strokeStyle = tk.ink;
      ctx.lineWidth = 1;
      ctx.lineJoin = "round";
      for (let c = 0; c < chunks; c++) {
        const from = Math.floor((c * (n - 1)) / chunks);
        const to = Math.floor(((c + 1) * (n - 1)) / chunks);
        ctx.globalAlpha = 0.12 + (0.6 * (c + 1)) / chunks;
        ctx.beginPath();
        for (let k = from; k <= to; k++) {
          const j = (run.head - n + k + TRACE_N) % TRACE_N;
          const x = X(run.trace[j * 2]!);
          const y = Y(run.trace[j * 2 + 1]!);
          if (k === from) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // the pendulum
    const b = bobs(run.s);
    ctx.strokeStyle = tk.ink;
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(X(b.x1), Y(b.y1));
    ctx.lineTo(X(b.x2), Y(b.y2));
    ctx.stroke();
    ctx.fillStyle = tk.ink;
    ctx.fillRect(cx - 3, cy - 3, 6, 6);
    ctx.beginPath();
    ctx.arc(X(b.x1), Y(b.y1), 5, 0, Math.PI * 2);
    ctx.fillStyle = tk.paper2;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(X(b.x2), Y(b.y2), 6.5, 0, Math.PI * 2);
    ctx.fillStyle = tk.mark;
    ctx.fill();

    // labels
    ctx.textAlign = "left";
    ctx.fillStyle = tk.ink;
    ctx.fillText(run.name === "RK4" ? "RK4 · 4 SLOPES A STEP" : "EULER · 1 SLOPE A STEP", p.x + 12, p.y + 18);
    ctx.fillStyle = run.stopped !== null ? tk.mark : tk.ink3;
    const drift = run.stopped !== null ? `STOPPED AT ${run.stopped.toFixed(2)} s: ENERGY ${BLOWUP}×` : `ΔE ${pct(run.drift)}`;
    ctx.fillText(drift, p.x + 12, p.y + p.h - 12);
    ctx.textAlign = "right";
    ctx.fillStyle = tk.ink3;
    ctx.fillText(`t ${sim.t.toFixed(2)} s`, p.x + p.w - 12, p.y + 18);
  });
}

function drawPlot(ctx: CanvasRenderingContext2D, w: number, h: number, tk: Tokens, sim: Sim) {
  ctx.clearRect(0, 0, w, h);
  const pad = { l: 46, r: 56, t: 14, b: 26 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;
  const span = Math.max(10, Math.ceil(sim.t / 10) * 10);
  const X = (t: number) => pad.l + (t / span) * pw;
  const Y = (lg: number) => pad.t + ((LOG_HI - lg) / (LOG_HI - LOG_LO)) * ph;
  const lg = (f: number) => Math.max(LOG_LO, Math.min(LOG_HI, Math.log10(Math.max(1e-300, Math.abs(f) * 100))));

  ctx.font = `11px ${tk.mono}`;
  ctx.lineWidth = 1;
  ctx.textAlign = "right";
  for (let k = LOG_LO; k <= LOG_HI; k += 2) {
    const y = Math.round(Y(k)) + 0.5;
    ctx.strokeStyle = k === 0 ? tk.ruleStrong : tk.rule;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(pad.l + pw, y);
    ctx.stroke();
    ctx.fillStyle = tk.ink3;
    ctx.fillText(`${pow10(k)}%`, pad.l - 6, y + 3.5);
  }
  ctx.textAlign = "center";
  const step = span <= 20 ? 2 : span <= 60 ? 10 : span <= 200 ? 20 : 60;
  for (let t = 0; t <= span + 1e-9; t += step) ctx.fillText(`${t}s`, X(t), h - 8);

  const H = sim.hist;
  const series: [number[], string, string][] = [
    [H.rk, tk.ink, "RK4"],
    [H.eu, tk.mark, "EULER"],
  ];
  const ends: { y: number; c: string; l: string }[] = [];
  for (const [vals, color, label] of series) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    let pen = false;
    let last = NaN;
    vals.forEach((v, i) => {
      if (!Number.isFinite(v)) {
        pen = false;
        return;
      }
      const x = X(H.t[i]!);
      const y = Y(lg(v));
      if (pen) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
      pen = true;
      last = y;
    });
    ctx.stroke();
    if (Number.isFinite(last)) ends.push({ y: last, c: color, l: label });
  }
  // name each line at the right edge, kept apart
  ends.sort((a, b) => a.y - b.y);
  if (ends.length === 2 && ends[1]!.y - ends[0]!.y < 12) ends[1]!.y = ends[0]!.y + 12;
  ctx.textAlign = "left";
  for (const e of ends) {
    ctx.fillStyle = e.c;
    ctx.fillText(e.l, pad.l + pw + 6, Math.min(h - pad.b, Math.max(pad.t + 4, e.y + 3.5)));
  }
}

export default function Build() {
  const [a0, setA0] = useState(120);
  const [b0, setB0] = useState(160);
  const [hMs, setHMs] = useState(10);
  const [playing, setPlaying] = useState<boolean | null>(null);
  const [snap, setSnap] = useState<Snap | null>(null);
  const [epoch, setEpoch] = useState(0);
  const reduced = useReducedMotion();
  const running = playing ?? !reduced;
  const tokens = useTokens();

  const stage = useRef<HTMLCanvasElement>(null);
  const plot = useRef<HTMLCanvasElement>(null);
  const stageSize = useCanvasSize(stage);
  const plotSize = useCanvasSize(plot);
  const sim = useRef<Sim | null>(null);

  const draw = useCallback(() => {
    const s = sim.current;
    if (!s || !tokens) return;
    const c1 = stage.current?.getContext("2d");
    if (c1 && stageSize) {
      c1.setTransform(stageSize.dpr, 0, 0, stageSize.dpr, 0, 0);
      drawStage(c1, stageSize.w, stageSize.h, tokens, s);
    }
    const c2 = plot.current?.getContext("2d");
    if (c2 && plotSize) {
      c2.setTransform(plotSize.dpr, 0, 0, plotSize.dpr, 0, 0);
      drawPlot(c2, plotSize.w, plotSize.h, tokens, s);
    }
  }, [tokens, stageSize, plotSize]);

  // a fresh start (with a few seconds already run) whenever the start or the step changes
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const s = create(a0, b0);
      advance(s, PRE, hMs / 1000);
      sim.current = s;
      setSnap(snapOf(s));
    });
    return () => cancelAnimationFrame(id);
  }, [a0, b0, hMs, epoch]);

  useEffect(() => {
    draw();
  }, [draw, snap]);

  useFrame(
    (dt) => {
      if (playing === null && matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
      const s = sim.current;
      if (!s) return;
      advance(s, dt, hMs / 1000);
      setSnap(snapOf(s));
    },
    running,
    stage,
  );

  const label = snap
    ? `Two double pendulums started at ${a0} and ${b0} degrees, ${snap.t.toFixed(1)} seconds in, stepped every ${hMs} milliseconds. Left or top: RK4, energy drift ${pct(snap.rk)}${snap.rkStop !== null ? ", stopped" : ""}. Right or bottom: Euler, energy drift ${pct(snap.eu)}${snap.euStop !== null ? `, stopped at ${snap.euStop.toFixed(2)} seconds when its energy grew a hundredfold` : ""}. The lower bobs are ${snap.apart.toFixed(2)} metres apart.`
    : "Two double pendulums, one integrated with RK4 and one with Euler.";

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <canvas ref={stage} className="block h-[36rem] w-full sm:h-[clamp(20rem,42vw,30rem)]" role="img" aria-label={label} />
        <div className="border-t border-rule">
          <canvas
            ref={plot}
            className="block h-48 w-full"
            role="img"
            aria-label={snap ? `Energy drift against time on a log scale, from ${pow10(LOG_LO)} to ${pow10(LOG_HI)} percent. RK4 now ${pct(snap.rk)}, Euler now ${pct(snap.eu)}.` : "Energy drift against time on a log scale."}
          />
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Same start, same step · bobs of 1 kg on rods of 1 m, g 9.81 · the plot is the size of the energy error, log scale
        </figcaption>
      </figure>

      <Controls label="Double pendulum">
        <Button pressed={running} onClick={() => setPlaying(!running)}>
          {running ? "Pause" : "Play"}
        </Button>
        <Button onClick={() => setEpoch((e) => e + 1)}>Restart</Button>
        <Slider label="Time step" value={hMs} min={1} max={30} onChange={setHMs} format={(v) => `${v} ms`} />
        <Slider label="Upper rod at start" value={a0} min={-180} max={180} onChange={setA0} format={(v) => `${v}°`} width="w-48" />
        <Slider label="Lower rod at start" value={b0} min={-180} max={180} onChange={setB0} format={(v) => `${v}°`} width="w-48" />
      </Controls>

      <div className="grid grid-cols-2 gap-6 lg:grid-cols-6">
        <Readout label="Simulated" value={snap ? `${snap.t.toFixed(2)} s` : "0 s"} />
        <Readout label="Energy at start" value={snap ? `${snap.e0.toFixed(2)} J` : ""} />
        <Readout label="RK4 drift" value={snap ? (snap.rkStop !== null ? "stopped" : pct(snap.rk)) : ""} />
        <Readout label="Euler drift" value={snap ? (snap.euStop !== null ? `stopped at ${snap.euStop.toFixed(1)} s` : pct(snap.eu)) : ""} />
        <Readout label="Slopes, RK4 · Euler" value={snap ? `${snap.rkEvals.toLocaleString("en-GB")} · ${snap.euEvals.toLocaleString("en-GB")}` : ""} />
        <Readout label="Lower bobs apart" value={snap ? `${snap.apart.toFixed(2)} m` : ""} />
      </div>

      <Hint>Changing the step or a start angle restarts both from the same position, with the first {PRE} seconds already run.</Hint>
    </div>
  );
}
