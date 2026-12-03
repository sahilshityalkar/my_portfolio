"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useCanvasSize, useFrame, useReducedMotion, useTokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Slider } from "@/lab/ui";
import { drawPad, drawStrip, type Pick } from "./draw";
import { SAMPLE_FPS, SAMPLE_HZ, sampleStroke, stats, toSample, type Frame, type Stroke } from "./stroke";

const REPLAY_SPEED = 0.25;
const deg = (r: number) => (r * 180) / Math.PI;

type Support = { pointer: boolean; coalesced: boolean; predicted: boolean };

/** The first `frames` frames of a stroke: the sample as it stood at that moment of the replay. */
const upTo = (s: Stroke, frames: number): Stroke => ({ ...s, frames: s.frames.slice(0, frames) });

export default function Build() {
  const tokens = useTokens();
  const reduced = useReducedMotion();
  const pad = useRef<HTMLCanvasElement>(null);
  const strip = useRef<HTMLCanvasElement>(null);
  const padSize = useCanvasSize(pad);
  const stripSize = useCanvasSize(strip);

  /** null while the sample stroke is on the pad; the visitor's strokes after they draw. */
  const [mine, setMine] = useState<Stroke[] | null>(null);
  /** During a replay of the sample, how many of its frames have been dispatched. */
  const [replay, setReplay] = useState<number | null>(null);
  /** The inspected event; null follows the newest one (or a chosen one on the sample). */
  const [inspect, setInspect] = useState<number | null>(null);
  const [predictions, setPredictions] = useState(true);
  const [tilt, setTilt] = useState(true);
  const [eventLine, setEventLine] = useState(false);
  const [support, setSupport] = useState<Support | null>(null);

  const sample = useMemo(() => (padSize ? sampleStroke(padSize.w, padSize.h) : null), [padSize]);
  const strokes = useMemo<Stroke[]>(
    () => mine ?? (sample ? [replay === null ? sample : upTo(sample, replay)] : []),
    [mine, sample, replay],
  );
  const st = useMemo(() => stats(strokes), [strokes]);

  // every pointermove in order, so the slider can step through them
  const events = useMemo(() => {
    const out: { s: number; f: number }[] = [];
    strokes.forEach((s, si) => s.frames.forEach((f, fi) => f.kind === "move" && out.push({ s: si, f: fi })));
    return out;
  }, [strokes]);
  // on the untouched sample, inspect the fastest event: its samples are spread furthest apart
  const fastest = useMemo(() => {
    let best = 0;
    let far = -1;
    events.forEach(({ s, f }, i) => {
      const c = strokes[s]!.frames[f]!.c;
      let d = 0;
      for (let j = 1; j < c.length; j++) d += Math.hypot(c[j]!.x - c[j - 1]!.x, c[j]!.y - c[j - 1]!.y);
      if (d > far) [far, best] = [d, i];
    });
    return best;
  }, [events, strokes]);
  const fallback = mine === null && replay === null ? fastest : events.length - 1;
  const idx = events.length ? Math.max(0, Math.min(events.length - 1, inspect ?? fallback)) : -1;
  const pick = useMemo<Pick | null>(() => (idx >= 0 ? { ...events[idx]!, n: idx + 1 } : null), [events, idx]);
  const frame: Frame | null = pick ? strokes[pick.s]!.frames[pick.f]! : null;
  const first = strokes[0]?.frames[0]?.e.t ?? 0;
  const kind = mine === null ? "sample pen" : (strokes[strokes.length - 1]?.type ?? "none");

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const P = typeof PointerEvent === "undefined" ? null : PointerEvent.prototype;
      setSupport({ pointer: !!P, coalesced: !!P && "getCoalescedEvents" in P, predicted: !!P && "getPredictedEvents" in P });
    });
    return () => cancelAnimationFrame(id);
  }, []);

  // the recorder: native listeners, so the coalesced and predicted lists are at hand
  useEffect(() => {
    const el = pad.current;
    if (!el) return;
    let active: { id: number; stroke: Stroke } | null = null;
    const commit = (stroke: Stroke, fresh: boolean) =>
      setMine((m) => (fresh ? [...(m ?? []), stroke] : m ? [...m.slice(0, -1), stroke] : [stroke]));
    const down = (ev: PointerEvent) => {
      if (active || (ev.pointerType === "mouse" && ev.button !== 0)) return;
      ev.preventDefault();
      el.setPointerCapture(ev.pointerId);
      const box = el.getBoundingClientRect();
      const s0 = toSample(ev, box);
      const stroke: Stroke = { type: ev.pointerType || "unknown", w: box.width, h: box.height, frames: [{ kind: "down", e: s0, c: [s0], p: [] }] };
      active = { id: ev.pointerId, stroke };
      setReplay(null);
      setInspect(null);
      commit(stroke, true);
    };
    const move = (ev: PointerEvent) => {
      if (!active || ev.pointerId !== active.id) return;
      const box = el.getBoundingClientRect();
      const co = typeof ev.getCoalescedEvents === "function" ? ev.getCoalescedEvents() : [];
      const pr = typeof ev.getPredictedEvents === "function" ? ev.getPredictedEvents() : [];
      const f: Frame = {
        kind: "move",
        e: toSample(ev, box),
        c: (co.length ? co : [ev]).map((e) => toSample(e, box)),
        p: pr.map((e) => toSample(e, box)),
      };
      active.stroke = { ...active.stroke, frames: [...active.stroke.frames, f] };
      setInspect(null);
      commit(active.stroke, false);
    };
    const end = (ev: PointerEvent) => {
      if (active && ev.pointerId === active.id) active = null;
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    el.addEventListener("lostpointercapture", end);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", end);
      el.removeEventListener("pointercancel", end);
      el.removeEventListener("lostpointercapture", end);
    };
  }, []);

  // the replay: the sample's frames dispatched at their own times, slowed down
  const clock = useRef(0);
  useFrame(
    (dt) => {
      if (!sample) return false;
      clock.current += dt * 1000 * REPLAY_SPEED;
      const n = sample.frames.filter((f) => f.e.t <= clock.current).length;
      if (n >= sample.frames.length) {
        setReplay(null);
        return false;
      }
      setReplay(Math.max(1, n));
    },
    replay !== null,
    pad,
  );
  const playSample = () => {
    setInspect(null);
    // from the visitor's drawing, go back to the finished sample; from the sample, replay it
    if (mine !== null || reduced) {
      setMine(null);
      setReplay(null);
      return;
    }
    clock.current = 0;
    setReplay(1);
  };

  const title = mine === null ? (replay === null ? "SAMPLE STROKE" : "SAMPLE · QUARTER SPEED") : `YOUR DRAWING · ${kind.toUpperCase()}`;
  useEffect(() => {
    if (pad.current && padSize && tokens) drawPad(pad.current, padSize, tokens, strokes, pick, { predictions, tilt, eventLine, title });
  }, [padSize, tokens, strokes, pick, predictions, tilt, eventLine, title]);
  useEffect(() => {
    if (strip.current && stripSize && tokens) drawStrip(strip.current, stripSize, tokens, pick ? strokes[pick.s]! : null, pick, first);
  }, [stripSize, tokens, strokes, pick, first]);

  const n1 = (v: number | null, d = 0) => (v === null ? "none" : v.toFixed(d));
  const prev = pick && pick.f > 0 ? strokes[pick.s]!.frames[pick.f - 1]! : null;
  const padLabel = frame
    ? `${mine === null ? "Sample stroke" : "Your drawing"}: ${st.moves} pointermove events carrying ${st.coalesced} coalesced samples and ${st.predicted} predicted points. Event ${pick!.n} is marked: ${frame.c.length} samples, pressure ${frame.e.p.toFixed(2)}, tilt X ${frame.e.tx} degrees, tilt Y ${frame.e.ty} degrees.`
    : "An empty drawing pad. Draw on it with a pen, a finger or the mouse.";

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <canvas
          ref={pad}
          className="block h-[clamp(17rem,44vw,28rem)] w-full cursor-crosshair touch-none select-none"
          role="img"
          aria-label={padLabel}
        />
        <canvas
          ref={strip}
          className="block h-36 w-full border-t border-rule"
          role="img"
          aria-label={
            frame && prev
              ? `Pressure against time around event ${pick!.n}: ${frame.c.length} samples arrived in the ${(frame.e.t - prev.e.t).toFixed(1)} milliseconds since the previous event, and ${frame.p.length} predicted points lie ahead.`
              : "Pressure against time: no event yet."
          }
        />
        <figcaption className="t-meta flex flex-wrap gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-ink-3">
          <span className="flex items-center gap-2">
            <svg width="14" height="10" aria-hidden="true">
              <line x1="1" y1="5" x2="13" y2="5" stroke="var(--ink)" strokeWidth="4" strokeLinecap="round" />
              <circle cx="7" cy="5" r="1.1" fill="var(--paper-2)" />
            </svg>
            Stroke, width from pressure, through each coalesced sample
          </span>
          <span className="flex items-center gap-2">
            <svg width="10" height="10" aria-hidden="true">
              <circle cx="5" cy="5" r="3.5" fill="none" stroke="var(--mark)" />
            </svg>
            Dispatched pointermove
          </span>
          <span className="flex items-center gap-2">
            <svg width="10" height="10" aria-hidden="true">
              <path d="M2.5 2.5l5 5M2.5 7.5l5-5" stroke="var(--ink-2)" />
            </svg>
            Predicted point, dotted to where the pen really was
          </span>
          <span className="flex items-center gap-2">
            <svg width="14" height="10" aria-hidden="true">
              <line x1="2" y1="8" x2="13" y2="2" stroke="var(--ink-3)" />
            </svg>
            Tilt, the pen&apos;s shadow on the surface
          </span>
          {mine === null ? (
            <span>
              Sample data: {SAMPLE_HZ} Hz pen samples in {SAMPLE_FPS} Hz events
            </span>
          ) : null}
        </figcaption>
      </figure>

      <div className="space-y-4">
        <Controls label="Pointer events">
          <Slider
            label="Event"
            value={Math.max(1, idx + 1)}
            min={1}
            max={Math.max(1, events.length)}
            onChange={(v) => setInspect(v - 1)}
            format={(v) => (events.length ? `${v} of ${events.length}` : "none")}
            width="w-48"
          />
          <Button pressed={predictions} onClick={() => setPredictions((v) => !v)}>
            Predictions
          </Button>
          <Button pressed={tilt} onClick={() => setTilt((v) => !v)}>
            Tilt
          </Button>
          <Button pressed={eventLine} onClick={() => setEventLine((v) => !v)}>
            Events only line
          </Button>
          <Button onClick={playSample}>{mine === null ? "Replay sample" : "Back to sample"}</Button>
          {/* never disabled: a button that disables itself under the keyboard drops focus to the page */}
          <Button
            onClick={() => {
              setMine([]);
              setReplay(null);
              setInspect(null);
            }}
          >
            Clear
          </Button>
        </Controls>
        <Hint>
          {support && !support.pointer
            ? "This browser has no Pointer Events, so the pad cannot record."
            : kind === "mouse"
              ? "A mouse reports pressure 0.5 while a button is down and no tilt, so the stroke keeps one width. A pen, or a touch screen that senses force, fills in the rest."
              : "Draw on the pad: each new stroke adds to the drawing. Step through the events with the slider to see what each one carried."}
          {support && support.pointer && (!support.coalesced || !support.predicted)
            ? ` This browser has no ${[!support.coalesced && "getCoalescedEvents", !support.predicted && "getPredictedEvents"].filter(Boolean).join(" or ")}, so those counts come from the event alone.`
            : ""}
        </Hint>
      </div>

      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
          <Readout label="pointermove events" value={`${st.moves} · ${kind}`} />
          <Readout label="Coalesced samples" value={st.moves ? `${st.coalesced} · ${(st.coalesced / st.moves).toFixed(2)} per event` : "none"} />
          <Readout label="Sample rate · event rate" value={st.sampleHz === null && st.eventHz === null ? "none" : `${n1(st.sampleHz)} · ${n1(st.eventHz)} Hz`} />
          <Readout label="Predicted · mean miss" value={`${st.predicted} · ${st.error === null ? "none" : `${st.error.toFixed(1)} px`}`} />
        </div>
        <div className="grid grid-cols-2 gap-6 border-t border-rule pt-6 sm:grid-cols-4">
          <Readout label={pick ? `Event ${pick.n} · time` : "Event · time"} value={frame ? `${(frame.e.t - first).toFixed(1)} ms` : "none"} />
          <Readout label="Pressure" value={frame ? frame.e.p.toFixed(3) : "none"} />
          <Readout label="tiltX · tiltY" value={frame ? `${frame.e.tx}° · ${frame.e.ty}°` : "none"} />
          <Readout label="Altitude · azimuth" value={frame ? `${deg(frame.e.alt).toFixed(1)}° · ${deg(frame.e.az).toFixed(1)}°` : "none"} />
        </div>
      </div>
    </div>
  );
}
