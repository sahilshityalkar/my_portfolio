"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { clamp, useCanvasSize, useFrame, useReducedMotion, useTokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import { apply, canHold, level, LIMITS, plan, render, sample, source, SPAN, toDb, type Env, type Shape } from "./env";
import { BIN, draw, layout, type Scene } from "./draw";

type Preset = "key" | "pluck" | "pad" | "organ" | "early" | "custom";
const presets: Record<Exclude<Preset, "custom">, Env> = {
  key: { a: 0.12, d: 0.35, s: 0.45, g: 1.3, r: 0.9 },
  pluck: { a: 0.004, d: 0.6, s: 0, g: 0.8, r: 0.3 },
  pad: { a: 0.7, d: 0.6, s: 0.7, g: 1.8, r: 1.2 },
  organ: { a: 0.01, d: 0.02, s: 1, g: 1.4, r: 0.06 },
  early: { a: 0.3, d: 0.5, s: 0.4, g: 0.2, r: 0.6 },
};
const presetOptions = [
  { value: "key", label: "Soft key" },
  { value: "pluck", label: "Pluck (no sustain)" },
  { value: "pad", label: "Pad (slow in, slow out)" },
  { value: "organ", label: "Organ (on and off)" },
  { value: "early", label: "Let go during the attack" },
  { value: "custom", label: "Custom" },
] as const satisfies readonly { value: Preset; label: string }[];

const NOTE_HZ = 220; // A3
type Voice = { t0: number; end: number; nodes: AudioScheduledSourceNode[]; amps: GainNode[] };
type Engine = { ctx: AudioContext; lp: BiquadFilterNode; an: AnalyserNode; buf: Float32Array<ArrayBuffer>; voice: Voice | null };

const MINUS = "−";
const dbText = (db: number) => (Number.isFinite(db) ? `${db < -0.05 ? MINUS : ""}${Math.abs(db).toFixed(1)} dB` : `${MINUS}∞ dB`);
const msText = (s: number) => (s < 1 ? `${Math.round(s * 1000)} ms` : `${s.toFixed(2)} s`);

type Handle = "a" | "ds" | "g" | "r";
const handleNames: Record<Handle, string> = { a: "Attack", ds: "Decay and sustain", g: "Note off", r: "Release" };

