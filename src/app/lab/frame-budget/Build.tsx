"use client";

import { useEffect, useRef, useState } from "react";
import { useCanvasSize, useFrame, useReducedMotion, useTokens, type CanvasSize, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Slider } from "@/lab/ui";

const PERIOD = 1400; // ms for one crossing of the track
const WINDOW = 120; // frames kept for the histogram and the numbers
const SKIP = 8; // early frames ignored while the page settles
const PROBE = 30; // frames with no work, to measure the display
const BOX = 40; // px, the moving square

/** Where both squares are at time t: a triangle wave, 0 to 1 and back. */
const phaseAt = (t: number) => {
  const p = (((t / PERIOD) % 2) + 2) % 2;
  return p < 1 ? p : 2 - p;
};

let sink = 0;
/** Keep the main thread busy for `ms` milliseconds, the way a heavy frame would. */
function burn(ms: number) {
  const end = performance.now() + ms;
  let n = 0;
  while (performance.now() < end) n++;
  sink = n;
  return sink;
}

const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)] ?? 0;
};

/** How many display refreshes a frame took: a little jitter is forgiven, anything more is a missed slot. */
const refreshes = (dt: number, vsync: number) => Math.max(1, Math.ceil(dt / vsync - 0.2));

type Stats = { fps: number; missed: number; worst: number; frames: number };

/** Frame rate, the share of display refreshes the JavaScript square missed, and the worst frame. */
function statsOf(dts: number[], vsync: number): Stats {
  if (!dts.length || !vsync) return { fps: 0, missed: 0, worst: 0, frames: 0 };
  let slots = 0;
  let missed = 0;
  for (const dt of dts) {
    const n = refreshes(dt, vsync);
    slots += n;
    missed += n - 1;
  }
  const total = dts.reduce((a, b) => a + b, 0);
  return { fps: (dts.length / total) * 1000, missed: missed / slots, worst: Math.max(...dts), frames: dts.length };
}

function drawHistogram(ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number, tk: Tokens, dts: number[], vsync: number | null) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const v = vsync ?? 1000 / 60;
  const pad = { l: 40, r: 16, t: 30, b: 34 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;
  const worst = dts.length ? Math.max(...dts) : 0;
  const maxMs = Math.min(200, Math.max(Math.ceil((4.4 * v) / 10) * 10, Math.ceil((worst + 4) / 10) * 10));
  const X = (ms: number) => pad.l + (ms / maxMs) * pw;
  // one bin per millisecond
  const bins = new Array<number>(maxMs).fill(0);
  for (const dt of dts) bins[Math.min(maxMs - 1, Math.floor(dt))]!++;
  const top = Math.max(4, ...bins);
  const yMax = top <= 10 ? 10 : Math.ceil(top / 10) * 10;
  const Y = (n: number) => pad.t + ph - (n / yMax) * ph;
  const px = (n: number) => Math.round(n) + 0.5;
  ctx.font = `10px ${tk.mono}`;
  ctx.lineWidth = 1;

  // counts
  ctx.textAlign = "right";
  ctx.fillStyle = tk.ink3;
  for (let n = 0; n <= yMax; n += yMax / 2) {
    ctx.strokeStyle = n ? tk.rule : tk.ruleStrong;
    ctx.beginPath();
    ctx.moveTo(pad.l, px(Y(n)));
    ctx.lineTo(pad.l + pw, px(Y(n)));
    ctx.stroke();
    ctx.fillText(String(n), pad.l - 7, Y(n) + 3.5);
  }
  // milliseconds
  ctx.textAlign = "center";
  const tick = maxMs > 100 ? 20 : 10;
  for (let ms = 0; ms <= maxMs; ms += tick) {
    ctx.strokeStyle = tk.ruleStrong;
    ctx.beginPath();
    ctx.moveTo(px(X(ms)), pad.t + ph);
    ctx.lineTo(px(X(ms)), pad.t + ph + 4);
    ctx.stroke();
    ctx.fillText(String(ms), X(ms), pad.t + ph + 15);
  }
  ctx.fillText("FRAME TIME, MS", pad.l + pw / 2, h - 6);
  ctx.textAlign = "left";
  ctx.fillText("FRAMES", pad.l - 32, pad.t - 16);

  // whole refreshes of the display
  ctx.setLineDash([3, 3]);
  let labelEnd = -Infinity;
  for (let k = 1; k * v <= maxMs; k++) {
    const x = px(X(k * v));
    ctx.strokeStyle = k === 1 ? tk.mark : tk.ruleStrong;
    ctx.beginPath();
    ctx.moveTo(x, pad.t - 4);
    ctx.lineTo(x, pad.t + ph);
    ctx.stroke();
    ctx.fillStyle = k === 1 ? tk.mark : tk.ink3;
    const label = k === 1 ? `BUDGET ${v.toFixed(1)}${vsync ? "" : ", 60 HZ ASSUMED"}` : `${k}×`;
    if (x + 4 > labelEnd + 8) {
      ctx.fillText(label, x + 4, pad.t + 6);
      labelEnd = x + 4 + ctx.measureText(label).width;
    }
  }
  ctx.setLineDash([]);

  // the bars: on time in ink, late in the pencil
  const bw = Math.max(1, pw / maxMs - 1);
  bins.forEach((n, ms) => {
    if (!n) return;
    ctx.fillStyle = refreshes(ms + 0.5, v) > 1 ? tk.mark : tk.ink;
    ctx.fillRect(X(ms) + 0.5, Y(n), bw, Y(0) - Y(n));
  });

  if (!dts.length) {
    const note = vsync ? "NO FRAMES YET" : "PRESS PLAY TO MEASURE FRAMES";
    const nw = ctx.measureText(note).width;
    ctx.fillStyle = tk.paper2;
    ctx.fillRect(pad.l + pw / 2 - nw / 2 - 6, pad.t + ph / 2 - 11, nw + 12, 16);
    ctx.fillStyle = tk.ink3;
    ctx.textAlign = "center";
    ctx.fillText(note, pad.l + pw / 2, pad.t + ph / 2);
  }
}

