"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { clamp, useCanvasSize, useTokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";

const LO = 45;
const HI = 75;
const SCALE = 150; // the chart's full width, in characters
const MIN_W = 120;

type Face = "serif" | "mono";
const faces = [
  { value: "serif", label: "Serif (Newsreader)" },
  { value: "mono", label: "Mono (Plex Mono)" },
] as const satisfies readonly { value: Face; label: string }[];

const SAMPLE = [
  "Measure is the length of a line of text. Typographers count it in characters, spaces included, because the eye reads along characters, not pixels or ems. A line that runs too long makes the sweep back to the start of the next one hard to aim, and the reader lands on the wrong line. A line that is too short breaks the sentence into scraps and sends the eye back and forth more often than it reads.",
  "The usual advice for a single column of body text is somewhere between 45 and 75 characters a line, with 66 often given as the ideal. It comes from print, and it is a starting point rather than a law, but it holds up on screens.",
  "Pixels do not tell you the measure, because the same width holds more characters at a smaller size or in a narrower face. Even the ch unit misleads: one ch is the width of the digit zero, and in a text face the average character is narrower than that. Drag the edge of this column and watch the counts in the margin.",
];

type LineInfo = { y: number; h: number; chars: number; last: boolean };
type Reading = { lines: LineInfo[]; width: number; ch: number; colLeft: number; stageW: number; stageH: number; inner: number };

/** Each line's character count, from the line every word's first client rect lands on. */
function readLines(col: HTMLElement, origin: DOMRect, range: Range): LineInfo[] {
  const out: LineInfo[] = [];
  for (const p of col.querySelectorAll("p")) {
    const node = p.firstChild;
    if (!node || node.nodeType !== Node.TEXT_NODE) continue;
    const text = node.textContent ?? "";
    const lines: { top: number; bottom: number; start: number; end: number }[] = [];
    for (const m of text.matchAll(/\S+/g)) {
      const start = m.index;
      const end = start + m[0].length;
      range.setStart(node, start);
      range.setEnd(node, end);
      const r = range.getClientRects()[0];
      if (!r) continue;
      const cur = lines[lines.length - 1];
      if (cur && Math.abs(r.top - cur.top) < r.height / 2) {
        cur.end = end;
        cur.bottom = Math.max(cur.bottom, r.bottom);
      } else lines.push({ top: r.top, bottom: r.bottom, start, end });
    }
    lines.forEach((l, i) =>
      out.push({ y: l.top - origin.top, h: l.bottom - l.top, chars: l.end - l.start, last: i === lines.length - 1 }),
    );
  }
  return out;
}

