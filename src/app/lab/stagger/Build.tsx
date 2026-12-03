"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useCanvasSize, useFrame, useReducedMotion, useTokens, type CanvasSize, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import { COLS, N, ROWS, colOf, correlation, delays, distance, rowOf, type Order } from "./order";

const START = 2 * COLS + 2; // row 3, column 3: off centre, so the orders differ
const EASING = "cubic-bezier(0.3, 0.7, 0.4, 1)";
const SLOW = 0.25;

const orderOptions = [
  { value: "radial", label: "Radial (distance)" },
  { value: "linear", label: "Linear (reading order)" },
  { value: "random", label: "Random (seeded)" },
] as const satisfies readonly { value: Order; label: string }[];

/** Each cell's mark grows and brightens, then settles back: transform and opacity only. */
const PULSE: Keyframe[] = [
  { transform: "scale(0.22)", opacity: 0.35 },
  { transform: "scale(1)", opacity: 1, offset: 0.3 },
  { transform: "scale(0.22)", opacity: 0.35 },
];
/** With reduced motion nothing changes size: the mark only brightens. */
const FADE: Keyframe[] = [{ opacity: 0.35 }, { opacity: 1, offset: 0.3 }, { opacity: 0.35 }];

function niceStep(span: number, n: number) {
  const raw = span / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}

