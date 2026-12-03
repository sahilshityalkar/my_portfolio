"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { clamp } from "@/lab/kit";
import { Controls, Hint, Readout, Slider } from "@/lab/ui";

/** The container's padding plus border on each side: what the outer box has and the query never sees. */
const INSET = 13;
const MIN_W = 150;
const START_W = 420;

type Block = { sel: string; decls: string[] };
type Rule = { min: number; name: string; blocks: Block[] };

/** The stylesheet the card is laid out by: the listing shows it, and the page injects it with one custom property per rule added. */
const BASE: Block[] = [
  { sel: ".cq-box", decls: ["container: card / inline-size"] },
  { sel: ".cq-card", decls: ["display: grid", "gap: 12px"] },
  { sel: ".cq-pic", decls: ["aspect-ratio: 2 / 1"] },
  { sel: ".cq-summary,\n.cq-facts", decls: ["display: none"] },
];
const RULES: Rule[] = [
  {
    min: 200,
    name: "picture beside the title",
    blocks: [
      { sel: ".cq-card", decls: ["grid-template-columns: 64px 1fr", "align-items: start"] },
      { sel: ".cq-pic", decls: ["aspect-ratio: 1"] },
    ],
  },
  {
    min: 340,
    name: "picture, title and summary",
    blocks: [
      { sel: ".cq-card", decls: ["grid-template-columns: 2fr 3fr", "gap: 16px"] },
      { sel: ".cq-pic", decls: ["aspect-ratio: 4 / 3"] },
      { sel: ".cq-summary", decls: ["display: block"] },
    ],
  },
  {
    min: 500,
    name: "three columns with the facts",
    blocks: [
      { sel: ".cq-card", decls: ["grid-template-columns: 2fr 3fr 1.3fr"] },
      { sel: ".cq-title", decls: ["font-size: 1.75rem"] },
      { sel: ".cq-facts", decls: ["display: grid"] },
    ],
  },
];

const blockCss = (b: Block, extra: string[] = [], indent = "") =>
  `${indent}${b.sel.replace(/\n/g, `\n${indent}`)} {\n${[...b.decls, ...extra].map((d) => `${indent}  ${d};`).join("\n")}\n${indent}}`;
const query = (r: Rule) => `@container card (min-width: ${r.min}px)`;
/** Each rule also sets a custom property of its own on the card: read back, it says the browser applied the rule. */
const sentinel = (r: Rule) => `--cq-${r.min}`;
const CSS_TEXT = [
  ...BASE.map((b) => blockCss(b)),
  ...RULES.map((r) => `${query(r)} {\n${r.blocks.map((b, i) => blockCss(b, i === 0 ? [`${sentinel(r)}: 1`] : [], "  ")).join("\n")}\n}`),
].join("\n");

/** The picture on the sample card: a damped spring settling on its target. */
const CURVE = Array.from({ length: 101 }, (_, i) => {
  const t = (i / 100) * 2;
  const v = 1 - Math.exp(-3.2 * t) * Math.cos(9 * t);
  return `${i ? "L" : "M"}${(i * 2).toFixed(1)} ${(88 - v * 60).toFixed(1)}`;
}).join("");

type Seen = { content: number; outer: number; applies: boolean[] };

/** A listing that wraps with a hanging indent, so a long declaration stays inside its own block on a phone. */
function Listing({ text, className }: { text: string; className: string }) {
  return (
    <pre className={`mt-1 whitespace-pre-wrap break-words font-mono text-[0.75rem] leading-[1.55] ${className}`}>
      {text.split("\n").map((line, i) => {
        const indent = line.length - line.trimStart().length;
        return (
          <span key={i} className="block" style={{ paddingLeft: `${indent + 2}ch`, textIndent: "-2ch" }}>
            {line.trimStart()}
          </span>
        );
      })}
    </pre>
  );
}