export default function Build() {
  // null: the column is set to 66ch in CSS; a number: pixels, after a drag or the slider
  const [width, setWidth] = useState<number | null>(null);
  const [fs, setFs] = useState(17);
  const [face, setFace] = useState<Face>("serif");
  const [reading, setReading] = useState<Reading | null>(null);
  const tokens = useTokens();
  const stage = useRef<HTMLDivElement>(null);
  const col = useRef<HTMLDivElement>(null);
  const zeros = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);

  const maxW = reading ? Math.max(MIN_W, Math.floor(reading.inner - (reading.inner < 480 ? 40 : Math.min(300, reading.inner * 0.4)))) : 2000;
  const colWidth = width === null ? `min(66ch, ${maxW}px)` : `${clamp(width, MIN_W, maxW)}px`;

  useEffect(() => {
    const st = stage.current;
    const c = col.current;
    const z = zeros.current;
    if (!st || !c || !z) return;
    const range = document.createRange();
    let raf = 0;
    const schedule = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const o = st.getBoundingClientRect();
        const cs = getComputedStyle(st);
        const cr = c.getBoundingClientRect();
        setReading({
          lines: readLines(c, o, range),
          width: cr.width,
          ch: z.getBoundingClientRect().width / 10,
          colLeft: cr.left - o.left,
          stageW: o.width,
          stageH: o.height,
          inner: st.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0),
        });
      });
    };
    const ro = new ResizeObserver(schedule);
    ro.observe(st);
    ro.observe(c);
    document.fonts?.addEventListener("loadingdone", schedule);
    document.fonts?.ready.then(schedule);
    schedule();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.fonts?.removeEventListener("loadingdone", schedule);
    };
  }, [colWidth, fs, face]);

  // statistics, last lines of paragraphs left out
  const counted = reading?.lines.filter((l) => !l.last) ?? [];
  const counts = counted.map((l) => l.chars);
  const shortest = counts.length ? Math.min(...counts) : 0;
  const longest = counts.length ? Math.max(...counts) : 0;
  const average = counts.length ? counts.reduce((a, b) => a + b, 0) / counts.length : 0;
  const inBand = counts.filter((n) => n >= LO && n <= HI).length;
  const chWide = reading ? reading.width / reading.ch : 0;
  // on a narrow screen 66ch does not fit, and the column stops at the stage's edge
  const tooNarrow = !!reading && 66 * reading.ch > maxW + 0.5;

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!ctx || !size || !tokens || !reading) return;
    const { w, h, dpr } = size;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const right = reading.colLeft + reading.width;
    const countX = right + 14;
    const x0 = right + 52;
    const x1 = w - 20;
    const chart = x1 - x0 >= 90;
    const X = (n: number) => x0 + (Math.min(n, SCALE) / SCALE) * (x1 - x0);
    const top = 30;
    const bottom = h - 16;
    const snap = (v: number) => Math.round(v * dpr) / dpr + 0.5 / dpr;
    ctx.font = `10px ${tokens.mono}`;
    ctx.textBaseline = "alphabetic";

    // the column's width, dimensioned in the pencil above it
    const cx0 = reading.colLeft;
    const dy = snap(16);
    ctx.lineWidth = 1;
    ctx.strokeStyle = tokens.mark;
    ctx.beginPath();
    ctx.moveTo(cx0, dy);
    ctx.lineTo(right, dy);
    ctx.moveTo(snap(cx0), dy - 4);
    ctx.lineTo(snap(cx0), dy + 4);
    ctx.moveTo(snap(right) - 1, dy - 4);
    ctx.lineTo(snap(right) - 1, dy + 4);
    ctx.stroke();
    const dim = `${Math.round(reading.width)} PX · ${(reading.width / reading.ch).toFixed(1)} CH`;
    const dw = ctx.measureText(dim).width;
    ctx.fillStyle = tokens.paper2;
    ctx.fillRect((cx0 + right) / 2 - dw / 2 - 4, dy - 7, dw + 8, 13);
    ctx.fillStyle = tokens.mark;
    ctx.textAlign = "center";
    ctx.fillText(dim, (cx0 + right) / 2, dy + 3.5);

    ctx.fillStyle = tokens.ink3;
    ctx.textAlign = "left";
    ctx.fillText("CPL", countX, 22);

    if (chart) {
      // the comfortable band
      ctx.fillStyle = tokens.markSoft;
      ctx.fillRect(X(LO), top, X(HI) - X(LO), bottom - top);
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = tokens.mark;
      for (const n of [LO, HI]) {
        ctx.beginPath();
        ctx.moveTo(snap(X(n)), top);
        ctx.lineTo(snap(X(n)), bottom);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      // the axis along the top
      ctx.strokeStyle = tokens.ruleStrong;
      ctx.beginPath();
      ctx.moveTo(x0, snap(top));
      ctx.lineTo(x1, snap(top));
      for (let n = 0; n <= SCALE; n += 25) {
        ctx.moveTo(snap(X(n)), top - 4);
        ctx.lineTo(snap(X(n)), top);
      }
      ctx.stroke();
      ctx.textAlign = "center";
      for (let n = 0; n <= SCALE; n += 25) {
        if (Math.abs(n - LO) < 12 || Math.abs(n - HI) < 12) continue;
        ctx.fillStyle = tokens.ink3;
        ctx.fillText(String(n), X(n), 22);
      }
      ctx.fillStyle = tokens.mark;
      ctx.fillText(String(LO), X(LO), 22);
      ctx.fillText(String(HI), X(HI), 22);
    }

    for (const l of reading.lines) {
      const mid = l.y + l.h / 2;
      const out = l.chars < LO || l.chars > HI;
      const color = l.last ? tokens.ink3 : out ? tokens.mark : tokens.ink;
      ctx.fillStyle = color;
      ctx.textAlign = "left";
      ctx.fillText(String(l.chars), countX, mid + 3.5);
      if (!chart) continue;
      const bh = Math.max(3, Math.min(8, l.h * 0.35));
      const bw = X(l.chars) - x0;
      if (l.last) {
        ctx.strokeStyle = tokens.ink3;
        ctx.lineWidth = 1;
        ctx.strokeRect(x0 + 0.5, Math.round(mid - bh / 2) + 0.5, Math.max(0, bw - 1), bh - 1);
      } else {
        ctx.fillStyle = out ? tokens.mark : tokens.ink2;
        ctx.fillRect(x0, Math.round(mid - bh / 2), bw, bh);
      }
      if (l.chars > SCALE) {
        ctx.fillStyle = color;
        ctx.fillText("›", x1 + 4, mid + 3.5);
      }
    }
  }, [size, tokens, reading]);

  // the column's edge as a handle
  const drag = useRef<number | null>(null);
  const fromPointer = (clientX: number) => {
    const c = col.current;
    if (!c) return;
    setWidth(Math.round(clamp(clientX - c.getBoundingClientRect().left, MIN_W, maxW)));
  };
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    // no text selection starts in the sample while dragging
    e.preventDefault();
    drag.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus();
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current === e.pointerId) fromPointer(e.clientX);
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current === e.pointerId) drag.current = null;
  };
  const current = Math.round(reading?.width ?? 0);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 20 : 4;
    const next =
      e.key === "ArrowLeft" || e.key === "ArrowDown"
        ? current - step
        : e.key === "ArrowRight" || e.key === "ArrowUp"
          ? current + step
          : e.key === "Home"
            ? MIN_W
            : e.key === "End"
              ? maxW
              : null;
    if (next === null) return;
    e.preventDefault();
    setWidth(clamp(next, MIN_W, maxW));
  };

  const summary = reading
    ? `Characters per line at ${current} pixels wide: ${counts.length} lines counted, shortest ${shortest}, longest ${longest}, average ${average.toFixed(1)}; ${inBand} of ${counts.length} lines in the band from ${LO} to ${HI}.`
    : "Characters per line, measuring.";

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div ref={stage} className="relative px-4 pb-6 pt-10 sm:px-6">
          <canvas ref={canvas} className="pointer-events-none absolute inset-0 block h-full w-full" role="img" aria-label={summary} />
          {/* the font sits on the element that owns the width, so 66ch is the column's own ch */}
          <div className={`relative ${face === "mono" ? "font-mono" : "font-serif"}`} style={{ width: colWidth, fontSize: fs }}>
            <div ref={col} className="space-y-[1em] leading-[1.6] text-ink [hyphens:manual]">
              {SAMPLE.map((p) => (
                <p key={p}>{p}</p>
              ))}
              {/* ten zeros' worth of the ch unit, to read its width in this font */}
              <span ref={zeros} aria-hidden="true" className="pointer-events-none invisible absolute left-0 top-0 block w-[10ch]" />
            </div>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Column width in pixels"
              aria-valuenow={current}
              aria-valuemin={MIN_W}
              aria-valuemax={maxW}
              aria-valuetext={`${current} pixels, average ${average.toFixed(0)} characters a line`}
              tabIndex={0}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              onKeyDown={onKey}
              className="group absolute -bottom-2 -top-4 right-0 w-4 translate-x-1/2 cursor-col-resize touch-none"
            >
              <span aria-hidden="true" className="absolute inset-y-0 left-1/2 border-l border-(--rule-strong) group-hover:border-mark group-focus-visible:border-mark" />
              {/* the grip sits just outside the edge, so it never covers the text it measures */}
              <span aria-hidden="true" className="absolute left-1/2 top-1/2 ml-0.5 h-10 w-2 -translate-y-1/2 border border-(--rule-strong) bg-paper group-hover:border-mark group-focus-visible:border-mark" />
            </div>
          </div>
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3 sm:px-6">
          Sample text · characters per line, spaces included · band {LO} to {HI}
        </figcaption>
      </figure>

      <Controls label="Measure">
        <Slider label="Column width" value={current || MIN_W} min={MIN_W} max={maxW} onChange={setWidth} format={(v) => `${v} px`} />
        <Slider label="Font size" value={fs} min={12} max={24} onChange={setFs} format={(v) => `${v} px`} />
        <Select label="Typeface" value={face} options={faces} onChange={setFace} />
        <Button pressed={width === null && !tooNarrow} disabled={tooNarrow} onClick={() => setWidth(null)}>
          Width 66ch
        </Button>
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6">
        <Readout label="Width" value={reading ? `${current} px · ${chWide.toFixed(1)} ch` : "..."} />
        <Readout label="Characters per ch" value={reading && chWide ? (average / chWide).toFixed(2) : "..."} />
        <Readout label="Shortest" value={reading ? shortest : "..."} />
        <Readout label="Longest" value={reading ? longest : "..."} />
        <Readout label="Average" value={reading ? average.toFixed(1) : "..."} />
        <Readout label="In the band" value={reading ? `${inBand} of ${counts.length}` : "..."} />
      </div>
      <Hint>
        Hollow bars are the last lines of paragraphs: shown, not counted. The pencil marks lines outside {LO} to {HI}.
        {tooNarrow ? " This screen is narrower than 66ch at this size: try a smaller font." : ""}
      </Hint>
    </div>
  );
}
