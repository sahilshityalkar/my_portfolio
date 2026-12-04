"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useCanvasSize, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Slider } from "@/lab/ui";
import {
  errors,
  LETTERS,
  logError,
  makeRound,
  meanAbs,
  type Round,
} from "./data";

type Phase = "pie" | "bars" | "done";
type Score = { pie: number; bars: number; pieLog: number; barsLog: number };

const FIRST_SEED = 6;
const START_GUESS = 50;

const fresh = (round: Round): number[] =>
  round.values.map((_, i) => (i === round.ref ? 100 : START_GUESS));
const signed = (v: number) =>
  v === 0 ? "0" : `${v > 0 ? "+" : "−"}${Math.abs(v)}`;
const one = (v: number) => v.toFixed(1);

function prepare(
  canvas: HTMLCanvasElement | null,
  size: { w: number; h: number; dpr: number } | null,
) {
  const ctx = canvas?.getContext("2d");
  if (!ctx || !size) return null;
  ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
  ctx.clearRect(0, 0, size.w, size.h);
  return ctx;
}

/** Diagonal hairlines over a box (clip first): how the reference item is marked. */
function hatch(
  ctx: CanvasRenderingContext2D,
  t: Tokens,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  ctx.strokeStyle = t.ruleStrong;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let d = -h; d < w; d += 6) {
    ctx.moveTo(x + d, y + h);
    ctx.lineTo(x + d + h, y);
  }
  ctx.stroke();
}

/** Diagonal hatching and a line of text: the bars, covered while you judge the pie. */
function drawCover(
  ctx: CanvasRenderingContext2D,
  t: Tokens,
  w: number,
  h: number,
) {
  ctx.save();
  ctx.strokeStyle = t.rule;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = -h; x < w; x += 10) {
    ctx.moveTo(x, h);
    ctx.lineTo(x + h, 0);
  }
  ctx.stroke();
  const lines =
    w < 300
      ? ["COVERED UNTIL YOU", "HAVE GUESSED THE PIE"]
      : ["COVERED UNTIL YOU HAVE GUESSED THE PIE"];
  ctx.font = `10px ${t.mono}`;
  const tw = Math.max(...lines.map((l) => ctx.measureText(l).width));
  const bh = lines.length * 14 + 12;
  ctx.fillStyle = t.paper2;
  ctx.fillRect(w / 2 - tw / 2 - 10, h / 2 - bh / 2, tw + 20, bh);
  ctx.strokeStyle = t.ruleStrong;
  ctx.strokeRect(
    Math.round(w / 2 - tw / 2 - 10) + 0.5,
    Math.round(h / 2 - bh / 2) + 0.5,
    Math.round(tw + 20),
    Math.round(bh),
  );
  ctx.fillStyle = t.ink2;
  ctx.textAlign = "center";
  lines.forEach((l, i) =>
    ctx.fillText(l, w / 2, h / 2 - bh / 2 + 6 + 10 + i * 14),
  );
  ctx.restore();
}

