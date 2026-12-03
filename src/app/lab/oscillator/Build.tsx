"use client";

import { useEffect, useRef, useState } from "react";
import { useCanvasSize, useFrame, useTokens, type CanvasSize, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Slider } from "@/lab/ui";
import { analyse, analyserSpectrum, FFT_SIZE, noteName, partials, PREVIEW_RATE, renderOffline, semiToHz, series, timeBase, WAVES, type Analysis, type Wave } from "./dsp";
import { drawScope, drawSpectrum, type Frame } from "./draw";

const MINUS = "−";
const signed = (v: number, d = 1) => (v < 0 ? `${MINUS}${(-v).toFixed(d)}` : v.toFixed(d));
const rel = (v: number) => (Number.isFinite(v) ? `${signed(v)} dB` : "absent");
const theory = (wave: Wave, k: number) => {
  const a = series(wave, k);
  return a ? 20 * Math.log10(a) : -Infinity;
};

type Engine = { ctx: AudioContext; amp: GainNode; an: AnalyserNode; osc: OscillatorNode | null; time: Float32Array<ArrayBuffer>; db: Float32Array<ArrayBuffer> };

function paint(canvas: HTMLCanvasElement | null, size: CanvasSize | null, tokens: Tokens | null, f: Frame, which: "scope" | "spectrum") {
  const ctx = canvas?.getContext("2d");
  if (!ctx || !size || !tokens) return;
  ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
  ctx.clearRect(0, 0, size.w, size.h);
  if (which === "scope") drawScope(ctx, size.w, size.h, tokens, f);
  else drawSpectrum(ctx, size.w, size.h, tokens, f);
}

const waveOptions: { value: Wave; label: string }[] = WAVES.map((w) => ({ value: w, label: w[0]!.toUpperCase() + w.slice(1) }));

const shape: Record<Wave, string> = {
  sine: "only the fundamental",
  square: "odd harmonics only, each at 1 over k",
  sawtooth: "every harmonic, each at 1 over k",
  triangle: "odd harmonics only, each at 1 over k squared",
};

