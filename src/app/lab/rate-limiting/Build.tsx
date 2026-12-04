"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { clamp, useCanvasSize, useTokens } from "@/lab/kit";
import { Button, Controls, Hint, Select, Slider } from "@/lab/ui";
import { fixedWindow, presetOptions, slidingWindow, SPAN, stream, tokenBucket, worst, type Cfg, type Preset, type Run } from "./engine";

const START_CFG: Cfg = { limit: 5, window: 6, burst: 5 };
const START_CURSOR = 13.1;
const NAMES = { bucket: "Token bucket", fixed: "Fixed window", sliding: "Sliding window" } as const;

const PAD = { l: 12, r: 12, t: 6, b: 24 };
const REQ_H = 36;
const LANE_H = 84;

const sec = (t: number) => `${Number(t.toFixed(2))} s`;
const one = (v: number) => (Math.round(v * 100) / 100).toString();

export default function Build() {
  const [preset, setPreset] = useState<Preset>("edge");
  const [seed, setSeed] = useState(1);
  const [times, setTimes] = useState<number[]>(() => stream("edge"));
  const [cfg, setCfg] = useState<Cfg>(START_CFG);
  const [cursor, setCursor] = useState(START_CURSOR);
  const tokens = useTokens();

  const runs = useMemo(() => [tokenBucket(times, cfg), fixedWindow(times, cfg), slidingWindow(times, cfg)], [times, cfg]);
  const worsts = useMemo(() => runs.map((r) => worst(r.acc, cfg.window)), [runs, cfg.window]);
  const rate = cfg.limit / cfg.window;

  const choose = (p: Preset) => {
    const s = p === "random" ? seed + 1 : seed;
    setSeed(s);
    setPreset(p);
    setTimes(stream(p, s));
  };
  const toggleAt = (t: number, tolerance: number) => {
    const at = Math.round(clamp(t, 0, SPAN - 0.05) * 20) / 20;
    setTimes((ts) => {
      const near = ts.findIndex((x) => Math.abs(x - at) <= tolerance);
      if (near >= 0) return ts.filter((_, i) => i !== near);
      return [...ts, at].sort((a, b) => a - b);
    });
  };
  const burstAt = () => {
    const add = Array.from({ length: cfg.limit }, (_, i) => Math.round((cursor + i * 0.2) * 100) / 100).filter((t) => t < SPAN);
    setTimes((ts) => [...ts, ...add].sort((a, b) => a - b));
  };

  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens) return;
    const t = tokens;
    const { w, h, dpr } = size;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const pw = w - PAD.l - PAD.r;
    const X = (s: number) => PAD.l + (s / SPAN) * pw;
    const px = (v: number) => Math.round(v) + 0.5;
    const narrow = w < 480;
    ctx.font = `10px ${t.mono}`;
    ctx.lineWidth = 1;

    // the cursor's time label sits on the axis; axis labels it would cover are left out
    const curLabel = sec(cursor);
    const curW = ctx.measureText(curLabel).width + 8;
    const curX = clamp(px(X(cursor)) - curW / 2, 0, w - curW);

    // seconds
    const step = pw / SPAN < 22 ? 4 : 2;
    ctx.textAlign = "center";
    for (let s = 0; s <= SPAN; s += 1) {
      const x = px(X(s));
      ctx.strokeStyle = t.rule;
      ctx.beginPath();
      ctx.moveTo(x, h - PAD.b);
      ctx.lineTo(x, h - PAD.b + (s % step ? 3 : 6));
      ctx.stroke();
      if (s % step === 0) {
        const text = `${s} s`;
        const tw = ctx.measureText(text).width;
        const l = s === 0 ? X(s) : s === SPAN ? X(s) - tw : X(s) - tw / 2;
        if (l + tw + 3 < curX || l - 3 > curX + curW) {
          ctx.fillStyle = t.ink3;
          ctx.textAlign = "left";
          ctx.fillText(text, l, h - 7);
        }
      }
    }
    ctx.strokeStyle = t.ruleStrong;
    ctx.beginPath();
    ctx.moveTo(PAD.l, px(h - PAD.b));
    ctx.lineTo(w - PAD.r, px(h - PAD.b));
    ctx.stroke();

    // the request stream
    let y = PAD.t;
    ctx.textAlign = "left";
    ctx.fillStyle = t.ink;
    ctx.fillText(`REQUESTS · ${times.length}`, PAD.l, y + 10);
    ctx.textAlign = "right";
    ctx.fillStyle = t.ink3;
    ctx.fillText(narrow ? `LIMIT ${cfg.limit} / ${cfg.window} S` : `LIMIT ${cfg.limit} PER ${cfg.window} S, FOR ALL THREE`, w - PAD.r, y + 10);
    const reqBase = px(y + REQ_H - 6);
    ctx.strokeStyle = t.ink;
    for (const s of times) {
      ctx.beginPath();
      ctx.moveTo(px(X(s)), reqBase);
      ctx.lineTo(px(X(s)), reqBase - 12);
      ctx.stroke();
    }
    y += REQ_H;

    runs.forEach((run: Run, li) => {
      const top = y + li * LANE_H;
      ctx.strokeStyle = t.rule;
      ctx.beginPath();
      ctx.moveTo(0, px(top));
      ctx.lineTo(w, px(top));
      ctx.stroke();
      const marks = top + 30; // baseline of the admitted / refused marks
      const s0 = top + 36; // state plot area
      const sh = LANE_H - 42;
      const cap = run.kind === "bucket" ? cfg.burst : Math.max(cfg.limit, 1);
      const Y = (v: number) => s0 + sh - (v / cap) * sh;
      const wst = worsts[li]!;

      // the busiest span: most admitted inside one window's length
      if (wst.n > 0) {
        ctx.fillStyle = t.markSoft;
        const x0 = X(wst.from) - 2;
        ctx.fillRect(x0, top + 16, Math.max(4, X(wst.to) + 2 - x0), LANE_H - 22);
      }

      // fixed windows: their edges
      if (run.kind === "fixed") {
        ctx.strokeStyle = t.ruleStrong;
        ctx.setLineDash([2, 3]);
        for (let e = cfg.window; e < SPAN; e += cfg.window) {
          ctx.beginPath();
          ctx.moveTo(px(X(e)), top + 16);
          ctx.lineTo(px(X(e)), top + LANE_H - 6);
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }

      // the limiter's state: tokens, or admitted requests counted by the window
      ctx.strokeStyle = t.rule;
      ctx.beginPath();
      ctx.moveTo(PAD.l, px(Y(0)));
      ctx.lineTo(w - PAD.r, px(Y(0)));
      ctx.stroke();
      ctx.strokeStyle = t.ink3;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(PAD.l, px(Y(cap)));
      ctx.lineTo(w - PAD.r, px(Y(cap)));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = t.ink2;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (let x = 0; x <= pw; x += 1) {
        const s = Math.min(SPAN - 1e-6, (x / pw) * SPAN);
        const yy = Y(run.level(s));
        if (x) ctx.lineTo(PAD.l + x, yy);
        else ctx.moveTo(PAD.l + x, yy);
      }
      ctx.stroke();
      ctx.lineWidth = 1;

      // admitted marks up in ink, refused marks down in the pencil
      run.ok.forEach((pass, i) => {
        const x = px(X(times[i]!));
        ctx.strokeStyle = pass ? t.ink : t.mark;
        ctx.lineWidth = pass ? 1 : 1.5;
        ctx.beginPath();
        if (pass) {
          ctx.moveTo(x, marks);
          ctx.lineTo(x, marks - 10);
        } else {
          ctx.moveTo(x, marks - 4);
          ctx.lineTo(x, marks + 3);
        }
        ctx.stroke();
      });
      ctx.lineWidth = 1;

      // labels: the name, the busiest span's count, and the totals
      const inN = run.acc.length;
      ctx.textAlign = "left";
      ctx.fillStyle = t.ink;
      const detail =
        run.kind === "bucket" ? `${cfg.burst} TOKENS, +${one(rate)}/S` : run.kind === "fixed" ? `${cfg.limit} PER WINDOW` : `${cfg.limit} IN ANY ${cfg.window} S`;
      const name = narrow ? NAMES[run.kind].toUpperCase() : `${NAMES[run.kind].toUpperCase()} · ${detail}`;
      ctx.fillText(name, PAD.l, top + 13);
      const busy = narrow ? ` · MOST ${wst.n}` : ` · MOST IN ${cfg.window} S: ${wst.n}`;
      ctx.fillStyle = wst.n > cfg.limit ? t.mark : t.ink3;
      ctx.fillText(busy, PAD.l + ctx.measureText(name).width, top + 13);
      ctx.textAlign = "right";
      ctx.fillStyle = t.ink3;
      ctx.fillText(`${inN} IN · `, w - PAD.r - ctx.measureText(`${times.length - inN} OUT`).width, top + 13);
      ctx.fillStyle = t.mark;
      ctx.fillText(`${times.length - inN} OUT`, w - PAD.r, top + 13);
    });

    // the cursor
    const cx = px(X(cursor));
    ctx.strokeStyle = t.ink;
    ctx.setLineDash([1, 2]);
    ctx.beginPath();
    ctx.moveTo(cx, PAD.t + 14);
    ctx.lineTo(cx, h - PAD.b);
    ctx.stroke();
    ctx.setLineDash([]);
    const label = curLabel;
    const lw = curW;
    const lx = curX;
    ctx.fillStyle = t.paper2;
    ctx.fillRect(lx, h - PAD.b + 2, lw, PAD.b - 2);
    ctx.strokeStyle = t.ink;
    ctx.strokeRect(px(lx), px(h - PAD.b + 2), Math.round(lw), PAD.b - 4);
    ctx.fillStyle = t.ink;
    ctx.textAlign = "center";
    ctx.fillText(label, lx + lw / 2, h - 8);
  }, [size, tokens, runs, worsts, times, cfg, cursor, rate]);

  // pointer: hover or drag moves the cursor, a press on the request row adds or removes a request
  const timeAt = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const pw = r.width - PAD.l - PAD.r;
    return { s: clamp(((e.clientX - r.left - PAD.l) / pw) * SPAN, 0, SPAN), y: e.clientY - r.top, perPx: SPAN / pw };
  };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === "mouse" || e.buttons) setCursor(Math.round(timeAt(e).s * 20) / 20);
  };
  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const { s, y, perPx } = timeAt(e);
    setCursor(Math.round(s * 20) / 20);
    if (y < PAD.t + REQ_H) toggleAt(s, Math.max(0.08, 5 * perPx));
  };
  const onKey = (e: KeyboardEvent<HTMLCanvasElement>) => {
    const step = e.shiftKey ? 1 : 0.1;
    let next: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") next = cursor + step;
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") next = cursor - step;
    else if (e.key === "PageUp") next = cursor + cfg.window;
    else if (e.key === "PageDown") next = cursor - cfg.window;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = SPAN;
    else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggleAt(cursor, 0.04);
      return;
    }
    if (next === null) return;
    e.preventDefault();
    setCursor(Math.round(clamp(next, 0, SPAN) * 100) / 100);
  };

  // the state of each limiter at the cursor, for the table and the cursor's text
  // at the very end of the timeline, read the last instant inside it, not a new window that starts there
  const tc = Math.min(cursor, SPAN - 1e-6);
  const at = runs.map((r) => {
    const v = r.level(tc);
    if (r.kind === "bucket") return `${one(v)} of ${cfg.burst} tokens`;
    if (r.kind === "fixed") {
      const from = Math.floor(tc / cfg.window + 1e-9) * cfg.window;
      return `${v} of ${cfg.limit}, window ${sec(from)} to ${sec(Math.min(SPAN, from + cfg.window))}`;
    }
    return `${v} of ${cfg.limit} since ${sec(Math.max(0, Math.round((cursor - cfg.window) * 100) / 100))}`;
  });
  const valueText = `${sec(cursor)}. ${runs.map((r, i) => `${NAMES[r.kind]}: ${at[i]}`).join(". ")}.`;
  const summary = runs
    .map((r, i) => `${NAMES[r.kind]} admits ${r.acc.length} and refuses ${times.length - r.acc.length}; at most ${worsts[i]!.n} inside ${cfg.window} seconds.`)
    .join(" ");

  const fixedW = worsts[1]!;
  const bucketW = worsts[0]!;
  const lesson =
    fixedW.n > cfg.limit
      ? `The fixed window let ${fixedW.n} through between ${sec(fixedW.from)} and ${sec(fixedW.to)}, against a limit of ${cfg.limit} per ${cfg.window} s: the end of one window and the start of the next each had room.`
      : bucketW.n > cfg.limit
        ? `The token bucket let ${bucketW.n} through inside ${cfg.window} s: a full bucket of ${cfg.burst} plus what refilled while they were spent.`
        : `With this stream every limiter stays within ${cfg.limit} per ${cfg.window} s. Try bursts across a window edge.`;

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="t-meta flex flex-wrap justify-between gap-x-4 gap-y-1 border-b border-rule px-4 py-3">
          <span className="text-ink">One sample request stream, three limiters</span>
          <span className="text-ink-3">up: admitted · down, in the pencil: refused · shaded: busiest span</span>
        </div>
        <div className="px-1 pt-2 sm:px-3">
          <canvas
            ref={canvas}
            tabIndex={0}
            role="slider"
            aria-label="Time cursor on the request timeline. Arrow keys move it, Shift for whole seconds; Enter adds or removes a request at the cursor."
            aria-valuemin={0}
            aria-valuemax={SPAN}
            aria-valuenow={cursor}
            aria-valuetext={valueText}
            onPointerMove={onMove}
            onPointerDown={onDown}
            onKeyDown={onKey}
            className="block h-[19.5rem] w-full cursor-crosshair touch-pan-y outline-offset-[-2px]"
          />
        </div>
        <p className="sr-only">{summary}</p>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Lines under the marks: tokens left in the bucket, admitted requests counted by each window · dashed: the bucket&apos;s size and the limit
        </figcaption>
      </figure>

      <div className="overflow-x-auto">
        <table className="t-mono w-full min-w-[18rem] border-collapse text-left tabular-nums">
          <thead>
            <tr className="t-meta border-b border-(--rule-strong) text-ink-3">
              <th scope="col" className="py-2 pr-3 font-normal">
                Limiter
              </th>
              <th scope="col" className="py-2 pr-3 font-normal">
                In
              </th>
              <th scope="col" className="py-2 pr-3 font-normal">
                Out
              </th>
              <th scope="col" className="py-2 pr-3 font-normal">
                Most in {cfg.window} s
              </th>
              <th scope="col" className="py-2 font-normal">
                At {sec(cursor)}
              </th>
            </tr>
          </thead>
          <tbody>
            {runs.map((r, i) => (
              <tr key={r.kind} className="border-b border-rule align-baseline">
                <th scope="row" className="py-2 pr-3 font-normal text-ink">
                  {NAMES[r.kind]}
                </th>
                <td className="py-2 pr-3 text-ink">{r.acc.length}</td>
                <td className="py-2 pr-3 text-mark">{times.length - r.acc.length}</td>
                <td className={`py-2 pr-3 ${worsts[i]!.n > cfg.limit ? "text-mark" : "text-ink"}`}>{worsts[i]!.n}</td>
                <td className="py-2 text-ink-2">{at[i]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Hint>{lesson}</Hint>

      <Controls label="The limit">
        <Slider label="Limit" value={cfg.limit} min={1} max={12} onChange={(v) => setCfg((c) => ({ ...c, limit: v, burst: c.burst === c.limit ? v : c.burst }))} />
        <Slider label="Window" value={cfg.window} min={2} max={12} onChange={(v) => setCfg((c) => ({ ...c, window: v }))} format={(v) => `${v} s`} />
        <Slider label="Bucket size" value={cfg.burst} min={1} max={20} onChange={(v) => setCfg((c) => ({ ...c, burst: v }))} format={(v) => `${v} tokens`} />
      </Controls>
      <Controls label="The requests">
        <Select label="Stream" value={preset} options={presetOptions} onChange={choose} />
        <Button onClick={burstAt}>Add {cfg.limit} at the cursor</Button>
        <Button onClick={() => setTimes([])} disabled={times.length === 0}>
          Clear
        </Button>
      </Controls>
      <Hint>
        Point at the timeline to read every limiter at that moment. Click the request row to add or remove a request. From the keyboard, focus the
        timeline: arrows move the cursor, Enter adds or removes a request there.
      </Hint>
    </div>
  );
}
