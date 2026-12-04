"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from "react";
import { clamp, useFrame, useReducedMotion } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import { derivAt, lengthAt, normalAt, pathD, pointAt, segments, table, uAtLength, type Pt } from "./curve";

type Preset = "three" | "even" | "ends";
const presetOptions = [
  { value: "three", label: "Three segments of unequal length" },
  { value: "even", label: "A straight line, handles at thirds" },
  { value: "ends", label: "The same line, handles on the anchors" },
] as const satisfies readonly { value: Preset; label: string }[];

/** The paths, as fractions of the stage. Anchors are points 0, 3, 6 and 9. */
const line = (handle: (a: number, b: number) => [number, number]): Pt[] => {
  const xs = [0.08, 0.36, 0.64, 0.92];
  const pts: Pt[] = [];
  for (let k = 0; k < 3; k++) {
    const [h1, h2] = handle(xs[k]!, xs[k + 1]!);
    if (k === 0) pts.push({ x: xs[0]!, y: 0.5 });
    pts.push({ x: h1, y: 0.5 }, { x: h2, y: 0.5 }, { x: xs[k + 1]!, y: 0.5 });
  }
  return pts;
};
const PRESETS: Record<Preset, Pt[]> = {
  // a long arch, a short hook, a dive: three lengths, one third of the time each
  three: [
    { x: 0.05, y: 0.82 },
    { x: 0.07, y: 0.12 },
    { x: 0.36, y: 0.1 },
    { x: 0.43, y: 0.44 },
    { x: 0.465, y: 0.6 },
    { x: 0.56, y: 0.68 },
    { x: 0.58, y: 0.52 },
    { x: 0.61, y: 0.28 },
    { x: 0.9, y: 0.1 },
    { x: 0.95, y: 0.84 },
  ],
  even: line((a, b) => [a + (b - a) / 3, a + (2 * (b - a)) / 3]),
  ends: line((a, b) => [a, b]),
};
const ANCHOR = (i: number) => i % 3 === 0;
const NAME = (i: number) => (ANCHOR(i) ? `anchor ${i / 3}` : `handle ${i} (segment ${Math.floor(i / 3) + 1})`);
const TICKS = 24;
const U0 = 0.4;
const FALLBACK = { w: 960, h: 440 };
const PLOT_H = 150;