export default function Build() {
  const [supported, setSupported] = useState(true);
  const [width, setWidth] = useState<number | null>(null);
  const [track, setTrack] = useState<number | null>(null);
  const [seen, setSeen] = useState<Seen | null>(null);
  const [change, setChange] = useState("");

  useEffect(() => {
    const id = requestAnimationFrame(() => setSupported(CSS.supports("container-type", "inline-size")));
    return () => cancelAnimationFrame(id);
  }, []);

  const maxW = Math.max(MIN_W, track ?? 640);
  const W = clamp(width ?? START_W, MIN_W, maxW);

  // the space the container can grow into
  const trackEl = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = trackEl.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setTrack(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // after every resize, ask the browser which rules it applied
  const box = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const last = useRef<boolean[] | null>(null);
  useEffect(() => {
    const b = box.current;
    const c = card.current;
    if (!b || !c) return;
    const ro = new ResizeObserver(([e]) => {
      if (!e) return;
      const cs = getComputedStyle(c);
      const applies = RULES.map((r) => cs.getPropertyValue(sentinel(r)).trim() === "1");
      const content = e.contentRect.width;
      const prev = last.current;
      last.current = applies;
      const i = prev ? RULES.findIndex((_, k) => prev[k] !== applies[k]) : -1;
      if (i >= 0) setChange(`${query(RULES[i]!)} ${applies[i] ? "now applies" : "no longer applies"}: the content box is ${Math.round(content)} px`);
      setSeen({ content, outer: b.offsetWidth, applies });
    });
    ro.observe(b);
    return () => ro.disconnect();
  }, []);

  // the container's edge as a handle
  const drag = useRef<number | null>(null);
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    drag.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus();
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current !== e.pointerId || !trackEl.current) return;
    setWidth(Math.round(clamp(e.clientX - trackEl.current.getBoundingClientRect().left, MIN_W, maxW)));
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current === e.pointerId) drag.current = null;
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 20 : 4;
    const next = (
      { ArrowLeft: W - step, ArrowDown: W - step, ArrowRight: W + step, ArrowUp: W + step, PageDown: W - 40, PageUp: W + 40, Home: MIN_W, End: maxW } as Record<
        string,
        number
      >
    )[e.key];
    if (next === undefined) return;
    e.preventDefault();
    setWidth(clamp(next, MIN_W, maxW));
  };

  const content = seen ? Math.round(seen.content) : W - 2 * INSET;
  const count = seen?.applies.filter(Boolean).length ?? 0;
  const up = RULES.find((r) => r.min > content);
  const down = [...RULES].reverse().find((r) => r.min <= content);
  const unreachable = RULES.filter((r) => r.min + 2 * INSET > maxW);

  return (
    <div className="space-y-8">
      {/* the stylesheet itself, from the same text as the listing */}
      <style>{CSS_TEXT}</style>

      <figure className="border border-rule bg-paper-2">
        <div>
          <div className="min-w-0 px-4 pb-6 pt-5 sm:px-6">
            <div ref={trackEl} className="relative">
              {/* the ruler, at full size: ticks at each query's width, measured from the content edge */}
              <div aria-hidden="true" className="relative h-14 select-none">
                <span className="absolute bottom-0 left-0 right-0 border-t border-rule" />
                <span className="absolute bottom-0 left-0 h-2 border-l border-(--rule-strong)" />
                <span className="t-meta absolute top-0 -translate-x-1/2 text-ink-3" style={{ left: INSET }}>
                  0
                </span>
                <span className="absolute bottom-0 h-2 border-l border-(--rule-strong)" style={{ left: INSET }} />
                {RULES.map((r, i) => {
                  const x = INSET + r.min;
                  if (x > (track ?? 0)) return null;
                  const on = seen?.applies[i];
                  return (
                    <span key={r.min} className="absolute bottom-0" style={{ left: x }}>
                      <span className={`absolute bottom-0 left-0 h-5 border-l ${on ? "border-mark" : "border-(--rule-strong)"}`} />
                      <span className={`t-meta absolute bottom-6 left-0 -translate-x-1/2 tabular-nums ${on ? "text-mark" : "text-ink-3"}`}>{r.min}</span>
                    </span>
                  );
                })}
              </div>

              {/* the content box's dimension line: the width every query is tested against */}
              <div aria-hidden="true" className="relative mt-2 h-6" style={{ width: W }}>
                <span className="absolute top-3 border-t border-ink-3" style={{ left: INSET, right: INSET }} />
                <span className="absolute top-1.5 h-3 border-l border-ink-3" style={{ left: INSET }} />
                <span className="absolute top-1.5 h-3 border-l border-ink-3" style={{ right: INSET }} />
                <span className="t-meta absolute left-1/2 top-0 -translate-x-1/2 whitespace-nowrap bg-paper-2 px-1.5 tabular-nums text-ink">
                  Content {content} px
                </span>
              </div>

              <div className="relative mt-2" style={{ width: W }}>
                <div ref={box} className="cq-box border border-(--rule-strong) bg-paper p-3 transition-none! [&_*]:transition-none!">
                  <div ref={card} className="cq-card">
                    <div className="cq-pic relative min-w-0 border border-rule bg-paper-2">
                      <svg viewBox="0 0 200 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
                        <path d="M0 28H200" stroke="var(--rule-strong)" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" fill="none" />
                        <path d={CURVE} stroke="var(--mark)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" fill="none" />
                      </svg>
                    </div>
                    <div className="min-w-0">
                      <p className="t-meta text-mark">No. 002</p>
                      <h3 className="cq-title mt-1 font-serif text-xl leading-tight text-ink">Springs</h3>
                      <p className="t-meta mt-1 text-ink-3">Motion · sample card</p>
                      <p className="cq-summary mt-3 font-serif text-[0.95rem] leading-snug text-ink-2">
                        Tune stiffness, damping and mass, and watch one spring trace the same curve at three frame rates.
                      </p>
                    </div>
                    <dl className="cq-facts t-meta content-start gap-y-2 border-l border-rule pl-4">
                      <div>
                        <dt className="text-ink-3">Stiffness</dt>
                        <dd className="text-ink">170</dd>
                      </div>
                      <div>
                        <dt className="text-ink-3">Damping</dt>
                        <dd className="text-ink">26</dd>
                      </div>
                      <div>
                        <dt className="text-ink-3">Mass</dt>
                        <dd className="text-ink">1</dd>
                      </div>
                    </dl>
                  </div>
                </div>

                {/* the outer edge: dashed, with a handle */}
                <div
                  role="slider"
                  tabIndex={0}
                  aria-label="Container width, outer edge"
                  aria-orientation="horizontal"
                  aria-valuenow={W}
                  aria-valuemin={MIN_W}
                  aria-valuemax={maxW}
                  aria-valuetext={`${W} px outside, ${content} px content box`}
                  onPointerDown={onDown}
                  onPointerMove={onMove}
                  onPointerUp={onUp}
                  onPointerCancel={onUp}
                  onKeyDown={onKey}
                  className="group absolute -bottom-3 -top-3 right-0 w-5 translate-x-1/2 cursor-col-resize touch-none"
                >
                  <span className="absolute inset-y-0 left-1/2 border-l border-dashed border-(--rule-strong)" />
                  <span className="absolute left-1/2 top-1/2 h-10 w-2 -translate-x-1/2 -translate-y-1/2 border border-(--rule-strong) bg-paper group-hover:border-mark group-focus-visible:border-mark" />
                </div>
              </div>

              <p className="t-meta mt-5 tabular-nums text-ink-3">
                Outer {seen?.outer ?? W} px · padding and border {INSET} px each side · content {content} px
              </p>
            </div>
          </div>

          {/* the listing: each @container rule, lit when the browser applies it */}
          <div className="min-w-0 border-t border-rule px-4 py-5 sm:px-6">
            <p className="t-meta text-ink-3">The card&apos;s stylesheet</p>
            {!supported ? (
              <p className="t-meta mt-3 text-mark">This browser has no container queries: the card stays in its base layout.</p>
            ) : null}
            <div className="mt-3 grid gap-x-6 gap-y-4 lg:grid-cols-2">
              <div className="border-l-2 border-rule py-1 pl-3">
                <p className="t-meta text-ink-3">Always</p>
                <Listing className="text-ink-2" text={BASE.map((b) => blockCss(b)).join("\n")} />
              </div>
              {RULES.map((r, i) => {
                const on = !!seen?.applies[i];
                return (
                  <div key={r.min} className={`border-l-2 py-1 pl-3 ${on ? "border-mark bg-(--mark-soft)" : "border-rule"}`}>
                    <p className={`t-meta tabular-nums ${on ? "text-mark" : "text-ink-3"}`}>
                      {seen ? (on ? `Applies · ${content} ≥ ${r.min}` : `Waits · ${content} < ${r.min}, ${r.min - content} px short`) : "..."}
                    </p>
                    <Listing className={on ? "text-ink" : "text-ink-3"} text={`${query(r)} {\n${r.blocks.map((b) => blockCss(b, [], "  ")).join("\n")}\n}`} />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3 sm:px-6">
          Sample card · ruler at full size · a rule is lit when getComputedStyle shows its custom property on the card
        </figcaption>
      </figure>

      <div className="space-y-4">
        <Controls label="Container">
          <Slider label="Container width" value={W} min={MIN_W} max={maxW} onChange={setWidth} format={(v) => `${v} px`} width="w-56" />
        </Controls>
        <Hint>
          Drag the dashed edge, or focus it and use the arrow keys (Shift for 20 px).
          {unreachable.length ? ` This window is too narrow to reach ${unreachable.map((r) => r.min).join(" and ")} px; widen it to see ${unreachable.length > 1 ? "those rules" : "that rule"}.` : ""}
        </Hint>
      </div>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Queried width" value={`${content} px`} />
        <Readout label="Rules that apply" value={seen ? `${count} of ${RULES.length}` : "..."} />
        <Readout label="Adds a rule at" value={up ? `${up.min} px, ${up.min + 2 * INSET > maxW ? "past this window" : `${up.min - content} wider`}` : "none: all apply"} />
        <Readout label="Drops a rule at" value={down ? `${down.min - 1} px, ${content - down.min + 1} narrower` : "none apply"} />
      </div>
      <p className="sr-only" aria-live="polite">
        {change}
      </p>
    </div>
  );
}
