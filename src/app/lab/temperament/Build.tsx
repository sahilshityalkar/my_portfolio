"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useCanvasSize, useFrame, useReducedMotion, useTokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import { analyse, CHORDS, noteName, PARTIALS, type ChordId, type Tuning } from "./tuning";
import { draw, heightFor } from "./draw";

const chordOptions = (Object.keys(CHORDS) as ChordId[]).map((value) => ({ value, label: CHORDS[value].label }));
const MINUS = "−";
const centsText = (c: number) => `${Math.abs(c) < 0.05 ? "" : c < 0 ? MINUS : "+"}${Math.abs(c).toFixed(2)}`;

type Sound = { oscs: OscillatorNode[]; amp: GainNode; t0: number };
type Engine = { ctx: AudioContext; wave: PeriodicWave; out: GainNode; sound: Sound | null };

export default function Build() {
  const [chord, setChord] = useState<ChordId>("major");
  const [root, setRoot] = useState(60); // C4
  const [tuning, setTuning] = useState<Tuning>("equal");
  const [playing, setPlaying] = useState(false);
  const [audio, setAudio] = useState<boolean | null>(null);
  const tokens = useTokens();
  const reduced = useReducedMotion();
  const { voices, beats } = useMemo(() => analyse(chord, root), [chord, root]);

  useEffect(() => {
    const id = requestAnimationFrame(() => setAudio("AudioContext" in window));
    return () => cancelAnimationFrame(id);
  }, []);

  // the drawing, repainted from effects and, while sounding, every frame
  const canvas = useRef<HTMLCanvasElement>(null);
  const figure = useRef<HTMLElement>(null);
  const size = useCanvasSize(canvas);
  const engine = useRef<Engine | null>(null);
  const paint = (now: number | null) => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !size || !tokens) return;
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    draw(ctx, tokens, size.w, voices, beats, tuning, now);
  };
  useEffect(() => {
    paint(null);
  });

  // sound: one oscillator per note, PARTIALS harmonics at 1/k, all starting in phase
  const ensure = () => {
    if (engine.current) return engine.current;
    const AC = window.AudioContext;
    if (!AC) {
      setAudio(false);
      return null;
    }
    const ctx = new AC();
    const imag = new Float32Array(PARTIALS + 1);
    for (let k = 1; k <= PARTIALS; k++) imag[k] = 1 / k;
    const wave = new PeriodicWave(ctx, { real: new Float32Array(PARTIALS + 1), imag });
    const out = new GainNode(ctx, { gain: 0.5 });
    out.connect(ctx.destination);
    engine.current = { ctx, wave, out, sound: null };
    return engine.current;
  };
  const silence = (e: Engine) => {
    const s = e.sound;
    if (!s) return;
    const t = e.ctx.currentTime;
    s.amp.gain.cancelScheduledValues(t);
    s.amp.gain.setTargetAtTime(0, t, 0.008);
    for (const o of s.oscs) o.stop(t + 0.06);
    e.sound = null;
  };
  const start = (freqs: number[]) => {
    const e = ensure();
    if (!e) return;
    void e.ctx.resume().then(() => {
      silence(e);
      const t0 = e.ctx.currentTime + 0.03;
      const amp = new GainNode(e.ctx, { gain: 0 });
      amp.connect(e.out);
      amp.gain.setValueAtTime(0, t0);
      amp.gain.linearRampToValueAtTime(1 / freqs.length, t0 + 0.02);
      const oscs = freqs.map((f) => {
        const o = new OscillatorNode(e.ctx, { frequency: f });
        o.setPeriodicWave(e.wave);
        o.connect(amp);
        o.start(t0);
        return o;
      });
      e.sound = { oscs, amp, t0 };
      setPlaying(true);
    });
  };
  const stop = () => {
    if (engine.current) silence(engine.current);
    setPlaying(false);
  };
  const freqs = voices.map((v) => (tuning === "equal" ? v.equal : v.just));
  const key = freqs.map((f) => f.toFixed(6)).join(",");
  // a change while sounding restarts the chord in phase, so the drawing stays true
  const playingKey = useRef("");
  useEffect(() => {
    if (!playing || playingKey.current === key) return;
    playingKey.current = key;
    start(freqs);
  });
  const toggle = () => {
    if (playing) return stop();
    playingKey.current = key;
    start(freqs);
  };
  useFrame(
    () => {
      const e = engine.current;
      if (!e?.sound) return false;
      paint(Math.max(0, e.ctx.currentTime - e.sound.t0));
    },
    playing && !reduced,
    figure,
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

  const rate = (b: (typeof beats)[number]) => (tuning === "equal" ? b.equal.rate : b.just.rate);
  const label = `${CHORDS[chord].label} on ${noteName(root)}, ${tuning === "equal" ? "equal temperament" : "just intonation"}. ${voices
    .map((v) => `${v.name}: just is ${centsText(v.cents)} cents from equal`)
    .join("; ")}. Beats: ${beats.map((b) => `${voices[b.lo]!.name} with ${voices[b.hi]!.name}, ${b.equal.rate.toFixed(2)} per second in equal temperament, none in just intonation`).join("; ")}.`;

  return (
    <div className="space-y-8">
      <figure ref={figure} className="border border-rule bg-paper-2">
        <canvas ref={canvas} role="img" aria-label={label} className="block w-full" style={{ height: heightFor(voices.length, beats.length) }} />
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Square: equal temperament. Diamond: just intonation. Filled is the one you hear. In the beat rows, the band is the tuning you hear and the dashed lines the other. Each tone has {PARTIALS} harmonics at 1 over k.
        </figcaption>
      </figure>

      <div className="space-y-4">
        <Controls label="Chord and tuning">
          <Button onClick={toggle} disabled={audio === false}>
            {playing ? "Stop" : "Play chord"}
          </Button>
          <div role="group" aria-label="Tuning" className="flex flex-col gap-1.5">
            <span className="t-meta text-ink-3" aria-hidden="true">
              Tuning
            </span>
            <div className="flex flex-wrap gap-2">
              <Button pressed={tuning === "equal"} onClick={() => setTuning("equal")}>
                Equal
              </Button>
              <Button pressed={tuning === "just"} onClick={() => setTuning("just")}>
                Just
              </Button>
            </div>
          </div>
          <Select label="Chord" value={chord} options={chordOptions} onChange={setChord} />
          <Slider label="Root" value={root} min={48} max={72} onChange={setRoot} format={(m) => `${noteName(m)} · ${(440 * 2 ** ((m - 69) / 12)).toFixed(1)} Hz`} width="w-52" />
        </Controls>
        <Hint>
          {audio === false
            ? "This browser has no Web Audio API, so the chord cannot sound; the drawing is computed all the same."
            : "Press Play, then switch between Equal and Just while it sounds: the roughness is the beating drawn above. Sound starts only when you press Play."}
        </Hint>
      </div>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3">
        {beats.map((b) => (
          <Readout
            key={`${b.lo}-${b.hi}`}
            label={`Beats, ${voices[b.lo]!.name} with ${voices[b.hi]!.name}`}
            value={
              <>
                {rate(b).toFixed(2)} per second
                <span className="t-meta mt-1 block text-ink-3">
                  {tuning === "equal" ? "just: 0.00" : `equal: ${b.equal.rate.toFixed(2)}`}
                </span>
              </>
            }
          />
        ))}
      </div>

      <div className="border-t border-rule pt-4">
        <table className="t-mono w-full text-left text-[0.75rem] tabular-nums sm:text-[0.8125rem]">
          <caption className="t-meta pb-3 text-left text-ink-3">The notes, in hertz and in cents</caption>
          <thead className="text-ink-3">
            <tr>
              {["Note", "Ratio", "Just Hz", "Equal Hz", "Equal vs just"].map((h) => (
                <th key={h} scope="col" className="py-2 pr-2 font-normal sm:pr-4">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="text-ink">
            {voices.map((v) => (
              <tr key={v.name} className="border-t border-rule">
                <td className="py-1.5 pr-2 sm:pr-4">{v.name}</td>
                <td className="py-1.5 pr-2 sm:pr-4">{v.ratio.join(":")}</td>
                <td className="py-1.5 pr-2 sm:pr-4">{v.just.toFixed(2)}</td>
                <td className="py-1.5 pr-2 sm:pr-4">{v.equal.toFixed(2)}</td>
                <td className="py-1.5 pr-2 sm:pr-4">{centsText(-v.cents)}¢</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
