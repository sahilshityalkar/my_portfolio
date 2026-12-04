"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from "react";
import { Button, Controls, Hint, Readout, Select } from "@/lab/ui";
import { argsOnly, bounds, convert, fmt, minify, parse, segPath, serialize, walk, type Cmd, type Handle, type P, type Seg } from "./path";

const SAMPLES = {
  every: { label: "Sample: every command", d: "M20,120 L60,40 h40 v30 C110,20 170,20 180,60 S220,120 200,140 Q150,160 120,130 T70,130 A30,30 0 0 1 20,120 Z" },
  icon: { label: "Sample: a house icon, compact", d: "M3 11l9-8 9 8M5 9.5V21h14V9.5M10 21v-6h4v6" },
  arc: { label: "Sample: one arc, four choices", d: "M50,110 A70,45 0 0 1 170,80" },
} as const;
type SampleKey = keyof typeof SAMPLES | "custom";
const sampleOptions: { value: SampleKey; label: string }[] = [
  ...(Object.keys(SAMPLES) as (keyof typeof SAMPLES)[]).map((k) => ({ value: k as SampleKey, label: SAMPLES[k].label })),
  { value: "custom", label: "Your own path" },
];

type Box = { x: number; y: number; w: number; h: number };

/** A box around the path with a margin, at least a little wide, so a straight line still has room. */
function fit(segs: Seg[]): Box {
  let b = bounds(segs) ?? { x: 0, y: 0, w: 100, h: 100 };
  // an arc's two candidate ellipses are part of the drawing, so they are kept in view too
  for (const s of segs) {
    if (!s.arc) continue;
    const r = Math.max(s.arc.rx, s.arc.ry);
    for (const c of [{ x: s.arc.cx, y: s.arc.cy }, s.arc.other]) {
      const x0 = Math.min(b.x, c.x - r);
      const y0 = Math.min(b.y, c.y - r);
      b = { x: x0, y: y0, w: Math.max(b.x + b.w, c.x + r) - x0, h: Math.max(b.y + b.h, c.y + r) - y0 };
    }
  }
  const size = Math.max(b.w, b.h, 4);
  const m = size * 0.12;
  const w = Math.max(b.w, size * 0.25) + 2 * m;
  const h = Math.max(b.h, size * 0.25) + 2 * m;
  return { x: b.x + b.w / 2 - w / 2, y: b.y + b.h / 2 - h / 2, w, h };
}

/** 1, 2 or 5 times a power of ten, at least v. */
function nice(v: number) {
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}

const pt = (p: P) => `${fmt(p.x)}, ${fmt(p.y)}`;

/** What a command does, in absolute coordinates whatever way it was written. */
function meaning(cmd: Cmd, s: Seg, first: boolean) {
  const lower = cmd.c.toLowerCase();
  const rel = cmd.c === lower && !first;
  const how = rel ? "relative" : "absolute";
  switch (lower) {
    case "m":
      return `Move to ${pt(s.to)}, a new subpath${first && cmd.c === "m" ? " (a first m counts as absolute)" : ""}`;
    case "l":
      return `Line to ${pt(s.to)}`;
    case "h":
      return `Horizontal line to x ${fmt(s.to.x)} (${how})`;
    case "v":
      return `Vertical line to y ${fmt(s.to.y)} (${how})`;
    case "c":
      return `Cubic to ${pt(s.to)}, controls ${pt(s.c1!)} and ${pt(s.c2!)}`;
    case "s":
      return `Smooth cubic to ${pt(s.to)}, first control reflected to ${pt(s.c1!)}`;
    case "q":
      return `Quadratic to ${pt(s.to)}, control ${pt(s.c1!)}`;
    case "t":
      return `Smooth quadratic to ${pt(s.to)}, control reflected to ${pt(s.c1!)}`;
    case "a": {
      const a = s.arc;
      if (!a) return `Arc to ${pt(s.to)}, drawn as a line: a radius is zero`;
      const scaled = Math.abs(a.rx - Math.abs(cmd.a[0]!)) > 1e-6 ? `, radii scaled up to ${fmt(a.rx)} by ${fmt(a.ry)} to reach` : "";
      return `Arc to ${pt(s.to)}, centre ${pt({ x: a.cx, y: a.cy })}, ${a.large ? "large" : "small"} arc, ${a.sweep ? "clockwise" : "anticlockwise"}${scaled}`;
    }
    default:
      return `Close back to ${pt(s.to)}`;
  }
}