export default function Build() {
  const [seed, setSeed] = useState(FIRST_SEED);
  const round = useMemo(() => makeRound(seed), [seed]);
  const [phase, setPhase] = useState<Phase>("pie");
  const [pieGuess, setPieGuess] = useState(() => fresh(makeRound(FIRST_SEED)));
  const [barGuess, setBarGuess] = useState(() => fresh(makeRound(FIRST_SEED)));
  const [scores, setScores] = useState<Score[]>([]);
  const tokens = useTokens();

  const refLetter = LETTERS[round.ref]!;
  const judged = useMemo(
    () => round.values.map((_, i) => i).filter((i) => i !== round.ref),
    [round],
  );
  const pieErr = useMemo(() => errors(round, pieGuess), [round, pieGuess]);
  const barErr = useMemo(() => errors(round, barGuess), [round, barGuess]);
  const done = phase === "done";

  // each step swaps the controls for new ones; send focus on to the next thing to do instead of losing it
  const panel = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    panel.current?.querySelector<HTMLElement>("input, button")?.focus();
  }, [phase]);

  const lockPie = () => {
    moved.current = true;
    // the bars start from 50 again: starting from the pie guesses would anchor them
    setBarGuess(fresh(round));
    setPhase("bars");
  };
  const check = () => {
    moved.current = true;
    setScores((s) => [
      ...s,
      {
        pie: meanAbs(pieErr),
        bars: meanAbs(barErr),
        pieLog: logError(pieErr),
        barsLog: logError(barErr),
      },
    ]);
    setPhase("done");
  };
  const next = () => {
    const r = makeRound(seed + 1);
    moved.current = true;
    setSeed(seed + 1);
    setPieGuess(fresh(r));
    setBarGuess(fresh(r));
    setPhase("pie");
  };

  // the pie
  const pieRef = useRef<HTMLCanvasElement>(null);
  const pieSize = useCanvasSize(pieRef);
  useEffect(() => {
    const ctx = prepare(pieRef.current, pieSize);
    if (!ctx || !pieSize || !tokens) return;
    const t = tokens;
    const { w, h } = pieSize;
    const cx = w / 2;
    const cy = h / 2 + 4;
    const R = Math.max(30, Math.min(w / 2 - 62, h / 2 - 30));
    const sum = round.values.reduce((s, v) => s + v, 0);
    const starts: number[] = [];
    let a = -Math.PI / 2;
    for (const v of round.values) {
      starts.push(a);
      a += (v / sum) * Math.PI * 2;
    }
    const span = (i: number) => (round.values[i]! / sum) * Math.PI * 2;

    // the reference slice, hatched
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(
      cx,
      cy,
      R,
      starts[round.ref]!,
      starts[round.ref]! + span(round.ref),
    );
    ctx.closePath();
    ctx.clip();
    hatch(ctx, t, cx - R, cy - R, 2 * R, 2 * R);
    ctx.restore();

    // your guesses as angles: each slice's end where your number puts it
    if (done) {
      const refSpan = span(round.ref);
      for (const i of judged) {
        const g = (pieGuess[i]! / 100) * refSpan;
        const s0 = starts[i]!;
        const lo = Math.min(g, span(i));
        const hi = Math.max(g, span(i));
        ctx.fillStyle = t.markSoft;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, R, s0 + lo, s0 + hi);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = t.mark;
        ctx.lineWidth = 1.25;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(
          cx + Math.cos(s0 + g) * (R + 6),
          cy + Math.sin(s0 + g) * (R + 6),
        );
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // outline and radii
    ctx.strokeStyle = t.ink;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();
    for (const s of starts) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(s) * R, cy + Math.sin(s) * R);
      ctx.stroke();
    }

    // labels outside the rim, at each slice's middle; two thin neighbouring slices
    // near twelve or six o'clock would put their labels on top of each other, so a
    // label that would touch one already placed steps outward until it is clear
    ctx.font = `11px ${t.mono}`;
    ctx.textBaseline = "middle";
    const placed: { x: number; y: number; w: number }[] = [];
    round.values.forEach((v, i) => {
      const m = starts[i]! + span(i) / 2;
      const isRef = i === round.ref;
      const text = isRef
        ? `${LETTERS[i]} = 100`
        : done
          ? `${LETTERS[i]} ${v}`
          : LETTERS[i]!;
      const tw = ctx.measureText(text).width;
      const c = Math.cos(m);
      let lx = 0;
      let ly = 0;
      for (let k = 0; k < 4; k++) {
        const rr = R + 14 + k * 12;
        const x = cx + c * rr;
        ly = Math.max(8, Math.min(h - 8, cy + Math.sin(m) * rr));
        // left edge of the label, anchored by the side of the pie it sits on, kept inside the canvas
        const left = Math.abs(c) < 0.25 ? x - tw / 2 : c > 0 ? x : x - tw;
        lx = Math.max(2, Math.min(w - tw - 2, left));
        if (
          !placed.some(
            (p) =>
              lx < p.x + p.w + 6 &&
              p.x < lx + tw + 6 &&
              Math.abs(p.y - ly) < 13,
          )
        )
          break;
      }
      placed.push({ x: lx, y: ly, w: tw });
      ctx.textAlign = "left";
      ctx.fillStyle = isRef ? t.mark : t.ink;
      ctx.fillText(text, lx, ly);
    });
    ctx.textBaseline = "alphabetic";
  }, [pieSize, tokens, round, done, pieGuess, judged]);

  // the bars
  const barRef = useRef<HTMLCanvasElement>(null);
  const barSize = useCanvasSize(barRef);
  useEffect(() => {
    const ctx = prepare(barRef.current, barSize);
    if (!ctx || !barSize || !tokens) return;
    const t = tokens;
    const { w, h } = barSize;
    if (phase === "pie") {
      drawCover(ctx, t, w, h);
      return;
    }
    const pad = { l: 16, r: 16, t: 26, b: 28 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    const slot = pw / round.values.length;
    const bw = Math.min(56, slot * 0.56);
    const base = Math.round(pad.t + ph) + 0.5;
    const Y = (v: number) => base - (v / 100) * ph;

    round.values.forEach((v, i) => {
      const x0 = Math.round(pad.l + slot * i + (slot - bw) / 2) + 0.5;
      const isRef = i === round.ref;
      const top = Math.round(Y(v)) + 0.5;
      if (isRef) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x0, top, Math.round(bw), base - top);
        ctx.clip();
        hatch(ctx, t, x0, top, bw, base - top);
        ctx.restore();
      }
      if (done && !isRef) {
        const gy = Math.round(Y(barGuess[i]!)) + 0.5;
        ctx.fillStyle = t.markSoft;
        ctx.fillRect(
          x0 - 4,
          Math.min(gy, top),
          Math.round(bw) + 8,
          Math.abs(gy - top),
        );
        ctx.strokeStyle = t.mark;
        ctx.lineWidth = 1.25;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(x0 - 6, gy);
        ctx.lineTo(x0 + Math.round(bw) + 6, gy);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.strokeStyle = t.ink;
      ctx.lineWidth = 1.25;
      ctx.strokeRect(x0, top, Math.round(bw), base - top);
      ctx.font = `11px ${t.mono}`;
      ctx.textAlign = "center";
      ctx.fillStyle = isRef ? t.mark : t.ink;
      const cxBar = x0 + bw / 2;
      ctx.fillText(LETTERS[i]!, cxBar, base + 16);
      if (isRef) ctx.fillText("100", cxBar, top - 7);
      else if (done) {
        // the true value sits on the bar's own top: above it, or just inside when your guess is drawn above
        const over = Y(barGuess[i]!) < top - 2;
        ctx.fillStyle = over ? t.ink2 : t.ink;
        ctx.fillText(String(v), cxBar, over ? top + 15 : top - 7);
      }
    });
    // the common baseline
    ctx.strokeStyle = t.ink;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.l - 6, base);
    ctx.lineTo(w - pad.r + 6, base);
    ctx.stroke();
  }, [barSize, tokens, round, phase, done, barGuess]);

  const listTruth = judged
    .map((i) => `${LETTERS[i]} ${round.values[i]}`)
    .join(", ");
  const listGuess = (g: number[]) =>
    judged.map((i) => `${LETTERS[i]} ${g[i]}`).join(", ");
  const pieLabel = `Pie chart of five sample values, A to E, clockwise from twelve o'clock. ${refLetter}, the largest, is marked 100. ${
    done
      ? `Values: ${listTruth}. Your guesses: ${listGuess(pieGuess)}.`
      : "The other values are hidden until you check."
  }`;
  const barLabel =
    phase === "pie"
      ? "Bar chart, covered until you have guessed the pie."
      : `Bar chart of the same five values on a common baseline, with no value axis. ${refLetter} is marked 100. ${
          done
            ? `Values: ${listTruth}. Your guesses: ${listGuess(barGuess)}.`
            : "The other values are hidden until you check."
        }`;

  const total = scores.length
    ? {
        pie: scores.reduce((s, x) => s + x.pie, 0) / scores.length,
        bars: scores.reduce((s, x) => s + x.bars, 0) / scores.length,
      }
    : null;
  const last = done ? scores[scores.length - 1] : undefined;
  const step =
    phase === "pie"
      ? `Step 1 of 2 · Guess each slice as a percent of ${refLetter}`
      : phase === "bars"
        ? `Step 2 of 2 · Guess each bar as a percent of ${refLetter}`
        : `Checked · dashed marks are your guesses, shading is the error`;

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <p
          className="t-meta border-b border-rule px-4 py-3 text-ink"
          aria-live="polite"
        >
          Round {scores.length + (done ? 0 : 1)} · {step}
        </p>
        <div className="grid gap-px bg-rule md:grid-cols-2">
          <div className="min-w-0 bg-paper-2 p-4">
            <p className="t-meta text-ink">Pie · angle and area</p>
            <p className="t-meta mt-1 text-ink-3">
              slices clockwise from twelve o&apos;clock
            </p>
            <canvas
              ref={pieRef}
              role="img"
              aria-label={pieLabel}
              className="mt-3 block h-[clamp(15rem,34vw,20rem)] w-full"
            />
          </div>
          <div className="min-w-0 bg-paper-2 p-4">
            <p className="t-meta text-ink">
              Bars · length on a common baseline
            </p>
            <p className="t-meta mt-1 text-ink-3">
              no value axis, so you judge rather than read
            </p>
            <canvas
              ref={barRef}
              role="img"
              aria-label={barLabel}
              className="mt-3 block h-[clamp(15rem,34vw,20rem)] w-full"
            />
          </div>
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          The same sample values in both charts, each a percent of the largest
          (hatched)
        </figcaption>
      </figure>

      <div ref={panel}>
        {phase === "pie" ? (
          <Controls label="Your guesses for the pie">
            {judged.map((i) => (
              <Slider
                key={i}
                label={`${LETTERS[i]}, % of ${refLetter}`}
                value={pieGuess[i]!}
                min={0}
                max={100}
                onChange={(v) =>
                  setPieGuess((g) => g.map((x, j) => (j === i ? v : x)))
                }
              />
            ))}
            <Button onClick={lockPie}>Lock in, show the bars</Button>
          </Controls>
        ) : phase === "bars" ? (
          <div className="space-y-4">
            <Controls label="Your guesses for the bars">
              {judged.map((i) => (
                <Slider
                  key={i}
                  label={`${LETTERS[i]}, % of ${refLetter}`}
                  value={barGuess[i]!}
                  min={0}
                  max={100}
                  onChange={(v) =>
                    setBarGuess((g) => g.map((x, j) => (j === i ? v : x)))
                  }
                />
              ))}
              <Button onClick={check}>Check both</Button>
            </Controls>
            <Hint>Your pie guesses, locked: {listGuess(pieGuess)}</Hint>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="overflow-x-auto">
              <table className="t-mono w-full min-w-[18rem] border-collapse text-left tabular-nums">
                <caption className="t-meta pb-3 text-left text-ink-3">
                  Each item, its true value and your guesses, in percent of{" "}
                  {refLetter}
                </caption>
                <thead>
                  <tr className="t-meta border-b border-(--rule-strong) text-ink-3">
                    <th scope="col" className="py-2 pr-3 font-normal">
                      Item
                    </th>
                    <th scope="col" className="py-2 pr-3 font-normal">
                      True
                    </th>
                    <th scope="col" className="py-2 pr-3 font-normal">
                      Pie
                    </th>
                    <th scope="col" className="py-2 pr-3 font-normal">
                      Error
                    </th>
                    <th scope="col" className="py-2 pr-3 font-normal">
                      Bars
                    </th>
                    <th scope="col" className="py-2 font-normal">
                      Error
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {judged.map((i) => (
                    <tr key={i} className="border-b border-rule">
                      <th
                        scope="row"
                        className="py-2 pr-3 font-normal text-ink"
                      >
                        {LETTERS[i]}
                      </th>
                      <td className="py-2 pr-3 text-ink">{round.values[i]}</td>
                      <td className="py-2 pr-3 text-ink-2">{pieGuess[i]}</td>
                      <td className="py-2 pr-3 text-mark">
                        {signed(pieErr[i]!)}
                      </td>
                      <td className="py-2 pr-3 text-ink-2">{barGuess[i]}</td>
                      <td className="py-2 text-mark">{signed(barErr[i]!)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Controls label="Next">
              <Button onClick={next}>Next round, new values</Button>
            </Controls>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout
          label="Pie, mean error"
          value={last ? `${one(last.pie)} pts` : "after checking"}
        />
        <Readout
          label="Bars, mean error"
          value={last ? `${one(last.bars)} pts` : "after checking"}
        />
        <Readout
          label="Log error, pie · bars"
          value={
            last
              ? `${last.pieLog.toFixed(2)} · ${last.barsLog.toFixed(2)}`
              : "after checking"
          }
        />
        <Readout
          label={`All rounds (${scores.length})`}
          value={
            total ? `${one(total.pie)} · ${one(total.bars)} pts` : "none yet"
          }
          live
        />
      </div>

      <Hint>
        Errors are your guess minus the true value, in percentage points. The
        log error is Cleveland and McGill&apos;s log2(|error| + 1/8), averaged:
        lower is better, a perfect guess scores −3.
      </Hint>
    </div>
  );
}