export default function Build() {
  const [env, setEnv] = useState<Env>(presets.key);
  const [shape, setShape] = useState<Shape>("linear");
  const [preset, setPreset] = useState<Preset>("key");
  const [hold, setHold] = useState(true);
  const [rendered, setRendered] = useState<Float32Array | null>(null);
  const [playing, setPlaying] = useState(false);
  const [active, setActive] = useState(-1);
  const [audio, setAudio] = useState<boolean | null>(null);
  const tokens = useTokens();
  const reduced = useReducedMotion();

  const canvas = useRef<HTMLCanvasElement>(null);
  const figure = useRef<HTMLElement>(null);
  const size = useCanvasSize(canvas);
  const L = size ? layout(size.w, size.h) : null;

  // what this browser has, read after mount
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setHold(canHold());
      setAudio("AudioContext" in window);
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const calls = useMemo(() => plan(env, shape, hold), [env, shape, hold]);
  const lines = useMemo(() => source(calls), [calls]);

  // the browser's own render of the plan, offline and silent
  useEffect(() => {
    let alive = true;
    void render(calls).then((d) => {
      if (alive) setRendered(d);
    });
    return () => {
      alive = false;
    };
  }, [calls]);

  // measured gain from the live graph, in BIN-wide slots; and the note's clock
  const trace = useRef<Float32Array | null>(null);
  const now = useRef<number | null>(null);
  const scene = useRef<Omit<Scene, "trace" | "now"> | null>(null);
  // live: draw the measured trace and the playhead (held back under reduced motion until the note ends)
  const paint = (live: boolean) => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!ctx || !size || !tokens || !scene.current) return;
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    draw(ctx, layout(size.w, size.h), tokens, { ...scene.current, trace: live ? trace.current : null, now: live ? now.current : null });
  };
  useEffect(() => {
    scene.current = { env, shape, data: rendered };
    paint(!reduced || !playing);
  });

  // sound
  const engine = useRef<Engine | null>(null);
  const silence = (e: Engine, v: Voice) => {
    const t = e.ctx.currentTime;
    for (const amp of v.amps) {
      amp.gain.cancelScheduledValues(t);
      amp.gain.setValueAtTime(amp.gain.value, t);
      amp.gain.linearRampToValueAtTime(0, t + 0.015);
    }
    for (const n of v.nodes) n.stop(t + 0.03);
  };
  // an edit makes the sounding note stale: stop it, so the drawing and the sound never disagree
  const halt = () => {
    trace.current = null;
    now.current = null;
    const e = engine.current;
    if (!e?.voice) return;
    silence(e, e.voice);
    e.voice = null;
    setActive(-1);
    setPlaying(false);
    setTimeout(() => {
      if (engine.current === e && !e.voice) void e.ctx.suspend();
    }, 200);
  };
  const update = (patch: Partial<Env>) => {
    setPreset("custom");
    halt();
    setEnv((e) => {
      const n = { ...e, ...patch };
      const out = {} as Env;
      for (const k of Object.keys(LIMITS) as (keyof Env)[]) {
        const [lo, hi] = LIMITS[k];
        out[k] = Math.round(clamp(n[k], lo, hi) * (k === "s" ? 100 : 1000)) / (k === "s" ? 100 : 1000);
      }
      return out;
    });
  };
  const choose = (p: Preset) => {
    setPreset(p);
    if (p !== "custom") {
      halt();
      setEnv(presets[p]);
    }
  };
  const chooseShape = (s: Shape) => {
    halt();
    setShape(s);
  };

  const play = () => {
    let e = engine.current;
    if (!e) {
      const AC = window.AudioContext;
      if (!AC) return setAudio(false);
      const ctx = new AC();
      const out = new GainNode(ctx, { gain: 0.3 });
      const lp = new BiquadFilterNode(ctx, { type: "lowpass", frequency: 1800, Q: 0.7 });
      lp.connect(out).connect(ctx.destination);
      const an = new AnalyserNode(ctx, { fftSize: 2048 });
      // the analyser must be pulled to run: route it through a muted gain
      an.connect(new GainNode(ctx, { gain: 0 })).connect(ctx.destination);
      e = { ctx, lp, an, buf: new Float32Array(2048), voice: null };
      engine.current = e;
    }
    const run = e;
    void run.ctx.resume().then(() => {
      if (run.voice) silence(run, run.voice);
      const { ctx } = run;
      const t0 = ctx.currentTime + 0.04;
      // the audible voice: a sawtooth through the envelope
      const osc = new OscillatorNode(ctx, { type: "sawtooth", frequency: NOTE_HZ });
      const amp = new GainNode(ctx, { gain: 0 });
      osc.connect(amp).connect(run.lp);
      // the measured voice: a constant 1 through the same envelope, so its samples are the gain
      const one = new ConstantSourceNode(ctx, { offset: 1 });
      const probe = new GainNode(ctx, { gain: 0 });
      one.connect(probe).connect(run.an);
      const list = plan(env, shape, canHold());
      apply(amp.gain, list, t0);
      apply(probe.gain, list, t0);
      const end = t0 + env.g + env.r;
      for (const n of [osc, one]) {
        n.start(t0);
        n.stop(end + 0.05);
      }
      run.voice = { t0, end, nodes: [osc, one], amps: [amp, probe] };
      trace.current = new Float32Array(Math.ceil(SPAN / BIN)).fill(NaN);
      now.current = null;
      setActive(-1);
      setPlaying(true);
    });
  };

  useFrame(
    () => {
      const e = engine.current;
      const v = e?.voice;
      if (!e || !v || !trace.current) return false;
      const t = e.ctx.currentTime - v.t0;
      // the analyser holds the latest 2048 samples; the last one is (about) now
      e.an.getFloatTimeDomainData(e.buf);
      const sr = e.ctx.sampleRate;
      const n = e.buf.length;
      for (let i = 0; i < n; i++) {
        const ts = t - (n - 1 - i) / sr;
        if (ts < 0 || ts >= SPAN) continue;
        trace.current[Math.floor(ts / BIN)] = e.buf[i]!;
      }
      const done = e.ctx.currentTime > v.end + 0.06;
      now.current = done ? null : Math.max(0, t);
      let k = -1;
      lines.forEach((ln, i) => {
        if (ln.at >= 0 && ln.at <= t) k = i;
      });
      setActive(done ? -1 : k);
      if (!reduced) paint(true);
      if (done) {
        e.voice = null;
        setPlaying(false);
        setTimeout(() => {
          if (engine.current === e && !e.voice) void e.ctx.suspend();
        }, 200);
        return false;
      }
    },
    playing,
    figure,
  );
  useEffect(
    () => () => {
      void engine.current?.ctx.close();
      engine.current = null;
    },
    [],
  );

  // handles: drag, or arrow keys
  const pos = (h: Handle) => {
    const at = { a: [env.a, 1], ds: [env.a + env.d, env.s], g: [env.g, level(env, shape, env.g)], r: [env.g + env.r, 0] }[h];
    return at as [number, number];
  };
  const dragging = useRef<Handle | null>(null);
  const onDown = (h: Handle) => (e: PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragging.current = h;
  };
  const onMove = (e: PointerEvent<HTMLButtonElement>) => {
    const h = dragging.current;
    const r = canvas.current?.getBoundingClientRect();
    if (!h || !r || !L) return;
    const t = L.T(e.clientX - r.left);
    const v = L.V(e.clientY - r.top);
    if (h === "a") update({ a: t });
    else if (h === "ds") update({ d: t - env.a, s: v });
    else if (h === "g") update({ g: t });
    else update({ r: t - env.g });
  };
  const onUp = () => {
    dragging.current = null;
  };
  const onKey = (h: Handle) => (e: KeyboardEvent<HTMLButtonElement>) => {
    const dt = (e.shiftKey ? 0.1 : 0.01) * (e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0);
    const dv = (e.shiftKey ? 0.1 : 0.01) * (e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0);
    if (!dt && !(dv && h === "ds")) return;
    e.preventDefault();
    if (h === "a") update({ a: env.a + dt });
    else if (h === "ds") update({ d: env.d + dt, s: env.s + dv });
    else if (h === "g") update({ g: env.g + dt });
    else update({ r: env.r + dt });
  };

  // numbers, read from the browser's render when it is there
  const gainAt = (t: number) => (rendered ? Math.max(0, sample(rendered, t)) : level(env, shape, t));
  const peak = useMemo(() => {
    if (!rendered) return Math.min(1, env.g / env.a);
    let m = 0;
    for (const v of rendered) m = Math.max(m, v);
    return m;
  }, [rendered, env]);
  const atOff = gainAt(env.g);
  const halfRel = toDb(gainAt(env.g + env.r / 2)) - toDb(atOff);
  const audibleUntil = useMemo(() => {
    // the last moment the gain is at or above 0.001, 60 dB under full scale
    for (let t = SPAN; t >= 0; t -= 0.0005) if ((rendered ? sample(rendered, t) : level(env, shape, t)) >= 0.001) return t;
    return 0;
  }, [rendered, env, shape]);

  const label = `Gain envelope over ${SPAN} seconds, ${shape === "linear" ? "linear ramps" : "exponential setTargetAtTime curves"} for decay and release: attack ${msText(env.a)}, decay ${msText(env.d)}, sustain ${env.s}, note off at ${msText(env.g)}, release ${msText(env.r)}. Gain ${atOff.toFixed(2)} at note off; halfway through the release it is ${dbText(halfRel)} from there. Below, the same in decibels with the other shape dashed.`;

  return (
    <div className="space-y-8">
      <figure ref={figure} className="border border-rule bg-paper-2">
        <div className="grid lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="relative">
            <canvas ref={canvas} className="block h-[30rem] w-full sm:h-[32rem] lg:h-[34rem]" role="img" aria-label={label} />
            {L
              ? (["a", "ds", "g", "r"] as const).map((h) => {
                  const [t, v] = pos(h);
                  const what =
                    h === "a"
                      ? `attack ${msText(env.a)}`
                      : h === "ds"
                        ? `decay ${msText(env.d)}, sustain ${env.s}`
                        : h === "g"
                          ? `note off at ${msText(env.g)}`
                          : `release ${msText(env.r)}`;
                  return (
                    <button
                      key={h}
                      type="button"
                      aria-label={`${handleNames[h]} handle: ${what}. Left and right arrows change the time${h === "ds" ? ", up and down the sustain level" : ""}; Shift for bigger steps.`}
                      onPointerDown={onDown(h)}
                      onPointerMove={onMove}
                      onPointerUp={onUp}
                      onPointerCancel={onUp}
                      onKeyDown={onKey(h)}
                      className="group absolute grid size-7 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none place-items-center active:cursor-grabbing"
                      style={{ left: L.X(t), top: L.Yg(v) }}
                    >
                      <span className={`block size-3 border-[1.5px] border-mark group-hover:bg-mark ${h === "g" ? "rotate-45 bg-paper" : "bg-paper"}`} />
                    </button>
                  );
                })
              : null}
          </div>

          <div className="flex min-w-0 flex-col gap-5 border-t border-rule p-4 sm:p-5 lg:border-l lg:border-t-0">
            <div className="space-y-2">
              <p className="t-meta text-ink-3">The calls, on a GainNode g</p>
              <pre className="t-mono overflow-hidden border border-rule bg-paper px-3 py-2.5 text-[0.75rem] leading-relaxed text-ink">
                <code>
                  {lines.map((ln, i) => (
                    <span key={i} className={`block whitespace-pre-wrap break-words pl-[2ch] -indent-[2ch] ${ln.text.startsWith("//") ? "text-ink-3" : ""} ${i === active ? "bg-(--mark-soft) text-mark" : ""}`}>
                      {ln.text}
                    </span>
                  ))}
                </code>
              </pre>
              <p className="t-mono text-[0.75rem] text-ink-3">
                {hold ? "cancelAndHoldAtTime keeps the value reached at note off." : "No cancelAndHoldAtTime here: the plan is cut at note off by hand."}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-5">
              <Readout label="Peak" value={`${peak.toFixed(2)} · ${dbText(toDb(peak))}`} />
              <Readout label="At note off" value={`${atOff.toFixed(2)} · ${dbText(toDb(atOff))}`} />
              <Readout label="Half release" value={atOff > 0.001 ? dbText(halfRel) : "silent"} />
              <Readout label="Above −60 dB until" value={audibleUntil > 0 ? `${audibleUntil.toFixed(2)} s` : "never"} />
            </div>
          </div>
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Ink: the gain the browser renders from these calls (an OfflineAudioContext, {rendered ? "8 kHz" : "pending"}). In colour: the gain measured from the live graph while a note plays.
        </figcaption>
      </figure>

      <div className="space-y-4">
        <Controls label="Envelope">
          <Button onClick={play} disabled={audio === false}>
            {playing ? "Play again" : "Play note"}
          </Button>
          <Select label="Preset" value={preset} options={presetOptions} onChange={choose} />
          <div role="group" aria-label="Decay and release" className="flex flex-col gap-1.5">
            <span className="t-meta text-ink-3" aria-hidden="true">
              Decay and release
            </span>
            <div className="flex flex-wrap gap-2">
              <Button pressed={shape === "linear"} onClick={() => chooseShape("linear")}>
                Linear ramps
              </Button>
              <Button pressed={shape === "target"} onClick={() => chooseShape("target")}>
                <span className="normal-case">setTargetAtTime</span>
              </Button>
            </div>
          </div>
        </Controls>
        <Controls label="Envelope times and level">
          <Slider label="Attack" value={Math.round(env.a * 1000)} min={2} max={1000} onChange={(v) => update({ a: v / 1000 })} format={(v) => `${v} ms`} />
          <Slider label="Decay" value={Math.round(env.d * 1000)} min={5} max={1500} step={5} onChange={(v) => update({ d: v / 1000 })} format={(v) => `${v} ms`} />
          <Slider label="Sustain" value={env.s} min={0} max={1} step={0.01} onChange={(v) => update({ s: v })} format={(v) => v.toFixed(2)} />
          <Slider label="Note off" value={Math.round(env.g * 1000)} min={20} max={1800} step={10} onChange={(v) => update({ g: v / 1000 })} format={(v) => `${v} ms`} />
          <Slider label="Release" value={Math.round(env.r * 1000)} min={10} max={1200} step={10} onChange={(v) => update({ r: v / 1000 })} format={(v) => `${v} ms`} />
        </Controls>
        <Hint>
          {audio === false
            ? "This browser has no Web Audio API to play the note; the drawing still follows the model."
            : `Drag the four handles, or focus one and use the arrow keys (Shift for 100 ms). The note is an A3 sawtooth, ${NOTE_HZ} Hz; sound starts only when you press Play.`}
        </Hint>
      </div>
    </div>
  );
}
