"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { clamp, rng, useCanvasSize, useFrame, useReducedMotion, useTokens, type CanvasSize, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Slider } from "@/lab/ui";
import { at, estimate, plan, tauOf, WINDOW, type Glide, type PointerSample } from "./motion";

const N = 40;
const ITEM = 88;
const GAP = 8;
const PITCH = ITEM + GAP;
const PRE = 0.3; // seconds of pointer history on the plot
const RESIST = 0.35; // drag past either end moves the strip a third as far

/** The strip offset that puts item i's centre on the snap line. */
const offOf = (i: number, w: number) => w / 2 - (i * PITCH + ITEM / 2);
/** Which item (fractional) sits on the snap line at offset x. */
const indexAt = (x: number, w: number) => (w / 2 - x - ITEM / 2) / PITCH;
const pad2 = (n: number) => String(n + 1).padStart(2, "0");
const signed = (v: number) => `${v < -0.5 ? "−" : v > 0.5 ? "+" : ""}${Math.abs(Math.round(v))}`;

type Fling = {
  /** Pointer samples, time relative to the release. */
  samples: PointerSample[];
  est: { v: number; n: number; span: number };
  source: "pointer" | "keys" | "sample";
  glide: Glide;
  index: number;
};

/** A sample flick: speeding up to 1600px/s leftwards over 140ms, held for 120ms, at 60Hz with a little hand tremor. */
function sampleFlick() {
  const r = rng(16);
  const out: PointerSample[] = [];
  const T = 0.26;
  for (let i = 0; i <= 16; i++) {
    const t = Math.min(T, i / 60);
    const ramp = Math.min(t, 0.14);
    const x = -(1600 * ramp * ramp) / (2 * 0.14) - 1600 * Math.max(0, t - 0.14) + (r() - 0.5) * 2.4;
    out.push({ t: t - T, x });
  }
  return out;
}

function niceStep(span: number, n: number) {
  const raw = span / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}

