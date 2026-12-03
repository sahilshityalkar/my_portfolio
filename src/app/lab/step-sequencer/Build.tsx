"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { useCanvasSize, useFrame, useReducedMotion, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import { drawTimeline, type View } from "./draw";
import { audioSupported, LANES, makeAudioContext, Sequencer, STEPS, stepSeconds, swingDelay, type Pattern, type Stats } from "./engine";

const STALL_MS = 60;

const row = (on: number[]) => Array.from({ length: STEPS }, (_, i) => on.includes(i));

/** Sample patterns, each with the tempo and swing it was written for. */
const PRESETS = {
  boombap: { label: "Boom bap, 92 BPM", tempo: 92, swing: 58, pattern: [row([0, 7, 10]), row([4, 12]), row([0, 2, 3, 4, 6, 8, 10, 11, 12, 14, 15])] },
  house: { label: "Four on the floor, 124 BPM", tempo: 124, swing: 50, pattern: [row([0, 4, 8, 12]), row([4, 12]), row([2, 6, 10, 14])] },
  breakbeat: { label: "Breakbeat, 136 BPM", tempo: 136, swing: 54, pattern: [row([0, 2, 10, 11]), row([4, 7, 9, 12, 15]), row([0, 2, 4, 6, 8, 10, 12, 14])] },
} as const satisfies Record<string, { label: string; tempo: number; swing: number; pattern: boolean[][] }>;
type Preset = keyof typeof PRESETS | "custom";
const presetOptions: { value: Preset; label: string }[] = [
  ...(Object.keys(PRESETS) as (keyof typeof PRESETS)[]).map((k) => ({ value: k, label: PRESETS[k].label })),
  { value: "custom", label: "Your pattern" },
];
const copy = (p: readonly (readonly boolean[])[]): Pattern => p.map((r) => [...r]);

const ms = (s: number, d = 0) => `${(s * 1000).toFixed(d)} ms`;

/** What the drawing needs, read from the running sequencer (or the settings while stopped). */
function viewOf(seq: Sequencer | null, playing: boolean, s: { tempo: number; swing: number; lookahead: number; pattern: Pattern; reduced: boolean }) {
  const now = playing && seq ? seq.ctx.currentTime : 0;
  let barStart = 0;
  let step = -1;
  if (playing && seq) {
    for (const n of seq.queue) {
      if (n.at > now) break;
      step = n.step;
      if (n.step === 0) barStart = n.straight;
    }
    if (step < 0) barStart = seq.queue[0]?.straight ?? now;
  }
  const view: View = {
    playing,
    now,
    barStart,
    tempo: s.tempo,
    swing: s.swing / 100,
    lookahead: s.lookahead / 1000,
    pattern: s.pattern,
    queue: playing && seq ? seq.queue : [],
    wakes: playing && seq ? seq.wakes : [],
    stalls: playing && seq ? seq.stalls : [],
    reduced: s.reduced,
  };
  return { view, step };
}

function paint(canvas: HTMLCanvasElement | null, size: { w: number; h: number; dpr: number } | null, tokens: Tokens | null, view: View) {
  const ctx = canvas?.getContext("2d");
  if (!ctx || !size || !tokens) return;
  ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
  ctx.clearRect(0, 0, size.w, size.h);
  drawTimeline(ctx, size.w, size.h, tokens, view);
}