/** The box of an element, in CSS pixels, kept current. */
function useBox(ref: RefObject<HTMLElement | null>) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      if (!e) return;
      const w = Math.round(e.contentRect.width);
      const h = Math.round(e.contentRect.height);
      // hidden (a zero box): keep the last measurement
      if (w < 2 || h < 2) return;
      setBox((b) => (b && b.w === w && b.h === h ? b : { w, h }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return box;
}

/** 1, 2 or 5 times a power of ten, at least v. */
function nice(v: number) {
  const p = Math.pow(10, Math.floor(Math.log10(Math.max(v, 1e-9))));
  const f = v / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}

const px = (v: number) => `${Math.round(v)}`;
/**
 * The site's reduced-motion rule gives every element a 1 ms transition, and
 * Chrome transitions the d property: getTotalLength would then read the old
 * path until the transition ticks. The paths opt out, so the browser always
 * measures the path that is on screen.
 */
const NO_TRANSITION = { transitionProperty: "none" } as const;
const mono = { fontFamily: "var(--mono)", fontSize: 10, letterSpacing: "0.04em" } as const;

export default function Build() {
  const [preset, setPreset] = useState<Preset>("three");
  const [pts, setPts] = useState<Pt[]>(PRESETS.three);
  const [u, setU] = useState(U0);
  const [dur, setDur] = useState(5);
  const [playing, setPlaying] = useState<boolean | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const reduced = useReducedMotion();
  const running = playing ?? !reduced;

  const wrap = useRef<HTMLDivElement>(null);
  const box = useBox(wrap);
  const W = box?.w ?? FALLBACK.w;
  const H = box?.h ?? FALLBACK.h;
  const narrow = W < 560;
  const P = useMemo(() => pts.map((p) => ({ x: p.x * W, y: p.y * H })), [pts, W, H]);
  const n = segments(P);
  const tb = useMemo(() => table(P), [P]);
  const L = tb.length;
  const d = useMemo(() => pathD(P), [P]);

  // the two markers at the same moment
  const a = pointAt(P, u);
  const na = normalAt(P, u);
  const sA = lengthAt(tb, u);
  const sB = u * L;
  const uB = uAtLength(tb, sB);
  const nb = normalAt(P, uB);
  const dv = derivAt(P, u);
  const speedT = (Math.hypot(dv.x, dv.y) * n) / dur;
  const speedS = L / dur;
  const lead = sA - sB;

  // the speed by t across the whole loop, sampled per segment
  const curve = useMemo(() => {
    const per = 80;
    const segs: { u: number; v: number }[][] = [];
    let max = 0;
    let min = Infinity;
    for (let k = 0; k < n; k++) {
      const row: { u: number; v: number }[] = [];
      for (let i = 0; i <= per; i++) {
        const uu = (k + Math.min(i / per, 1 - 1e-9)) / n;
        const q = derivAt(P, uu);
        const v = (Math.hypot(q.x, q.y) * n) / dur;
        max = Math.max(max, v);
        min = Math.min(min, v);
        row.push({ u: (k + i / per) / n, v });
      }
      segs.push(row);
    }
    return { segs, max, min };
  }, [P, n, dur]);

  // ticks: every 1/24 of t on one side of the path, every 1/24 of the length on the other
  const ticks = useMemo(() => {
    const out: { t: { p: Pt; n: Pt }[]; s: { p: Pt; n: Pt }[] } = { t: [], s: [] };
    for (let i = 1; i < TICKS; i++) {
      const ut = i / TICKS;
      out.t.push({ p: pointAt(P, ut), n: normalAt(P, ut) });
      const us = uAtLength(tb, (i / TICKS) * tb.length);
      out.s.push({ p: pointAt(P, us), n: normalAt(P, us) });
    }
    return out;
  }, [P, tb]);

  // the marker by length is placed by the browser: SVGPathElement.getPointAtLength
  const path = useRef<SVGPathElement>(null);
  const byLength = useRef<SVGGElement>(null);
  useLayoutEffect(() => {
    const el = path.current;
    const g = byLength.current;
    if (!el || !g) return;
    const total = el.getTotalLength();
    const p = el.getPointAtLength(u * total);
    g.setAttribute("transform", `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})`);
  }, [u, d]);

  useFrame(
    (dt) => {
      // before the motion preference has been read, ask it directly: nothing may move on its own
      if (playing === null && matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
      setU((v) => (v + dt / dur) % 1);
    },
    running,
    wrap,
  );

  // editing
  const drag = useRef<number | null>(null);
  // move point i to (x, y), or by (x, y) from where it is now when `by` is set (keys repeat faster than renders)
  const moveTo = (i: number, x: number, y: number, by = false) =>
    setPts((s) => {
      const nx = clamp(by ? s[i]!.x + x : x, 0.01, 0.99);
      const ny = clamp(by ? s[i]!.y + y : y, 0.02, 0.98);
      const dx = nx - s[i]!.x;
      const dy = ny - s[i]!.y;
      // an anchor carries its handles with it, as in a drawing program
      return s.map((p, j) => (j === i || (ANCHOR(i) && Math.abs(j - i) === 1) ? { x: clamp(p.x + dx, 0.01, 0.99), y: clamp(p.y + dy, 0.02, 0.98) } : p));
    });
  const at = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height };
  };
  const onDown = (e: PointerEvent<SVGSVGElement>) => {
    const p = at(e);
    const reach = e.pointerType === "touch" ? 24 : 14;
    let hit = -1;
    let best = reach;
    P.forEach((c, i) => {
      const dd = Math.hypot(c.x - p.x, c.y - p.y);
      // anchors win a tie with a handle sitting on them
      if (dd < best || (dd === best && ANCHOR(i))) {
        best = dd;
        hit = i;
      }
    });
    if (hit < 0) return;
    drag.current = hit;
    setSel(hit);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    if (drag.current === null) return;
    const p = at(e);
    moveTo(drag.current, p.x / p.w, p.y / p.h);
  };
  const onUp = () => {
    drag.current = null;
    if (!(document.activeElement instanceof HTMLButtonElement && document.activeElement.dataset.point)) setSel(null);
  };
  const onKey = (i: number) => (e: KeyboardEvent<HTMLButtonElement>) => {
    const step = e.shiftKey ? 0.05 : 0.01;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const mv = moves[e.key];
    if (!mv) return;
    e.preventDefault();
    moveTo(i, mv[0], mv[1], true);
  };
  const choose = (p: Preset) => {
    setPreset(p);
    setPts(PRESETS[p]);
  };
  const changed = pts.some((p, i) => p.x !== PRESETS[preset][i]?.x || p.y !== PRESETS[preset][i]?.y);

  // labels kept inside the stage
  const label = (p: Pt, nrm: Pt, off: number, text: string, cls: string, key?: string) => {
    const tw = text.length * 6.4;
    const x = clamp(p.x + nrm.x * off, tw / 2 + 4, W - tw / 2 - 4);
    const y = clamp(p.y + nrm.y * off + 3.5, 12, H - 5);
    return (
      <g key={key}>
        <rect x={x - tw / 2 - 2} y={y - 10} width={tw + 4} height={13} fill="var(--paper-2)" />
        <text x={x} y={y} textAnchor="middle" style={mono} className={cls}>
          {text}
        </text>
      </g>
    );
  };

  // the speed plot
  const pad = { l: 46, r: 12, t: 16, b: 26 };
  const pw = Math.max(10, W - pad.l - pad.r);
  const ph = PLOT_H - pad.t - pad.b;
  const yStep = nice(Math.max(curve.max, speedS) / 3);
  const top = Math.ceil((Math.max(curve.max, speedS) * 1.04) / yStep) * yStep;
  const X = (uu: number) => pad.l + uu * pw;
  const Y = (v: number) => pad.t + ph - (v / top) * ph;
  const yTicks = Array.from({ length: Math.round(top / yStep) + 1 }, (_, i) => i * yStep);
  const tStep = dur <= 6 ? 1 : 2;
  const tMarks = Array.from({ length: Math.floor(dur / tStep) + 1 }, (_, i) => i * tStep);

  const segT = dur / n;
  const segS = tb.segLengths.map((l) => (l / L) * dur);

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div ref={wrap} className="relative h-[26rem] w-full sm:h-[clamp(20rem,46vw,30rem)]">
          <svg
            width="100%"
            height="100%"
            className="absolute inset-0 block touch-none select-none"
            role="img"
            aria-label={`A path of ${n} cubic Bézier segments, ${px(L)} pixels long, with two markers ${(u * dur).toFixed(2)} seconds into a ${dur} second loop. The marker moved by parameter t is ${px(sA)} pixels along and moving at ${px(speedT)} pixels a second; the marker moved by arc length is ${px(sB)} pixels along at a steady ${px(speedS)} pixels a second.`}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          >
            {/* handles */}
            {Array.from({ length: n }, (_, k) => (
              <g key={`h${k}`} stroke="var(--ink-3)" strokeWidth={1}>
                <line x1={P[3 * k]!.x} y1={P[3 * k]!.y} x2={P[3 * k + 1]!.x} y2={P[3 * k + 1]!.y} />
                <line x1={P[3 * k + 3]!.x} y1={P[3 * k + 3]!.y} x2={P[3 * k + 2]!.x} y2={P[3 * k + 2]!.y} />
              </g>
            ))}
            {/* the stretch between the two markers, drawn with a dash on the same path */}
            <path
              d={d}
              fill="none"
              stroke="var(--mark-soft)"
              strokeWidth={9}
              strokeDasharray={`0 ${Math.min(sA, sB).toFixed(2)} ${Math.abs(lead).toFixed(2)} ${(L + 10).toFixed(2)}`}
              style={NO_TRANSITION}
            />
            <path ref={path} d={d} fill="none" stroke="var(--ink)" strokeWidth={1.75} strokeLinecap="round" style={NO_TRANSITION} />
            {/* ticks */}
            {ticks.t.map((k, i) => (
              <line key={`t${i}`} x1={k.p.x} y1={k.p.y} x2={k.p.x + k.n.x * 8} y2={k.p.y + k.n.y * 8} stroke="var(--mark)" strokeWidth={1.25} />
            ))}
            {ticks.s.map((k, i) => (
              <line key={`s${i}`} x1={k.p.x} y1={k.p.y} x2={k.p.x - k.n.x * 8} y2={k.p.y - k.n.y * 8} stroke="var(--ink-2)" strokeWidth={1.25} />
            ))}
            {/* segment labels: each gets the same share of t (on a narrow stage the plot's column heads carry the lengths instead) */}
            {narrow
              ? null
              : Array.from({ length: n }, (_, k) => {
                  const um = (k + 0.5) / n;
                  return label(pointAt(P, um), normalAt(P, um), 30, `SEG ${k + 1} · ${px(tb.segLengths[k]!)} PX`, "fill-ink-3", `seg${k}`);
                })}
            {/* the markers' names, under the points so they never hide one */}
            {label(a, na, 20, "BY t", "fill-mark")}
            {label(pointAt(P, uB), { x: -nb.x, y: -nb.y }, 20, "BY LENGTH", "fill-ink")}
            {/* points */}
            {P.map((p, i) =>
              ANCHOR(i) ? (
                <rect
                  key={i}
                  x={p.x - 4.5}
                  y={p.y - 4.5}
                  width={9}
                  height={9}
                  fill="var(--paper-2)"
                  stroke={sel === i ? "var(--mark)" : "var(--ink)"}
                  strokeWidth={sel === i ? 2 : 1.25}
                />
              ) : (
                <circle key={i} cx={p.x} cy={p.y} r={sel === i ? 5.5 : 4} fill="var(--paper-2)" stroke={sel === i ? "var(--mark)" : "var(--ink-2)"} strokeWidth={sel === i ? 2 : 1.25} />
              ),
            )}
            {/* the marker by length: placed with getPointAtLength */}
            <g ref={byLength}>
              <rect x={-6} y={-6} width={12} height={12} fill="var(--ink)" />
            </g>
            {/* the marker by t: the Bézier formula at local t */}
            <circle cx={a.x} cy={a.y} r={6.5} fill="var(--mark)" stroke="var(--paper-2)" strokeWidth={1.5} />
          </svg>
          {pts.map((p, i) => (
            <button
              key={i}
              type="button"
              data-point={i}
              onKeyDown={onKey(i)}
              onFocus={() => setSel(i)}
              onBlur={() => setSel(null)}
              aria-label={`${NAME(i)}, at ${px(P[i]!.x)}, ${px(P[i]!.y)} pixels. Arrow keys move it, Shift for bigger steps.`}
              className="pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
            />
          ))}
        </div>

        <div className="border-t border-rule">
          <svg width="100%" height={PLOT_H} className="block" role="img" aria-label={`Speed against time. By t the speed ranges from ${px(curve.min)} to ${px(curve.max)} pixels a second and jumps at each join; by length it is a constant ${px(speedS)} pixels a second.`}>
            {/* segment columns */}
            {Array.from({ length: n }, (_, k) => (
              <g key={k}>
                {k > 0 ? <line x1={X(k / n) + 0.5} x2={X(k / n) + 0.5} y1={pad.t} y2={pad.t + ph} stroke="var(--rule-strong)" strokeDasharray="3 3" /> : null}
                <text x={X((k + 0.5) / n)} y={pad.t - 4} textAnchor="middle" style={mono} className="fill-ink-3">
                  {narrow ? `${k + 1} · ${px(tb.segLengths[k]!)} PX` : `SEG ${k + 1}`}
                </text>
              </g>
            ))}
            {/* axes */}
            {yTicks.map((v) => (
              <g key={v}>
                <line x1={pad.l} x2={pad.l + pw} y1={Math.round(Y(v)) + 0.5} y2={Math.round(Y(v)) + 0.5} stroke="var(--rule)" />
                <text x={pad.l - 6} y={Y(v) + 3.5} textAnchor="end" style={mono} className="fill-ink-3">
                  {px(v)}
                </text>
              </g>
            ))}
            {tMarks.map((s) => (
              <text key={s} x={X(s / dur)} y={PLOT_H - 8} textAnchor="middle" style={mono} className="fill-ink-3">
                {s}s
              </text>
            ))}
            <text x={4} y={pad.t + ph / 2} style={mono} className="fill-ink-3" transform={`rotate(-90 10 ${pad.t + ph / 2})`} textAnchor="middle">
              PX/S
            </text>
            {/* by length: flat */}
            <line x1={pad.l} x2={pad.l + pw} y1={Y(speedS)} y2={Y(speedS)} stroke="var(--ink)" strokeWidth={1.5} />
            {/* by t */}
            <path
              d={curve.segs.map((row) => row.map((q, i) => `${i ? "L" : "M"}${X(q.u).toFixed(1)},${Y(q.v).toFixed(1)}`).join("")).join("")}
              fill="none"
              stroke="var(--mark)"
              strokeWidth={1.75}
            />
            {/* now */}
            <line x1={X(u)} x2={X(u)} y1={pad.t} y2={pad.t + ph} stroke="var(--ink-2)" />
            <circle cx={X(u)} cy={Y(speedT)} r={3.5} fill="var(--mark)" />
            <rect x={X(u) - 3} y={Y(speedS) - 3} width={6} height={6} fill="var(--ink)" />
          </svg>
        </div>

        <figcaption className="t-meta flex flex-wrap gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-ink-3">
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block size-2.5 rounded-full bg-mark" />
            By t: ticks every 1/{TICKS} of t
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block size-2.5 bg-ink" />
            By length (getPointAtLength): ticks every 1/{TICKS} of the length
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-2 w-5 bg-(--mark-soft)" />
            The gap between them
          </span>
        </figcaption>
      </figure>

      <Controls label="Path following">
        <Button pressed={running} onClick={() => setPlaying(!running)}>
          {running ? "Pause" : "Play"}
        </Button>
        <Slider
          label="Time"
          value={u}
          min={0}
          max={0.999}
          step={0.001}
          onChange={(v) => {
            setPlaying(false);
            setU(v);
          }}
          format={(v) => `${(v * dur).toFixed(2)} s`}
          width="w-56"
        />
        <Slider label="Loop" value={dur} min={2} max={10} step={0.5} onChange={setDur} format={(v) => `${v.toFixed(1)} s`} />
        <Select label="Path" value={preset} options={presetOptions} onChange={choose} />
        <Button onClick={() => setPts(PRESETS[preset])} disabled={!changed}>
          Reset points
        </Button>
      </Controls>

      <div className="grid grid-cols-2 gap-6 lg:grid-cols-4">
        <Readout label="Path length" value={`${L.toFixed(1)} px`} />
        <Readout label="Segment lengths" value={`${tb.segLengths.map(px).join(" · ")} px`} />
        <Readout label="Speed range by t" value={`${px(curve.min)} to ${px(curve.max)} px/s`} />
        <Readout label="Marker by t is" value={Math.abs(lead) < 0.5 ? "level" : `${px(Math.abs(lead))} px ${lead > 0 ? "ahead" : "behind"}`} />
        <Readout label="Time per segment, by t" value={`${segT.toFixed(2)} s each`} />
        <Readout label="Time per segment, by length" value={`${segS.map((v) => v.toFixed(2)).join(" · ")} s`} />
        <Readout label="Speed now, by t" value={`${px(speedT)} px/s`} />
        <Readout label="Speed now, by length" value={`${px(speedS)} px/s`} />
      </div>

      <Hint>Drag the square anchors or round handles; an anchor carries its handles. Tab to a point to move it with the arrow keys.</Hint>
    </div>
  );
}
