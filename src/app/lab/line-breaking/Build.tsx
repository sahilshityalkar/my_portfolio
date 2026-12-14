"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { clamp, useCanvasSize, useTokens, type CanvasSize, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Slider } from "@/lab/ui";
import { greedy, totalFit, type Metrics, type Result } from "./engine";

const SAMPLE =
  "A line breaker decides where each line of a paragraph ends. The simplest one fills a line with as many words as fit and moves on without looking back. It is fast, and it is what browsers do. The trouble shows up later: a line that took one word too many leaves the next one short, and when the text is justified that short line has to be stretched, opening wide gaps between its words. Knuth and Plass treat the paragraph as a whole. They weigh every way of breaking it, score each line by how far its spaces must stretch or shrink, and keep the set of breaks with the lowest total, so that a slightly worse line here can save a much worse one three lines later.";

const FS = 17; // px, the text size on both stages
const LH = 26; // px, the line height
const PAD = { l: 16, t: 34, b: 14 };
// lines the sample takes at the default width, by viewport (narrow columns clamp
// the width and take more lines), measured on the production build
const RESERVE = (
  [
    [Infinity, 13],
    [440, 15],
    [400, 17],
    [370, 20],
    [340, 23],
  ] as const
)
  .map(([vw, n]) => {
    const rule = `.lb-canvas{height:${PAD.t + n * LH + PAD.b}px}`;
    return vw === Infinity ? rule : `@media (max-width:${vw}px){${rule}}`;
  })
  .join("");
const MARGIN = 56; // the badness column
const MIN_W = 200;

const fmt = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

function drawStage(
  ctx: CanvasRenderingContext2D,
  size: CanvasSize,
  t: Tokens,
  words: string[],
  m: Metrics,
  r: Result,
  width: number,
  spaces: boolean,
) {
  const { w, h, dpr } = size;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  // the measure and its badness column, centred on the stage
  const x0 = Math.max(PAD.l, Math.round((w - width - MARGIN) / 2));
  const x1 = x0 + width;
  const snap = (v: number) => (Math.round(v * dpr) + 0.5) / dpr;
  const bottom = PAD.t + r.lines.length * LH;

  // the measure: its two edges and a dimension above
  ctx.lineWidth = 1;
  ctx.strokeStyle = t.ruleStrong;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(snap(x0), PAD.t - 6);
  ctx.lineTo(snap(x0), bottom + 4);
  ctx.moveTo(snap(x1), PAD.t - 6);
  ctx.lineTo(snap(x1), bottom + 4);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = t.mark;
  ctx.beginPath();
  const dy = snap(14);
  ctx.moveTo(x0, dy);
  ctx.lineTo(x1, dy);
  ctx.moveTo(snap(x0), dy - 4);
  ctx.lineTo(snap(x0), dy + 4);
  ctx.moveTo(snap(x1), dy - 4);
  ctx.lineTo(snap(x1), dy + 4);
  ctx.stroke();
  ctx.font = `10px ${t.mono}`;
  const dim = `${Math.round(width)} PX`;
  const dw = ctx.measureText(dim).width;
  ctx.fillStyle = t.paper2;
  ctx.fillRect((x0 + x1) / 2 - dw / 2 - 4, dy - 7, dw + 8, 13);
  ctx.fillStyle = t.mark;
  ctx.textAlign = "center";
  ctx.fillText(dim, (x0 + x1) / 2, dy + 3.5);
  ctx.textAlign = "right";
  ctx.fillStyle = t.ink3;
  const mx = Math.min(w - 10, x1 + MARGIN - 4); // the badness column's right edge
  const head = mx - x1 - ctx.measureText("BADNESS").width >= 10 ? "BADNESS" : "BAD.";
  ctx.fillText(head, mx, dy + 3.5);

  r.lines.forEach((l, i) => {
    const top = PAD.t + i * LH;
    const base = top + 18;
    const last = i === r.lines.length - 1;
    const gaps = l.to - l.from - 1;
    // the space each gap gets once the line is set to the measure
    const gap = last && l.natural <= width ? m.space : gaps > 0 ? (width - (l.natural - gaps * m.space)) / gaps : 0;
    let x = x0;
    for (let k = l.from; k < l.to; k++) {
      ctx.fillStyle = t.ink;
      ctx.textAlign = "left";
      ctx.font = `${FS}px ${t.serif}`;
      ctx.fillText(words[k]!, x, base);
      x += m.words[k]!;
      if (k < l.to - 1) {
        if (spaces) {
          ctx.fillStyle = l.badness >= 100 && !last ? t.mark : t.markSoft;
          ctx.globalAlpha = l.badness >= 100 && !last ? 0.28 : 1;
          ctx.fillRect(x + 1, top + 6, Math.max(0, gap - 2), 15);
          ctx.globalAlpha = 1;
        }
        x += gap;
      }
    }
    ctx.font = `10px ${t.mono}`;
    ctx.textAlign = "right";
    ctx.fillStyle = last ? t.ink3 : l.badness >= 100 ? t.mark : t.ink2;
    const label = last ? "LAST" : l.badness >= 10000 ? "10 000" : fmt(l.badness);
    ctx.fillText(label, mx, base - 3);
  });
}

