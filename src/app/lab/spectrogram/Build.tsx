"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { clamp, useCanvasSize, useFrame, useReducedMotion, useTokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select } from "@/lab/ui";
import { blur, column, DB_LO, DURATION, F_MAX, F_MIN_LOG, getClip, RATE, rowBins, SIZES, spectraAt, tonePair, type Axis, type Size } from "./dsp";
import { drawStage, paintColumn, paintSheet, palette, plotBox, type Grid, type View } from "./draw";

type Mode = "still" | "sweep" | "mic";
type Engine = {
  ctx: AudioContext;
  an: AnalyserNode;
  db: Float32Array<ArrayBuffer>;
  src: AudioBufferSourceNode | null;
  stream: MediaStream | null;
  mic: MediaStreamAudioSourceNode | null;
  start: number;
  written: number;
};

const sizeOptions = SIZES.map((s) => ({ value: String(s) as `${Size}`, label: `${s} samples` }));
const axisOptions = [
  { value: "linear", label: `Linear, 0 to ${F_MAX / 1000} kHz` },
  { value: "log", label: `Log, ${F_MIN_LOG} Hz to ${F_MAX / 1000} kHz` },
] as const satisfies readonly { value: Axis; label: string }[];

const MINUS = "\u2212";
const hz = (f: number) => (f >= 1000 ? `${(f / 1000).toFixed(2)} kHz` : `${f.toFixed(f < 10 ? 2 : 1)} Hz`);
const ms = (s: number) => `${(s * 1000).toFixed(s < 0.01 ? 2 : 1)} ms`;

/** The picture's resolution: about one cell per CSS pixel of the plot, within limits. */
function dims(w: number, h: number) {
  const p = plotBox(w, h);
  return { cols: clamp(Math.round(p.w), 120, 640), rows: clamp(Math.round(p.h), 100, 480) };
}

const stillKey = (cols: number, rows: number, axis: Axis, n: number) => `${cols}x${rows} ${axis} ${n}`;

/** FFTs per column of the still picture: enough that windows sit at most a quarter window apart. */
const perColumn = (cols: number, n: number) => Math.max(1, Math.ceil((DURATION * RATE) / cols / (n / 4)));