export default function Build() {
  const [wave, setWave] = useState<Wave>("square");
  const [semi, setSemi] = useState(24); // A3, 220 Hz
  const [gainDb, setGainDb] = useState(-12);
  const [playing, setPlaying] = useState(false);
  const [supported, setSupported] = useState<{ live: boolean; offline: boolean } | null>(null);
  const [preview, setPreview] = useState<Frame | null>(null);
  const [live, setLive] = useState<{ a: Analysis; rate: number } | null>(null);
  const tokens = useTokens();

  const freq = semiToHz(semi);
  const gain = 10 ** (gainDb / 20);

  const scope = useRef<HTMLCanvasElement>(null);
  const spectrum = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const scopeSize = useCanvasSize(scope);
  const spectrumSize = useCanvasSize(spectrum);
  const engine = useRef<Engine | null>(null);
  const frames = useRef(0);
  const starting = useRef(false);

  useEffect(() => {
    const id = requestAnimationFrame(() =>
      setSupported({
        live: "AudioContext" in window || "webkitAudioContext" in window,
        offline: typeof OfflineAudioContext !== "undefined",
      }),
    );
    return () => cancelAnimationFrame(id);
  }, []);

  // the silent preview: the same graph rendered offline, read with the analyser's recipe
  useEffect(() => {
    if (playing || !supported?.offline) return;
    let alive = true;
    const t = setTimeout(() => {
      void renderOffline(wave, freq, gain).then((time) => {
        if (!alive || !time) return;
        const db = analyserSpectrum(time);
        setPreview({ time, db, rate: PREVIEW_RATE, wave, freq, a: analyse(time, db, PREVIEW_RATE, freq), live: false });
      });
    }, 30);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [playing, supported, wave, freq, gain]);

  // the still drawing: preview while stopped
  useEffect(() => {
    if (playing || !preview) return;
    paint(scope.current, scopeSize, tokens, preview, "scope");
    paint(spectrum.current, spectrumSize, tokens, preview, "spectrum");
  }, [playing, preview, scopeSize, spectrumSize, tokens]);

  // follow the controls while playing, gliding to avoid clicks
  useEffect(() => {
    const e = engine.current;
    if (!playing || !e?.osc) return;
    const now = e.ctx.currentTime;
    e.osc.type = wave;
    e.osc.frequency.setTargetAtTime(freq, now, 0.01);
    e.amp.gain.setTargetAtTime(gain, now, 0.01);
  }, [playing, wave, freq, gain]);

  useFrame(
    () => {
      const e = engine.current;
      if (!e) return false;
      e.an.getFloatTimeDomainData(e.time);
      e.an.getFloatFrequencyData(e.db);
      const rate = e.ctx.sampleRate;
      const a = analyse(e.time, e.db, rate, freq);
      const f: Frame = { time: e.time, db: e.db, rate, wave, freq, a, live: true };
      paint(scope.current, scopeSize, tokens, f, "scope");
      paint(spectrum.current, spectrumSize, tokens, f, "spectrum");
      if (frames.current++ % 10 === 0) setLive({ a, rate });
    },
    playing,
    stage,
  );

  const stop = () => {
    const e = engine.current;
    if (e?.osc) {
      const now = e.ctx.currentTime;
      e.amp.gain.cancelScheduledValues(now);
      e.amp.gain.setTargetAtTime(0, now, 0.01);
      e.osc.stop(now + 0.1);
      e.osc = null;
      // once the fade is out, let the audio thread sleep until the next Play
      setTimeout(() => {
        if (engine.current === e && !e.osc && !starting.current) void e.ctx.suspend();
      }, 200);
    }
    setPlaying(false);
    setLive(null);
  };

  const play = () => {
    if (playing) return stop();
    if (starting.current) return;
    let e = engine.current;
    if (!e) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) {
        setSupported((s) => ({ offline: s?.offline ?? false, live: false }));
        return;
      }
      const ctx = new AC();
      const an = new AnalyserNode(ctx, { fftSize: FFT_SIZE, smoothingTimeConstant: 0.5 });
      const amp = new GainNode(ctx, { gain: 0 });
      amp.connect(an).connect(ctx.destination);
      e = { ctx, amp, an, osc: null, time: new Float32Array(FFT_SIZE), db: new Float32Array(FFT_SIZE / 2) };
      engine.current = e;
    }
    const run = e;
    starting.current = true;
    void run.ctx.resume().then(() => {
      starting.current = false;
      const osc = new OscillatorNode(run.ctx, { type: wave, frequency: freq });
      osc.connect(run.amp);
      osc.start();
      run.osc = osc;
      run.amp.gain.cancelScheduledValues(run.ctx.currentTime);
      run.amp.gain.setTargetAtTime(gain, run.ctx.currentTime, 0.01);
      frames.current = 0;
      setPlaying(true);
    });
  };

  // a hidden tab stops the tone; leaving the page closes the context
  useEffect(() => {
    if (!playing) return;
    const onHide = () => {
      if (document.hidden) stop();
    };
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

  const a = playing ? live?.a : preview?.a;
  const rate = playing ? (live?.rate ?? PREVIEW_RATE) : PREVIEW_RATE;
  const name = waveOptions.find((o) => o.value === wave)!.label.toLowerCase();
  const fmt = (v: number) => `${v.toFixed(1)} Hz`;

  return (
    <div ref={stage} className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="grid lg:grid-cols-2">
          <canvas
            ref={scope}
            className="block h-[clamp(14rem,34vw,19rem)] w-full border-b border-rule lg:border-r lg:border-b-0"
            role="img"
            aria-label={`Oscilloscope, ${timeBase(freq)} milliseconds from a rising zero crossing: a ${name} wave at ${fmt(freq)}, one period ${(1000 / freq).toFixed(2)} milliseconds${a ? `, peak ${signed(a.peakDb)} dBFS` : ""}.`}
          />
          <canvas
            ref={spectrum}
            className="block h-[clamp(14rem,34vw,19rem)] w-full"
            role="img"
            aria-label={`Spectrum from 20 Hz to ${(rate / 2000).toFixed(rate % 2000 ? 2 : 0)} kHz on a log axis: ${shape[wave]}, ${partials(wave, freq, rate)} of them below the Nyquist frequency.${a ? ` Second harmonic ${rel(a.rel[0])}, third ${rel(a.rel[1])} against the fundamental.` : ""}`}
          />
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          {playing
            ? `Live: an AnalyserNode after the gain, ${FFT_SIZE} samples at ${(rate / 1000).toFixed(1)} kHz`
            : supported?.offline === false
              ? "This browser has no Web Audio API, so there is nothing to render or play."
              : `Silent preview: the same oscillator rendered in an OfflineAudioContext at ${PREVIEW_RATE / 1000} kHz. Press Play to hear it live.`}
        </figcaption>
      </figure>

      <Controls label="Oscillator">
        <Button onClick={play} pressed={playing} disabled={supported?.live === false}>
          {playing ? "Stop" : "Play"}
        </Button>
        <div role="group" aria-label="Waveform" className="flex flex-col gap-1.5">
          <span className="t-meta text-ink-3" aria-hidden="true">
            Waveform
          </span>
          <div className="flex flex-wrap gap-2">
            {waveOptions.map((o) => (
              <Button key={o.value} pressed={wave === o.value} onClick={() => setWave(o.value)}>
                {o.label}
              </Button>
            ))}
          </div>
        </div>
        <Slider label="Frequency" value={semi} min={0} max={72} onChange={setSemi} width="w-56" format={(v) => `${noteName(v)} · ${semiToHz(v).toFixed(1)} Hz`} />
        <Slider label="Gain" value={gainDb} min={-40} max={0} onChange={setGainDb} format={(v) => `${signed(v, 0)} dB`} />
      </Controls>
      {supported?.live === false && supported.offline ? <p className="t-meta text-ink-3">This browser cannot play Web Audio live; the preview above is still computed.</p> : null}

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
        <Readout label="Period" value={`${(1000 / freq).toFixed(3)} ms`} />
        <Readout label="Fundamental, measured" value={a ? fmt(a.fundHz) : "measuring"} />
        <Readout
          label="2nd harmonic"
          value={
            <>
              {a ? rel(a.rel[0]) : "measuring"}
              <span className="t-meta mt-1 block text-ink-3">series {rel(theory(wave, 2))}</span>
            </>
          }
        />
        <Readout
          label="3rd harmonic"
          value={
            <>
              {a ? rel(a.rel[1]) : "measuring"}
              <span className="t-meta mt-1 block text-ink-3">series {rel(theory(wave, 3))}</span>
            </>
          }
        />
        <Readout label="Series terms below Nyquist" value={String(partials(wave, freq, rate))} />
      </div>

      <Hint>
        Sound starts only when you press Play. Change the waveform and watch the harmonic ladder: the marks are what the Fourier series predicts, the line is what the analyser measures.
      </Hint>
    </div>
  );
}