export default function Build() {
  const [preset, setPreset] = useState<Preset>("boombap");
  const [pattern, setPattern] = useState<Pattern>(() => copy(PRESETS.boombap.pattern));
  const [tempo, setTempo] = useState<number>(PRESETS.boombap.tempo);
  const [swing, setSwing] = useState<number>(PRESETS.boombap.swing);
  const [lookahead, setLookahead] = useState(100);
  const [playing, setPlaying] = useState(false);
  const [supported, setSupported] = useState<boolean | null>(null);
  const [current, setCurrent] = useState(-1);
  const [stats, setStats] = useState<Stats | null>(null);
  const [focus, setFocus] = useState({ lane: 0, step: 0 });
  const tokens = useTokens();
  const reduced = useReducedMotion();

  const seq = useRef<Sequencer | null>(null);
  const cells = useRef<(HTMLButtonElement | null)[]>([]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const size = useCanvasSize(canvas);

  useEffect(() => {
    const id = requestAnimationFrame(() => setSupported(audioSupported()));
    return () => cancelAnimationFrame(id);
  }, []);

  // the running sequencer reads the latest settings on its next wake
  useEffect(() => {
    seq.current?.set({ tempo, swing: swing / 100, lookahead: lookahead / 1000, pattern });
  }, [tempo, swing, lookahead, pattern]);

  // stop when the tab is hidden (its timers are throttled to once a second), and on the way out
  useEffect(() => {
    if (!playing) return;
    const onHide = () => {
      if (!document.hidden) return;
      seq.current?.stop();
      setPlaying(false);
      setCurrent(-1);
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [playing]);
  useEffect(
    () => () => {
      seq.current?.dispose();
      seq.current = null;
    },
    [],
  );

  const settings = { tempo, swing, lookahead, pattern, reduced };
  // redraw on any change while stopped (and once on stopping)
  useEffect(() => {
    if (playing) return;
    paint(canvas.current, size, tokens, viewOf(null, false, { tempo, swing, lookahead, pattern, reduced }).view);
  }, [playing, size, tokens, tempo, swing, lookahead, pattern, reduced]);

  useFrame(
    () => {
      const { view, step } = viewOf(seq.current, true, settings);
      paint(canvas.current, size, tokens, view);
      if (step !== current) {
        setCurrent(step);
        const s = seq.current?.stats;
        if (s) setStats({ ...s });
      }
    },
    playing,
    // the whole instrument, not just the canvas: the grid's moving step must not freeze when the drawing scrolls away
    root,
  );

  const toggle = () => {
    if (playing) {
      seq.current?.stop();
      setPlaying(false);
      setCurrent(-1);
      return;
    }
    let s = seq.current;
    if (!s) {
      const ctx = makeAudioContext();
      if (!ctx) {
        setSupported(false);
        return;
      }
      s = new Sequencer(ctx);
      seq.current = s;
    }
    s.set({ tempo, swing: swing / 100, lookahead: lookahead / 1000, pattern });
    const run = s;
    void run.ctx.resume().then(() => {
      run.start();
      setStats({ ...run.stats });
      setPlaying(true);
    });
  };

  const choose = (p: Preset) => {
    setPreset(p);
    if (p === "custom") return;
    setPattern(copy(PRESETS[p].pattern));
    setTempo(PRESETS[p].tempo);
    setSwing(PRESETS[p].swing);
  };
  const flip = (lane: number, step: number) => {
    setPreset("custom");
    setPattern((p) => p.map((r, l) => (l === lane ? r.map((on, s) => (s === step ? !on : on)) : r)));
  };
  const clear = () => {
    setPreset("custom");
    setPattern(LANES.map(() => row([])));
  };
  const stall = () => seq.current?.stall(STALL_MS);

  // the grid: one Tab stop, arrows move, Space or Enter toggles (the cells are buttons)
  const onGridKey = (e: KeyboardEvent<HTMLDivElement>) => {
    let { lane, step } = focus;
    if (e.key === "ArrowRight") step = Math.min(STEPS - 1, step + 1);
    else if (e.key === "ArrowLeft") step = Math.max(0, step - 1);
    else if (e.key === "ArrowDown") lane = Math.min(LANES.length - 1, lane + 1);
    else if (e.key === "ArrowUp") lane = Math.max(0, lane - 1);
    else if (e.key === "Home") step = e.ctrlKey ? ((lane = 0), 0) : 0;
    else if (e.key === "End") step = e.ctrlKey ? ((lane = LANES.length - 1), STEPS - 1) : STEPS - 1;
    else return;
    e.preventDefault();
    setFocus({ lane, step });
    cells.current[lane * STEPS + step]?.focus();
  };

  const sixteenth = stepSeconds(tempo);
  const delay = swingDelay(tempo, swing / 100);
  const counts = pattern.map((r) => r.filter(Boolean).length);
  const headroom = stats && Number.isFinite(stats.leastHeadroom) ? stats.leastHeadroom : null;

  // grid placement: 16 columns from sm up, two stacked halves of 8 below
  const place = (mobileRow: number, mobileCol: number, row: number, col: number) =>
    ({ "--mr": mobileRow, "--mc": mobileCol, "--r": row, "--c": col }) as CSSProperties;
  const placed = "[grid-row:var(--mr)] [grid-column:var(--mc)] sm:[grid-row:var(--r)] sm:[grid-column:var(--c)]";

  return (
    <div ref={root} className="space-y-8">
      <div className="border border-rule bg-paper-2 p-3 sm:p-5">
        <div
          role="grid"
          aria-label="Pattern: three drums by sixteen steps"
          aria-rowcount={LANES.length}
          aria-colcount={STEPS + 1}
          onKeyDown={onGridKey}
          className="grid grid-cols-[2.75rem_repeat(8,minmax(0,1fr))] gap-1 sm:grid-cols-[3.5rem_repeat(16,minmax(0,1fr))]"
        >
          {Array.from({ length: STEPS }, (_, s) => (
            <div
              key={`n${s}`}
              aria-hidden="true"
              style={place(s < 8 ? 1 : 5, (s % 8) + 2, 1, s + 2)}
              className={`${placed} ${s >= 8 ? "mt-3 sm:mt-0" : ""} t-meta pb-1 text-center tabular-nums ${s === current ? "text-mark" : s % 4 === 0 ? "text-ink" : "text-ink-3"}`}
            >
              {s + 1}
            </div>
          ))}
          {LANES.map((name, lane) => (
            <div
              key={`d${lane}`}
              aria-hidden="true"
              style={place(lane + 6, 1, lane + 2, 1)}
              className={`${placed} t-meta self-center text-ink-3 sm:hidden`}
            >
              {name}
            </div>
          ))}
          {LANES.map((name, lane) => (
            <div key={name} role="row" aria-rowindex={lane + 1} className="contents">
              <div role="rowheader" aria-colindex={1} style={place(lane + 2, 1, lane + 2, 1)} className={`${placed} t-meta self-center text-ink-3`}>
                {name}
              </div>
              {pattern[lane]!.map((on, s) => {
                const here = s === current;
                return (
                  <div
                    key={s}
                    role="gridcell"
                    aria-colindex={s + 2}
                    style={place((s < 8 ? 2 : 6) + lane, (s % 8) + 2, lane + 2, s + 2)}
                    className={placed}
                  >
                    <button
                      ref={(el) => {
                        cells.current[lane * STEPS + s] = el;
                      }}
                      type="button"
                      tabIndex={focus.lane === lane && focus.step === s ? 0 : -1}
                      aria-pressed={on}
                      aria-label={`${name}, step ${s + 1}`}
                      onClick={() => {
                        setFocus({ lane, step: s });
                        flip(lane, s);
                      }}
                      onFocus={() => setFocus({ lane, step: s })}
                      className={`block h-9 w-full border transition-colors sm:h-11 ${
                        on
                          ? here
                            ? "border-mark bg-mark"
                            : "border-ink bg-ink hover:bg-ink-2"
                          : here
                            ? "border-mark bg-(--mark-soft)"
                            : "border-(--rule-strong) bg-paper hover:border-ink"
                      }`}
                    />
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <Controls label="Transport">
        <Button onClick={toggle} pressed={playing} disabled={supported === false}>
          {playing ? "Stop" : "Play"}
        </Button>
        <Select label="Sample pattern" value={preset} options={presetOptions} onChange={choose} />
        <Slider label="Tempo" value={tempo} min={60} max={180} onChange={setTempo} format={(v) => `${v} BPM`} />
        <Slider label="Swing" value={swing} min={50} max={75} onChange={setSwing} format={(v) => `${v}%`} />
        <Button onClick={clear}>Clear</Button>
      </Controls>
      {supported === false ? (
        <p className="t-meta text-ink-3">This browser has no Web Audio API, so the pattern cannot play. The grid and the drawing still work.</p>
      ) : null}

      <figure className="border border-rule bg-paper-2">
        <canvas
          ref={canvas}
          className="block h-44 w-full sm:h-56"
          role="img"
          aria-label={`One bar at ${tempo} BPM, ${(STEPS * sixteenth).toFixed(3)} seconds long: ${counts[0]} kick, ${counts[1]} snare and ${counts[2]} hat notes. ${
            delay > 0.0005 ? `Swing pushes every odd sixteenth back ${Math.round(delay * 1000)} ms.` : "No swing."
          } The lookahead window is ${lookahead} ms. ${playing ? `Playing, step ${current + 1}.` : "Stopped."}`}
        />
        <figcaption className="t-meta flex flex-wrap gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-ink-3">
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block size-2.5 bg-ink" />
            Sounded
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block size-2.5 bg-mark" />
            Handed to the audio clock
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block size-2.5 border border-ink-2" />
            Not scheduled yet
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-2.5 w-px bg-ink-2" />
            Timer wake
          </span>
        </figcaption>
      </figure>

      <Controls label="Scheduler">
        <Slider label="Lookahead" value={lookahead} min={10} max={250} step={5} onChange={setLookahead} format={(v) => `${v} ms`} />
        <Button onClick={stall} disabled={!playing}>
          Stall {STALL_MS} ms
        </Button>
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-5">
        <Readout label="Sixteenth" value={ms(sixteenth, 1)} />
        <Readout label="Swing delay" value={ms(delay, 1)} />
        <Readout label="Worst timer gap" value={stats && stats.worstGap ? ms(stats.worstGap, 1) : "not run"} />
        <Readout label="Least headroom" value={headroom === null ? "not run" : ms(headroom, 1)} />
        <Readout label="Late notes" value={stats ? String(stats.late) : "not run"} live />
      </div>

      <Hint>
        Tab into the grid, arrows move, Space toggles a step. While it plays, Stall blocks the main thread just before the next note is due to be scheduled: the note stays on time if the lookahead outlasts the stall.
      </Hint>
    </div>
  );
}
