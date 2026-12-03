"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useCanvasSize, useFrame, useReducedMotion, useTokens, type CanvasSize, type Tokens } from "@/lab/kit";
import { Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import { drawDecay, drawLine, FAN } from "./draw";
import { isBlack, midiHz, midiName, pluck, t60, type Pluck } from "./ks";

const KEYS = "awsedftgyhujk";
const PREVIEW_RATE = 48000;
const MINUS = "−";

type Octave = "2" | "3" | "4";
const octaveOptions: { value: Octave; label: string }[] = [
  { value: "2", label: "C2 to C3" },
  { value: "3", label: "C3 to C4" },
  { value: "4", label: "C4 to C5" },
];

function paint(canvas: HTMLCanvasElement | null, size: CanvasSize | null, tokens: Tokens | null, draw: (ctx: CanvasRenderingContext2D, w: number, h: number, t: Tokens) => void) {
  const ctx = canvas?.getContext("2d");
  if (!ctx || !size || !tokens) return;
  ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
  ctx.clearRect(0, 0, size.w, size.h);
  draw(ctx, size.w, size.h, tokens);
}

const secs = (s: number) => (Number.isFinite(s) ? s.toFixed(2) : "∞");

export default function Build() {
  const [octave, setOctave] = useState<Octave>("2");
  const [decay, setDecay] = useState(2);
  const [bright, setBright] = useState(0.5);
  const [note, setNote] = useState(45); // A2
  const [seed, setSeed] = useState(1);
  const [rate, setRate] = useState(PREVIEW_RATE);
  const [pass, setPass] = useState(12);
  const [following, setFollowing] = useState(false);
  const [supported, setSupported] = useState<boolean | null>(null);
  const tokens = useTokens();
  const reduced = useReducedMotion();

  const lineCanvas = useRef<HTMLCanvasElement>(null);
  const decayCanvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const lineSize = useCanvasSize(lineCanvas);
  const decaySize = useCanvasSize(decayCanvas);
  const audio = useRef<{ ctx: AudioContext; out: GainNode } | null>(null);
  const sounding = useRef<{ at: number; n: number; passes: number } | null>(null);
  const seeds = useRef(1);
  const endAt = useRef(0);

  useEffect(() => {
    const id = requestAnimationFrame(() => setSupported("AudioContext" in window || "webkitAudioContext" in window));
    return () => cancelAnimationFrame(id);
  }, []);

  const p: Pluck = useMemo(() => pluck({ rate, target: midiHz(note), decay, bright, seed }), [rate, note, decay, bright, seed]);
  const last = p.passDb.length - 1;
  const shown = Math.min(pass, last);

  useEffect(() => {
    paint(lineCanvas.current, lineSize, tokens, (ctx, w, h, t) => drawLine(ctx, w, h, t, p, shown));
    paint(decayCanvas.current, decaySize, tokens, (ctx, w, h, t) => drawDecay(ctx, w, h, t, p, shown));
  }, [p, shown, lineSize, decaySize, tokens]);

  // while a note sounds, the drawing follows the pass the listener is hearing
  useFrame(
    () => {
      const a = audio.current;
      const s = sounding.current;
      if (!a || !s) return false;
      const k = Math.floor(((a.ctx.currentTime - s.at) * a.ctx.sampleRate) / s.n);
      if (k > s.passes) {
        setFollowing(false);
        return false;
      }
      setPass(Math.max(0, k));
    },
    following,
    stage,
  );

  const play = (m: number) => {
    let a = audio.current;
    if (!a) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) {
        setSupported(false);
        return;
      }
      const ctx = new AC();
      const out = new GainNode(ctx, { gain: 0.5 });
      out.connect(ctx.destination);
      a = { ctx, out };
      audio.current = a;
    }
    const run = a;
    seeds.current += 1;
    const s = seeds.current;
    const r = run.ctx.sampleRate;
    const pk = pluck({ rate: r, target: midiHz(m), decay, bright, seed: s });
    setRate(r);
    setNote(m);
    setSeed(s);
    void run.ctx.resume().then(() => {
      const buf = new AudioBuffer({ length: pk.y.length, sampleRate: r, numberOfChannels: 1 });
      buf.copyToChannel(pk.y, 0);
      const src = new AudioBufferSourceNode(run.ctx, { buffer: buf });
      src.connect(run.out);
      const at = run.ctx.currentTime + 0.01;
      src.start(at);
      // when the last note has rung out, let the audio thread sleep until the next key
      const end = at + pk.y.length / r;
      endAt.current = Math.max(endAt.current, end);
      setTimeout(
        () => {
          if (audio.current === run && run.ctx.currentTime >= endAt.current) void run.ctx.suspend();
        },
        (end - run.ctx.currentTime + 0.3) * 1000,
      );
      sounding.current = { at, n: pk.n, passes: pk.passDb.length - 1 };
      if (reduced) setPass(Math.min(12, pk.passDb.length - 1));
      else {
        setPass(0);
        setFollowing(true);
      }
    });
  };

  // the computer keyboard as a piano: one octave on the home row and the row above
  const playRef = useRef(play);
  useEffect(() => {
    playRef.current = play;
  });
  const base = 12 * (Number(octave) + 1);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || el.tagName === "SELECT" || el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && (el as HTMLInputElement).type !== "range"))) return;
      const i = KEYS.indexOf(e.key.toLowerCase());
      if (i < 0) return;
      e.preventDefault();
      playRef.current(base + i);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [base]);

  useEffect(
    () => () => {
      void audio.current?.ctx.close();
      audio.current = null;
    },
    [],
  );

  const cents = 1200 * Math.log2(p.freq / p.target);
  const whites = Array.from({ length: 13 }, (_, i) => base + i).filter((m) => !isBlack(m));
  const fan = FAN.map((k) => (k * p.freq < p.rate / 2 ? secs(t60(p.rho, k * p.freq, p.freq, p.rate)) : "none")).join(" / ");

  return (
    <div ref={stage} className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="grid lg:grid-cols-2">
          <canvas
            ref={lineCanvas}
            className="block h-[clamp(15rem,34vw,19rem)] w-full border-b border-rule lg:border-r lg:border-b-0"
            role="img"
            aria-label={`The delay line for ${midiName(note)}: ${p.n} samples, shown at pass ${shown} of ${last}, ${((shown * p.n) / p.rate).toFixed(3)} seconds in, over the noise burst of the pluck; a quiet pass is magnified by a round factor written on the drawing. Each sample read from the old end is averaged with its neighbour, multiplied by ${p.rho.toFixed(5)} and written back at the new end.`}
          />
          <canvas
            ref={decayCanvas}
            className="block h-[clamp(15rem,34vw,19rem)] w-full"
            role="img"
            aria-label={`Level of each pass over ${(p.y.length / p.rate).toFixed(2)} seconds, falling ${Math.abs(p.passDb[Math.min(last, Math.round(p.freq * 0.5))] ?? 0).toFixed(1)} dB in the first half second. Predicted 60 dB decay times for harmonics 1, 10 and 30: ${fan} seconds.`}
          />
        </div>
        <figcaption className="t-meta flex flex-wrap gap-x-4 gap-y-1 border-t border-rule px-4 py-3 text-ink-3">
          <span className="normal-case">
            y[n] = ρ · ½ (y[n {MINUS} N] + y[n {MINUS} N {MINUS} 1])
          </span>
          <span>
            {midiName(note)} at {(p.rate / 1000).toFixed(1)} kHz · noise seed {seed}
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-0.5 w-4 bg-ink" />
            Level of each pass, measured
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-0.5 w-4 bg-mark" />
            Harmonic k, predicted from the loop
          </span>
        </figcaption>
      </figure>

      <div className="space-y-3">
        <div role="group" aria-label="Keyboard" className="relative h-28 max-w-[34rem]">
          <div className="flex h-full">
            {whites.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => play(m)}
                aria-label={`${midiName(m)}, key ${KEYS[m - base]!.toUpperCase()}`}
                className={`t-meta flex h-full flex-1 flex-col items-center justify-end gap-0.5 border border-(--rule-strong) pb-2 transition-colors not-first:-ml-px ${
                  m === note ? "bg-(--mark-soft) text-mark" : "bg-paper text-ink-3 hover:bg-paper-2 in-data-[theme=night]:bg-(--paper-3) in-data-[theme=night]:hover:bg-paper-2"
                }`}
              >
                <span className="text-ink">{KEYS[m - base]!.toUpperCase()}</span>
                <span className="hidden sm:block">{midiName(m)}</span>
              </button>
            ))}
          </div>
          {Array.from({ length: 13 }, (_, i) => base + i)
            .filter(isBlack)
            .map((m) => {
              const before = whites.filter((x) => x < m).length;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => play(m)}
                  aria-label={`${midiName(m)}, key ${KEYS[m - base]!.toUpperCase()}`}
                  style={{ left: `calc(${(before / whites.length) * 100}% - 4.5%)`, width: "9%" }}
                  className={`t-meta absolute top-0 flex h-[58%] items-end justify-center border pb-1.5 transition-colors ${
                    m === note
                      ? "border-mark bg-mark text-paper"
                      : "border-ink bg-ink text-paper hover:bg-ink-2 in-data-[theme=night]:border-(--rule-strong) in-data-[theme=night]:bg-paper in-data-[theme=night]:text-ink-2 in-data-[theme=night]:hover:bg-paper-2"
                  }`}
                >
                  {KEYS[m - base]!.toUpperCase()}
                </button>
              );
            })}
        </div>
        {supported === false ? <p className="t-meta text-ink-3">This browser has no Web Audio API, so the notes cannot sound. The drawings still follow the controls.</p> : null}
      </div>

      <Controls label="String">
        <Select label="Octave" value={octave} options={octaveOptions} onChange={setOctave} />
        <Slider label="Decay, T60" value={decay} min={0.3} max={4} step={0.1} onChange={(v) => {
            setFollowing(false);
            setDecay(v);
          }} format={(v) => `${v.toFixed(1)} s`} />
        <Slider label="Brightness" value={bright} min={0.05} max={1} step={0.05} onChange={(v) => {
            setFollowing(false);
            setBright(v);
          }} format={(v) => `${Math.round(v * 100)}%`} />
        <Slider
          label="Pass"
          value={shown}
          min={0}
          max={last}
          onChange={(v) => {
            setFollowing(false);
            setPass(v);
          }}
          width="w-56"
          format={(v) => `${v} of ${last}`}
        />
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
        <Readout label="Delay line" value={`${p.n} samples`} />
        <Readout
          label="Pitch played"
          value={
            <>
              {p.freq.toFixed(2)} Hz
              <span className="t-meta mt-1 block text-ink-3">asked {p.target.toFixed(2)}</span>
            </>
          }
        />
        <Readout label="Tuning error" value={`${cents < 0 ? MINUS : "+"}${Math.abs(cents).toFixed(1)} cents`} />
        <Readout label="Loss factor, rho" value={p.rho.toFixed(5)} />
        <Readout label="T60, harmonic 1 / 10 / 30" value={`${fan} s`} />
      </div>

      <Hint>
        Play with the keys A W S E D F T G Y H U J K, or click the keyboard. The drawing follows the note as it sounds; move Pass to look inside the delay line in silence.
      </Hint>
    </div>
  );
}
