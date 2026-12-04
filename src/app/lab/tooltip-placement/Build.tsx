"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { clamp } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import { outsideStrips, place, vertical, type Overflow, type Rect, type Side } from "./place";

/** The anchor's size in CSS pixels (matches its classes). */
const AW = 84;
const AH = 30;
const ARROW_PAD = 12;

/** Sample data: the tooltip's text. */
const TEXTS = {
  long: "Revision C, issued for review. Drawn at 1:100 on sheet A2.",
  short: "Revision C",
} as const;
type TextKey = keyof typeof TEXTS;

const sideOptions = [
  { value: "top", label: "Top" },
  { value: "right", label: "Right" },
  { value: "bottom", label: "Bottom" },
  { value: "left", label: "Left" },
] as const satisfies readonly { value: Side; label: string }[];
const textOptions = [
  { value: "long", label: "A sentence" },
  { value: "short", label: "Two words" },
] as const satisfies readonly { value: TextKey; label: string }[];

const SIDES: Side[] = ["top", "right", "bottom", "left"];
const over = (o: Overflow) =>
  SIDES.filter((s) => o[s] > 0.5)
    .map((s) => `${s} ${Math.round(o[s])}`)
    .join(" · ");
/** Rounded by size, then signed, so a shift reads as the overflow it cancels (25.5 is "−26", not "−25"). */
const signed = (n: number) => {
  const r = Math.round(Math.abs(n));
  return r === 0 ? "0" : `${n > 0 ? "+" : "−"}${r}`;
};