/** The velocity plot: pointer history before the release, the glide after it. */
function drawPlot(el: HTMLCanvasElement, size: CanvasSize, k: Tokens, f: Fling | null, live: PointerSample[] | null, now: number | null) {
  const ctx = el.getContext("2d");
  if (!ctx) return;
  const { w, h, dpr } = size;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const pad = { l: 50, r: 14, t: 28, b: 30 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;

  const samples = live ?? f?.samples ?? [];
  const est = live ? estimate(live, 0) : f?.est;
  const g = live ? null : f?.glide;
  const post = g ? clamp(g.mode === "friction" ? 5 * Math.max(g.tau, g.tau0) : Math.max(g.end, 5 * g.tau0), 0.8, 3) : 1;
  const t0 = -PRE;
  const t1 = post;
  // two time scales: the pointer history keeps enough width to read on a phone
  const preW = Math.max((pw * PRE) / (PRE + post), Math.min(pw * 0.4, 150));
  const X = (t: number) => (t < 0 ? pad.l + ((t - t0) / PRE) * preW : pad.l + preW + (t / post) * (pw - preW));

  // pointer velocity between consecutive samples
  const dots: { t: number; v: number }[] = [];
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1]!;
    const b = samples[i]!;
    if (b.t - a.t > 1e-4 && b.t >= t0) dots.push({ t: (a.t + b.t) / 2, v: (b.x - a.x) / (b.t - a.t) });
  }
  let hi = 200;
  let lo = -200;
  for (const d of dots) {
    hi = Math.max(hi, d.v);
    lo = Math.min(lo, d.v);
  }
  if (est) {
    hi = Math.max(hi, est.v);
    lo = Math.min(lo, est.v);
  }
  if (g) {
    for (let i = 0; i <= 60; i++) {
      const v = at(g, (i / 60) * post).v;
      hi = Math.max(hi, v);
      lo = Math.min(lo, v);
    }
  }
  const step = niceStep(hi - lo, 4);
  const top = Math.ceil((hi * 1.08) / step) * step;
  const bottom = Math.floor((lo * 1.08) / step) * step;
  const Y = (v: number) => pad.t + ((top - clamp(v, bottom, top)) / (top - bottom)) * ph;

  ctx.font = `10px ${k.mono}`;
  ctx.lineWidth = 1;
  // the estimate's window
  ctx.fillStyle = k.markSoft;
  ctx.fillRect(X(-WINDOW), pad.t, X(0) - X(-WINDOW), ph);

  // time: a rule every 0.1 s, a number where there is room
  const tenth = (t: number) => (t < 0 ? preW / (PRE / 0.1) : (pw - preW) / (post / 0.1));
  const everyFor = (t: number) => (tenth(t) < 22 ? 0.5 : tenth(t) < 40 ? 0.2 : 0.1);
  ctx.textAlign = "center";
  for (let i = Math.ceil(t0 / 0.1 - 1e-6); i * 0.1 <= t1 + 1e-6; i++) {
    const t = i * 0.1;
    const every = everyFor(t);
    const x = Math.round(X(t)) + 0.5;
    ctx.strokeStyle = i === 0 ? k.ink3 : k.rule;
    ctx.beginPath();
    ctx.moveTo(x, pad.t);
    ctx.lineTo(x, pad.t + ph);
    ctx.stroke();
    if (Math.abs(t / every - Math.round(t / every)) < 1e-6) {
      ctx.fillStyle = k.ink3;
      ctx.fillText(i === 0 ? "0" : `${t < 0 ? "−" : ""}${Math.abs(t).toFixed(1)}s`, x, h - 10);
    }
  }
  ctx.textAlign = "right";
  for (let v = bottom; v <= top + 1e-6; v += step) {
    const y = Math.round(Y(v)) + 0.5;
    ctx.strokeStyle = Math.abs(v) < 1e-6 ? k.ruleStrong : k.rule;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(pad.l + pw, y);
    ctx.stroke();
    ctx.fillStyle = k.ink3;
    ctx.fillText(signed(v), pad.l - 6, y + 3);
  }
  ctx.textAlign = "left";
  ctx.fillText("VELOCITY, PX/S", 8, 14);
  ctx.fillStyle = k.ink2;
  ctx.fillText(live ? "NOW" : "RELEASE", X(0) + 4, pad.t + 11);
  ctx.textAlign = "left";
  ctx.fillStyle = k.mark;
  ctx.fillText(`${Math.round(WINDOW * 1000)} MS`, X(-WINDOW) + 3, pad.t + ph - 6);

  ctx.save();
  ctx.beginPath();
  ctx.rect(pad.l, pad.t, pw, ph);
  ctx.clip();
  // pointer samples
  ctx.fillStyle = k.ink2;
  for (const d of dots) {
    ctx.beginPath();
    ctx.arc(X(d.t), Y(d.v), 2, 0, Math.PI * 2);
    ctx.fill();
  }
  // the estimate across its window
  if (est && (est.n >= 2 || f?.source === "keys")) {
    ctx.strokeStyle = k.mark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(X(-WINDOW), Y(est.v));
    ctx.lineTo(X(0), Y(est.v));
    ctx.stroke();
  }
  if (g && g.mode !== "none") {
    const curve = (fn: (t: number) => number) => {
      ctx.beginPath();
      for (let i = 0; i <= 160; i++) {
        const t = (i / 160) * post;
        if (i) ctx.lineTo(X(t), Y(fn(t)));
        else ctx.moveTo(X(t), Y(fn(t)));
      }
      ctx.stroke();
    };
    // free friction, for comparison
    ctx.strokeStyle = k.ink3;
    ctx.lineWidth = 1.25;
    ctx.setLineDash([4, 3]);
    curve((t) => g.v0 * Math.exp(-t / g.tau0));
    ctx.setLineDash([]);
    ctx.strokeStyle = k.mark;
    ctx.lineWidth = 1.75;
    curve((t) => at(g, t).v);
    if (now !== null && now < g.end) {
      const s = at(g, now);
      ctx.fillStyle = k.mark;
      ctx.beginPath();
      ctx.arc(X(Math.min(now, post)), Y(s.v), 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // the estimate's number, beside the window
  if (est && (est.n >= 2 || f?.source === "keys")) {
    // on the far side of v0 from zero, where the glide never goes
    const text = `v0 ${signed(est.v)}`;
    const y = clamp(Y(est.v) + (est.v < 0 ? 14 : -7), pad.t + 22, pad.t + ph - 4);
    ctx.textAlign = "left";
    ctx.strokeStyle = k.paper2;
    ctx.lineWidth = 3;
    ctx.strokeText(text, X(0) + 6, y);
    ctx.fillStyle = k.mark;
    ctx.fillText(text, X(0) + 6, y);
  }
}

export default function Build() {
  const [rate, setRate] = useState(0.997);
  const [snap, setSnap] = useState(true);
  const [speed, setSpeed] = useState(2000);
  const [fling, setFling] = useState<Fling | null>(null);
  const [running, setRunning] = useState(false);
  const [vw, setVw] = useState(0);
  const tokens = useTokens();
  const reduced = useReducedMotion();

  const viewport = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);

  const x = useRef(0);
  const width = useRef(0);
  const cur = useRef<Fling | null>(null);
  const clock = useRef(0);
  const replay = useRef<{ samples: PointerSample[]; from: number } | null>(null);
  const drag = useRef<{ id: number; startX: number; startOff: number; samples: PointerSample[] } | null>(null);

  const place = (v: number) => {
    x.current = v;
    if (layer.current) layer.current.style.transform = `translate3d(${v}px, 0, 0)`;
  };
  const bounds = () => [offOf(N - 1, width.current), offOf(0, width.current)] as const;
  const resist = (v: number) => {
    const [lo, hi] = bounds();
    if (v > hi) return hi + (v - hi) * RESIST;
    if (v < lo) return lo + (v - lo) * RESIST;
    return v;
  };

  const draw = (now: number | null = null) => {
    if (!canvas.current || !size || !tokens) return;
    const d = drag.current;
    let live: PointerSample[] | null = null;
    if (d) {
      const last = d.samples.at(-1)?.t ?? 0;
      live = d.samples.map((s) => ({ t: s.t - last, x: s.x }));
    } else if (replay.current) {
      live = replay.current.samples.filter((s) => s.t <= clock.current - PRE).map((s) => ({ ...s, t: s.t - (clock.current - PRE) }));
    }
    drawPlot(canvas.current, size, tokens, cur.current, live, now);
  };

  /** Let go: plan the glide from where the strip is, at the estimated velocity. */
  const release = (samples: PointerSample[], v0: number, source: Fling["source"], instant: boolean, opts = { rate, snap }) => {
    const w = width.current;
    const [lo, hi] = bounds();
    const tau0 = tauOf(opts.rate);
    const pick = (free: number) => (opts.snap ? offOf(clamp(Math.round(indexAt(free, w)), 0, N - 1), w) : clamp(free, lo, hi));
    const glide = plan(x.current, v0, tau0, pick);
    const est = source === "keys" ? { v: v0, n: 0, span: 0 } : estimate(samples, 0);
    const f: Fling = { samples, est, source, glide, index: clamp(Math.round(indexAt(glide.to, w)), 0, N - 1) };
    cur.current = f;
    setFling(f);
    clock.current = 0;
    if (instant || glide.mode === "none") {
      place(glide.to);
      setRunning(false);
      draw(null);
      return;
    }
    setRunning(true);
    draw(0);
  };
  const latest = useRef<{ draw: typeof draw; release: typeof release } | null>(null);
  useEffect(() => {
    latest.current = { draw, release };
  });

  useEffect(() => {
    latest.current?.draw(null);
  }, [size, tokens, fling]);

  // measure the strip; the first time, the sample flick has just landed
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      if (!w || w === width.current) return;
      const first = width.current === 0;
      setVw(w);
      if (first) {
        width.current = w;
        place(offOf(0, w));
        const s = sampleFlick();
        place(offOf(0, w) + (s.at(-1)!.x - s[0]!.x));
        latest.current?.release(s, estimate(s, 0).v, "sample", true);
      } else {
        // the snap line is the centre: the strip, the glide and the free stop keep their place relative to it
        const shift = (w - width.current) / 2;
        width.current = w;
        place(x.current + shift);
        if (drag.current) drag.current.startOff += shift;
        if (replay.current) replay.current.from += shift;
        const f = cur.current;
        if (f) {
          const moved = { ...f, glide: { ...f.glide, x0: f.glide.x0 + shift, free: f.glide.free + shift, to: f.glide.to + shift } };
          cur.current = moved;
          setFling(moved);
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useFrame(
    (dt) => {
      clock.current += dt;
      const r = replay.current;
      if (r) {
        // the sample flick, replayed in real time before its release
        const t = clock.current - PRE;
        const end = r.samples.at(-1)!.t;
        const done = t >= end;
        const tt = Math.min(t, end);
        let px = r.samples[0]!.x;
        for (let i = 1; i < r.samples.length; i++) {
          const a = r.samples[i - 1]!;
          const b = r.samples[i]!;
          if (tt <= b.t) {
            px = a.x + ((b.x - a.x) * (tt - a.t)) / Math.max(1e-6, b.t - a.t);
            break;
          }
          px = b.x;
        }
        place(r.from + px - r.samples[0]!.x);
        if (done) {
          replay.current = null;
          release(r.samples.map((s) => ({ ...s, t: s.t - end })), estimate(r.samples, end).v, "sample", false);
          return;
        }
        draw(null);
        return;
      }
      const f = cur.current;
      if (!f) return false;
      const t = clock.current;
      if (t >= f.glide.end) {
        place(f.glide.to);
        draw(null);
        setRunning(false);
        return false;
      }
      place(at(f.glide, t).x);
      draw(t);
    },
    running,
    viewport,
  );

  const stop = () => {
    replay.current = null;
    setRunning(false);
  };

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    stop();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, startX: e.clientX, startOff: x.current, samples: [{ t: e.timeStamp / 1000, x: e.clientX }] };
    draw(null);
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const events = e.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const c of events.length ? events : [e.nativeEvent]) d.samples.push({ t: c.timeStamp / 1000, x: c.clientX });
    if (d.samples.length > 240) d.samples.splice(0, d.samples.length - 240);
    place(resist(d.startOff + e.clientX - d.startX));
    draw(null);
  };
  const onUp = (e: PointerEvent<HTMLDivElement>, cancelled = false) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    const end = e.timeStamp / 1000;
    if (!cancelled) d.samples.push({ t: end, x: e.clientX });
    const samples = d.samples.map((s) => ({ t: s.t - end, x: s.x })).filter((s) => s.t >= -1);
    const v = cancelled ? 0 : estimate(samples, 0).v;
    release(samples, v, "pointer", reduced);
  };

  const flingBy = (v: number) => {
    stop();
    release([], v, "keys", reduced);
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") flingBy(-speed);
    else if (e.key === "ArrowRight") flingBy(speed);
    else return;
    e.preventDefault();
  };
  const replaySample = () => {
    stop();
    const w = width.current;
    const s = sampleFlick();
    place(offOf(0, w));
    if (reduced) {
      place(offOf(0, w) + (s.at(-1)!.x - s[0]!.x));
      release(s, estimate(s, 0).v, "sample", true);
      return;
    }
    const shifted = s.map((p) => ({ ...p, t: p.t - s[0]!.t }));
    replay.current = { samples: shifted, from: offOf(0, w) };
    cur.current = null;
    setFling(null);
    clock.current = 0;
    setRunning(true);
  };

  /** At rest, a new decay or snap setting plans the same release again, from the same place, and shows where it lands. */
  const replan = (next: { rate: number; snap: boolean }) => {
    const f = cur.current;
    if (!f || running || drag.current) return;
    place(f.glide.x0);
    release(f.samples, f.est.v, f.source, true, next);
  };
  const chooseRate = (v: number) => {
    setRate(v);
    replan({ rate: v, snap });
  };
  const toggleSnap = () => {
    setSnap(!snap);
    replan({ rate, snap: !snap });
  };

  const g = fling?.glide;
  const centred = fling ? fling.index : 0;
  const projected = g ? vw / 2 - g.free : null;

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div
          ref={viewport}
          tabIndex={0}
          role="group"
          aria-roledescription="strip"
          aria-label={`Strip of ${N} sample items, item ${pad2(centred)} on the snap line. Drag and let go, or press the left and right arrow keys to fling it.`}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={(e) => onUp(e)}
          onPointerCancel={(e) => onUp(e, true)}
          onKeyDown={onKey}
          className="relative h-[7.5rem] cursor-grab touch-pan-y select-none overflow-hidden active:cursor-grabbing"
        >
          {/* the snap line runs behind the items: it shows in the gaps and above and below, never through a label */}
          <div className="pointer-events-none absolute bottom-0 left-1/2 top-6 border-l border-mark" aria-hidden="true" />
          <div ref={layer} className="absolute left-0 top-0 h-full will-change-transform" style={{ width: N * PITCH }}>
            {projected !== null && g && g.mode !== "none" ? (
              <div className="pointer-events-none absolute top-0 h-full" style={{ left: projected }} aria-hidden="true">
                <div className="absolute bottom-2 top-5 border-l border-dashed border-ink-2" />
                <span className="t-meta absolute top-1 -translate-x-1/2 whitespace-nowrap bg-paper-2 px-1 text-ink-2">Free stop</span>
              </div>
            ) : null}
            {Array.from({ length: N }, (_, i) => {
              const on = fling !== null && i === fling.index;
              return (
                <div
                  key={i}
                  className={`absolute top-8 flex h-16 flex-col justify-between border p-2 ${on ? "border-mark bg-paper" : "border-(--rule-strong) bg-paper"}`}
                  style={{ left: i * PITCH, width: ITEM }}
                  aria-hidden="true"
                >
                  <span className={`t-mono tabular-nums ${on ? "text-mark" : "text-ink"}`}>{pad2(i)}</span>
                  <span className="t-meta text-ink-3">{i * PITCH} px</span>
                </div>
              );
            })}
          </div>
        </div>
        <canvas
          ref={canvas}
          className="block h-[clamp(14rem,30vw,19rem)] w-full border-t border-rule"
          role="img"
          aria-label={
            fling
              ? `Velocity over time. Released at ${signed(fling.est.v)} pixels per second${fling.source === "keys" ? ", set by the control" : `, estimated from ${fling.est.n} pointer samples`}. Free friction would stop after ${Math.round(Math.abs(fling.glide.free - fling.glide.x0))} pixels; the strip stopped on item ${pad2(fling.index)}.`
              : "Velocity over time. Drag the strip and let go."
          }
        />
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Dots: pointer velocity. Shaded: the last {Math.round(WINDOW * 1000)} ms, fitted to v0. Dashed: free friction. Pencil: the glide that lands on an item at the centre line.
        </figcaption>
      </figure>

      <div className="space-y-4">
        <Controls label="Friction and snapping">
          <Slider
            label="Decay per ms"
            value={rate}
            min={0.99}
            max={0.999}
            step={0.001}
            onChange={chooseRate}
            format={(v) => `${v.toFixed(3)} · ${Math.round(tauOf(v) * 1000)} ms`}
            width="w-56"
          />
          <Button pressed={snap} onClick={toggleSnap}>
            Snap to items
          </Button>
        </Controls>
        <Controls label="Fling without a pointer">
          <Slider label="Fling speed" value={speed} min={300} max={5000} step={100} onChange={setSpeed} format={(v) => `${v} px/s`} />
          {/* the pair wraps together */}
          <div className="flex items-center gap-3">
            <Button onClick={() => flingBy(-speed)}>Fling left</Button>
            <Button onClick={() => flingBy(speed)}>Fling right</Button>
          </div>
          <Button onClick={replaySample}>Replay sample flick</Button>
        </Controls>
        <Hint>
          {fling?.source === "sample"
            ? "Shown: a sample flick at 60Hz. Drag the strip and let go, or focus it and press the arrow keys. At rest, a new decay or snap setting replans the same release."
            : fling?.source === "keys"
              ? "A key or button fling has no pointer samples: v0 is the set speed. At rest, a new decay or snap setting replans the same release."
              : snap
                ? "Pause before letting go and the last 100 ms hold no movement: v0 is 0, and the spring settles the nearest item."
                : "Pause before letting go and the last 100 ms hold no movement: v0 is 0, and the strip stays where it is."}
        </Hint>
      </div>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout
          label="Release velocity"
          value={fling ? `${signed(fling.est.v)} px/s${fling.source === "keys" ? "" : ` · ${fling.est.n} sample${fling.est.n === 1 ? "" : "s"}`}` : "none"}
        />
        <Readout label="Free stop" value={g ? `${signed(g.free - g.x0)} px` : "none"} />
        <Readout label={snap ? "Snapped to" : "Stopped at"} value={g && fling ? `item ${pad2(fling.index)} · ${signed(g.to - g.free)} px` : "none"} />
        <Readout
          label="Time constant · free / used"
          value={g ? `${Math.round(g.tau0 * 1000)} / ${g.mode === "friction" ? `${Math.round(g.tau * 1000)} ms` : g.mode === "spring" ? "spring" : "none"}` : `${Math.round(tauOf(rate) * 1000)} ms`}
        />
      </div>
    </div>
  );
}
