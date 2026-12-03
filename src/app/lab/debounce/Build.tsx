"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { rng, useCanvasSize, useFrame, useReducedMotion, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Slider } from "@/lab/ui";
import { frames60, latency, replay, type Frame, type Replay, type Strategy } from "./timing";

/** Milliseconds of history on the stage. */
const SPAN = 4000;
/** How much older history is kept so the replays start before the left edge. */
const KEEP = SPAN + 3000;
/** The slider's longest wait. After a quiet gap of twice this, every strategy is back at rest. */
const WAIT_MAX = 1000;

type Kind = "key" | "pointer";
type Input = { t: number; kind: Kind };
type Row = {
  key: string;
  name: string;
  calls: number;
  fewer: string;
  wait: string;
};

/** Sample data: a burst of typing, a pointer sweep, two lone key presses. */
function sampleInput(): Input[] {
  const r = rng(74);
  const out: Input[] = [];
  let t = 180;
  for (let i = 0; i < 8; i++) {
    out.push({ t, kind: "key" });
    t += 80 + r() * 95;
  }
  for (t = 1520; t < 2560; t += 1000 / 60) out.push({ t: t + (r() - 0.5) * 3, kind: "pointer" });
  out.push({ t: 3010, kind: "key" }, { t: 3340, kind: "key" });
  return out;
}
const SAMPLE = sampleInput();
const SAMPLE_FRAMES = frames60(SAMPLE.map((e) => e.t));

const ROWS: { key: "input" | Strategy | "frame"; name: string }[] = [
  { key: "input", name: "Input events" },
  { key: "trailing", name: "Debounce, trailing" },
  { key: "leading", name: "Debounce, leading" },
  { key: "throttle", name: "Throttle, leading and trailing" },
  { key: "frame", name: "requestAnimationFrame" },
];

type Recording = { events: Input[]; frames: Frame[]; pending: number | null };

/**
 * Everything the stage shows, computed from the recording. `until` is the
 * present: the timers are run up to it and no further, even when the stage's
 * right edge (still filling from the left) lies ahead of it.
 */
function compute(rec: Recording, until: number, w: number) {
  const times = rec.events.map((e) => e.t);
  const pendingAt = rec.pending;
  const replays = {
    trailing: replay("trailing", times, w, until),
    leading: replay("leading", times, w, until),
    throttle: replay("throttle", times, w, until),
  } satisfies Record<Strategy, Replay>;
  return { times, replays, frameList: rec.frames, pendingAt };
}

function summarise(rec: Recording, end: number, w: number, until = end): Row[] {
  const from = end - SPAN;
  const { times, replays, frameList, pendingAt } = compute(rec, until, w);
  const inView = times.filter((t) => t >= from && t <= end).length;
  const row = (key: string, name: string, calls: number[], pending: number | null): Row => {
    const n = calls.filter((t) => t >= from && t <= end).length;
    const { longest, dropped } = latency(times, calls, pending, from, end, w);
    return {
      key,
      name,
      calls: n,
      fewer: inView ? `${Math.round((1 - n / inView) * 100)}%` : "none",
      wait: dropped ? `never, for ${dropped} ${dropped === 1 ? "event" : "events"}` : inView ? fmt(longest) : "none",
    };
  };
  const pendingDue = (r: Replay) => {
    const p = r.timers.find((x) => x.state === "pending");
    return p ? p.due : null;
  };
  return [
    { key: "input", name: "Input events", calls: inView, fewer: "", wait: "" },
    row("trailing", "Debounce, trailing", replays.trailing.calls, pendingDue(replays.trailing)),
    row("leading", "Debounce, leading", replays.leading.calls, null),
    row("throttle", "Throttle", replays.throttle.calls, pendingDue(replays.throttle)),
    row(
      "frame",
      "requestAnimationFrame",
      frameList.map((f) => f.at),
      pendingAt === null ? null : until,
    ),
  ];
}