export default function Build() {
  const [side, setSide] = useState<Side>("top");
  const [flip, setFlip] = useState(true);
  const [shift, setShift] = useState(true);
  const [padding, setPadding] = useState(8);
  const [offset, setOffset] = useState(8);
  const [text, setText] = useState<TextKey>("long");
  const [stageSize, setStageSize] = useState<{ w: number; h: number } | null>(null);
  const [tip, setTip] = useState<{ w: number; h: number } | null>(null);
  /** The anchor's centre as fractions of the box. */
  const [pos, setPos] = useState<{ fx: number; fy: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  const id = useId();
  const stage = useRef<HTMLDivElement>(null);
  const tipEl = useRef<HTMLDivElement>(null);
  const grab = useRef({ dx: 0, dy: 0 });

  // the stage's margin around the box leaves room to draw what sticks out
  const M = stageSize && stageSize.w < 520 ? 28 : 48;
  const box = stageSize ? { w: stageSize.w - 2 * M, h: stageSize.h - 2 * M } : null;

  useEffect(() => {
    const el = stage.current;
    const t = tipEl.current;
    if (!el || !t) return;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      // hidden (a zero box): keep the last measurement
      if (w < 2 || h < 2) return;
      setStageSize((s) => (s && s.w === w && s.h === h ? s : { w, h }));
      const tw = t.offsetWidth;
      const th = t.offsetHeight;
      setTip((s) => (s && s.w === tw && s.h === th ? s : { w: tw, h: th }));
      // first measure: start near the top right corner, where both rules have work to do. Wait until the
      // tooltip has taken its final width (its max width follows the box), then put the anchor just low
      // enough that the preferred place, above it, still fits on the stage and its overflow can be seen
      const m = w < 520 ? 28 : 48;
      const bw = w - 2 * m;
      if (tw > Math.min(240, Math.round(bw * 0.62)) + 1) return;
      const top = clamp(th + 12 - m, 14, h - 2 * m - AH - 2 * th - 24);
      setPos((p) => p ?? { fx: (bw - (w < 520 ? AW / 2 + 12 : 90)) / bw, fy: (top + AH / 2) / (h - 2 * m) });
    });
    ro.observe(el);
    ro.observe(t);
    return () => ro.disconnect();
  }, []);

  const anchor: Rect | null = box && pos ? { x: pos.fx * box.w - AW / 2, y: pos.fy * box.h - AH / 2, w: AW, h: AH } : null;
  const result = box && anchor && tip ? place({ box, padding, anchor, tip, side, offset, flip, shift, arrowPad: ARROW_PAD }) : null;

  const moveTo = (cx: number, cy: number) => {
    if (!box) return;
    setPos({ fx: clamp(cx, AW / 2, box.w - AW / 2) / box.w, fy: clamp(cy, AH / 2, box.h - AH / 2) / box.h });
  };

  const onDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || !anchor || !stage.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const r = stage.current.getBoundingClientRect();
    grab.current = { dx: e.clientX - r.left - M - (anchor.x + AW / 2), dy: e.clientY - r.top - M - (anchor.y + AH / 2) };
    setDragging(true);
  };
  const onMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (!dragging || !stage.current) return;
    const r = stage.current.getBoundingClientRect();
    moveTo(e.clientX - r.left - M - grab.current.dx, e.clientY - r.top - M - grab.current.dy);
  };
  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!anchor) return;
    const step = e.shiftKey ? 20 : 4;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d) return;
    e.preventDefault();
    moveTo(anchor.x + AW / 2 + d[0]!, anchor.y + AH / 2 + d[1]!);
  };

  // the words for the readouts and the stage's description
  const placement = result ? `${result.side}${result.flipped ? `, flipped from ${side}` : ""}` : "…";
  const prefOver = result ? over(result.preferredOverflow) || "none" : "…";
  const shiftText = result ? `${vertical(result.side) ? "x" : "y"} ${signed(result.shiftBy)} px${result.limited ? ", limited by the arrow" : ""}` : "…";
  const arrowText = result ? `${Math.round(result.arrow)} of ${Math.round(vertical(result.side) ? result.final.w : result.final.h)} px` : "…";
  const residual = result ? over(result.finalOverflow) : "";

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div ref={stage} className="relative h-[clamp(22rem,52vw,32rem)] w-full touch-none overflow-hidden select-none">
          {box && result && anchor ? <Drawing M={M} box={box} padding={padding} r={result} anchor={anchor} requested={side} /> : null}

          {anchor ? (
            <button
              type="button"
              aria-describedby={`${id}-tip`}
              aria-label={`Anchor at ${Math.round(anchor.x + AW / 2)}, ${Math.round(anchor.y + AH / 2)}. Arrow keys move it, Shift for larger steps.`}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={() => setDragging(false)}
              onPointerCancel={() => setDragging(false)}
              onKeyDown={onKey}
              className={`t-meta absolute z-10 grid place-items-center border bg-paper ${
                dragging ? "cursor-grabbing border-mark text-mark" : "cursor-grab border-ink text-ink"
              }`}
              style={{ left: M + anchor.x, top: M + anchor.y, width: AW, height: AH }}
            >
              Anchor
            </button>
          ) : null}

          <div
            ref={tipEl}
            id={`${id}-tip`}
            role="tooltip"
            className="t-mono absolute z-20 w-max border border-ink bg-paper px-2.5 py-1.5 text-[0.8125rem] leading-snug text-ink"
            style={{
              left: result ? M + result.final.x : 0,
              top: result ? M + result.final.y : 0,
              maxWidth: box ? Math.min(240, Math.round(box.w * 0.62)) : 240,
              visibility: result ? "visible" : "hidden",
            }}
          >
            {TEXTS[text]}
            {result ? <Arrow side={result.side} at={result.arrow} /> : null}
          </div>
          {/* what still sticks out after both rules, drawn over the tooltip so its own paper does not hide it */}
          {box && result ? <Residual M={M} box={box} padding={padding} final={result.final} /> : null}
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Sample text · Solid box: the boundary · Dashed: its padding · Hatched: what would stick out · Dimensions in CSS pixels
        </figcaption>
      </figure>

      <Controls label="Placement rules">
        <Select label="Preferred side" value={side} options={sideOptions} onChange={setSide} />
        <Button pressed={flip} onClick={() => setFlip((f) => !f)}>
          Flip
        </Button>
        <Button pressed={shift} onClick={() => setShift((s) => !s)}>
          Shift
        </Button>
        <Slider label="Padding" value={padding} min={0} max={32} onChange={setPadding} format={(v) => `${v} px`} />
        <Slider label="Offset" value={offset} min={0} max={24} onChange={setOffset} format={(v) => `${v} px`} />
        <Select label="Text" value={text} options={textOptions} onChange={setText} />
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Placed" value={placement} live />
        <Readout label="Preferred overflows" value={prefOver} />
        <Readout label="Shift" value={shiftText} />
        <Readout label={residual ? "Still outside" : "Arrow at"} value={residual || arrowText} />
      </div>

      <Hint>Drag the anchor · or focus it and use the arrow keys (Shift for 20 px steps)</Hint>
    </div>
  );
}

/** The arrow: a small square turned 45 degrees, half of it outside the tooltip's edge. */
function Arrow({ side, at }: { side: Side; at: number }) {
  const s = 9;
  // absolute offsets start inside the tooltip's 1 px border; `at` is measured from its outer edge
  const c = at - s / 2 - 1;
  const pos: CSSProperties =
    side === "top"
      ? { left: c, bottom: -s / 2 - 0.5 }
      : side === "bottom"
        ? { left: c, top: -s / 2 - 0.5 }
        : side === "left"
          ? { top: c, right: -s / 2 - 0.5 }
          : { top: c, left: -s / 2 - 0.5 };
  // the two borders that face the anchor
  const edges = { top: "border-b border-r", bottom: "border-t border-l", left: "border-t border-r", right: "border-b border-l" }[side];
  return <span aria-hidden="true" className={`absolute rotate-45 border-ink bg-paper ${edges}`} style={{ ...pos, width: s, height: s }} />;
}