type Mark = { t: number; x: number; dir: number };

/** The trail: where the JavaScript square was drawn, frame by frame. */
function drawTrail(canvas: HTMLCanvasElement | null, size: CanvasSize | null, tk: Tokens | null, marks: Mark[]) {
  const tc = canvas?.getContext("2d");
  if (!tc || !size || !tk) return;
  const { w, h, dpr } = size;
  tc.setTransform(dpr, 0, 0, dpr, 0, 0);
  tc.clearRect(0, 0, w, h);
  tc.lineWidth = 1;
  tc.strokeStyle = tk.ink3;
  tc.beginPath();
  for (const m of marks) {
    const mx = Math.round(m.x + BOX / 2) + 0.5;
    tc.moveTo(mx, m.dir > 0 ? 0 : h / 2 + 1);
    tc.lineTo(mx, m.dir > 0 ? h / 2 - 1 : h);
  }
  tc.stroke();
}

const AUTO_RUN_MS = 6000;

export default function Build() {
  const [work, setWork] = useState(22);
  const [play, setPlay] = useState<boolean | null>(null);
  const [visible, setVisible] = useState(false);
  const [vsync, setVsync] = useState<number | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const tokens = useTokens();
  const reduced = useReducedMotion();
  // autoplay waits for the motion preference to be read
  const [auto, setAuto] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setAuto(!matchMedia("(prefers-reduced-motion: reduce)").matches));
    return () => cancelAnimationFrame(id);
  }, []);
  const playing = play ?? (auto && !reduced);
  const running = playing && visible;
  // the opening run is short: long enough to fill the histogram, short
  // enough that the busy loop does not slow the page while you read it
  const [autoStopped, setAutoStopped] = useState(false);
  useEffect(() => {
    if (play !== null || !auto || reduced || !visible) return;
    const id = setTimeout(() => {
      setPlay(false);
      setAutoStopped(true);
    }, AUTO_RUN_MS);
    return () => clearTimeout(id);
  }, [play, auto, reduced, visible]);

  const figure = useRef<HTMLElement>(null);
  const trackJs = useRef<HTMLDivElement>(null);
  const trackCss = useRef<HTMLDivElement>(null);
  const boxJs = useRef<HTMLDivElement>(null);
  const boxCss = useRef<HTMLDivElement>(null);
  const trail = useRef<HTMLCanvasElement>(null);
  const hist = useRef<HTMLCanvasElement>(null);
  const trailSize = useCanvasSize(trail);
  const histSize = useCanvasSize(hist);

  const travel = useRef(0);
  const t0 = useRef(0); // timeline ms at which the shared clock reads 0
  const held = useRef(0); // the shared clock while paused
  const anim = useRef<Animation | null>(null);
  const last = useRef(0);
  const dts = useRef<number[]>([]);
  const probe = useRef<number[]>([]);
  const seen = useRef(0);
  const marks = useRef<Mark[]>([]);
  const vsyncNow = useRef<number | null>(null);
  const lastStats = useRef(0);
  const runningNow = useRef(false);
  // what the trail is drawn with, for callbacks outside render
  const look = useRef({ trailSize, tokens });
  useEffect(() => {
    look.current = { trailSize, tokens };
  });
  const paintTrail = () => drawTrail(trail.current, look.current.trailSize, look.current.tokens, marks.current);

  // on screen or not
  useEffect(() => {
    const el = figure.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(!!e?.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // the compositor square: a Web Animation on transform, sharing the clock
  const now = () => Number(document.timeline.currentTime ?? performance.now());
  useEffect(() => {
    const track = trackCss.current;
    const box = boxCss.current;
    if (!track || !box) return;
    const build = () => {
      travel.current = Math.max(0, track.clientWidth - BOX);
      anim.current?.cancel();
      if (typeof box.animate !== "function") return;
      const a = box.animate([{ transform: "translateX(0px)" }, { transform: `translateX(${travel.current}px)` }], {
        duration: PERIOD,
        iterations: Infinity,
        direction: "alternate",
        easing: "linear",
      });
      anim.current = a;
      // the track's width changed: rebuild on the same clock, running or held
      if (runningNow.current) a.startTime = t0.current;
      else {
        a.pause();
        a.currentTime = held.current;
        if (boxJs.current) boxJs.current.style.transform = `translateX(${phaseAt(held.current) * travel.current}px)`;
      }
      // old ticks were placed for the old width
      marks.current = [];
      paintTrail();
    };
    const ro = new ResizeObserver(build);
    ro.observe(track);
    return () => {
      ro.disconnect();
      anim.current?.cancel();
      anim.current = null;
    };
  }, []);

  // start and stop both squares together
  useEffect(() => {
    const a = anim.current;
    runningNow.current = running;
    if (running) {
      t0.current = now() - held.current;
      last.current = 0;
      if (a) a.startTime = t0.current;
    } else {
      if (t0.current) held.current = now() - t0.current;
      a?.pause();
      if (a) a.currentTime = held.current;
    }
  }, [running]);

  // the JavaScript square: placed by script each frame, after the frame's work
  useFrame(
    (_dt, tSec) => {
      const t = tSec * 1000;
      if (last.current) {
        const dt = t - last.current;
        seen.current++;
        if (vsyncNow.current === null) {
          if (seen.current > SKIP) probe.current.push(dt);
          if (probe.current.length >= PROBE) {
            vsyncNow.current = median(probe.current);
            setVsync(vsyncNow.current);
          }
        } else {
          dts.current.push(dt);
          if (dts.current.length > WINDOW) dts.current.shift();
        }
      }
      last.current = t;

      const clock = t - t0.current;
      const p = phaseAt(clock);
      const x = p * travel.current;
      if (boxJs.current) boxJs.current.style.transform = `translateX(${x}px)`;
      const dir = Math.floor((((clock / PERIOD) % 2) + 2) % 2) === 0 ? 1 : -1;
      marks.current.push({ t, x, dir });
      while (marks.current.length && t - marks.current[0]!.t > PERIOD) marks.current.shift();

      paintTrail();
      const hc = hist.current?.getContext("2d");
      if (hc && histSize && tokens) drawHistogram(hc, histSize.w, histSize.h, histSize.dpr, tokens, dts.current, vsyncNow.current);
      if (vsyncNow.current && t - lastStats.current > 250) {
        lastStats.current = t;
        setStats(dts.current.length ? statsOf(dts.current, vsyncNow.current) : null);
      }

      // the frame's work, only once the display has been measured
      if (vsyncNow.current !== null && work > 0) burn(work);
    },
    running,
  );

  // redraw the still histogram and trail when paused, resized or relit
  useEffect(() => {
    if (running) return;
    const hc = hist.current?.getContext("2d");
    if (hc && histSize && tokens) drawHistogram(hc, histSize.w, histSize.h, histSize.dpr, tokens, dts.current, vsync);
    drawTrail(trail.current, trailSize, tokens, marks.current);
  }, [running, histSize, trailSize, tokens, vsync]);

  const measuring = running && vsync === null;
  const s = stats;
  const hz = vsync ? Math.round(1000 / vsync) : null;

  return (
    <div className="space-y-8">
      <figure ref={figure} className="border border-rule bg-paper-2">
        <div className="space-y-5 p-4 sm:p-6">
          <div className="space-y-2">
            <div className="t-meta flex flex-wrap justify-between gap-x-4 text-ink">
              <span>JavaScript · moved in requestAnimationFrame</span>
              <span className="text-mark">{work} ms work a frame</span>
            </div>
            <div ref={trackJs} className="relative h-10 border border-(--rule-strong) bg-paper">
              <canvas ref={trail} className="absolute inset-0 block h-full w-full" aria-hidden="true" />
              <div ref={boxJs} className="absolute left-0 top-0 h-full border-r border-ink bg-ink" style={{ width: BOX }} aria-hidden="true" />
            </div>
          </div>
          <div className="space-y-2">
            <div className="t-meta flex flex-wrap justify-between gap-x-4 text-ink">
              <span>Compositor · CSS transform animation</span>
              <span className="text-ink-3">no work on its thread</span>
            </div>
            <div ref={trackCss} className="relative h-10 border border-(--rule-strong) bg-paper">
              <div ref={boxCss} className="absolute left-0 top-0 h-full bg-mark" style={{ width: BOX }} aria-hidden="true" />
            </div>
          </div>
        </div>
        <div className="border-t border-rule">
          <canvas
            ref={hist}
            className="block h-[clamp(13rem,30vw,17rem)] w-full"
            role="img"
            aria-label={
              s && vsync
                ? `Histogram of the last ${s.frames} JavaScript frame times. The display refreshes every ${vsync.toFixed(1)} ms. With ${work} ms of work a frame the JavaScript square runs at ${Math.round(s.fps)} frames a second and misses ${Math.round(s.missed * 100)} percent of refreshes; the worst frame took ${Math.round(s.worst)} ms.`
                : "Histogram of JavaScript frame times, empty until frames are measured."
            }
          />
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Ticks under the top square: where it was drawn on each frame of the last {PERIOD / 1000} s, rightward above, leftward below
        </figcaption>
      </figure>

      <div className="space-y-4">
        <Controls label="Frame budget">
          <Slider label="Work a frame" value={work} min={0} max={50} onChange={setWork} format={(v) => `${v} ms`} width="w-56" />
          <Button
            onClick={() => {
              setAutoStopped(false);
              setPlay(!playing);
            }}
          >
            {playing ? "Pause" : "Play"}
          </Button>
          <Button onClick={() => setWork(0)} disabled={work === 0}>
            No work
          </Button>
          <Button onClick={() => setWork(vsync ? Math.max(1, Math.floor(vsync * 0.6)) : 10)}>Inside budget</Button>
          <Button onClick={() => setWork(40)}>Heavy</Button>
        </Controls>
        <Hint>
          {measuring
            ? "Measuring the display with no work first."
            : reduced && !playing
              ? "Paused because your system asks for reduced motion. Play starts both squares and the busy loop."
              : autoStopped && !playing
                ? "The opening run stopped after six seconds so the busy loop does not slow this page. Play runs it again."
              : "The work is a busy loop on the main thread, run inside each animation frame."}
        </Hint>
      </div>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Display" value={vsync ? `${hz} Hz · ${vsync.toFixed(1)} ms` : measuring ? "measuring" : "not measured"} />
        <Readout label="JavaScript frame rate" value={s ? `${Math.round(s.fps)} fps` : "none"} />
        <Readout label="Refreshes missed" value={s ? `${Math.round(s.missed * 100)}%` : "none"} />
        <Readout label="Worst frame" value={s ? `${Math.round(s.worst)} ms` : "none"} />
      </div>
    </div>
  );
}
