"use client";

import { useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import { clamp, useFrame } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";

/**
 * The sequence: one Animation per element, all started together on the
 * document timeline. Only the delay differs in when they move; endDelay pads
 * each to the same end so the five finish, and reverse, as one.
 */
type Lane = { id: string; name: string; delay: number; duration: number; easing: string; bez: [number, number, number, number]; keyframes: Keyframe[] };
const LANES: Lane[] = [
  { id: "A", name: "Rule", delay: 0, duration: 700, easing: "cubic-bezier(0.65, 0, 0.35, 1)", bez: [0.65, 0, 0.35, 1], keyframes: [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }] },
  {
    id: "B",
    name: "Block",
    delay: 450,
    duration: 650,
    easing: "cubic-bezier(0.34, 1.56, 0.64, 1)",
    bez: [0.34, 1.56, 0.64, 1],
    keyframes: [
      { transform: "translateY(-160%)", opacity: 0 },
      { transform: "translateY(0)", opacity: 1 },
    ],
  },
  { id: "C", name: "Stamp", delay: 950, duration: 500, easing: "cubic-bezier(0, 0, 0.2, 1)", bez: [0, 0, 0.2, 1], keyframes: [{ transform: "scale(0)" }, { transform: "scale(1)" }] },
  {
    id: "D",
    name: "Title",
    delay: 1300,
    duration: 600,
    easing: "cubic-bezier(0.25, 0.1, 0.25, 1)",
    bez: [0.25, 0.1, 0.25, 1],
    keyframes: [
      { transform: "translateX(-2rem)", opacity: 0 },
      { transform: "translateX(0)", opacity: 1 },
    ],
  },
  { id: "E", name: "North", delay: 1650, duration: 750, easing: "cubic-bezier(0.45, 0, 0.55, 1)", bez: [0.45, 0, 0.55, 1], keyframes: [{ transform: "rotate(-200deg)" }, { transform: "rotate(0deg)" }] },
];
const TOTAL = Math.max(...LANES.map((l) => l.delay + l.duration));

type Rate = "0.25" | "0.5" | "1" | "2";
const rateOptions = [
  { value: "0.25", label: "0.25×" },
  { value: "0.5", label: "0.5×" },
  { value: "1", label: "1×" },
  { value: "2", label: "2×" },
] as const satisfies readonly { value: Rate; label: string }[];

type Snap = { t: number; rate: number; state: AnimationPlayState; progress: (number | null)[]; spread: number };
const START: Snap = { t: 0, rate: 1, state: "paused", progress: LANES.map(() => 0), spread: 0 };

/** y of a CSS cubic-bezier at x, by bisection on the curve's parameter: for drawing the easing in each bar. */
function ease([x1, y1, x2, y2]: Lane["bez"], x: number) {
  const bx = (s: number) => 3 * x1 * s * (1 - s) ** 2 + 3 * x2 * s * s * (1 - s) + s ** 3;
  const by = (s: number) => 3 * y1 * s * (1 - s) ** 2 + 3 * y2 * s * s * (1 - s) + s ** 3;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (bx(mid) < x) lo = mid;
    else hi = mid;
  }
  return by((lo + hi) / 2);
}

/**
 * Each Animation resolves its own startTime when it becomes ready, and one
 * the compositor runs can resolve a frame after the others. Once all five
 * are ready, copy the first one's start time onto the rest so they keep one
 * clock; the spread readout is the check.
 */
function align(as: Animation[]) {
  return Promise.all(as.map((a) => a.ready)).then(() => {
    const s0 = as[0]?.startTime;
    if (s0 === null || s0 === undefined) return;
    for (const a of as) if (a.startTime !== null && a.startTime !== s0) a.startTime = s0;
  });
}

function useWidth(ref: RefObject<HTMLElement | null>) {
  const [w, setW] = useState<number | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return w;
}