/** The construction: boundary, padding, the placements tried, the flip and the shift, all to scale. */
function Drawing({
  M,
  box,
  padding: p,
  r,
  anchor,
  requested,
}: {
  M: number;
  box: { w: number; h: number };
  padding: number;
  r: ReturnType<typeof place>;
  anchor: Rect;
  requested: Side;
}) {
  const hatch = useId();
  const head = useId();
  const centre = (q: Rect) => ({ x: q.x + q.w / 2, y: q.y + q.h / 2 });
  const moved = r.flipped || Math.abs(r.shiftBy) > 0.5;
  const strips = (q: Rect) => outsideStrips(q, box, p).map((s, i) => <rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} fill={`url(#${hatch})`} />);

  // the flip: a curved arrow from the preferred place to the chosen one, bowing towards the box's middle
  let flipPath: { d: string; lx: number; ly: number } | null = null;
  if (r.flipped) {
    // a short arc around the anchor, from the preferred side's inner edge to the chosen side's
    const ac = centre(anchor);
    const v = vertical(r.side);
    const bow = v ? (ac.x > box.w / 2 ? -1 : 1) : ac.y > box.h / 2 ? -1 : 1;
    const P = r.preferred;
    const U = r.unshifted;
    if (v) {
      const x = ac.x + bow * (anchor.w / 2 + 16);
      const y1 = r.side === "bottom" ? P.y + P.h : P.y;
      const y2 = r.side === "bottom" ? U.y - 1 : U.y + U.h + 1;
      flipPath = { d: `M ${x} ${y1} Q ${x + bow * 22} ${(y1 + y2) / 2} ${x} ${y2}`, lx: x + bow * 22, ly: (y1 + y2) / 2 };
    } else {
      const y = ac.y + bow * (anchor.h / 2 + 14);
      const x1 = r.side === "right" ? P.x + P.w : P.x;
      const x2 = r.side === "right" ? U.x - 1 : U.x + U.w + 1;
      flipPath = { d: `M ${x1} ${y} Q ${(x1 + x2) / 2} ${y + bow * 22} ${x2} ${y}`, lx: (x1 + x2) / 2, ly: y + bow * 22 };
    }
  }

  // the shift: a dimension along the edge, on the side away from the anchor
  let dim: { x1: number; y1: number; x2: number; y2: number; lx: number; ly: number; text: string; v: boolean } | null = null;
  if (Math.abs(r.shiftBy) > 0.5) {
    const v = vertical(r.side);
    const u = r.unshifted;
    const f = r.final;
    if (v) {
      const far = r.side === "bottom" ? f.y + f.h + 12 : f.y - 12;
      const y = clamp(far, -M + 8, box.h + M - 8);
      const x1 = u.x + u.w / 2;
      const x2 = f.x + f.w / 2;
      dim = { x1, y1: y, x2, y2: y, lx: (x1 + x2) / 2, ly: y + (r.side === "bottom" ? 13 : -6), text: `SHIFT ${signed(r.shiftBy)}`, v };
    } else {
      const far = r.side === "right" ? f.x + f.w + 12 : f.x - 12;
      const x = clamp(far, -M + 8, box.w + M - 8);
      const y1 = u.y + u.h / 2;
      const y2 = f.y + f.h / 2;
      dim = { x1: x, y1, x2: x, y2, lx: x + (r.side === "right" ? 6 : -6), ly: (y1 + y2) / 2 + 3, text: `SHIFT ${signed(r.shiftBy)}`, v };
    }
  }

  const label = (q: Rect, text: string, key: string) => (
    <text key={key} x={Math.max(q.x, -M + 4) + 5} y={Math.max(q.y, -M + 2) + 12} className="fill-ink-3 font-mono text-[10px]">
      {text}
    </text>
  );

  return (
    <svg className="absolute inset-0 h-full w-full" aria-hidden="true">
      <defs>
        <pattern id={hatch} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="5" stroke="var(--mark)" strokeWidth="1" />
        </pattern>
        <marker id={head} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path d="M 0 0.5 L 7 4 L 0 7.5" fill="none" stroke="var(--mark)" strokeWidth="1" />
        </marker>
      </defs>
      <g transform={`translate(${M} ${M})`}>
        {/* the boundary and its padding */}
        <rect x={-0.5} y={-0.5} width={box.w + 1} height={box.h + 1} fill="var(--paper)" stroke="var(--ink-2)" strokeWidth="1" />
        {p > 0 ? (
          <rect x={p + 0.5} y={p + 0.5} width={box.w - 2 * p - 1} height={box.h - 2 * p - 1} fill="none" stroke="var(--rule-strong)" strokeDasharray="4 3" />
        ) : null}
        <text x={Math.max(p, 4) + 6} y={box.h - Math.max(p, 4) - 7} className="fill-ink-3 font-mono text-[10px]">
          BOUNDARY {Math.round(box.w)} × {Math.round(box.h)} · PADDING {p}
        </text>

        {/* the anchor's centre lines, which the tooltip is centred on */}
        <line
          x1={vertical(r.side) ? anchor.x + anchor.w / 2 : 0}
          y1={vertical(r.side) ? 0 : anchor.y + anchor.h / 2}
          x2={vertical(r.side) ? anchor.x + anchor.w / 2 : box.w}
          y2={vertical(r.side) ? box.h : anchor.y + anchor.h / 2}
          stroke="var(--rule)"
          strokeDasharray="2 3"
        />

        {/* the preferred place, when it was not used as it is */}
        {moved ? (
          <g>
            {strips(r.preferred)}
            <rect
              x={r.preferred.x + 0.5}
              y={r.preferred.y + 0.5}
              width={r.preferred.w - 1}
              height={r.preferred.h - 1}
              fill="none"
              stroke="var(--ink-3)"
              strokeDasharray="4 3"
            />
            {label(r.preferred, `PREFERRED ${requested.toUpperCase()}`, "pl")}
          </g>
        ) : null}
        {/* the opposite side, when flip tried it and kept the preferred one */}
        {r.tried && !r.flipped ? (
          <g>
            {strips(r.tried.rect)}
            <rect
              x={r.tried.rect.x + 0.5}
              y={r.tried.rect.y + 0.5}
              width={r.tried.rect.w - 1}
              height={r.tried.rect.h - 1}
              fill="none"
              stroke="var(--ink-3)"
              strokeDasharray="1 3"
            />
            {label(r.tried.rect, `TRIED ${r.tried.side.toUpperCase()}, WORSE`, "tl")}
          </g>
        ) : null}
        {/* flipped and then shifted: the stop in between */}
        {r.flipped && Math.abs(r.shiftBy) > 0.5 ? (
          <g>
            {strips(r.unshifted)}
            <rect
              x={r.unshifted.x + 0.5}
              y={r.unshifted.y + 0.5}
              width={r.unshifted.w - 1}
              height={r.unshifted.h - 1}
              fill="none"
              stroke="var(--ink-3)"
              strokeDasharray="2 2"
            />
          </g>
        ) : null}

        {flipPath ? (
          <g>
            <path d={flipPath.d} fill="none" stroke="var(--mark)" markerEnd={`url(#${head})`} />
            <text
              x={flipPath.lx}
              y={flipPath.ly}
              textAnchor="middle"
              dominantBaseline="middle"
              className="fill-mark font-mono text-[10px]"
              stroke="var(--paper)"
              strokeWidth="3"
              paintOrder="stroke"
            >
              FLIP
            </text>
          </g>
        ) : null}
        {dim ? (
          <g stroke="var(--mark)">
            <line x1={dim.x1} y1={dim.y1} x2={dim.x2} y2={dim.y2} markerEnd={`url(#${head})`} />
            {dim.v ? <line x1={dim.x1} y1={dim.y1 - 4} x2={dim.x1} y2={dim.y1 + 4} /> : <line x1={dim.x1 - 4} y1={dim.y1} x2={dim.x1 + 4} y2={dim.y1} />}
            <text
              x={dim.lx}
              y={dim.ly}
              textAnchor={dim.v ? "middle" : r.side === "right" ? "start" : "end"}
              className="fill-mark font-mono text-[10px]"
              stroke="var(--paper)"
              strokeWidth="3"
              paintOrder="stroke"
            >
              {dim.text}
            </text>
          </g>
        ) : null}
      </g>
    </svg>
  );
}

/** The part of the placed tooltip outside the padded box, hatched on a layer above it. */
function Residual({ M, box, padding, final }: { M: number; box: { w: number; h: number }; padding: number; final: Rect }) {
  const hatch = useId();
  const parts = outsideStrips(final, box, padding);
  if (!parts.length) return null;
  return (
    <svg className="pointer-events-none absolute inset-0 z-30 h-full w-full" aria-hidden="true">
      <defs>
        <pattern id={hatch} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="5" stroke="var(--mark)" strokeWidth="1" opacity="0.7" />
        </pattern>
      </defs>
      <g transform={`translate(${M} ${M})`}>
        {parts.map((q, i) => (
          <rect key={i} x={q.x} y={q.y} width={q.w} height={q.h} fill={`url(#${hatch})`} />
        ))}
      </g>
    </svg>
  );
}