/** The width and height of an element in CSS pixels, null until measured. */
function useBox(ref: RefObject<Element | null>) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const r = e!.contentRect;
      // hidden (a zero box): keep the last measurement
      if (r.width < 2 || r.height < 2) return;
      setBox((b) => (b && b.w === r.width && b.h === r.height ? b : { w: r.width, h: r.height }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return box;
}

export default function Build() {
  const [sample, setSample] = useState<SampleKey>("every");
  const [text, setText] = useState<string>(SAMPLES.every.d);
  const [sel, setSel] = useState<number | null>(4);
  const [view, setView] = useState<Box>(() => fit(walk(parse(SAMPLES.every.d).cmds).segs));
  const [length, setLength] = useState<number | null>(null);
  const fieldId = useId();

  const parsed = useMemo(() => parse(text), [text]);
  const { cmds, error } = parsed;
  const { segs, handles } = useMemo(() => walk(cmds), [cmds]);
  const d = useMemo(() => serialize(cmds), [cmds]);
  const absMin = useMemo(() => minify(convert(cmds, "abs")), [cmds]);
  const relMin = useMemo(() => minify(convert(cmds, "rel")), [cmds]);
  const subpaths = cmds.filter((c) => c.c.toLowerCase() === "m").length;
  const selected = sel !== null && sel < cmds.length ? sel : null;

  // the stage: the view widened to the element's shape, so the grid fills it and one unit is the same both ways
  const svg = useRef<SVGSVGElement>(null);
  const el = useBox(svg);
  const aspect = el ? el.w / Math.max(1, el.h) : 2;
  const vw = Math.max(view.w, view.h * aspect);
  const vh = vw / aspect;
  const vb = { x: view.x + view.w / 2 - vw / 2, y: view.y + view.h / 2 - vh / 2, w: vw, h: vh };
  const px = vw / (el?.w ?? 640); // user units per CSS pixel
  const unit = vw > 60 ? 1 : 0.1;
  const grid = nice(vw / 14);
  const major = [1, 2, 5, 10].map((k) => k * grid).find((g) => g / px >= 44) ?? grid * 10;

  // the length, from the browser's own path
  const pathEl = useRef<SVGPathElement>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => setLength(pathEl.current && d ? pathEl.current.getTotalLength() : 0));
    return () => cancelAnimationFrame(id);
  }, [d]);

  const replace = (next: string, refit: boolean) => {
    setText(next);
    if (refit) {
      const p = parse(next);
      // a half-typed path keeps the last view, so the drawing does not jump on every keystroke
      if (p.cmds.length && !p.error) setView(fit(walk(p.cmds).segs));
    }
  };
  const choose = (k: SampleKey) => {
    setSample(k);
    if (k === "custom") return;
    replace(SAMPLES[k].d, true);
    setSel(k === "arc" ? 1 : k === "icon" ? 1 : 4);
  };
  const onType = (s: string) => {
    setSample("custom");
    replace(s, true);
  };
  // edits keep what could not be parsed, so a typo later in the string is never lost by a drag
  const tail = error ? text.slice(error.from) : "";
  const write = (next: Cmd[]) => {
    setSample("custom");
    setText(serialize(next) + (tail ? " " + tail : ""));
  };
  const toAll = (to: "abs" | "rel") => write(convert(cmds, to));

  const move = (h: Handle, p: P) => {
    const next = cmds.map((c) => ({ c: c.c, a: [...c.a] }));
    const r = (v: number) => Math.round(v / unit) * unit;
    const a = next[h.i]!.a;
    if (h.xi !== null) a[h.xi] = Number(fmt(r(p.x) - h.base.x));
    if (h.yi !== null) a[h.yi] = Number(fmt(r(p.y) - h.base.y));
    write(next);
  };
  const toUser = (e: PointerEvent): P | null => {
    const m = svg.current?.getScreenCTM();
    if (!m) return null;
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: q.x, y: q.y };
  };
  const drag = (h: Handle) => ({
    onPointerDown: (e: PointerEvent<SVGGElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      setSel(h.i);
    },
    onPointerMove: (e: PointerEvent<SVGGElement>) => {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
      const p = toUser(e);
      if (p) move(h, p);
    },
  });
  const keys = (h: Handle) => (e: KeyboardEvent<SVGGElement>) => {
    const step = unit * (e.shiftKey ? 10 : 1);
    const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
    const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
    if (!dx && !dy) return;
    e.preventDefault();
    move(h, { x: h.p.x + dx, y: h.p.y + dy });
  };

  // grid lines in user units
  const lines = (lo: number, span: number, step: number) => {
    const out: number[] = [];
    for (let v = Math.ceil(lo / step) * step; v <= lo + span + 1e-9; v += step) out.push(Math.round(v / step) * step);
    return out;
  };
  const fs = 10 * px;
  const sw = { vectorEffect: "non-scaling-stroke" as const };
  const sSeg = selected !== null ? segs[selected] : undefined;
  const otherArcs = sSeg?.kind === "A" && sSeg.arc ? sSeg.arc : null;

  // end points that coincide (a closing arc back to the start, say) share one label: "1, 9"
  const labels = new Map<number, string>();
  {
    const firstAt = new Map<string, number>();
    handles.forEach((h, k) => {
      if (h.role !== "end") return;
      const key = `${fmt(h.p.x)} ${fmt(h.p.y)}`;
      const f = firstAt.get(key);
      if (f === undefined) {
        firstAt.set(key, k);
        labels.set(k, String(h.i + 1));
      } else labels.set(f, `${labels.get(f)}, ${h.i + 1}`);
    });
  }

  const pointName = (h: Handle) => {
    const cmd = cmds[h.i]!;
    const role = h.role === "end" ? "end point" : "control point";
    return `Command ${h.i + 1}, ${cmd.c}, ${role} at ${pt(h.p)}${h.rel ? ", written relative" : ""}. Arrow keys move it, Shift for ten.`;
  };

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="border-b border-rule p-3 sm:p-4">
          <label htmlFor={fieldId} className="t-meta text-ink-3">
            The d attribute
          </label>
          <textarea
            id={fieldId}
            value={text}
            spellCheck={false}
            rows={3}
            aria-invalid={!!error}
            aria-describedby={error ? `${fieldId}-err` : undefined}
            onChange={(e) => onType(e.target.value)}
            className="t-mono mt-1.5 block min-h-[4.5rem] w-full resize-y field-sizing-content border border-(--rule-strong) bg-paper px-3 py-2 leading-relaxed text-ink aria-invalid:border-mark"
          />
          {error ? (
            <p id={`${fieldId}-err`} className="t-meta mt-2 text-mark" role="status">
              Character {error.at + 1}: {error.message}. The drawing stops there, as a browser&apos;s would.
            </p>
          ) : null}
        </div>

        <div className="grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <svg
            ref={svg}
            viewBox={`${fmt(vb.x)} ${fmt(vb.y)} ${fmt(vb.w)} ${fmt(vb.h)}`}
            role="group"
            aria-label={`The path drawn on a grid of ${fmt(grid)} units, with its ${handles.length} points. The list of commands beside it describes each one.`}
            className="block h-[clamp(16rem,52vw,30rem)] w-full touch-none select-none border-b border-rule lg:h-[36rem] lg:border-b-0 lg:border-r"
          >
            {/* grid */}
            <g stroke="var(--rule)" strokeWidth={1} style={sw}>
              {lines(vb.x, vb.w, grid).map((x) => (
                <line key={`x${x}`} x1={x} x2={x} y1={vb.y} y2={vb.y + vb.h} style={sw} stroke={Math.abs(x) < 1e-9 ? "var(--rule-strong)" : undefined} />
              ))}
              {lines(vb.y, vb.h, grid).map((y) => (
                <line key={`y${y}`} y1={y} y2={y} x1={vb.x} x2={vb.x + vb.w} style={sw} stroke={Math.abs(y) < 1e-9 ? "var(--rule-strong)" : undefined} />
              ))}
            </g>
            <g fill="var(--ink-3)" fontSize={fs} className="font-mono">
              {lines(vb.x, vb.w, major)
                .filter((x) => x > vb.x + 3 * fs)
                .map((x) => (
                  <text key={`lx${x}`} x={x + 3 * px} y={vb.y + 12 * px}>
                    {fmt(x)}
                  </text>
                ))}
              {lines(vb.y, vb.h, major)
                .filter((y) => y > vb.y + 2 * fs)
                .map((y) => (
                  <text key={`ly${y}`} x={vb.x + 4 * px} y={y - 3 * px}>
                    {fmt(y)}
                  </text>
                ))}
            </g>

            {/* the arc's ellipse, and when it is selected the other ellipse that fits the same two points */}
            {segs.map((s) =>
              s.kind === "A" && s.arc ? (
                <g key={`e${s.i}`} fill="none" stroke="var(--ink-3)" strokeDasharray="3 3" strokeWidth={1}>
                  {[{ x: s.arc.cx, y: s.arc.cy }, ...(s.arc === otherArcs ? [s.arc.other] : [])].map((c, k) => (
                    <g key={k}>
                      <ellipse cx={c.x} cy={c.y} rx={s.arc!.rx} ry={s.arc!.ry} transform={`rotate(${s.arc!.phi} ${c.x} ${c.y})`} style={sw} />
                      <path d={`M${c.x - 4 * px},${c.y} h${8 * px} M${c.x},${c.y - 4 * px} v${8 * px}`} strokeDasharray="none" style={sw} />
                    </g>
                  ))}
                </g>
              ) : null,
            )}

            {/* handle lines and reflected controls */}
            <g fill="none" stroke="var(--ink-3)" strokeWidth={1}>
              {handles
                .filter((h) => h.anchor)
                .map((h, k) => (
                  <line key={k} x1={h.anchor!.x} y1={h.anchor!.y} x2={h.p.x} y2={h.p.y} style={sw} />
                ))}
              {segs.map((s) =>
                s.implicit ? (
                  <g key={`r${s.i}`} strokeDasharray="2 3">
                    <line x1={s.from.x} y1={s.from.y} x2={s.implicit.x} y2={s.implicit.y} style={sw} />
                    {s.kind === "Q" ? <line x1={s.implicit.x} y1={s.implicit.y} x2={s.to.x} y2={s.to.y} style={sw} /> : null}
                    <circle cx={s.implicit.x} cy={s.implicit.y} r={3.5 * px} style={sw} />
                  </g>
                ) : null,
              )}
              {segs.map((s) =>
                s.kind === "Q" && !s.implicit ? <line key={`q${s.i}`} x1={s.c1!.x} y1={s.c1!.y} x2={s.to.x} y2={s.to.y} style={sw} /> : null,
              )}
            </g>

            {/* the path itself, as the browser draws it */}
            <path ref={pathEl} d={d} fill="none" stroke="var(--ink)" strokeWidth={1.5} strokeLinejoin="round" style={sw} />
            {sSeg && sSeg.kind !== "M" ? <path d={segPath(sSeg, cmds[sSeg.i]!)} fill="none" stroke="var(--mark)" strokeWidth={3} strokeLinecap="round" style={sw} /> : null}

            {/* the points: end points square, controls round; each can be dragged or moved with the keys */}
            {handles.map((h, k) => {
              const on = h.i === selected;
              const r = 4 * px;
              return (
                <g
                  key={k}
                  tabIndex={0}
                  role="button"
                  aria-roledescription="draggable point"
                  aria-label={pointName(h)}
                  onFocus={() => setSel(h.i)}
                  onKeyDown={keys(h)}
                  {...drag(h)}
                  className="group cursor-grab outline-none active:cursor-grabbing"
                >
                  <circle cx={h.p.x} cy={h.p.y} r={14 * px} fill="transparent" />
                  <circle cx={h.p.x} cy={h.p.y} r={9 * px} fill="none" stroke="var(--mark)" strokeWidth={1.5} style={sw} className="opacity-0 group-focus-visible:opacity-100" />
                  {h.role === "end" ? (
                    <rect x={h.p.x - r} y={h.p.y - r} width={2 * r} height={2 * r} fill={on ? "var(--mark)" : "var(--paper)"} stroke={on ? "var(--mark)" : "var(--ink)"} strokeWidth={1.25} style={sw} />
                  ) : (
                    <circle cx={h.p.x} cy={h.p.y} r={r} fill="var(--paper)" stroke={on ? "var(--mark)" : "var(--ink-2)"} strokeWidth={1.25} style={sw} />
                  )}
                  {h.role === "end" && labels.get(k) ? (
                    <text x={h.p.x + 7 * px} y={h.p.y - 7 * px} fontSize={fs} fill={on ? "var(--mark)" : "var(--ink-2)"} className="pointer-events-none font-mono">
                      {labels.get(k)}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </svg>

          <ol aria-label="Commands" className="max-h-[30rem] overflow-y-auto py-1 lg:max-h-[36rem]">
            {cmds.map((cmd, i) => {
              const on = i === selected;
              const s = segs[i]!;
              return (
                <li key={i} className={`border-b border-rule last:border-b-0 ${on ? "bg-(--mark-soft)" : ""}`}>
                  <button type="button" onClick={() => setSel(i)} aria-pressed={on} className="grid w-full grid-cols-[1.75rem_1.5rem_minmax(0,1fr)] items-baseline gap-x-1 px-3 py-2 text-left">
                    <span className="t-meta tabular-nums text-ink-3">{i + 1}</span>
                    <span className={`font-mono text-[15px] ${on ? "text-mark" : "text-ink"}`}>{cmd.c}</span>
                    <span className="min-w-0">
                      <span className="t-mono block break-words text-ink">{argsOnly(cmd) || " "}</span>
                      <span className="mt-0.5 block text-[13px] leading-snug text-ink-2">{meaning(cmd, s, i === 0)}</span>
                    </span>
                  </button>
                  {cmd.c.toLowerCase() === "a" ? (
                    <div className="flex flex-wrap gap-2 pb-2.5 pl-[3.5rem] pr-3">
                      {(
                        [
                          [3, "Large arc"],
                          [4, "Sweep"],
                        ] as const
                      ).map(([k, name]) => (
                        <Button
                          key={k}
                          pressed={!!cmd.a[k]}
                          onClick={() => {
                            setSel(i);
                            write(cmds.map((c, j) => (j === i ? { c: c.c, a: c.a.map((v, m) => (m === k ? 1 - v : v)) } : c)));
                          }}
                        >
                          {name} {cmd.a[k]}
                        </Button>
                      ))}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          End points square, numbered by command · control points round · reflected controls dashed · y grows downward, as in SVG
        </figcaption>
      </figure>

      <Controls label="Path">
        <Select label="Sample" value={sample} options={sampleOptions} onChange={choose} />
        <Button onClick={() => toAll("abs")}>All absolute</Button>
        <Button onClick={() => toAll("rel")}>All relative</Button>
        <Button onClick={() => setView(fit(segs))}>Fit view</Button>
      </Controls>
      <Hint>Drag a point, or Tab to it and use the arrow keys. Moving an end point carries the relative commands that follow it, up to the next absolute one.</Hint>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
        <Readout label="Commands" value={`${cmds.length} in ${subpaths} subpath${subpaths === 1 ? "" : "s"}`} />
        <Readout label="Length" value={length === null ? "…" : `${fmt(Math.round(length * 10) / 10)} units`} />
        <Readout label="Shortest absolute" value={`${absMin.length} chars`} />
        <Readout label="Shortest relative" value={`${relMin.length} chars`} />
        <Readout label="As written" value={`${text.length} chars`} live />
      </div>
    </div>
  );
}