export default function Build() {
  const [n, setN] = useState<Size>(2048);
  const [axis, setAxis] = useState<Axis>("linear");
  const [mode, setMode] = useState<Mode>("still");
  const [rate, setRate] = useState(RATE);
  // the settings of the last finished still picture; anything else is still being computed
  const [finished, setFinished] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [support, setSupport] = useState<{ audio: boolean; mic: boolean } | null>(null);
  const [peak, setPeak] = useState<{ f: number; db: number } | null>(null);
  const tokens = useTokens();
  const reduced = useReducedMotion();

  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);
  const grid = useRef<Grid | null>(null);
  const sheet = useRef<HTMLCanvasElement | null>(null);
  const lut = useRef<Uint32Array | null>(null);
  const engine = useRef<Engine | null>(null);
  const peakRef = useRef<number | null>(null);
  const frames = useRef(0);

  const still = size ? dims(size.w, size.h) : null;
  const busy = mode === "still" && (!still || finished !== stillKey(still.cols, still.rows, axis, n));
  const view: View = mode === "still" ? "clip" : reduced ? "wipe" : "scroll";
  const blurs = useMemo(() => blur(n, rate), [n, rate]);
  const pair = useMemo(() => tonePair(n), [n]);

  const redraw = () => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens) return;
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    drawStage(ctx, size.w, size.h, tokens, grid.current, sheet.current, {
      view,
      annotate: mode === "still" && !busy,
      peak: mode === "still" ? null : peakRef.current,
      n,
      rate,
    });
  };

  useEffect(() => {
    const id = requestAnimationFrame(() =>
      setSupport({
        audio: "AudioContext" in window,
        mic: !!navigator.mediaDevices?.getUserMedia,
      }),
    );
    return () => cancelAnimationFrame(id);
  }, []);

  // colours: rebuild the palette and repaint every cell when Day and Night swap
  useEffect(() => {
    if (!tokens) return;
    lut.current = palette(tokens);
    sheet.current ??= document.createElement("canvas");
    if (grid.current) paintSheet(sheet.current, grid.current, lut.current);
  }, [tokens]);

  // the still picture: the whole sample clip, Blackman-windowed FFTs across each column, a few columns per frame
  useEffect(() => {
    if (mode !== "still" || !size) return;
    const { cols, rows } = dims(size.w, size.h);
    const job = stillKey(cols, rows, axis, n);
    const next: Grid = { cols, rows, levels: new Uint8Array(cols * rows), head: 0, axis };
    const map = rowBins(rows, axis, n, RATE);
    const clip = getClip();
    const a = new Float32Array(n / 2 + 1);
    const b = new Float32Array(n / 2 + 1);
    // a column spans more samples than a small window holds: take several windows, at most a quarter of a
    // window apart, and keep each bin's loudest, so a click between two column centres is not lost
    const span = (DURATION * RATE) / cols;
    const per = perColumn(cols, n);
    const jobs = cols * per;
    const centre = (j: number) => Math.round(Math.floor(j / per) * span + ((j % per) + 0.5) * (span / per));
    const acc = new Float32Array(n / 2 + 1).fill(-Infinity);
    const take = (db: Float32Array, j: number) => {
      for (let k = 0; k < acc.length; k++) if (db[k]! > acc[k]!) acc[k] = db[k]!;
      if (j % per === per - 1) {
        column(acc, map, next.levels, Math.floor(j / per) * rows);
        acc.fill(-Infinity);
      }
    };
    let j = 0;
    let raf = 0;
    const step = () => {
      const t0 = performance.now();
      while (j < jobs && performance.now() - t0 < 10) {
        const two = j + 1 < jobs;
        spectraAt(clip, [centre(j), two ? centre(j + 1) : null], n, a, two ? b : null);
        take(a, j);
        if (two) take(b, j + 1);
        j += two ? 2 : 1;
      }
      const c = Math.floor(j / per);
      const done = c >= cols;
      // progress is drawn column by column, unless motion is reduced: then only the finished picture
      if (done || !reduced) {
        grid.current = next;
        sheet.current ??= document.createElement("canvas");
        if (lut.current) paintSheet(sheet.current, next, lut.current);
      }
      if (done) setFinished(job);
      if (!done) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [mode, size, axis, n, reduced]);

  // draw whenever anything shown changes
  useEffect(redraw);

  // live: the analyser's newest spectrum, written into as many columns as the clock has advanced
  const stage = useRef<HTMLDivElement>(null);
  useFrame(
    () => {
      const e = engine.current;
      const g = grid.current;
      if (!e || !g || !sheet.current || !lut.current) return;
      const due = Math.floor(((e.ctx.currentTime - e.start) / DURATION) * g.cols);
      if (due > e.written) {
        e.an.getFloatFrequencyData(e.db);
        const map = rowBins(g.rows, g.axis, e.an.fftSize, e.ctx.sampleRate);
        const spectrum = e.db;
        const full = new Float32Array(spectrum.length + 1);
        full.set(spectrum);
        full[spectrum.length] = spectrum[spectrum.length - 1]!;
        const steps = Math.min(g.cols, due - e.written);
        for (let i = 0; i < steps; i++) {
          column(full, map, g.levels, g.head * g.rows);
          paintColumn(sheet.current, g, lut.current, g.head);
          g.head = (g.head + 1) % g.cols;
        }
        e.written = due;
        // the loudest bin in the drawn range
        const bin = e.ctx.sampleRate / e.an.fftSize;
        let best = -Infinity;
        let k0 = -1;
        for (let k = Math.ceil((g.axis === "log" ? F_MIN_LOG : 20) / bin); k < Math.min(spectrum.length, F_MAX / bin); k++) {
          if (spectrum[k]! > best) {
            best = spectrum[k]!;
            k0 = k;
          }
        }
        peakRef.current = k0 > 0 && best > -100 ? k0 * bin : null;
        if (frames.current++ % 20 === 0) setPeak(peakRef.current === null ? null : { f: peakRef.current, db: best });
      }
      redraw();
    },
    mode !== "still",
    stage,
  );

  // the FFT size follows the select while live
  useEffect(() => {
    const e = engine.current;
    if (!e || mode === "still") return;
    e.an.fftSize = n;
    e.db = new Float32Array(n / 2);
  }, [n, mode]);

  // a new frequency axis while live starts the picture again, since old columns used the old rows
  useEffect(() => {
    const g = grid.current;
    if (mode === "still" || !g || g.axis === axis) return;
    g.axis = axis;
    g.levels.fill(0);
    g.head = 0;
    if (sheet.current && lut.current) paintSheet(sheet.current, g, lut.current);
  }, [axis, mode]);

  const ensureEngine = () => {
    if (engine.current) return engine.current;
    // at the clip's own rate, so the sample plays without resampling and the live picture matches the still one
    let ctx: AudioContext;
    try {
      ctx = new AudioContext({ sampleRate: RATE });
    } catch {
      ctx = new AudioContext();
    }
    const an = new AnalyserNode(ctx, { fftSize: n, smoothingTimeConstant: 0 });
    const e: Engine = { ctx, an, db: new Float32Array(n / 2), src: null, stream: null, mic: null, start: 0, written: 0 };
    engine.current = e;
    return e;
  };

  /** Prepare the grid for live columns: cleared to scroll in from the right, or kept to be wiped over. */
  const beginLive = (e: Engine) => {
    const g = grid.current;
    if (g) {
      g.head = 0;
      g.axis = axis;
      if (!reduced) {
        g.levels.fill(0);
        if (sheet.current && lut.current) paintSheet(sheet.current, g, lut.current);
      }
    }
    e.start = e.ctx.currentTime;
    e.written = 0;
    frames.current = 0;
    // the still picture is computed afresh when live mode ends
    setFinished(null);
    peakRef.current = null;
    setPeak(null);
    setRate(e.ctx.sampleRate);
  };

  const stop = () => {
    const e = engine.current;
    if (e) {
      if (e.src) {
        e.src.onended = null;
        try {
          e.src.stop();
        } catch {}
        e.src.disconnect();
        e.src = null;
      }
      if (e.mic) {
        e.mic.disconnect();
        e.mic = null;
      }
      e.stream?.getTracks().forEach((t) => t.stop());
      e.stream = null;
      void e.ctx.suspend();
    }
    peakRef.current = null;
    setPeak(null);
    setRate(RATE);
    setMode("still");
  };

  const playSweep = async () => {
    if (mode === "sweep") return stop();
    stop();
    setNote(null);
    const e = ensureEngine();
    await e.ctx.resume();
    const buf = e.ctx.createBuffer(1, getClip().length, RATE);
    buf.copyToChannel(getClip(), 0);
    const src = new AudioBufferSourceNode(e.ctx, { buffer: buf });
    const gain = new GainNode(e.ctx, { gain: 0.6 });
    src.connect(gain);
    gain.connect(e.ctx.destination);
    // the analyser reads the clip before the gain, so the picture matches the still one
    src.connect(e.an);
    src.onended = () => stop();
    e.src = src;
    e.an.fftSize = n;
    e.db = new Float32Array(n / 2);
    beginLive(e);
    src.start();
    setMode("sweep");
  };

  const startMic = async () => {
    if (mode === "mic") return stop();
    stop();
    setNote(null);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch (err) {
      const name = err instanceof DOMException ? err.name : "";
      setNote(name === "NotAllowedError" ? "Microphone permission was declined, so the still picture of the sample stays." : "No microphone could be opened here, so the still picture of the sample stays.");
      return;
    }
    const e = ensureEngine();
    await e.ctx.resume();
    const mic = e.ctx.createMediaStreamSource(stream);
    // to the analyser only: nothing is played back, so there is no feedback
    mic.connect(e.an);
    e.stream = stream;
    e.mic = mic;
    e.an.fftSize = n;
    e.db = new Float32Array(n / 2);
    beginLive(e);
    setMode("mic");
  };

  // a hidden tab stops listening; leaving the page closes the context
  useEffect(() => {
    if (mode === "still") return;
    const onHide = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  });
  useEffect(
    () => () => {
      const e = engine.current;
      e?.stream?.getTracks().forEach((t) => t.stop());
      void e?.ctx.close();
      engine.current = null;
    },
    [],
  );

  const axisWords = axis === "linear" ? `frequency from 0 to ${F_MAX / 1000} kHz upward on a linear axis` : `frequency from ${F_MIN_LOG} Hz to ${F_MAX / 1000} kHz upward on a log axis`;
  const label =
    mode === "still"
      ? `Spectrogram of the sample clip, 0 to ${DURATION} seconds across, ${axisWords}, darker is louder. FFT size ${n}. A sweep rises from 100 Hz to 11 kHz, three clicks run from bottom to top, and the two tones at 3000 and 3300 Hz ${pair.resolved ? "show as two lines" : "blur into one band"}.`
      : `Live spectrogram of ${mode === "mic" ? "your microphone" : "the sample clip as it plays"}, the last ${DURATION} seconds, ${axisWords}. FFT size ${n}.${peak ? ` Loudest now ${hz(peak.f)}.` : ""}`;

  const cols = still?.cols ?? 0;
  const hop = cols ? { s: DURATION / cols / perColumn(cols, n), per: perColumn(cols, n) } : null;
  const caption =
    mode === "still"
      ? busy
        ? `Computing ${n}-point spectra of the sample clip`
        : `Sample clip: ${DURATION} seconds at ${RATE / 1000} kHz, computed here with the AnalyserNode's recipe, ${hop ? `an FFT every ${ms(hop.s)}${hop.per > 1 ? `, the loudest of ${hop.per} kept in each column` : ""}` : "FFTs across each column"}. Darker is louder.`
      : `Live: ${mode === "mic" ? "your microphone (stays on this device)" : "the sample clip, playing"}, an AnalyserNode at ${(rate / 1000).toFixed(1)} kHz${peak ? `, loudest now ${hz(peak.f)} at ${MINUS}${Math.abs(Math.round(peak.db))} dB` : ""}`;

  return (
    <div ref={stage} className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <canvas ref={canvas} className="block h-[clamp(18rem,44vw,28rem)] w-full" role="img" aria-label={label} />
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">{caption}</figcaption>
      </figure>

      <Controls label="Spectrogram">
        <Select label="FFT size" value={String(n) as `${Size}`} options={sizeOptions} onChange={(v) => setN(Number(v) as Size)} />
        <Select label="Frequency axis" value={axis} options={axisOptions} onChange={setAxis} />
        <Button onClick={() => void playSweep()} pressed={mode === "sweep"} disabled={support?.audio === false}>
          {mode === "sweep" ? "Stop" : "Play the sample"}
        </Button>
        <Button onClick={() => void startMic()} pressed={mode === "mic"} disabled={support?.mic === false || support?.audio === false}>
          {mode === "mic" ? "Stop microphone" : "Use microphone"}
        </Button>
      </Controls>
      {note ? <p className="t-meta text-ink-3">{note}</p> : null}
      {support && (!support.audio || !support.mic) ? (
        <p className="t-meta text-ink-3">
          {!support.audio ? "This browser has no Web Audio API, so only the still picture is shown." : "This browser offers no microphone access; the sample still plays."}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3">
        <Readout label="Bin spacing" value={hz(rate / n)} />
        <Readout label="Window length" value={ms(n / rate)} />
        <Readout label="Time blur, 6 dB" value={ms(blurs.time)} />
        <Readout label="Frequency blur, 6 dB" value={hz(blurs.freq)} />
        <Readout label="Blur product" value={`${(blurs.time * blurs.freq).toFixed(3)} s·Hz`} />
        <Readout label="Tones 300 Hz apart" value={pair.resolved ? (pair.floor ? `Two peaks, valley below ${MINUS}${-DB_LO} dB` : `Two peaks, ${pair.dip > 20 ? Math.round(pair.dip) : pair.dip.toFixed(1)} dB valley`) : "One peak"} />
      </div>

      <Hint>
        Change the FFT size and watch the trade: small sizes keep the clicks sharp and smear the tones together; large sizes split the tones and stretch the clicks. Sound and the microphone start only when you press their buttons.
      </Hint>
    </div>
  );
}