const mono = { fontFamily: "var(--mono)", fontSize: 10, letterSpacing: "0.04em" } as const;
const ms = (v: number) => `${Math.round(v)} ms`;

export default function Build() {
  const els = useRef<(HTMLElement | null)[]>([]);
  const anims = useRef<Animation[]>([]);
  const [snap, setSnap] = useState<Snap>(START);
  const [rate, setRate] = useState<Rate>("1");
  const [supported, setSupported] = useState(true);
  const stage = useRef<HTMLDivElement>(null);

  /** Read the animations back: the readouts show what the API reports, not a copy kept here. */
  const sync = () => {
    const as = anims.current;
    const a = as[0];
    if (!a) return;
    const times = as.map((x) => Number(x.currentTime ?? 0));
    setSnap({
      t: times[0]!,
      rate: a.playbackRate,
      state: a.playState,
      progress: as.map((x) => x.effect?.getComputedTiming().progress ?? null),
      spread: Math.max(...times) - Math.min(...times),
    });
  };

  useEffect(() => {
    const list = els.current;
    if (typeof Element === "undefined" || typeof Element.prototype.animate !== "function" || !list[0]) {
      const id = requestAnimationFrame(() => setSupported(false));
      return () => cancelAnimationFrame(id);
    }
    const as = LANES.map((l, i) =>
      list[i]!.animate(l.keyframes, { delay: l.delay, duration: l.duration, endDelay: TOTAL - l.delay - l.duration, easing: l.easing, fill: "both" }),
    );
    // animate() starts all five in this task, so they share one start time; with motion reduced, show where the sequence ends
    if (matchMedia("(prefers-reduced-motion: reduce)").matches)
      as.forEach((a) => {
        a.pause();
        a.currentTime = TOTAL;
      });
    anims.current = as;
    const onFinish = () => sync();
    as[0]!.addEventListener("finish", onFinish);
    const id = requestAnimationFrame(sync);
    align(as).then(() => anims.current === as && sync(), () => {});
    return () => {
      cancelAnimationFrame(id);
      as[0]?.removeEventListener("finish", onFinish);
      as.forEach((a) => a.cancel());
      anims.current = [];
    };
  }, []);

  const running = snap.state === "running";
  useFrame(
    () => {
      sync();
    },
    running,
    stage,
  );

  const all = (f: (a: Animation) => void) => {
    anims.current.forEach(f);
    sync();
    // a play, a pause or a rate change settles on the next frame: align and read again once it has
    const as = anims.current;
    align(as).then(() => anims.current === as && sync(), () => {});
  };
  // play() on a reversed sequence that has run back to 0 would rewind to the end and run backwards again: go forward instead
  const play = () => all((a) => (a.playbackRate < 0 && Number(a.currentTime ?? 0) <= 0 ? ((a.playbackRate = -a.playbackRate), a.play()) : a.play()));
  const pause = () => all((a) => a.pause());
  const reverse = () => all((a) => a.reverse());
  const seek = (t: number) =>
    all((a) => {
      a.pause();
      a.currentTime = clamp(t, 0, TOTAL);
    });
  const chooseRate = (r: Rate) => {
    setRate(r);
    // keep the direction, change the speed; updatePlaybackRate keeps the current time where it is
    all((a) => a.updatePlaybackRate(Number(r) * Math.sign(a.playbackRate || 1)));
  };

  // the timeline
  const chart = useRef<HTMLDivElement>(null);
  const cw = useWidth(chart) ?? 900;
  const narrow = cw < 520;
  const pad = { l: narrow ? 30 : 118, r: narrow ? 40 : 56, t: 22, b: 26 };
  const ROW = 28;
  const CH = pad.t + LANES.length * ROW + pad.b;
  const pw = Math.max(20, cw - pad.l - pad.r);
  const X = (t: number) => pad.l + (t / TOTAL) * pw;
  const tickStep = narrow ? 600 : 300;
  const scrubbing = useRef(false);
  const fromPointer = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return ((e.clientX - r.left - pad.l) / pw) * TOTAL;
  };

  if (!supported) {
    return <p className="t-meta border border-rule bg-paper-2 p-6 text-ink-3">This browser has no Web Animations API (element.animate), so the sequence cannot run here.</p>;
  }

  const stateWord = snap.state === "running" ? (snap.rate < 0 ? "running, reversed" : "running") : snap.state;

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div
          ref={stage}
          className="relative h-[clamp(14rem,32vw,20rem)] overflow-hidden"
          role="img"
          aria-label={`A five part sequence at ${ms(snap.t)} of ${ms(TOTAL)}: ${LANES.map((l, i) => `${l.name} ${Math.round((snap.progress[i] ?? 0) * 100)} percent`).join(", ")}.`}
        >
          {/* where each part ends up, drawn faintly so the empty stage still reads */}
          <div aria-hidden="true" className="absolute inset-x-[8%] top-[72%] border-t border-dashed border-rule" />
          {/* A: the rule */}
          <div
            ref={(el) => {
              els.current[0] = el;
            }}
            className="absolute left-[8%] right-[8%] top-[72%] h-[1.5px] origin-left bg-ink"
          />
          {/* B: the block, standing on the rule */}
          <div
            ref={(el) => {
              els.current[1] = el;
            }}
            className="absolute bottom-[28%] left-[12%] grid size-[clamp(3rem,9vw,5.5rem)] place-items-center border border-ink bg-paper"
          >
            <span className="t-meta text-ink-3">B</span>
          </div>
          {/* C: the stamp */}
          <div
            ref={(el) => {
              els.current[2] = el;
            }}
            className="absolute bottom-[28%] left-[40%] grid size-[clamp(3rem,9vw,5.5rem)] place-items-center rounded-full border-[1.5px] border-mark"
          >
            <span className="t-meta text-mark">C</span>
          </div>
          {/* D: the title */}
          <div
            ref={(el) => {
              els.current[3] = el;
            }}
            className="absolute right-[8%] top-[14%] text-right"
          >
            <p className="t-meta text-mark">D · Sheet 026</p>
            <p className="mt-1 font-serif text-[clamp(1.1rem,2.6vw,1.75rem)] leading-none text-ink">Choreography</p>
          </div>
          {/* E: the north point, its needle swung round into place */}
          <div aria-hidden="true" className="absolute right-[12%] top-[40%] size-[clamp(2.75rem,6vw,4rem)] rounded-full border border-(--rule-strong)">
            <span className="t-meta absolute -top-5 left-1/2 -translate-x-1/2 text-ink-3">N</span>
            <span className="t-meta absolute -bottom-4 -left-4 text-ink-3">E</span>
            <div
              ref={(el) => {
                els.current[4] = el;
              }}
              className="absolute inset-0"
            >
              <span className="absolute bottom-1/2 left-1/2 h-[42%] w-[1.5px] -translate-x-1/2 bg-ink" />
              <span className="absolute left-1/2 top-[6%] size-0 -translate-x-1/2 border-x-[4px] border-b-[8px] border-x-transparent border-b-ink" />
              <span className="absolute left-1/2 top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink" />
            </div>
          </div>
          <span aria-hidden="true" className="t-meta absolute left-[8%] top-[76%] text-ink-3">
            A
          </span>
        </div>

        <div ref={chart} className="border-t border-rule">
          <svg
            width="100%"
            height={CH}
            className="block touch-none select-none"
            role="img"
            aria-label={`Timeline: five animations from 0 to ${ms(TOTAL)}, each a bar from its delay to the end of its duration, the curve inside it its easing. The playhead is at ${ms(snap.t)}.`}
            onPointerDown={(e) => {
              scrubbing.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              seek(fromPointer(e));
            }}
            onPointerMove={(e) => scrubbing.current && seek(fromPointer(e))}
            onPointerUp={() => (scrubbing.current = false)}
            onPointerCancel={() => (scrubbing.current = false)}
          >
            {Array.from({ length: Math.floor(TOTAL / tickStep) + 1 }, (_, i) => i * tickStep).map((t) => (
              <g key={t}>
                <line x1={Math.round(X(t)) + 0.5} x2={Math.round(X(t)) + 0.5} y1={pad.t} y2={CH - pad.b} stroke="var(--rule)" />
                <text x={X(t)} y={CH - 9} textAnchor="middle" style={mono} className="fill-ink-3">
                  {t}
                </text>
              </g>
            ))}
            <text x={6} y={CH - 9} style={mono} className="fill-ink-3">
              MS
            </text>
            {LANES.map((l, i) => {
              const y = pad.t + i * ROW + 5;
              const h = ROW - 10;
              const x0 = X(l.delay);
              const x1 = X(l.delay + l.duration);
              const p = snap.progress[i];
              const done = clamp((snap.t - l.delay) / l.duration, 0, 1);
              // the easing: output against time across the bar (an overshoot runs above the bar)
              const curve = Array.from({ length: 41 }, (_, k) => {
                const f = k / 40;
                return `${k ? "L" : "M"}${(x0 + f * (x1 - x0)).toFixed(1)},${(y + h - ease(l.bez, f) * h).toFixed(1)}`;
              }).join("");
              return (
                <g key={l.id}>
                  <text x={6} y={y + h / 2 + 3.5} style={mono} className="fill-ink">
                    {l.id} {narrow ? "" : l.name.toUpperCase()}
                  </text>
                  <rect x={x0} y={y} width={(x1 - x0) * done} height={h} fill="var(--mark-soft)" />
                  <rect x={x0 + 0.5} y={y + 0.5} width={x1 - x0 - 1} height={h - 1} fill="none" stroke="var(--ink-3)" />
                  <path d={curve} fill="none" stroke="var(--mark)" strokeWidth={1.25} />
                  <text x={pad.l + pw + 6} y={y + h / 2 + 3.5} style={mono} className="fill-ink-2">
                    {p === null || p === undefined ? "" : `${Math.round(p * 100)}%`}
                  </text>
                </g>
              );
            })}
            {/* the playhead: currentTime */}
            <line x1={X(snap.t)} x2={X(snap.t)} y1={pad.t - 6} y2={CH - pad.b} stroke="var(--mark)" strokeWidth={1.5} />
            <text x={clamp(X(snap.t), pad.l + 20, pad.l + pw - 20)} y={pad.t - 9} textAnchor="middle" style={mono} className="fill-mark">
              {Math.round(snap.t)}
            </text>
          </svg>
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Five Animations from element.animate() · bars run from delay to delay plus duration · the curve is each easing · the right column is getComputedTiming().progress
        </figcaption>
      </figure>

      <Controls label="Sequence">
        <Button onClick={running ? pause : play} pressed={running}>
          {running ? "Pause" : "Play"}
        </Button>
        <Button onClick={reverse}>Reverse</Button>
        <Select label="Playback rate" value={rate} options={rateOptions} onChange={chooseRate} />
        <Slider label="currentTime" value={Math.round(snap.t)} min={0} max={TOTAL} step={10} onChange={seek} format={ms} width="w-64" />
      </Controls>

      <div className="grid grid-cols-2 gap-6 lg:grid-cols-5">
        <Readout label="currentTime" value={ms(snap.t)} />
        <Readout label="playbackRate" value={String(snap.rate)} />
        <Readout label="playState" value={stateWord} />
        <Readout label="End time" value={ms(TOTAL)} />
        <Readout label="Spread of the five clocks" value={`${snap.spread.toFixed(1)} ms`} />
      </div>

      <Hint>Drag across the timeline to scrub. Scrubbing pauses; Play goes on from there, Reverse turns back from there.</Hint>
    </div>
  );
}
