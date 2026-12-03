"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useCanvasSize, useFrame, useTokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import { freqOf, HIGH_HZ, LOW_HZ, noteOf, SERIES, stats, type Mapping, type SeriesId } from "./data";
import { draw, layout } from "./draw";

const seriesOptions = [
  { value: "temperature", label: "Weekly temperature" },
  { value: "latency", label: "Daily p95 latency" },
  { value: "walk", label: "Random walk" },
] as const satisfies readonly { value: SeriesId; label: string }[];
const mapOptions = [
  { value: "pitch", label: "Pitch (log of Hz)" },
  { value: "hz", label: "Hz (linear)" },
  { value: "semitone", label: "Pitch, snapped to semitones" },
] as const satisfies readonly { value: Mapping; label: string }[];

const MINUS = "−";
const signed = (v: number, d: number) => `${v < 0 ? MINUS : v > 0 ? "+" : ""}${Math.abs(v).toFixed(d)}`;

type Run = { osc: OscillatorNode; amp: GainNode; t0: number; from: number; step: number; end: number };
type Engine = { ctx: AudioContext; out: GainNode; run: Run | null };

export default function Build() {
  const [id, setId] = useState<SeriesId>("temperature");
  const [map, setMap] = useState<Mapping>("pitch");
  const [at, setAt] = useState(() => SERIES.temperature.values.indexOf(Math.max(...SERIES.temperature.values)));
  const [sound, setSound] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(12);
  const [audio, setAudio] = useState<boolean | null>(null);
  const tokens = useTokens();
  const s = SERIES[id];
  const st = useMemo(() => stats(s.values), [s]);
  const n = s.values.length;
  const descId = useId();

  useEffect(() => {
    const r = requestAnimationFrame(() => setAudio("AudioContext" in window));
    return () => cancelAnimationFrame(r);
  }, []);

  const fOf = (i: number) => freqOf((s.values[i]! - st.lo) / (st.hi - st.lo || 1), map);
  const fmt = (v: number) => `${v.toFixed(s.decimals)}${s.unit ? ` ${s.unit}` : ""}`;

  // the drawing
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !size || !tokens) return;
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    draw(ctx, tokens, s, map, at, size.w, size.h);
  }, [size, tokens, s, map, at]);

  // sound
  const engine = useRef<Engine | null>(null);
  const ensure = () => {
    if (engine.current) return engine.current;
    const AC = window.AudioContext;
    if (!AC) {
      setAudio(false);
      return null;
    }
    const ctx = new AC();
    const out = new GainNode(ctx, { gain: 0.22 });
    out.connect(ctx.destination);
    engine.current = { ctx, out, run: null };
    return engine.current;
  };
  /** A short note at one point's pitch. */
  const blip = (f: number) => {
    const e = ensure();
    if (!e) return;
    void e.ctx.resume().then(() => {
      const t = e.ctx.currentTime + 0.005;
      const osc = new OscillatorNode(e.ctx, { type: "triangle", frequency: f });
      const amp = new GainNode(e.ctx, { gain: 0 });
      osc.connect(amp).connect(e.out);
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(1, t + 0.008);
      amp.gain.setTargetAtTime(0, t + 0.07, 0.03);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  };
  const stop = () => {
    const e = engine.current;
    const r = e?.run;
    if (e && r) {
      const t = e.ctx.currentTime;
      r.amp.gain.cancelScheduledValues(t);
      r.amp.gain.setTargetAtTime(0, t, 0.01);
      r.osc.stop(t + 0.08);
      e.run = null;
    }
    setPlaying(false);
  };
  /** The series from the cursor to the end as one tone, its frequency stepped on the audio clock. */
  const play = () => {
    if (playing) return stop();
    const e = ensure();
    if (!e) return;
    setSound(true);
    const from = at >= n - 1 ? 0 : at;
    void e.ctx.resume().then(() => {
      const step = 1 / rate;
      const t0 = e.ctx.currentTime + 0.03;
      const osc = new OscillatorNode(e.ctx, { type: "triangle", frequency: fOf(from) });
      const amp = new GainNode(e.ctx, { gain: 0 });
      osc.connect(amp).connect(e.out);
      for (let i = from; i < n; i++) osc.frequency.setValueAtTime(fOf(i), t0 + (i - from) * step);
      const end = t0 + (n - from) * step;
      amp.gain.setValueAtTime(0, t0);
      amp.gain.linearRampToValueAtTime(1, t0 + 0.01);
      amp.gain.setValueAtTime(1, end - 0.02);
      amp.gain.linearRampToValueAtTime(0, end);
      osc.start(t0);
      osc.stop(end + 0.02);
      e.run = { osc, amp, t0, from, step, end };
      setAt(from);
      setPlaying(true);
    });
  };
  // the cursor follows the tone, read from the audio clock
  const stage = useRef<HTMLElement>(null);
  useFrame(
    () => {
      const e = engine.current;
      const r = e?.run;
      if (!e || !r) return false;
      const now = e.ctx.currentTime;
      if (now >= r.end) {
        e.run = null;
        setAt(n - 1);
        setPlaying(false);
        return false;
      }
      setAt(Math.min(n - 1, r.from + Math.max(0, Math.floor((now - r.t0) / r.step))));
    },
    playing,
    stage,
  );
  useEffect(() => {
    if (!playing) return;
    const onHide = () => document.hidden && stop();
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  });
  useEffect(
    () => () => {
      void engine.current?.ctx.close();
      engine.current = null;
    },
    [],
  );

  // moving the cursor by hand
  const go = (i: number) => {
    const k = Math.max(0, Math.min(n - 1, i));
    if (playing) stop();
    if (k === at) return;
    setAt(k);
    if (sound) blip(fOf(k));
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, number> = { ArrowRight: at + 1, ArrowUp: at + 1, ArrowLeft: at - 1, ArrowDown: at - 1, PageUp: at + 10, PageDown: at - 10, Home: 0, End: n - 1 };
    if (e.key in moves) {
      e.preventDefault();
      go(moves[e.key]!);
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      play();
    }
  };
  const dragging = useRef(false);
  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const r = canvas.current?.getBoundingClientRect();
    if (!r || !size) return;
    go(layout(size.w, size.h, s).I(e.clientX - r.left));
  };
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus();
    dragging.current = true;
    pick(e);
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (dragging.current) pick(e);
  };
  const onUp = () => {
    dragging.current = false;
  };

  const choose = (v: SeriesId) => {
    stop();
    setId(v);
    setAt(SERIES[v].values.indexOf(Math.max(...SERIES[v].values)));
  };
  const chooseMap = (m: Mapping) => {
    stop();
    setMap(m);
  };

  // numbers
  const v = s.values[at]!;
  const f = fOf(at);
  const note = noteOf(f);
  const prev = at > 0 ? 12 * Math.log2(f / fOf(at - 1)) : null;
  const span = st.hi - st.lo;
  // the value that one semitone covers at the bottom and the top of the range
  const perSemi = (fAt: number, dir: 1 | -1) => {
    const g = fAt * 2 ** (dir / 12);
    const du = map === "hz" ? Math.abs(g - fAt) / (HIGH_HZ - LOW_HZ) : 1 / (12 * 2);
    return du * span;
  };
  const semiLow = perSemi(LOW_HZ, 1);
  const semiHigh = perSemi(HIGH_HZ, -1);
  const valuetext = `${s.step} ${at + 1} of ${n}: ${fmt(v)}, pitch ${note.name.replace("♯", " sharp ")}, ${Math.round(f)} hertz`;
  const unitWord = s.unit ? ` ${s.unit}` : "";

  return (
    <div className="space-y-8">
      <figure ref={stage} className="border border-rule bg-paper-2">
        <div
          role="slider"
          tabIndex={0}
          aria-label={`${s.title}, sample data, as a chart you can listen to`}
          aria-describedby={descId}
          aria-valuemin={1}
          aria-valuemax={n}
          aria-valuenow={at + 1}
          aria-valuetext={valuetext}
          onKeyDown={onKey}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          className="cursor-crosshair touch-none focus-visible:outline-offset-[-3px]"
        >
          <canvas ref={canvas} aria-hidden="true" className="block h-[clamp(20rem,44vw,26rem)] w-full" />
        </div>
        <figcaption className="border-t border-rule px-4 py-3">
          <p id={descId} className="t-mono text-[0.8125rem] text-ink-2">
            {s.title}, sample data: {n} values from {fmt(st.lo)} ({s.step.toLowerCase()} {st.iLo + 1}) to {fmt(st.hi)} ({s.step.toLowerCase()} {st.iHi + 1}), mean {fmt(st.mean)}. The minimum sounds at A3, {LOW_HZ} Hz, the maximum at A5, {HIGH_HZ} Hz.
          </p>
        </figcaption>
      </figure>

      <div className="space-y-4">
        <Controls label="Listening">
          <Button onClick={play} disabled={audio === false}>
            {playing ? "Stop" : at >= n - 1 ? "Play from the start" : "Play from the cursor"}
          </Button>
          <Button onClick={() => setSound((x) => !x)} pressed={sound} disabled={audio === false}>
            Sound while scrubbing
          </Button>
          <Select label="Sample series" value={id} options={seriesOptions} onChange={choose} />
          <Select label="Value to frequency" value={map} options={mapOptions} onChange={chooseMap} />
          <Slider label="Playback" value={rate} min={4} max={30} onChange={setRate} format={(x) => `${x} points/s`} width="w-48" />
        </Controls>
        <Hint>
          {audio === false
            ? "This browser has no Web Audio API, so the chart cannot sound; the keys and the readouts still work."
            : "Focus the chart, then Left and Right step through the points, Page Up and Page Down jump ten, Home and End go to the ends, Space plays. Sound starts only after you press Play or turn on sound while scrubbing."}
        </Hint>
      </div>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
        <Readout label="Point" value={`${s.step} ${at + 1} of ${n}`} />
        <Readout label="Value" value={fmt(v)} />
        <Readout label="Pitch" value={`${f.toFixed(1)} Hz · ${note.name} ${signed(note.cents, 0)}¢`} />
        <Readout label="From the previous point" value={prev === null ? "first point" : `${signed(prev, 2)} semitones`} />
        <Readout label="One semitone, low · high" value={`${semiLow.toFixed(2)} · ${semiHigh.toFixed(2)}${unitWord}`} />
      </div>

      <details className="border-t border-rule pt-4">
        <summary className="t-meta cursor-pointer text-ink-3 hover:text-ink">The data as a table</summary>
        <div className="mt-4 max-h-80 overflow-y-auto border border-rule">
          <table className="t-mono w-full text-left text-[0.8125rem] tabular-nums">
            <caption className="sr-only">{s.title}, sample data, with the pitch each value sounds</caption>
            <thead className="sticky top-0 bg-paper-2 text-ink-3">
              <tr>
                <th scope="col" className="px-3 py-2 font-normal">
                  {s.step}
                </th>
                <th scope="col" className="px-3 py-2 font-normal">
                  Value
                </th>
                <th scope="col" className="px-3 py-2 font-normal">
                  Hz
                </th>
                <th scope="col" className="px-3 py-2 font-normal">
                  Note
                </th>
              </tr>
            </thead>
            <tbody className="text-ink">
              {s.values.map((x, i) => {
                const fi = fOf(i);
                return (
                  <tr key={i} className={`border-t border-rule ${i === at ? "bg-(--mark-soft) text-mark" : ""}`}>
                    <td className="px-3 py-1">{i + 1}</td>
                    <td className="px-3 py-1">{fmt(x)}</td>
                    <td className="px-3 py-1">{fi.toFixed(1)}</td>
                    <td className="px-3 py-1">{noteOf(fi).name}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
