"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import { benford, fit, NMAX, pc, pp, sequences, type Fit, type Seq, type SeqId } from "./seq";

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
const RULER_H = 130;
/** The panels' shared vertical scale: 0 to 35%, raised in 5% steps when a small sample piles more onto one digit. */
const topFor = (fits: Fit[]) => Math.max(0.35, Math.ceil(Math.max(...fits.flatMap((f) => f.share)) * 20 - 1e-9) / 20);

/** One small multiple: the observed share of each leading digit as bars, Benford's share as vermilion ticks. */
function Panel({ seq, f, n, w, top: TOP, selected, onPick }: { seq: Seq; f: Fit; n: number; w: number; top: number; selected: boolean; onPick: () => void }) {
  const h = 170;
  const pad = { l: 30, r: 6, t: 14, b: 20 };
  const pw = Math.max(1, w - pad.l - pad.r);
  const ph = h - pad.t - pad.b;
  const band = pw / 9;
  const X = (d: number) => pad.l + (d - 1) * band;
  const Y = (v: number) => pad.t + (1 - Math.min(v, TOP) / TOP) * ph;
  const bar = Math.max(3, band * 0.56);
  const label = `${seq.name}, first ${n} terms. Share with each leading digit 1 to 9: ${DIGITS.map((d) => pc(f.share[d]!)).join(", ")}. Benford's law predicts ${DIGITS.map((d) => pc(benford(d))).join(", ")}. Mean absolute deviation ${(f.mad * 100).toFixed(2)} percentage points: ${f.verdict.toLowerCase()}.`;
  return (
    <div onClick={onPick} className={`cursor-pointer border bg-paper-2 ${selected ? "border-mark" : "border-rule"}`}>
      <div className="flex items-baseline justify-between gap-3 border-b border-rule px-3 py-2">
        <h3 className={`font-serif text-lg leading-tight ${selected ? "text-mark" : "text-ink"}`}>{seq.name}</h3>
        <span className="t-meta whitespace-nowrap tabular-nums text-ink-3">MAD {(f.mad * 100).toFixed(2)} pp</span>
      </div>
      <p className="t-meta px-3 pt-2 text-ink-3">{seq.terms}</p>
      {w > 0 ? (
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} className="block">
          {[0, 0.1, 0.2, 0.3, 0.4].filter((v) => v <= TOP + 1e-9).map((v) => (
            <g key={v}>
              <line x1={pad.l} x2={pad.l + pw} y1={Math.round(Y(v)) + 0.5} y2={Math.round(Y(v)) + 0.5} stroke={v ? "var(--rule)" : "var(--rule-strong)"} />
              <text x={pad.l - 5} y={Y(v) + 3.5} textAnchor="end" fill="var(--ink-3)" className="font-mono text-[10px]">
                {Math.round(v * 100)}%
              </text>
            </g>
          ))}
          {DIGITS.map((d) => {
            const v = f.share[d]!;
            const x = X(d) + (band - bar) / 2;
            const b = benford(d);
            return (
              <g key={d}>
                <rect x={x} y={Y(v)} width={bar} height={Math.max(0, Y(0) - Y(v))} fill="var(--ink-3)" fillOpacity={0.35} stroke="var(--ink)" strokeWidth={1} />
                <line x1={X(d) + 1} x2={X(d) + band - 1} y1={Y(b)} y2={Y(b)} stroke="var(--mark)" strokeWidth={2} />
                {band >= 30 ? (
                  <text x={X(d) + band / 2} y={Math.min(Y(v), Y(b)) - 4} textAnchor="middle" fill="var(--ink-2)" className="font-mono text-[9px]">
                    {(v * 100).toFixed(1)}
                  </text>
                ) : null}
                <text x={X(d) + band / 2} y={h - 6} textAnchor="middle" fill="var(--ink-3)" className="font-mono text-[10px]">
                  {d}
                </text>
              </g>
            );
          })}
        </svg>
      ) : (
        <div style={{ height: h }} />
      )}
      <p className="t-meta border-t border-rule px-3 py-2 text-ink-3">
        {f.verdict} · worst {f.worst.d}, {pp(f.worst.diff)}
      </p>
    </div>
  );
}