const fmt = (ms: number) => (ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${Math.round(ms)} ms`);

export default function Build() {
  const [wait, setWait] = useState(250);
  const [live, setLive] = useState(false);
  const [active, setActive] = useState(false);
  const [table, setTable] = useState<Row[]>(() => summarise({ events: SAMPLE, frames: SAMPLE_FRAMES, pending: null }, SPAN, 250));
  const tokens = useTokens();
  const reduced = useReducedMotion();

  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);
  const stage = useRef<HTMLElement>(null);

  // the recording lives in refs: written by input handlers, read by the drawing
  const events = useRef<Input[]>(SAMPLE);
  const frames = useRef<Frame[]>(SAMPLE_FRAMES);
  const origin = useRef(0);
  const viewEnd = useRef(SPAN);
  const lastEvent = useRef(0);
  const pendingFrame = useRef<number | null>(null);
  const isLive = useRef(false);
  const settle = useRef(0);
  const lastTable = useRef(0);

  const draw = (t: Tokens, end: number, w: number, nowAt: number | null = null) => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size) return;
    const { w: W, h: H, dpr } = size;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const pad = { l: 12, r: 12, t: 6, b: 26 };
    const pw = W - pad.l - pad.r;
    const rh = (H - pad.t - pad.b) / ROWS.length;
    const from = end - SPAN;
    const X = (ms: number) => pad.l + ((ms - from) / SPAN) * pw;
    const inX = (ms: number) => ms >= from - 1 && ms <= end + 1;
    const base = (i: number) => Math.round(pad.t + i * rh + rh * 0.68) + 0.5;
    const until = present(end);
    const { times, replays, frameList, pendingAt } = compute(rec(), until, w);

    // time grid: every 500 ms, labelled every second on narrow stages
    const step = pw / (SPAN / 500) < 46 ? 1000 : 500;
    ctx.font = `10px ${t.mono}`;
    ctx.lineWidth = 1;
    ctx.textAlign = "center";
    const first = Math.ceil((from - origin.current) / 500) * 500 + origin.current;
    for (let g = first; g <= end + 1e-6; g += 500) {
      const x = Math.round(X(g)) + 0.5;
      ctx.strokeStyle = t.rule;
      ctx.beginPath();
      ctx.moveTo(x, pad.t);
      ctx.lineTo(x, H - pad.b);
      ctx.stroke();
      const s = (g - origin.current) / 1000;
      if (s >= 0 && Math.round((g - origin.current) / 500) % (step / 500) === 0 && x > pad.l + 14 && x < W - pad.r - 14) {
        ctx.fillStyle = t.ink3;
        ctx.fillText(`${s.toFixed(1)} s`, x, H - 9);
      }
    }
    // row rules and names
    ctx.textAlign = "left";
    ROWS.forEach((r, i) => {
      const y = Math.round(pad.t + (i + 1) * rh) + 0.5;
      ctx.strokeStyle = i === ROWS.length - 1 ? t.ruleStrong : t.rule;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
      ctx.fillStyle = i === 0 ? t.ink : t.ink2;
      ctx.fillText(r.name.toUpperCase(), pad.l, Math.round(pad.t + i * rh + 13));
    });

    ctx.save();
    ctx.beginPath();
    ctx.rect(pad.l - 4, pad.t, pw + 8, H - pad.t - pad.b);
    ctx.clip();

    // the input: tall ticks for keys, short for the pointer
    const y0 = base(0);
    ctx.strokeStyle = t.ink;
    events.current.forEach((e) => {
      if (!inX(e.t)) return;
      const x = Math.round(X(e.t)) + 0.5;
      const hgt = e.kind === "key" ? 14 : 7;
      ctx.beginPath();
      ctx.moveTo(x, y0 + 4);
      ctx.lineTo(x, y0 + 4 - hgt);
      ctx.stroke();
    });

    const callDot = (x: number, y: number) => {
      ctx.fillStyle = t.mark;
      ctx.beginPath();
      ctx.arc(x, y, 3.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = t.mark;
      ctx.beginPath();
      ctx.moveTo(Math.round(x) + 0.5, y - 11);
      ctx.lineTo(Math.round(x) + 0.5, y + 5);
      ctx.stroke();
    };
    const ghostTicks = (y: number) => {
      ctx.strokeStyle = t.rule;
      for (const e of times) {
        if (!inX(e)) continue;
        const x = Math.round(X(e)) + 0.5;
        ctx.beginPath();
        ctx.moveTo(x, y + 2);
        ctx.lineTo(x, y + 6);
        ctx.stroke();
      }
    };

    (["trailing", "leading", "throttle"] as const).forEach((k, idx) => {
      const i = idx + 1;
      const y = base(i);
      const { calls, timers } = replays[k];
      ghostTicks(y);
      // throttle: the window after each call in which nothing else may run
      if (k === "throttle") {
        ctx.fillStyle = t.markSoft;
        for (const c of calls) if (c + w >= from && c <= end) ctx.fillRect(X(c), y - 4, X(c + w) - X(c), 8);
      }
      // each timer as a hairline from where it was set to where it fired, was cleared, or is due
      const ty = y - 7.5;
      for (const tm of timers) {
        const stop = tm.state === "pending" ? tm.due : tm.end;
        if (stop < from || tm.start > end) continue;
        ctx.strokeStyle = t.ink3;
        ctx.setLineDash(tm.state === "pending" ? [3, 3] : []);
        ctx.beginPath();
        ctx.moveTo(X(tm.start), ty);
        ctx.lineTo(X(stop), ty);
        ctx.stroke();
        ctx.setLineDash([]);
        if (tm.state === "cleared") {
          const x = Math.round(X(stop)) + 0.5;
          ctx.beginPath();
          ctx.moveTo(x, ty - 3);
          ctx.lineTo(x, ty + 3);
          ctx.stroke();
        } else if (tm.state === "fired" && k === "leading") {
          // a leading timer only unlocks; its end is a small open circle
          ctx.beginPath();
          ctx.arc(X(stop), ty, 2.25, 0, Math.PI * 2);
          ctx.fillStyle = t.paper2;
          ctx.fill();
          ctx.stroke();
        }
      }
      for (const c of calls) if (inX(c)) callDot(X(c), y);
    });

    // frames: from the first event a frame collects to the callback that handles it
    const yf = base(4);
    ghostTicks(yf);
    ctx.strokeStyle = t.ink3;
    for (const f of frameList) {
      if (f.at < from || f.first > end) continue;
      ctx.beginPath();
      ctx.moveTo(X(f.first), yf - 7.5);
      ctx.lineTo(X(f.at), yf - 7.5);
      ctx.stroke();
    }
    for (const f of frameList) if (inX(f.at)) callDot(X(f.at), yf);
    if (pendingAt !== null && inX(pendingAt)) {
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(X(pendingAt), yf - 7.5);
      ctx.lineTo(X(until), yf - 7.5);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    // while the first seconds fill the stage from the left, a hairline marks the present
    if (nowAt !== null && nowAt < end - 1 && nowAt > from) {
      const x = Math.round(X(nowAt)) + 0.5;
      ctx.strokeStyle = t.mark;
      ctx.beginPath();
      ctx.moveTo(x, pad.t + 18);
      ctx.lineTo(x, H - pad.b);
      ctx.stroke();
      ctx.fillStyle = t.mark;
      ctx.textAlign = x > W - 60 ? "right" : "left";
      ctx.fillText("NOW", x + (x > W - 60 ? -4 : 4), H - pad.b - 4);
    }

    // the wait, drawn to scale in the top right
    const ww = (w / SPAN) * pw;
    const wx = W - pad.r - ww;
    const wy = Math.round(pad.t + 9) + 0.5;
    ctx.strokeStyle = t.mark;
    ctx.beginPath();
    ctx.moveTo(wx, wy - 4);
    ctx.lineTo(wx, wy + 4);
    ctx.moveTo(wx, wy);
    ctx.lineTo(wx + ww, wy);
    ctx.moveTo(wx + ww, wy - 4);
    ctx.lineTo(wx + ww, wy + 4);
    ctx.stroke();
    ctx.fillStyle = t.mark;
    ctx.textAlign = "right";
    ctx.fillText(`WAIT ${w} MS`, wx - 6, wy + 3.5);
  };

  const rec = (): Recording => ({
    events: events.current,
    frames: frames.current,
    pending: pendingFrame.current,
  });
  /** The present on the recording's clock: the right edge, unless live input is still filling the stage. */
  const present = (end: number) => (isLive.current ? Math.min(end, performance.now()) : end);
  const refresh = (end: number, w: number) => setTable(summarise(rec(), end, w, present(end)));

  // redraw on resize, theme, wait or mode change (the table is refreshed by the handlers)
  useEffect(() => {
    if (tokens) draw(tokens, viewEnd.current, wait);
  });

  useEffect(() => () => clearTimeout(settle.current), []);

  /** Where the stage stops once input has been quiet: every timer has had time to fire. */
  const restingEnd = (w: number) => lastEvent.current + w + 300;
  /** Live input fills the first seconds of the stage from the left, then scrolls. */
  const fill = (end: number) => (isLive.current ? Math.max(end, origin.current + SPAN) : end);

  useFrame(
    () => {
      const now = performance.now();
      const done = now >= restingEnd(wait);
      viewEnd.current = fill(done ? restingEnd(wait) : now);
      if (tokens) draw(tokens, viewEnd.current, wait, done ? null : now);
      if (done || now - lastTable.current > 120) {
        lastTable.current = now;
        refresh(viewEnd.current, wait);
      }
      if (done) {
        setActive(false);
        return false;
      }
    },
    active && !reduced,
    stage,
  );

  const record = (kind: Kind) => {
    const now = performance.now();
    if (!isLive.current) {
      isLive.current = true;
      events.current = [];
      frames.current = [];
      origin.current = now;
      setLive(true);
    }
    const keepFrom = now - KEEP;
    events.current.push({ t: now, kind });
    if (events.current[0]!.t < keepFrom) {
      // cut old history only at a quiet gap where every strategy is at rest, so the replay from the
      // cut makes the same calls as the full history; a cut inside a burst would shift the throttle's
      // windows and the drawing would jump
      const ev = events.current;
      let cut = 0;
      for (let i = 1; i < ev.length && ev[i - 1]!.t < keepFrom; i++) if (ev[i]!.t - ev[i - 1]!.t > 2 * WAIT_MAX) cut = i;
      if (cut) events.current = ev.slice(cut);
      else if (ev.length > 20000) events.current = ev.filter((e) => e.t >= keepFrom);
    }
    if (frames.current.length && frames.current[0]!.at < keepFrom) frames.current = frames.current.filter((f) => f.at >= keepFrom);
    lastEvent.current = now;
    // the real frame throttle: one callback per frame, whatever arrived before it
    if (pendingFrame.current === null) {
      pendingFrame.current = now;
      requestAnimationFrame(() => {
        const first = pendingFrame.current;
        pendingFrame.current = null;
        // Sample input or Clear came in between: this frame belongs to nothing on the stage
        if (first === null || !isLive.current) return;
        frames.current.push({ first, at: performance.now() });
      });
    }
    if (reduced) {
      // nothing scrolls: jump to the present now, and once more when the timers have fired
      viewEnd.current = fill(now);
      if (tokens) draw(tokens, viewEnd.current, wait);
      refresh(viewEnd.current, wait);
      clearTimeout(settle.current);
      settle.current = window.setTimeout(() => {
        viewEnd.current = fill(restingEnd(wait));
        if (tokens) draw(tokens, viewEnd.current, wait);
        refresh(viewEnd.current, wait);
      }, wait + 320);
    } else setActive(true);
  };

  const changeWait = (w: number) => {
    setWait(w);
    if (isLive.current && !active) viewEnd.current = fill(restingEnd(w));
    refresh(viewEnd.current, w);
  };

  const loadSample = () => {
    isLive.current = false;
    events.current = SAMPLE;
    frames.current = SAMPLE_FRAMES;
    origin.current = 0;
    viewEnd.current = SPAN;
    pendingFrame.current = null;
    setLive(false);
    setActive(false);
    refresh(SPAN, wait);
  };
  const clear = () => {
    const now = performance.now();
    isLive.current = true;
    events.current = [];
    frames.current = [];
    origin.current = now;
    viewEnd.current = now + SPAN;
    lastEvent.current = now;
    pendingFrame.current = null;
    setLive(true);
    setActive(false);
    refresh(viewEnd.current, wait);
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Tab" || e.key === "Shift" || e.metaKey || e.ctrlKey || e.altKey) return;
    record("key");
  };

  const rows = table;
  const summary = rows.length
    ? `${rows[0]!.calls} input events in view. ${rows
        .slice(1)
        .map((r) => `${r.name}: ${r.calls} ${r.calls === 1 ? "call" : "calls"}, longest wait ${r.wait}`)
        .join(". ")}.`
    : "";

  return (
    <div className="space-y-8">
      <figure ref={stage} className="border border-rule bg-paper-2">
        <div className="grid gap-px border-b border-rule bg-(--rule) sm:grid-cols-2">
          <div className="flex flex-col gap-1.5 bg-paper-2 p-4">
            <label htmlFor="debounce-keys" className="t-meta text-ink-3">
              Keys · type, or hold a key down
            </label>
            <input
              id="debounce-keys"
              onKeyDown={onKey}
              autoComplete="off"
              spellCheck={false}
              placeholder="search drawings…"
              className="t-mono h-9 w-full border border-(--rule-strong) bg-paper px-2 text-ink placeholder:text-ink-3"
            />
          </div>
          <div className="flex flex-col gap-1.5 bg-paper-2 p-4">
            <span className="t-meta text-ink-3">Pointer pad · move or drag across it</span>
            <div
              onPointerMove={() => record("pointer")}
              className="grid min-h-9 cursor-crosshair touch-none select-none place-items-center border border-dashed px-2 py-1.5 text-center border-(--rule-strong) bg-paper"
            >
              <span className="t-meta text-ink-3" aria-hidden="true">
                {live ? "recording your input" : "sample input until you move or type"}
              </span>
            </div>
          </div>
        </div>
        <canvas
          ref={canvas}
          className="block h-[18rem] w-full"
          role="img"
          aria-label={`Timeline of the last ${SPAN / 1000} seconds with a wait of ${wait} ms. ${summary}`}
        />
        <div className="overflow-x-auto border-t border-rule">
          <table className="w-full min-w-[18rem] border-collapse text-left">
            <caption className="sr-only">Calls and waits for the input in view</caption>
            <thead>
              <tr className="t-meta text-ink-3">
                <th scope="col" className="px-4 py-2 font-normal">
                  In view
                </th>
                <th scope="col" className="px-2 py-2 text-right font-normal">
                  Calls
                </th>
                <th scope="col" className="hidden px-2 py-2 text-right font-normal sm:table-cell">
                  Fewer
                </th>
                <th scope="col" className="px-4 py-2 text-right font-normal">
                  Longest wait
                </th>
              </tr>
            </thead>
            <tbody className="t-mono tabular-nums">
              {rows.map((r) => (
                <tr key={r.key} className="border-t border-rule">
                  <th scope="row" className={`px-4 py-1.5 text-left font-normal ${r.key === "input" ? "text-ink" : "text-ink-2"}`}>
                    {r.name}
                  </th>
                  <td className="px-2 py-1.5 text-right text-ink">{r.calls}</td>
                  <td className="hidden px-2 py-1.5 text-right text-ink-2 sm:table-cell">{r.fewer}</td>
                  <td className={`px-4 py-1.5 text-right ${r.wait.startsWith("never") ? "text-mark" : "text-ink-2"}`}>{r.wait}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          {live ? "Your input" : "Sample input, frames at an assumed 60 Hz"} · Hairline: a timer running · Short tick: cleared · Dot: the handler runs · Band:
          throttle closed · Dashed: still pending
        </figcaption>
      </figure>

      <Controls label="Timing">
        <Slider label="Wait" value={wait} min={50} max={1000} step={10} onChange={changeWait} format={(v) => `${v} ms`} width="w-56" />
        <Button onClick={loadSample} pressed={!live}>
          Sample input
        </Button>
        <Button onClick={clear}>Clear</Button>
      </Controls>

      <Hint>Type in the field or move across the pad · then slide the wait and watch the same input replayed</Hint>
    </div>
  );
}
