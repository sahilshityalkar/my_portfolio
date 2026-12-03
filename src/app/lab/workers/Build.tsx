"use client";

import { useEffect, useRef, useState } from "react";
import { useCanvasSize, useReducedMotion, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Readout, Slider } from "@/lab/ui";
import { sieve, type SieveReply } from "./sieve";
import { analyse, markerAt, runTrial, type Trial, type Where } from "./trial";

const MILLION = 1_000_000;
const fmt = (n: number) => n.toLocaleString("en-US");
const ms = (v: number) => `${v < 10 ? v.toFixed(1) : Math.round(v)} ms`;

type Pool = {
  worker: Worker;
  ready: Promise<number>;
  pending: Map<number, (r: SieveReply & { type: "done" }) => void>;
  next: number;
};

/** A round tick step that leaves at least `px` pixels between labels. */
function niceStep(span: number, width: number, px = 88) {
  for (const s of [50, 100, 200, 250, 500, 1000, 2000, 5000]) if ((s / span) * width >= px) return s;
  return 10000;
}

function draw(ctx: CanvasRenderingContext2D, w: number, h: number, tk: Tokens, trials: Record<Where, Trial | null>) {
  ctx.clearRect(0, 0, w, h);
  const pad = { l: 14, r: 14, t: 8 };
  const LABEL = 18;
  const NOTE = 30;
  const AXIS = 26;
  const laneH = Math.max(40, (h - pad.t - AXIS - 2 * (LABEL + NOTE)) / 2);
  const span = Math.max(400, ...(["main", "worker"] as const).map((k) => trials[k]?.frames.at(-1) ?? 0));
  const pw = w - pad.l - pad.r;
  const X = (t: number) => pad.l + (t / span) * pw;
  ctx.font = `10px ${tk.mono}`;
  ctx.textBaseline = "alphabetic";
  ctx.lineWidth = 1;

  (["main", "worker"] as const).forEach((key, k) => {
    const top = pad.t + k * (LABEL + laneH + NOTE);
    const y0 = top + LABEL;
    const Y = (p: number) => y0 + 4 + (1 - p) * (laneH - 8);
    const tr = trials[key];

    // lane title
    ctx.textAlign = "left";
    ctx.fillStyle = tk.ink;
    const title = key === "main" ? "MAIN THREAD" : "WORKER";
    ctx.fillText(title, pad.l, top + 11);
    if (tr) {
      ctx.fillStyle = tk.ink3;
      ctx.fillText(` · ${fmt(tr.n)}`, pad.l + ctx.measureText(title).width, top + 11);
    }

    // the lane's frame: the marker's two ends
    ctx.strokeStyle = tk.rule;
    for (const p of [0, 1]) {
      const y = Math.round(Y(p)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(pad.l, y);
      ctx.lineTo(pad.l + pw, y);
      ctx.stroke();
    }
    if (!tr) {
      ctx.fillStyle = tk.ink3;
      ctx.textAlign = "center";
      ctx.fillText("NOT RUN YET", pad.l + pw / 2, Y(0.5) + 3);
      return;
    }
    const a = analyse(tr);

    // the sieve, from call to answer
    const sx = X(tr.start);
    const ex = Math.max(sx + 1, X(tr.end));
    ctx.fillStyle = tk.markSoft;
    ctx.fillRect(sx, y0, ex - sx, laneH);
    ctx.strokeStyle = tk.mark;
    for (const x of [sx, ex]) {
      ctx.beginPath();
      ctx.moveTo(Math.round(x) + 0.5, y0);
      ctx.lineTo(Math.round(x) + 0.5, y0 + laneH);
      ctx.stroke();
    }
    // the sieve's time, at the right of the title row, clear of the plot
    ctx.fillStyle = tk.mark;
    ctx.textAlign = "right";
    ctx.fillText(`SIEVE ${ms(tr.end - tr.start).toUpperCase()}`, pad.l + pw, top + 11);

    // the marker's place at each frame, held until the next frame paints
    ctx.strokeStyle = tk.ink2;
    ctx.beginPath();
    tr.frames.forEach((t, i) => {
      const y = Y(markerAt(t));
      if (i === 0) ctx.moveTo(X(t), y);
      else ctx.lineTo(X(t), y);
      const nx = tr.frames[i + 1];
      if (nx !== undefined) ctx.lineTo(X(nx), y);
    });
    ctx.stroke();
    ctx.fillStyle = tk.ink;
    const r = pw / tr.frames.length > 5 ? 1.75 : 1.25;
    for (const t of tr.frames) {
      ctx.beginPath();
      ctx.arc(X(t), Y(markerAt(t)), r, 0, Math.PI * 2);
      ctx.fill();
    }

    // the longest gap between frames, measured under the lane
    const blocked = a.gap > 2.5 * a.median;
    const gy = y0 + laneH + 8.5;
    const gx0 = X(a.at);
    const gx1 = X(a.at + a.gap);
    ctx.strokeStyle = blocked ? tk.mark : tk.ink3;
    ctx.fillStyle = blocked ? tk.mark : tk.ink3;
    ctx.beginPath();
    ctx.moveTo(gx0, gy - 4);
    ctx.lineTo(gx0, gy + 4);
    ctx.moveTo(gx0, gy);
    ctx.lineTo(gx1, gy);
    ctx.moveTo(gx1, gy - 4);
    ctx.lineTo(gx1, gy + 4);
    ctx.stroke();
    const note = blocked ? `NO FRAME FOR ${ms(a.gap).toUpperCase()}` : `LONGEST GAP ${ms(a.gap).toUpperCase()}`;
    const nw = ctx.measureText(note).width;
    ctx.textAlign = "left";
    const nx = Math.max(pad.l, Math.min(pad.l + pw - nw, (gx0 + gx1) / 2 - nw / 2));
    ctx.fillText(note, nx, gy + 15);
  });

  // time axis
  const ay = h - AXIS + 6.5;
  ctx.strokeStyle = tk.ruleStrong;
  ctx.beginPath();
  ctx.moveTo(pad.l, ay);
  ctx.lineTo(pad.l + pw, ay);
  ctx.stroke();
  const step = niceStep(span, pw);
  ctx.fillStyle = tk.ink3;
  for (let t = 0; t <= span + 1e-6; t += step) {
    const x = Math.round(X(t)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, ay);
    ctx.lineTo(x, ay + 4);
    ctx.stroke();
    ctx.textAlign = t === 0 ? "left" : x > pad.l + pw - 32 ? "right" : "center";
    ctx.fillText(t === 0 ? "0" : `${fmt(t)} ms`, t === 0 ? x - 0.5 : x, ay + 16);
  }
}

/** How many frames fit in the sieve's span at the usual interval: the floor or the ceiling, depending on phase. */
function expected(tr: Trial, a: { median: number }) {
  const k = (tr.end - tr.start) / (a.median || 1000 / 60);
  const lo = Math.floor(k);
  const hi = Math.ceil(k);
  return lo === hi ? String(lo) : `${lo} to ${hi}`;
}

export default function Build() {
  const [millions, setMillions] = useState(10);
  const [trials, setTrials] = useState<Record<Where, Trial | null>>({
    main: null,
    worker: null,
  });
  const [running, setRunning] = useState<Where | null>(null);
  const [startup, setStartup] = useState<number | null>(null);
  const [support, setSupport] = useState<"yes" | "no" | "failed" | null>(null);
  const tokens = useTokens();
  const reduced = useReducedMotion();

  const stage = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const puck = useRef<HTMLDivElement>(null);
  const counter = useRef<HTMLSpanElement>(null);
  const pool = useRef<Pool | null>(null);
  const reducedRef = useRef(reduced);
  const busy = useRef(false);
  const alive = useRef<AbortController | null>(null);
  /** The button that started a trial: it is disabled while the trial runs, so keyboard focus is handed back to it after. */
  const returnFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    reducedRef.current = reduced;
  }, [reduced]);

  // workers exist almost everywhere, but say so quietly where they do not
  useEffect(() => {
    const raf = requestAnimationFrame(() => setSupport(typeof Worker === "function" ? "yes" : "no"));
    const ac = new AbortController();
    alive.current = ac;
    return () => {
      cancelAnimationFrame(raf);
      ac.abort();
      pool.current?.worker.terminate();
      pool.current = null;
    };
  }, []);

  const place = (t: number | null) => {
    const tr = track.current;
    const p = puck.current;
    if (!tr || !p) return;
    const v = t === null || reducedRef.current ? 0 : markerAt(t);
    p.style.transform = `translateX(${v * (tr.clientWidth - p.offsetWidth)}px)`;
  };

  const getPool = (): Pool => {
    if (pool.current) return pool.current;
    const t0 = performance.now();
    const worker = new Worker(new URL("./sieve.worker.ts", import.meta.url), {
      type: "module",
    });
    const pending = new Map<number, (r: SieveReply & { type: "done" }) => void>();
    const ready = new Promise<number>((resolve, reject) => {
      worker.onmessage = (e: MessageEvent<SieveReply>) => {
        const m = e.data;
        if (m.type === "ready") resolve(performance.now() - t0);
        else pending.get(m.id)?.(m);
      };
      worker.onerror = () => reject(new Error("worker failed"));
    });
    pool.current = { worker, ready, pending, next: 1 };
    return pool.current;
  };

  const go = async (where: Where, n: number) => {
    const signal = alive.current?.signal;
    if (busy.current || !signal || signal.aborted) return;
    busy.current = true;
    const from = document.activeElement;
    returnFocus.current = from instanceof HTMLButtonElement ? from : null;
    setRunning(where);
    try {
      let work: Parameters<typeof runTrial>[2];
      if (where === "main") work = (k) => sieve(k);
      else {
        const p = getPool();
        const up = await p.ready;
        setStartup((s) => s ?? up);
        work = (k) =>
          new Promise((resolve) => {
            const id = p.next++;
            p.pending.set(id, (m) => {
              p.pending.delete(id);
              resolve({ count: m.count, last: m.last, inner: m.ms });
            });
            p.worker.postMessage({ id, n: k });
          });
      }
      let frame = 0;
      let prev = 0;
      const tr = await runTrial(
        where,
        n,
        work,
        (t) => {
          frame++;
          place(t);
          if (counter.current) counter.current.textContent = `Frame ${frame} · ${(frame > 1 ? t - prev : 0).toFixed(1)} ms after the last`;
          prev = t;
        },
        signal,
      );
      place(null);
      setTrials((s) => ({ ...s, [where]: tr }));
    } catch {
      if (signal.aborted) return;
      pool.current?.worker.terminate();
      pool.current = null;
      setSupport("failed");
    } finally {
      busy.current = false;
      setRunning(null);
    }
  };
  // hand focus back to the button that started the trial once it is enabled again
  useEffect(() => {
    const el = returnFocus.current;
    if (running !== null || !el) return;
    returnFocus.current = null;
    if (document.activeElement === document.body || document.activeElement === null) el.focus();
  }, [running]);

  const goRef = useRef(go);
  useEffect(() => {
    goRef.current = go;
  });

  // the first time the stage is on screen, run both once so the page opens on a comparison
  useEffect(() => {
    const el = stage.current;
    if (!el || support === null) return;
    let done = false;
    const io = new IntersectionObserver(async ([e]) => {
      if (!e?.isIntersecting || done) return;
      done = true;
      io.disconnect();
      if (support === "yes") await goRef.current("worker", 10 * MILLION);
      await goRef.current("main", 10 * MILLION);
    });
    io.observe(el);
    return () => io.disconnect();
  }, [support]);

  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !size || !tokens) return;
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    draw(ctx, size.w, size.h, tokens, trials);
  }, [size, tokens, trials]);

  const am = trials.main ? analyse(trials.main) : null;
  const aw = trials.worker ? analyse(trials.worker) : null;
  const describe = (tr: Trial | null, a: ReturnType<typeof analyse> | null, name: string) =>
    tr && a
      ? `${name}: sieve of ${fmt(tr.n)} took ${Math.round(tr.end - tr.start)} ms, ${a.during} frames painted meanwhile, longest gap between frames ${Math.round(a.gap)} ms.`
      : `${name}: not run yet.`;
  const n = millions * MILLION;

  return (
    <div className="space-y-8">
      <figure ref={stage} className="border border-rule bg-paper-2">
        <div className="space-y-2 border-b border-rule p-3 sm:p-4">
          <div className="t-meta flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <span className="text-ink-3">Marker · moved by requestAnimationFrame on the main thread</span>
            <span className={running ? "text-mark" : "text-ink-3"} aria-live="polite">
              {running === "main" ? "Sieving on the main thread" : running === "worker" ? "Sieving in the worker" : "Idle"}
            </span>
          </div>
          <div ref={track} className="relative h-10 border border-rule bg-paper">
            <div ref={puck} className="absolute left-0 top-0 h-full w-10 border-x border-(--rule-strong) bg-paper-2">
              <span className="absolute inset-y-1 left-1/2 w-px bg-mark" />
            </div>
          </div>
          <p className="t-meta tabular-nums text-ink-3">
            <span ref={counter}>Runs only during a trial</span>
            {reduced ? " · reduced motion: the marker stays still, the count still runs" : ""}
          </p>
        </div>
        <canvas
          ref={canvas}
          className="block h-[clamp(17rem,34vw,22rem)] w-full"
          role="img"
          aria-label={`The marker's position at every animation frame during each trial. ${describe(trials.main, am, "Main thread")} ${describe(trials.worker, aw, "Worker")}`}
        />
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Each dot is a frame that ran; the band is the sieve, from call to answer
        </figcaption>
      </figure>

      {support === "no" || support === "failed" ? (
        <p className="t-meta text-ink-3">
          {support === "no"
            ? "This browser has no Web Workers, so only the main thread can run here."
            : "The worker could not start in this browser, so only the main thread can run here."}
        </p>
      ) : null}

      <Controls label="Sieve">
        <Slider label="Numbers to sieve" value={millions} min={1} max={50} onChange={setMillions} format={(v) => `${v} million`} width="w-52" />
        <Button onClick={() => go("main", n)} disabled={running !== null}>
          Run on main thread
        </Button>
        <Button onClick={() => go("worker", n)} disabled={running !== null || support !== "yes"}>
          Run in a worker
        </Button>
      </Controls>

      <div className="grid gap-8 sm:grid-cols-2">
        {(
          [
            ["Main thread", trials.main, am],
            ["Worker", trials.worker, aw],
          ] as const
        ).map(([name, tr, a]) => (
          <div key={name} className="space-y-4 border-t border-rule pt-4">
            <p className="t-meta text-ink">{name}</p>
            <div className="grid grid-cols-2 gap-6">
              <Readout label="Sieve, call to answer" value={tr ? ms(tr.end - tr.start) : "not run"} />
              <Readout label="Frames meanwhile" value={tr && a ? `${a.during} of ${expected(tr, a)}` : "not run"} />
              <Readout label="Longest frame gap" value={a ? ms(a.gap) : "not run"} />
              <Readout label="Primes found" value={tr ? fmt(tr.count) : "not run"} />
            </div>
          </div>
        ))}
      </div>
      <div className="grid gap-6 border-t border-rule pt-4 sm:grid-cols-2 sm:gap-8">
        <div className="grid grid-cols-2 gap-6">
          <Readout label="Usual frame interval" value={am || aw ? ms((am ?? aw)!.median) : "not run"} />
          <Readout label="Worker start-up" value={startup === null ? "not started" : ms(startup)} />
        </div>
        <div className="grid grid-cols-2 gap-6">
          <Readout label="Sieve inside worker" value={trials.worker?.inner !== undefined ? ms(trials.worker.inner) : "not run"} />
          <Readout
            label="Answers agree"
            value={
              trials.main && trials.worker
                ? trials.main.n === trials.worker.n
                  ? trials.main.count === trials.worker.count && trials.main.last === trials.worker.last
                    ? "Yes, same primes"
                    : "No"
                  : "Sizes differ"
                : "not run"
            }
          />
        </div>
      </div>
    </div>
  );
}
