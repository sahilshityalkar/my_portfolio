"use client";

import { memo, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { clamp, useCanvasSize, useTokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Slider } from "@/lab/ui";
import { draw, type Layers } from "./draw";
import { measure, type Model } from "./measure";

const MIN = 30;
const MAX = 70;

/** Enter would split a block into new elements; the sample keeps one paragraph per block. */
const noEnter = (e: KeyboardEvent) => {
  if (e.key === "Enter") e.preventDefault();
};

/** One editable block of sample text. React renders it once; after that the text is the visitor's. */
function Text({ id, label, className, children }: { id: string; label: string; className: string; children: string }) {
  return (
    <p
      data-block={id}
      data-label={label}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      spellCheck={false}
      role="textbox"
      aria-label={`${label}, editable sample text`}
      onKeyDown={noEnter}
      className={`min-h-[1lh] cursor-text outline-offset-2 ${className}`}
    >
      {children}
    </p>
  );
}

/* The sample's content, in pieces memoised with no props, so a re-render of the page never touches edited text. */
const Header = memo(function Header() {
  return (
    <header data-box="header" data-label="Header">
      <Text id="kicker" label="Kicker" className="t-meta text-mark">
        Field notes · No. 3
      </Text>
      <Text id="headline" label="Headline" className="mt-2 font-serif text-[1.45rem] leading-[1.15] tracking-[-0.01em] text-ink sm:text-[1.7rem]">
        A page is a drawing before it is a page
      </Text>
    </header>
  );
});

const Column1 = memo(function Column1() {
  return (
    <div data-box="col1" data-label="Col 1">
      <Text id="p1" label="Paragraph 1" className="text-[0.9375rem] leading-[1.6] text-ink-2">
        The browser lays this page out from boxes. Each block takes its width from its column, then its text is broken into line boxes, one per line, each as tall as the line height.
      </Text>
      <Text id="p2" label="Paragraph 2" className="mt-4 text-[0.9375rem] leading-[1.6] text-ink-2">
        Type a few words here and watch the drawing: a new line box appears the moment a word no longer fits.
      </Text>
    </div>
  );
});

const Column2 = memo(function Column2() {
  return (
    <div data-box="col2" data-label="Col 2">
      <Text id="p3" label="Paragraph 3" className="text-[0.9375rem] leading-[1.6] text-ink-2">
        Drag the split between the columns. Every number in the drawing is read back from the page, not worked out from the CSS.
      </Text>
      <aside data-box="card" data-label="Card" className="mt-4 border border-(--rule-strong) p-3.5">
        <Text id="card-label" label="Card label" className="t-meta text-ink-3">
          Note
        </Text>
        <Text id="card-text" label="Card text" className="mt-1.5 text-[0.875rem] leading-[1.5] text-ink">
          The baseline is not the bottom of the line box: half the leading and the descent sit under it.
        </Text>
      </aside>
    </div>
  );
});

export default function Build() {
  const [split, setSplit] = useState(56);
  const [layers, setLayers] = useState<Layers>({ boxes: true, spacing: true, lines: true, baselines: true });
  const [active, setActive] = useState<string | null>("p1");
  const [model, setModel] = useState<Model | null>(null);
  const [version, setVersion] = useState(0);
  const tokens = useTokens();
  const sheet = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);

  // measure on the next frame after anything that can move a box
  useEffect(() => {
    const el = sheet.current;
    if (!el) return;
    const range = document.createRange();
    let raf = 0;
    const schedule = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        setModel(measure(el, range));
      });
    };
    const ro = new ResizeObserver(schedule);
    ro.observe(el);
    el.querySelectorAll("[data-box], [data-block]").forEach((b) => ro.observe(b));
    const mo = new MutationObserver(schedule);
    mo.observe(el, { subtree: true, childList: true, characterData: true });
    document.fonts?.addEventListener("loadingdone", schedule);
    document.fonts?.ready.then(schedule);
    schedule();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      mo.disconnect();
      document.fonts?.removeEventListener("loadingdone", schedule);
    };
  }, [version]);

  // the block holding the caret is the one drawn in the pencil
  useEffect(() => {
    const onSelection = () => {
      const node = document.getSelection()?.anchorNode;
      const el = node instanceof Element ? node : node?.parentElement;
      const block = el?.closest<HTMLElement>("[data-block]");
      if (block && sheet.current?.contains(block)) setActive(block.dataset.block ?? null);
    };
    document.addEventListener("selectionchange", onSelection);
    return () => document.removeEventListener("selectionchange", onSelection);
  }, []);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !size || !tokens || !model) return;
    draw(ctx, model, tokens, size, layers, active);
  }, [model, size, tokens, layers, active]);

  // the split handle
  const grid = () => sheet.current?.querySelector<HTMLElement>("[data-box=grid]");
  const drag = useRef<{ id: number } | null>(null);
  const toSplit = (clientX: number) => {
    const g = grid();
    if (!g) return;
    const r = g.getBoundingClientRect();
    setSplit(Math.round(clamp(((clientX - r.left) / r.width) * 100, MIN, MAX)));
  };
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    // no text selection starts in the editable blocks while dragging
    e.preventDefault();
    drag.current = { id: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus();
    toSplit(e.clientX);
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id === e.pointerId) toSplit(e.clientX);
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id === e.pointerId) drag.current = null;
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 5 : 1;
    const next =
      e.key === "ArrowLeft" || e.key === "ArrowDown"
        ? split - step
        : e.key === "ArrowRight" || e.key === "ArrowUp"
          ? split + step
          : e.key === "Home"
            ? MIN
            : e.key === "End"
              ? MAX
              : null;
    if (next === null) return;
    e.preventDefault();
    setSplit(clamp(next, MIN, MAX));
  };

  const toggle = (k: keyof Layers) => setLayers((l) => ({ ...l, [k]: !l[k] }));
  const reset = () => {
    setVersion((v) => v + 1);
    setActive("p1");
  };

  const cols = model?.boxes.filter((b) => b.id.startsWith("col")).sort((a, b) => a.rect.x - b.rect.x) ?? [];
  const gap = model?.spaces.find((s) => s.axis === "x");
  const lineCount = model?.blocks.reduce((n, b) => n + b.lines.length, 0) ?? 0;
  const block = model?.blocks.find((b) => b.id === active);
  const r = (v: number | undefined) => (v === undefined ? "..." : String(Math.round(v)));

  return (
    <div className="space-y-8">
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <figure className="flex flex-col border border-rule bg-paper">
          <figcaption className="t-meta flex justify-between gap-3 border-b border-rule px-4 py-3 text-ink-3">
            <span>Sample layout</span>
            <span>Click to edit</span>
          </figcaption>
          <div key={version} ref={sheet} className="p-4 [--bp-gap:1rem] sm:p-6 sm:[--bp-gap:1.5rem]">
            <Header />
            <div
              data-box="grid"
              className="relative mt-6 grid grid-cols-[minmax(0,var(--c1))_minmax(0,var(--c2))] gap-x-(--bp-gap)"
              style={{ ["--c1" as string]: `${split}fr`, ["--c2" as string]: `${100 - split}fr` }}
            >
              <Column1 />
              <Column2 />
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Column split, percent of the width given to column 1"
                aria-valuenow={split}
                aria-valuemin={MIN}
                aria-valuemax={MAX}
                tabIndex={0}
                onPointerDown={onDown}
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerCancel={onUp}
                onKeyDown={onKey}
                className="group absolute inset-y-0 w-4 -translate-x-1/2 cursor-col-resize touch-none"
                style={{ left: `calc((100% - var(--bp-gap)) * ${split / 100} + var(--bp-gap) / 2)` }}
              >
                <span aria-hidden="true" className="absolute inset-y-0 left-1/2 border-l border-dashed border-(--rule-strong) group-hover:border-mark group-focus-visible:border-mark" />
                <span aria-hidden="true" className="absolute left-1/2 top-1/2 h-8 w-2 -translate-x-1/2 -translate-y-1/2 border border-(--rule-strong) bg-paper group-hover:border-mark group-focus-visible:border-mark" />
              </div>
            </div>
          </div>
        </figure>

        <figure className="flex flex-col border border-rule bg-paper-2">
          <figcaption className="t-meta flex justify-between gap-3 border-b border-rule px-4 py-3 text-ink-3">
            <span>Construction drawing</span>
            <span>{model && size ? `Scale ${(size.w / model.w).toFixed(2)} : 1` : "Measuring"}</span>
          </figcaption>
          <canvas
            ref={canvas}
            className="block w-full"
            style={{ aspectRatio: model ? `${model.w} / ${model.h}` : "4 / 3" }}
            role="img"
            aria-label={
              model
                ? `Construction drawing of the sample: ${model.boxes.filter((b) => b.label).length} boxes, ${lineCount} line boxes with their baselines, column 1 ${r(cols[0]?.rect.w)} pixels, gap ${r(gap?.rect.w)}, column 2 ${r(cols[1]?.rect.w)} pixels, sheet padding ${r(model.pad.l)} pixels.`
                : "Construction drawing of the sample, measuring."
            }
          />
          <p className="t-meta mt-auto border-t border-rule px-4 py-3 text-ink-3" aria-live="polite">
            {block
              ? `${block.label} · ${r(block.fs)} px on ${r(block.lh)} px · ${block.lines.length} ${block.lines.length === 1 ? "line" : "lines"}`
              : "Click a block of text to draw it in pencil"}
          </p>
        </figure>
      </div>

      <Controls label="Blueprint">
        <Slider label="Column 1 share" value={split} min={MIN} max={MAX} onChange={setSplit} format={(v) => `${v}%`} />
        <Button pressed={layers.boxes} onClick={() => toggle("boxes")}>
          Boxes
        </Button>
        <Button pressed={layers.spacing} onClick={() => toggle("spacing")}>
          Spacing
        </Button>
        <Button pressed={layers.lines} onClick={() => toggle("lines")}>
          Line boxes
        </Button>
        <Button pressed={layers.baselines} onClick={() => toggle("baselines")}>
          Baselines
        </Button>
        <Button onClick={reset}>Reset text</Button>
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-5">
        <Readout label="Column 1" value={`${r(cols[0]?.rect.w)} px`} />
        <Readout label="Gap" value={`${r(gap?.rect.w)} px`} />
        <Readout label="Column 2" value={`${r(cols[1]?.rect.w)} px`} />
        <Readout label="Line boxes" value={model ? lineCount : "..."} />
        <Readout label="Measure pass" value={model ? `${model.ms.toFixed(1)} ms` : "..."} />
      </div>
      <Hint>Hatching is empty space: padding, margins and the gap. Pencil marks are dimensions in CSS pixels.</Hint>
    </div>
  );
}