function Stage({
  title,
  words,
  m,
  r,
  width,
  spaces,
  tokens,
  rows,
}: {
  title: string;
  words: string[];
  m: Metrics | null;
  r: Result | null;
  width: number;
  spaces: boolean;
  tokens: Tokens | null;
  rows: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !size || !tokens || !m || !r) return;
    drawStage(ctx, size, tokens, words, m, r, width, spaces);
  }, [size, tokens, words, m, r, width, spaces]);
  const body = r?.lines.slice(0, -1) ?? [];
  return (
    <figure className="border border-rule bg-paper-2">
      <style>{RESERVE}</style>
      <figcaption className="t-meta border-b border-rule px-4 py-3 text-ink-3">{title}</figcaption>
      <canvas
        ref={canvas}
        className="lb-canvas block w-full"
        // until the paragraph is set, the height a column this wide needs
        // (RESERVE below), so the readouts under it do not move
        style={{ height: r ? PAD.t + rows * LH + PAD.b : undefined }}
        role="img"
        aria-label={
          r
            ? `${title}: the sample paragraph justified to ${Math.round(width)} pixels in ${r.lines.length} lines. Badness of each line but the last: ${body.map((l) => l.badness).join(", ")}.`
            : `${title}: measuring the sample paragraph.`
        }
      />
      <div className="grid grid-cols-3 gap-4 border-t border-rule px-4 py-3">
        <Readout label="Lines" value={r ? r.lines.length : "..."} />
        <Readout label="Worst line" value={r ? fmt(r.worst) : "..."} />
        <Readout label="Demerits" value={r ? fmt(r.demerits) : "..."} />
      </div>
    </figure>
  );
}

export default function Build() {
  const tokens = useTokens();
  const [width, setWidth] = useState(380);
  const [spaces, setSpaces] = useState(true);
  const [stageW, setStageW] = useState<number | null>(null);
  const [fontsReady, setFontsReady] = useState(false);
  const words = useMemo(() => SAMPLE.split(" "), []);
  const grid = useRef<HTMLDivElement>(null);

  // the stage's width bounds the slider; read in the observer's callback, never during render
  useEffect(() => {
    const el = grid.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const c = el.querySelector("canvas");
      if (c) setStageW(Math.round(c.getBoundingClientRect().width));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    let live = true;
    document.fonts?.ready.then(() => live && setFontsReady(true));
    return () => {
      live = false;
    };
  }, []);

  // word and space widths, from the canvas's own text metrics in the stage font
  const metrics = useMemo<Metrics | null>(() => {
    if (!tokens || !fontsReady) return null;
    const ctx = document.createElement("canvas").getContext("2d");
    if (!ctx) return null;
    ctx.font = `${FS}px ${tokens.serif}`;
    return { words: words.map((w) => ctx.measureText(w).width), space: ctx.measureText(" ").width };
  }, [tokens, fontsReady, words]);

  const maxW = stageW ? Math.max(MIN_W, Math.floor(stageW - PAD.l - MARGIN)) : 600;
  const w = clamp(width, MIN_W, maxW);
  const g = useMemo(() => (metrics ? greedy(metrics, w) : null), [metrics, w]);
  const k = useMemo(() => (metrics ? totalFit(metrics, w) : null), [metrics, w]);
  const rows = Math.max(g?.lines.length ?? 12, k?.lines.length ?? 12);

  return (
    <div className="space-y-8">
      <div ref={grid} className="grid gap-6 lg:grid-cols-2">
        <Stage title="Greedy · first fit" words={words} m={metrics} r={g} width={w} spaces={spaces} tokens={tokens} rows={rows} />
        <Stage title="Knuth and Plass · total fit" words={words} m={metrics} r={k} width={w} spaces={spaces} tokens={tokens} rows={rows} />
      </div>

      <Controls label="Line breaking">
        <Slider label="Width" value={w} min={MIN_W} max={maxW} onChange={setWidth} format={(v) => `${v} px`} width="w-56" />
        <Button pressed={spaces} onClick={() => setSpaces((s) => !s)}>
          Show spaces
        </Button>
      </Controls>

      <Hint>
        Badness is 100 × |r|³, where r is how far a line&apos;s spaces stretch or shrink against what they can. Pencil marks lines of 100 or more.
      </Hint>
    </div>
  );
}
