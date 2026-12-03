"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useCanvasSize, useFrame, useReducedMotion, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Select, Slider } from "@/lab/ui";
import { algos, replay, sample, trace, type Shape, type Trace } from "./algorithms";

const shapes = [
  { value: "random", label: "Random order" },
  { value: "nearly", label: "Nearly sorted" },
  { value: "reversed", label: "Reversed" },
  { value: "few", label: "Four distinct values" },
] as const satisfies readonly { value: Shape; label: string }[];

const speeds = [
  { value: "10", label: "10 steps a second" },
  { value: "30", label: "30 steps a second" },
  { value: "60", label: "60 steps a second" },
  { value: "200", label: "200 steps a second" },
] as const;
type Speed = (typeof speeds)[number]["value"];

const fmt = (n: number) => n.toLocaleString("en-US");

function Panel({ index, data, tr, step, tokens }: { index: number; data: number[]; tr: Trace; step: number; tokens: Tokens | null }) {
  const info = algos[index]!;
  const t = Math.min(step, tr.ops.length);
  const done = step >= tr.ops.length;
  const op = t > 0 && !done ? tr.ops[t - 1] : undefined;
  const arr = useMemo(() => replay(data, tr, t), [data, tr, t]);
  const comparisons = tr.cmpAt[t]!;
  const moves = tr.moveAt[t]!;

  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens) return;
    const { w, h, dpr } = size;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const n = arr.length;
    const max = n;
    const l = 10;
    const bw = (w - 2 * l) / n;
    const gap = bw >= 4 ? 1 : 0;
    const X = (i: number) => l + i * bw;
    const top = 8;
    const base = h - 66;
    const auxTop = h - 30;
    const auxBot = h - 6;
    ctx.font = `10px ${tokens.mono}`;
    ctx.lineWidth = 1;

    // baseline
    ctx.strokeStyle = tokens.ruleStrong;
    ctx.beginPath();
    ctx.moveTo(l, base + 0.5);
    ctx.lineTo(w - l, base + 0.5);
    ctx.stroke();

    const hot = new Set<number>();
    if (op && op.k !== "cmp") hot.add(op.i);
    if (op && op.k === "swap") hot.add(op.j);
    const compared = new Set<number>();
    if (op && op.k === "cmp" && op.m < 0) [op.i, op.j].forEach((i) => compared.add(i));

    arr.forEach((v, i) => {
      const x = X(i);
      const y = base - (v / max) * (base - top);
      const inRange = op ? i >= op.lo && i <= op.hi : true;
      ctx.fillStyle = hot.has(i) ? tokens.mark : done ? tokens.ink : inRange ? tokens.ink2 : tokens.ruleStrong;
      ctx.fillRect(x + gap / 2, y, bw - gap, base - y);
      if (compared.has(i)) {
        ctx.fillStyle = tokens.markSoft;
        ctx.fillRect(x + gap / 2, top, bw - gap, y - top);
        ctx.fillStyle = tokens.mark;
        ctx.fillRect(x + gap / 2, y, bw - gap, base - y);
      }
    });

    // the pivot
    if (op && op.p >= 0) {
      const x = X(op.p) + bw / 2;
      ctx.fillStyle = tokens.mark;
      ctx.textAlign = "center";
      ctx.fillText("P", x, base + 30);
    }

    // the range being worked on
    ctx.textAlign = "left";
    if (op) {
      const a = X(op.lo) + 0.5;
      const b = X(op.hi + 1) - 0.5;
      const y = base + 8.5;
      ctx.strokeStyle = tokens.ink3;
      ctx.beginPath();
      ctx.moveTo(a, y - 4);
      ctx.lineTo(a, y);
      ctx.lineTo(b, y);
      ctx.lineTo(b, y - 4);
      ctx.stroke();
      ctx.fillStyle = tokens.ink3;
      const label = `${info.range.toUpperCase()} ${op.lo} TO ${op.hi}`;
      const lw = ctx.measureText(label).width;
      ctx.fillText(label, Math.max(l, Math.min(w - l - lw, (a + b) / 2 - lw / 2)), y + 12);
    } else {
      ctx.fillStyle = tokens.ink3;
      ctx.fillText(done ? "SORTED" : "NOT STARTED", l, base + 20);
    }

    // the extra memory, if any
    ctx.strokeStyle = tokens.rule;
    ctx.beginPath();
    ctx.moveTo(l, auxTop - 6.5);
    ctx.lineTo(w - l, auxTop - 6.5);
    ctx.stroke();
    const mg = op && op.m >= 0 ? tr.merges[op.m] : undefined;
    if (info.key === "merge") {
      if (mg) {
        mg.aux.forEach((v, k) => {
          const i = mg.lo + k;
          const x = X(i);
          const y = auxBot - (v / max) * (auxBot - auxTop);
          const on = op && ((op.k === "cmp" && (op.i === i || op.j === i)) || (op.k === "write" && op.j === i));
          ctx.fillStyle = on ? tokens.mark : tokens.ink3;
          ctx.fillRect(x + gap / 2, y, bw - gap, auxBot - y);
        });
        ctx.strokeStyle = tokens.ruleStrong;
        ctx.setLineDash([2, 2]);
        const xm = Math.round(X(mg.mid + 1)) + 0.5;
        ctx.beginPath();
        ctx.moveTo(xm, auxTop - 2);
        ctx.lineTo(xm, auxBot);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.fillStyle = tokens.ink3;
        ctx.fillText(`AUX ARRAY · UP TO ${n} SLOTS`, l, auxBot - 6);
      }
    } else {
      ctx.fillStyle = tokens.ink3;
      ctx.fillText("IN PLACE · NO AUX ARRAY", l, auxBot - 6);
    }
  }, [size, tokens, arr, op, done, info, tr]);

  const what = done
    ? "sorted"
    : op
      ? `${op.k === "cmp" ? "compared" : op.k === "swap" ? "swapped" : "wrote"} ${op.k === "write" ? `position ${op.i}` : `positions ${op.i} and ${op.j}`}, working on ${op.lo} to ${op.hi}`
      : "not started";

  return (
    <div className="min-w-0 bg-paper-2 p-4">
      <p className="t-meta text-ink">{info.name}</p>
      <p className="t-meta mt-1 text-ink-3">{info.how}</p>
      <canvas
        ref={canvas}
        className="mt-3 block h-44 w-full sm:h-52"
        role="img"
        aria-label={`${info.name}, step ${fmt(t)} of ${fmt(tr.ops.length)}: ${fmt(comparisons)} comparisons, ${fmt(moves)} ${info.moves.toLowerCase()}, ${what}.`}
      />
      <dl className="t-mono mt-3 grid grid-cols-3 gap-x-3 text-[0.75rem]">
        <div>
          <dt className="t-meta text-ink-3">Comparisons</dt>
          <dd className="tabular-nums text-ink">{fmt(comparisons)}</dd>
        </div>
        <div>
          <dt className="t-meta text-ink-3">{info.moves}</dt>
          <dd className="tabular-nums text-ink">{fmt(moves)}</dd>
        </div>
        <div>
          <dt className="t-meta text-ink-3">Finished</dt>
          <dd className={`tabular-nums ${done ? "text-mark" : "text-ink-3"}`}>{done ? `step ${fmt(tr.ops.length)}` : "not yet"}</dd>
        </div>
      </dl>
    </div>
  );
}