/** Every cell's delay against its true distance from the origin, with the time cursor read from the animations. */
function drawPlot(el: HTMLCanvasElement, size: CanvasSize, k: Tokens, dist: number[], delay: number[], spread: number, duration: number, t: number | null, origin: number) {
  const ctx = el.getContext("2d");
  if (!ctx) return;
  const { w, h, dpr } = size;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const narrow = w < 420;
  const pad = { l: 48, r: 16, t: 30, b: 34 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;
  const dMax = Math.ceil(Math.max(...dist));
  const yTop = Math.max(100, spread) * 1.08;
  const X = (d: number) => pad.l + (d / dMax) * pw;
  const Y = (ms: number) => pad.t + (1 - ms / yTop) * ph;
  ctx.font = `10px ${k.mono}`;
  ctx.lineWidth = 1;

  ctx.textAlign = "center";
  const xs = narrow ? 2 : 1;
  for (let d = 0; d <= dMax; d += xs) {
    const x = Math.round(X(d)) + 0.5;
    ctx.strokeStyle = d === 0 ? k.ruleStrong : k.rule;
    ctx.beginPath();
    ctx.moveTo(x, pad.t);
    ctx.lineTo(x, pad.t + ph);
    ctx.stroke();
    ctx.fillStyle = k.ink3;
    ctx.fillText(String(d), x, h - 14);
  }
  const ys = niceStep(yTop, narrow ? 3 : 5);
  ctx.textAlign = "right";
  for (let v = 0; v <= yTop + 1e-6; v += ys) {
    const y = Math.round(Y(v)) + 0.5;
    ctx.strokeStyle = v === 0 ? k.ruleStrong : k.rule;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(pad.l + pw, y);
    ctx.stroke();
    ctx.fillStyle = k.ink3;
    ctx.fillText(String(v), pad.l - 6, y + 3);
  }
  ctx.textAlign = "left";
  ctx.fillText("DELAY, MS", 8, 14);
  ctx.textAlign = "right";
  ctx.fillText(narrow ? "DISTANCE, CELLS" : "DISTANCE FROM THE ORIGIN, CELLS", pad.l + pw, 14);

  // the spread: the latest delay, the same for every order
  if (spread > 0) {
    const y = Math.round(Y(spread)) + 0.5;
    ctx.strokeStyle = k.ruleStrong;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(pad.l + pw, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.textAlign = "left";
    const text = `SPREAD ${spread} MS`;
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = k.paper2;
    ctx.fillRect(pad.l + 4, y - 13, tw + 6, 12);
    ctx.fillStyle = k.ink2;
    ctx.fillText(text, pad.l + 7, y - 4);
  }

  // the cells running now: a delay between t minus the duration and t
  if (t !== null) {
    const y0 = Y(Math.min(t, yTop));
    const y1 = Y(Math.max(0, t - duration));
    ctx.fillStyle = k.markSoft;
    ctx.fillRect(pad.l, y0, pw, y1 - y0);
  }

  // the time cursor: below it a cell has started; it runs for `duration` after its delay
  if (t !== null && t <= yTop) {
    const y = Math.round(Y(t)) + 0.5;
    ctx.strokeStyle = k.mark;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(pad.l + pw, y);
    ctx.stroke();
    ctx.fillStyle = k.mark;
    ctx.textAlign = "right";
    const text = `t = ${Math.round(t)} MS`;
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = k.paper2;
    ctx.fillRect(pad.l + pw - tw - 6, y - 13, tw + 6, 12);
    ctx.fillStyle = k.mark;
    ctx.fillText(text, pad.l + pw - 3, y - 4);
  }

  for (let i = 0; i < N; i++) {
    const x = X(dist[i]!);
    const y = Y(delay[i]!);
    const started = t !== null && t >= delay[i]!;
    const running = started && t! < delay[i]! + duration;
    ctx.beginPath();
    ctx.arc(x, y, i === origin ? 4.5 : 3, 0, Math.PI * 2);
    if (t === null) {
      ctx.fillStyle = i === origin ? k.mark : k.ink2;
      ctx.fill();
    } else if (running) {
      ctx.fillStyle = k.mark;
      ctx.fill();
    } else if (started) {
      ctx.fillStyle = k.ink3;
      ctx.fill();
    } else {
      ctx.fillStyle = k.paper2;
      ctx.fill();
      ctx.strokeStyle = k.ink2;
      ctx.stroke();
    }
  }
}

export default function Build() {
  const [origin, setOrigin] = useState(START);
  const [focus, setFocus] = useState(START);
  const [order, setOrder] = useState<Order>("radial");
  const [spread, setSpread] = useState(900);
  const [duration, setDuration] = useState(700);
  const [seed, setSeed] = useState(1);
  const [slow, setSlow] = useState(false);
  const [elapsed, setElapsed] = useState<number | null>(null);
  const [cellPx, setCellPx] = useState(0);
  const tokens = useTokens();
  const reduced = useReducedMotion();

  const delay = useMemo(() => delays(order, origin, seed, spread), [order, origin, seed, spread]);
  const dist = useMemo(() => Array.from({ length: N }, (_, i) => distance(i, origin)), [origin]);
  const r = useMemo(() => correlation(dist, delay), [dist, delay]);
  const total = spread + duration;
  const started = elapsed === null ? null : delay.filter((d) => d <= elapsed).length;

  const grid = useRef<HTMLDivElement>(null);
  const marks = useRef<(HTMLSpanElement | null)[]>([]);
  const cells = useRef<(HTMLButtonElement | null)[]>([]);
  const anims = useRef<Animation[]>([]);
  const clock = useRef<Animation | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);

  useEffect(() => {
    if (canvas.current && size && tokens) drawPlot(canvas.current, size, tokens, dist, delay, spread, duration, elapsed, origin);
  }, [size, tokens, dist, delay, spread, duration, elapsed, origin]);

  // labels inside the cells only where there is room for four digits
  useEffect(() => {
    const el = grid.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setCellPx(el.clientWidth / COLS));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const stop = () => {
    for (const a of anims.current) a.cancel();
    anims.current = [];
    clock.current = null;
    setElapsed(null);
  };

  /** One Animation per cell from element.animate(): the same keyframes, only the delay differs. */
  const play = (ds = delay, opts = { reduced, slow }) => {
    for (const a of anims.current) a.cancel();
    const list: Animation[] = [];
    let last: Animation | null = null;
    let lastDelay = -1;
    for (let i = 0; i < N; i++) {
      const el = marks.current[i];
      if (!el) continue;
      const a = el.animate(opts.reduced ? FADE : PULSE, { duration, delay: ds[i], easing: EASING });
      a.playbackRate = opts.slow ? SLOW : 1;
      list.push(a);
      if (ds[i]! > lastDelay) {
        lastDelay = ds[i]!;
        last = a;
      }
    }
    anims.current = list;
    // the clock is the animation of the cell that starts last: its currentTime counts from the
    // start of the run, through its delay, to the end of the whole run. (The origin's own
    // animation would stop counting at `duration`, while the far cells are still moving.)
    clock.current = last;
    setElapsed(0);
  };
  const latest = useRef({ play });
  useEffect(() => {
    latest.current = { play };
  });
  useEffect(
    () => () => {
      for (const a of anims.current) a.cancel();
    },
    [],
  );

  useFrame(
    () => {
      const a = clock.current;
      if (!a) return false;
      const t = Number(a.currentTime ?? 0);
      if (a.playState === "finished" || t >= total) {
        anims.current = [];
        clock.current = null;
        setElapsed(null);
        return false;
      }
      setElapsed(t);
    },
    elapsed !== null,
    grid,
  );

  // the first time the grid is seen, it plays once (never with reduced motion)
  useEffect(() => {
    const el = grid.current;
    if (!el) return;
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e?.isIntersecting) return;
      io.disconnect();
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      raf = requestAnimationFrame(() => latest.current.play());
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, []);

  const pick = (i: number) => {
    setOrigin(i);
    setFocus(i);
    play(delays(order, i, seed, spread));
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const c = colOf(focus);
    const row = rowOf(focus);
    let next = focus;
    if (e.key === "ArrowRight") next = row * COLS + Math.min(COLS - 1, c + 1);
    else if (e.key === "ArrowLeft") next = row * COLS + Math.max(0, c - 1);
    else if (e.key === "ArrowDown") next = Math.min(ROWS - 1, row + 1) * COLS + c;
    else if (e.key === "ArrowUp") next = Math.max(0, row - 1) * COLS + c;
    else if (e.key === "Home") next = row * COLS;
    else if (e.key === "End") next = row * COLS + COLS - 1;
    else return;
    e.preventDefault();
    setFocus(next);
    cells.current[next]?.focus();
  };

  // a new setting stops a run in progress; the plot shows the new delays at once
  const chooseOrder = (v: Order) => {
    stop();
    setOrder(v);
  };
  const chooseSpread = (v: number) => {
    stop();
    setSpread(v);
  };
  const chooseDuration = (v: number) => {
    stop();
    setDuration(v);
  };
  const reseed = () => {
    stop();
    setSeed((v) => v + 1);
  };
  const toggleSlow = () => {
    const s = !slow;
    setSlow(s);
    for (const a of anims.current) a.updatePlaybackRate(s ? SLOW : 1);
  };

  const labels = cellPx >= 40;
  const position = (i: number) => `row ${rowOf(i) + 1}, column ${colOf(i) + 1}`;

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="grid lg:grid-cols-2">
          <div className="p-4">
            <div
              ref={grid}
              role="group"
              aria-label={`Grid of ${N} cells, ${ROWS} rows by ${COLS} columns. The origin is ${position(origin)}. Arrow keys move between cells, Enter picks one and plays.`}
              onKeyDown={onKey}
              className="grid gap-px border border-rule bg-(--rule)"
              style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: N }, (_, i) => {
                const on = i === origin;
                return (
                  <button
                    key={i}
                    ref={(el) => {
                      cells.current[i] = el;
                    }}
                    type="button"
                    tabIndex={i === focus ? 0 : -1}
                    aria-pressed={on}
                    aria-label={`${position(i)}, delay ${delay[i]} milliseconds${on ? ", the origin" : ""}`}
                    onClick={() => pick(i)}
                    onFocus={() => setFocus(i)}
                    className="relative aspect-square bg-paper"
                  >
                    {on ? <span aria-hidden="true" className="absolute inset-0 border border-mark" /> : null}
                    <span
                      ref={(el) => {
                        marks.current[i] = el;
                      }}
                      aria-hidden="true"
                      className={`absolute inset-[18%] opacity-35 ${on ? "bg-mark" : "bg-ink-2"}`}
                      style={{ transform: "scale(0.22)" }}
                    />
                    {labels ? (
                      <span aria-hidden="true" className={`t-meta absolute bottom-0.5 right-1 text-[0.5625rem] tabular-nums ${on ? "text-mark" : "text-ink-3"}`}>
                        {delay[i]}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
          <canvas
            ref={canvas}
            className="block h-[clamp(16rem,32vw,24rem)] w-full border-t border-rule lg:h-full lg:min-h-[20rem] lg:border-l lg:border-t-0"
            role="img"
            aria-label={`Delay against distance from the origin for all ${N} cells, ${order} order. Delays run from 0 to ${spread} milliseconds; correlation with distance ${r.toFixed(2)}.`}
          />
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Each dot is a cell: its straight-line distance from the origin against its delay. During a run the pencil line is the run&apos;s
          currentTime and the tinted band holds the delays running now: pencil dots are running, grey ones have finished, hollow ones have not started.
        </figcaption>
      </figure>

      <div className="space-y-4">
        <Controls label="Stagger">
          <Select label="Order" value={order} options={orderOptions} onChange={chooseOrder} />
          <Slider label="Spread" value={spread} min={0} max={2000} step={50} onChange={chooseSpread} format={(v) => `${v} ms`} />
          <Slider label="Duration" value={duration} min={200} max={1500} step={50} onChange={chooseDuration} format={(v) => `${v} ms`} />
          <Button onClick={() => play()}>Play from origin</Button>
          <Button pressed={slow} onClick={toggleSlow}>
            Slow motion
          </Button>
          <Button onClick={reseed} disabled={order !== "random"}>
            Reseed · {seed}
          </Button>
        </Controls>
        <Hint>
          {reduced
            ? "Reduced motion is on: the grid never plays by itself, and a run only brightens the cells without changing their size."
            : order === "radial"
              ? "Click a cell, or move to it with the arrow keys and press Enter, to play from it. Then try Linear: reading order is not distance."
              : "Click a cell, or move to it with the arrow keys and press Enter, to make it the origin and play from it."}
        </Hint>
      </div>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Origin" value={`row ${rowOf(origin) + 1} · col ${colOf(origin) + 1}`} />
        <Readout label="Total time" value={`${total} ms${slow ? ` · ${Math.round(total / SLOW)} slowed` : ""}`} />
        <Readout label="Delay vs distance, r" value={r.toFixed(2)} />
        <Readout label="Started" value={started === null ? `idle · ${N} cells` : `${started} of ${N}`} />
      </div>
    </div>
  );
}