/** A log ruler from 1 to 10: each digit owns log10(d + 1) minus log10(d) of it, and every term is a tick at its mantissa. */
function Ruler({ seq, f, n, w }: { seq: Seq; f: Fit; n: number; w: number }) {
  const h = RULER_H;
  const pad = { l: 10, r: 10 };
  const pw = Math.max(1, w - pad.l - pad.r);
  const X = (m: number) => pad.l + Math.log10(m) * pw;
  const y0 = 34;
  const y1 = 70;
  let ticks = "";
  for (let i = 0; i < n; i++) {
    const x = Math.round(X(seq.mantissas[i]!) * 2) / 2;
    ticks += `M${x} ${y0}V${y1}`;
  }
  const inOne = f.share[1]!;
  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      role="img"
      aria-label={`A log ruler from 1 to 10 with the ${n} terms of ${seq.name.toLowerCase()} as ticks at their mantissas. Digit 1 owns ${pc(benford(1))} of the ruler and holds ${pc(inOne)} of the ticks; digit 9 owns ${pc(benford(9))}.`}
      className="block"
    >
      {DIGITS.map((d) => {
        const a = X(d);
        const b = X(d + 1);
        const wide = b - a > 26;
        return (
          <g key={d}>
            {d % 2 ? <rect x={a} y={y0} width={b - a} height={y1 - y0} fill="var(--mark-soft)" /> : null}
            {wide || d === 1 ? (
              <>
                <text x={(a + b) / 2} y={y0 - 8} textAnchor="middle" fill="var(--mark)" className="font-mono text-[10px]">
                  {(benford(d) * 100).toFixed(1)}
                </text>
                <text x={(a + b) / 2} y={y1 + 40} textAnchor="middle" fill="var(--ink)" className="font-mono text-[10px]">
                  {(f.share[d]! * 100).toFixed(1)}
                </text>
              </>
            ) : null}
          </g>
        );
      })}
      <path d={ticks} stroke="var(--ink)" strokeOpacity={n > 300 ? 0.35 : 0.7} strokeWidth={1} />
      <line x1={pad.l} x2={pad.l + pw} y1={y1 + 0.5} y2={y1 + 0.5} stroke="var(--ink)" />
      {[...DIGITS, 10].map((d) => {
        const x = Math.round(X(d)) + 0.5;
        // on a narrow ruler the last stretches are too short for every label: drop the odd ones there
        const room = d === 10 || d % 2 === 0 || X(d + 1) - X(d) >= 14;
        return (
          <g key={d}>
            <line x1={x} x2={x} y1={y0 - 4} y2={y1 + 6} stroke="var(--rule-strong)" />
            {room ? (
              <text x={x} y={y1 + 18} textAnchor={d === 1 ? "start" : d === 10 ? "end" : "middle"} fill="var(--ink-3)" className="font-mono text-[10px]">
                {d}
              </text>
            ) : null}
          </g>
        );
      })}
      <text x={pad.l} y={y0 - 22} textAnchor="start" fill="var(--ink-3)" className="font-mono text-[9px] uppercase tracking-wider">
        Benford: % of the ruler each digit owns
      </text>
      <text x={pad.l} y={y1 + 54} textAnchor="start" fill="var(--ink-3)" className="font-mono text-[9px] uppercase tracking-wider">
        % of the {n} ticks in each stretch
      </text>
    </svg>
  );
}

export default function Build() {
  const all = useMemo(() => sequences(), []);
  const [n, setN] = useState(NMAX);
  const [pick, setPick] = useState<SeqId>("pow2");
  const fits = useMemo(() => all.map((s) => fit(s, n)), [all, n]);
  const top = topFor(fits);
  const [w, setW] = useState(0);
  const [rw, setRw] = useState(0);

  // panel and ruler widths, measured so text in the drawings stays at its real size
  const grid = useRef<HTMLDivElement>(null);
  const ruler = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const g = grid.current;
    const r = ruler.current;
    if (!g || !r) return;
    const ro = new ResizeObserver(() => {
      const first = g.firstElementChild as HTMLElement | null;
      if (first) setW(Math.round(first.getBoundingClientRect().width) - 2);
      setRw(Math.round(r.getBoundingClientRect().width));
    });
    ro.observe(g);
    ro.observe(r);
    return () => ro.disconnect();
  }, []);

  const i = all.findIndex((s) => s.id === pick);
  const s = all[i]!;
  const f = fits[i]!;

  return (
    <div className="space-y-8">
      <div ref={grid} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {all.map((q, k) => (
          <Panel key={q.id} seq={q} f={fits[k]!} n={n} w={w} top={top} selected={q.id === pick} onPick={() => setPick(q.id)} />
        ))}
      </div>
      <p className="t-meta flex flex-wrap items-center gap-x-5 gap-y-1 text-ink-3">
        <span className="flex items-center gap-2">
          <svg width="14" height="10" aria-hidden="true">
            <rect x="0.5" y="0.5" width="13" height="9" fill="var(--ink-3)" fillOpacity="0.35" stroke="var(--ink)" />
          </svg>
          Share of the first {n} terms
        </span>
        <span className="flex items-center gap-2 text-mark">
          <svg width="14" height="10" aria-hidden="true">
            <line x1="0" x2="14" y1="5" y2="5" stroke="var(--mark)" strokeWidth="2" />
          </svg>
          Benford: log10(1 + 1/d)
        </span>
        <span>MAD: mean absolute deviation, in percentage points</span>
      </p>

      <Controls label="Benford's law">
        <Slider label="Terms" value={n} min={10} max={NMAX} step={10} onChange={setN} width="w-56" />
        <Select label="On the ruler" value={pick} options={all.map((q) => ({ value: q.id, label: q.name }))} onChange={setPick} />
      </Controls>

      <figure className="border border-rule bg-paper-2">
        <div className="px-4 pt-3 sm:px-5">
          <div ref={ruler}>{rw > 0 ? <Ruler seq={s} f={f} n={n} w={rw} /> : <div style={{ height: RULER_H }} />}</div>
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3 sm:px-5">
          {s.name}: each tick is one term scaled into 1 to 10, placed on a log ruler. Digit d owns log10(d + 1) minus log10(d) of the ruler.
        </figcaption>
      </figure>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Leading 1" value={`${pc(f.share[1]!)} of ${n}`} />
        <Readout label="Benford's 1" value={pc(benford(1))} />
        <Readout label="MAD" value={`${(f.mad * 100).toFixed(2)} pp`} />
        <Readout label="Verdict (Nigrini)" value={f.verdict} />
      </div>

      <Hint>
        Slide the number of terms down to see how few it takes for the growing sequences to settle, and compare the ruler for powers of two with the one for uniform random numbers.
      </Hint>
    </div>
  );
}