/** Comparisons so far against the final count, with the two textbook bounds. */
function Tally({ traces, step, n, tokens }: { traces: Trace[]; step: number; n: number; tokens: Tokens | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);
  const nlogn = Math.round(n * Math.log2(n));
  const quad = (n * (n - 1)) / 2;
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens) return;
    const { w, h, dpr } = size;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.font = `10px ${tokens.mono}`;
    const narrow = w < 480;
    const l = narrow ? 70 : 110;
    const r = 52;
    const top = 30;
    const row = 22;
    const finals = traces.map((tr) => tr.cmpAt[tr.ops.length]!);
    const hi = Math.max(quad, ...finals) * 1.04;
    const X = (v: number) => l + (v / hi) * (w - l - r);

    // the bounds
    for (const [v, label, up] of [
      [nlogn, `N LOG2 N = ${fmt(nlogn)}`, 0],
      [quad, `N(N-1)/2 = ${fmt(quad)}`, 1],
    ] as const) {
      const x = Math.round(X(v)) + 0.5;
      ctx.strokeStyle = tokens.ruleStrong;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(x, top - 6);
      ctx.lineTo(x, top + row * traces.length);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = tokens.ink3;
      const lw = ctx.measureText(label).width;
      ctx.textAlign = "left";
      ctx.fillText(label, Math.max(l, Math.min(w - lw - 2, x - lw / 2)), up ? 10 : 22);
    }

    traces.forEach((tr, k) => {
      const y = top + k * row + 4;
      const now = tr.cmpAt[Math.min(step, tr.ops.length)]!;
      const done = step >= tr.ops.length;
      ctx.textAlign = "right";
      ctx.fillStyle = tokens.ink2;
      ctx.fillText((narrow ? algos[k]!.name.replace(" sort", "") : algos[k]!.name).toUpperCase(), l - 10, y + 10);
      ctx.strokeStyle = tokens.ruleStrong;
      ctx.strokeRect(X(0) + 0.5, y + 0.5, X(finals[k]!) - X(0), 12);
      ctx.fillStyle = done ? tokens.ink : tokens.mark;
      ctx.fillRect(X(0), y, X(now) - X(0), 13);
      ctx.textAlign = "left";
      ctx.fillStyle = done ? tokens.ink : tokens.ink3;
      ctx.fillText(fmt(now), X(finals[k]!) + 6, y + 10);
    });
  }, [size, tokens, traces, step, nlogn, quad]);

  return (
    <div className="border-t border-rule bg-paper-2 p-4">
      <p className="t-meta text-ink-3">Comparisons so far, outlined to each sort&apos;s final count</p>
      <canvas
        ref={canvas}
        className="mt-3 block h-[7.5rem] w-full"
        role="img"
        aria-label={`Comparisons so far: ${traces
          .map((tr, k) => `${algos[k]!.name} ${fmt(tr.cmpAt[Math.min(step, tr.ops.length)]!)} of ${fmt(tr.cmpAt[tr.ops.length]!)}`)
          .join(", ")}. For ${n} values, n log2 n is ${fmt(nlogn)} and n(n-1)/2 is ${fmt(quad)}.`}
      />
    </div>
  );
}

