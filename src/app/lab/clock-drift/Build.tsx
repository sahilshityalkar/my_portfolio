"use client";

import { useEffect, useRef, useState } from "react";
import { useCanvasSize, useFrame, useTokens, type CanvasSize, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import { axis, drawHistograms, drawTimeline, type Data } from "./draw";
import { audioSupported, LOOKAHEAD, makeAudioContext, Metronomes, MIN_DRIFT_RUN, stats, TICK_MS, WARM_UP, type Load, type Stats } from "./engine";
import { SAMPLE } from "./sample";

const MINUS = "−";
const ms = (s: number, d = 2) => `${s < 0 ? MINUS : ""}${Math.abs(s * 1000).toFixed(d)} ms`;

const sample: Data = { period: SAMPLE.period, a: SAMPLE.a.map((v) => v / 1000), b: SAMPLE.b.map((v) => v / 1000) };

const loadOptions: { value: Load; label: string }[] = [
  { value: "none", label: "None" },
  { value: "light", label: "Light: 2 to 12 ms tasks" },
  { value: "heavy", label: "Heavy: 10 to 60 ms tasks" },
];
type Hear = "both" | "a" | "b";
const hearOptions: { value: Hear; label: string }[] = [
  { value: "both", label: "Both (left and right)" },
  { value: "a", label: "setInterval only (left)" },
  { value: "b", label: "Audio clock only (right)" },
];

function paint(canvas: HTMLCanvasElement | null, size: CanvasSize | null, tokens: Tokens | null, draw: (ctx: CanvasRenderingContext2D, w: number, h: number, t: Tokens) => void) {
  const ctx = canvas?.getContext("2d");
  if (!ctx || !size || !tokens) return;
  ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
  ctx.clearRect(0, 0, size.w, size.h);
  draw(ctx, size.w, size.h, tokens);
}

function Numbers({ title, s, extra }: { title: string; s: Stats | null; extra?: { label: string; value: string } }) {
  return (
    <div className="space-y-3">
      <p className="t-meta text-ink">{title}</p>
      <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-6">
        <Readout label="Mean late" value={s ? ms(s.mean) : "not run"} />
        <Readout label="Jitter, SD" value={s ? ms(s.sd) : "not run"} />
        <Readout label="95th pct" value={s ? ms(s.p95) : "not run"} />
        <Readout label="Worst" value={s ? ms(s.worst) : "not run"} />
        <Readout label="Drift per min" value={s ? (Number.isFinite(s.drift) ? ms(s.drift) : `after ${WARM_UP + MIN_DRIFT_RUN} s`) : "not run"} />
        {extra ? <Readout label={extra.label} value={extra.value} /> : null}
      </div>
    </div>
  );
}

export default function Build() {
  const [tempo, setTempo] = useState(240);
  const [load, setLoad] = useState<Load>("none");
  const [hear, setHear] = useState<Hear>("both");
  const [running, setRunning] = useState(false);
  const [data, setData] = useState<Data>(sample);
  const [isSample, setIsSample] = useState(true);
  const [schedWorst, setSchedWorst] = useState<number>(SAMPLE.schedWorstMs / 1000);
  const [dropped, setDropped] = useState<number>(SAMPLE.dropped);
  const [supported, setSupported] = useState<boolean | null>(null);
  const tokens = useTokens();

  const m = useRef<Metronomes | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const timeline = useRef<HTMLCanvasElement>(null);
  const hist = useRef<HTMLCanvasElement>(null);
  const tSize = useCanvasSize(timeline);
  const hSize = useCanvasSize(hist);
  const frames = useRef(0);

  useEffect(() => {
    const id = requestAnimationFrame(() => setSupported(audioSupported()));
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    paint(timeline.current, tSize, tokens, (ctx, w, h, t) => drawTimeline(ctx, w, h, t, data));
    paint(hist.current, hSize, tokens, (ctx, w, h, t) => drawHistograms(ctx, w, h, t, data));
  }, [data, tSize, hSize, tokens]);

  // copy the running measurements out a few times a second
  useFrame(
    () => {
      const e = m.current;
      if (!e || frames.current++ % 8) return;
      const r = e.run;
      setData({ period: r.period, a: r.a.slice(), b: r.b.slice() });
      setSchedWorst(r.schedWorst);
      setDropped(r.dropped);
      if (!e.isRunning) setRunning(false);
    },
    running,
    stage,
  );

  useEffect(() => {
    m.current?.setHear(hear !== "b", hear !== "a");
  }, [hear]);
  useEffect(() => {
    m.current?.setLoad(load);
  }, [load]);

  // a hidden tab throttles timers to once a second: stop rather than record that
  useEffect(() => {
    if (!running) return;
    const onHide = () => {
      if (!document.hidden) return;
      m.current?.stop();
      setRunning(false);
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [running]);
  useEffect(
    () => () => {
      m.current?.dispose();
      m.current = null;
    },
    [],
  );

  const begin = (bpm: number) => {
    let e = m.current;
    if (!e) {
      const ctx = makeAudioContext();
      if (!ctx) {
        setSupported(false);
        return;
      }
      e = new Metronomes(ctx);
      m.current = e;
    }
    const run = e;
    run.setHear(hear !== "b", hear !== "a");
    run.setLoad(load);
    void run.ctx.resume().then(() => {
      run.start(60 / bpm);
      frames.current = 0;
      setIsSample(false);
      setData({ period: 60 / bpm, a: [], b: [] });
      setSchedWorst(0);
      setDropped(0);
      setRunning(true);
    });
  };
  const toggle = () => {
    if (running) {
      m.current?.stop();
      setRunning(false);
    } else begin(tempo);
  };
  const changeTempo = (v: number) => {
    setTempo(v);
    if (running) begin(v);
  };

  const sa = stats(data.a, data.period);
  const sb = stats(data.b, data.period);
  const { lo, hi } = axis(data);

  return (
    <div ref={stage} className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="grid lg:grid-cols-2">
          <canvas
            ref={timeline}
            className="block h-[clamp(14rem,32vw,18rem)] w-full border-b border-rule lg:border-r lg:border-b-0"
            role="img"
            aria-label={`${isSample ? "Sample run. " : ""}Lateness of each click against its beat, ${data.a.length} beats, axis from ${lo} to ${hi} milliseconds. ${
              sa && sb ? `setInterval clicks spread from ${ms(Math.min(...data.a))} to ${ms(sa.worst)}; audio clock clicks from ${ms(Math.min(...data.b))} to ${ms(sb.worst)}.` : ""
            }`}
          />
          <canvas
            ref={hist}
            className="block h-[clamp(14rem,32vw,18rem)] w-full"
            role="img"
            aria-label={`Histograms of the same errors. ${sa ? `setInterval: mean ${ms(sa.mean)}, standard deviation ${ms(sa.sd)}.` : ""} ${sb ? `Audio clock: mean ${ms(sb.mean)}, standard deviation ${ms(sb.sd)}.` : ""}`}
          />
        </div>
        <figcaption className="t-meta flex flex-wrap gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-ink-3">
          <span className="text-ink">
            {isSample ? "Sample data: a recorded run in headless Chromium on Linux. Press Start to measure your own browser." : running ? "Measuring your browser" : "Your run"}
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block size-2 bg-ink" />
            setInterval, sound now
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block size-2 bg-mark" />
            Audio clock, scheduled {Math.round(LOOKAHEAD * 1000)} ms ahead
          </span>
        </figcaption>
      </figure>

      <Controls label="Metronomes">
        <Button onClick={toggle} pressed={running} disabled={supported === false}>
          {running ? "Stop" : "Start"}
        </Button>
        <Slider label="Tempo" value={tempo} min={60} max={480} step={10} onChange={changeTempo} format={(v) => `${v} BPM`} />
        <Select label="Main thread load" value={load} options={loadOptions} onChange={setLoad} />
        <Select label="Listen to" value={hear} options={hearOptions} onChange={setHear} />
      </Controls>
      {supported === false ? <p className="t-meta text-ink-3">This browser has no Web Audio API, so neither metronome can run. The sample run above is still drawn.</p> : null}

      <div className="space-y-8">
        <Numbers title="setInterval: click when the timer fires" s={sa} extra={{ label: "Beats it never woke for", value: data.a.length ? String(dropped) : "not run" }} />
        <Numbers
          title="Audio clock: click scheduled with start(time)"
          s={sb}
          extra={{ label: `${TICK_MS} ms timer, worst late`, value: data.b.length ? ms(schedWorst, 1) : "not run" }}
        />
      </div>

      <Hint>
        Start plays both metronomes on one beat grid, setInterval in the left ear and the audio clock in the right. Add main thread load and watch which one spreads.
      </Hint>
    </div>
  );
}