export default function Build() {
  const [shape, setShape] = useState<Shape>("random");
  const [n, setN] = useState(40);
  const [seed, setSeed] = useState(7);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>("60");
  const tokens = useTokens();
  const reduced = useReducedMotion();

  const data = useMemo(() => sample(shape, n, seed), [shape, n, seed]);
  const traces = useMemo(() => algos.map((a) => trace(a.key, data)), [data]);
  const total = Math.max(...traces.map((tr) => tr.ops.length));
  const firstDone = Math.min(...traces.map((tr) => tr.ops.length));

  // start the race once on arrival; with reduced motion, open paused where the first sort finishes
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) setStep(firstDone);
      else setPlaying(true);
    });
    return () => cancelAnimationFrame(id);
    // only on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stage = useRef<HTMLDivElement>(null);
  const acc = useRef(0);
  useFrame(
    (dt) => {
      acc.current += dt * Number(speed);
      const whole = Math.floor(acc.current);
      if (!whole) return;
      acc.current -= whole;
      const next = Math.min(total, step + whole);
      setStep(next);
      if (next >= total) {
        setPlaying(false);
        return false;
      }
    },
    playing,
    stage,
  );

  // new data starts the race again; with reduced motion it opens paused where the first sort finishes
  const restart = (next: { shape?: Shape; n?: number; seed?: number }) => {
    const s = next.shape ?? shape;
    const m = next.n ?? n;
    const k = next.seed ?? seed;
    setShape(s);
    setN(m);
    setSeed(k);
    acc.current = 0;
    if (reduced) {
      const fresh = sample(s, m, k);
      setStep(Math.min(...algos.map((a) => trace(a.key, fresh).ops.length)));
      setPlaying(false);
    } else {
      setStep(0);
      setPlaying(true);
    }
  };

  const play = () => {
    if (playing) return setPlaying(false);
    if (reduced) return setStep(total);
    if (step >= total) setStep(0);
    acc.current = 0;
    setPlaying(true);
  };
  const nudge = (d: number) => {
    setPlaying(false);
    setStep((s) => Math.max(0, Math.min(total, s + d)));
  };

  return (
    <div className="space-y-8">
      <figure ref={stage} className="border border-rule bg-paper-2">
        <div className="grid gap-px bg-rule sm:grid-cols-2">
          {traces.map((tr, k) => (
            <Panel key={tr.algo} index={k} data={data} tr={tr} step={step} tokens={tokens} />
          ))}
        </div>
        <Tally traces={traces} step={step} n={n} tokens={tokens} />
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Step {fmt(Math.min(step, total))} of {fmt(total)} · one comparison, swap or write per sort per step · sample data, {n} values, seed {seed}
        </figcaption>
      </figure>

      <Controls label="Playback">
        <Button onClick={play} pressed={playing}>
          {playing ? "Pause" : step >= total ? "Replay" : "Play"}
        </Button>
        <Button onClick={() => nudge(-1)} label="Step back" disabled={step <= 0}>
          Step back
        </Button>
        <Button onClick={() => nudge(1)} label="Step forward" disabled={step >= total}>
          Step forward
        </Button>
        <Slider
          label="Step"
          value={Math.min(step, total)}
          min={0}
          max={total}
          onChange={(v) => {
            setPlaying(false);
            setStep(v);
          }}
          format={fmt}
          width="w-64"
        />
        <Select label="Speed" value={speed} options={speeds} onChange={setSpeed} />
      </Controls>

      <Controls label="Data">
        <Select label="Sample data" value={shape} options={shapes} onChange={(v) => restart({ shape: v })} />
        <Slider label="Values" value={n} min={8} max={96} step={4} onChange={(v) => restart({ n: v })} />
        <Button onClick={() => restart({ seed: seed + 1 })}>New sample</Button>
      </Controls>

      <Hint>Play races the four sorts on one clock · drag Step, or use the step buttons, to scrub · try Reversed to see quick sort climb to n(n-1)/2 comparisons</Hint>
    </div>
  );
}
