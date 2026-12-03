"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { rng } from "@/lab/kit";
import { Button, Controls, Hint, Readout } from "@/lab/ui";

const COUNT = 16;
/** Tiles that take two columns, so a new order also packs differently. */
const WIDE = new Set([3, 8, 13]);
const DURATION = 420;
const SLOW = 6;
const EASING = "cubic-bezier(0.2, 0, 0, 1)";

type Rect = { x: number; y: number; w: number; h: number };
type Move = { id: number; f: Rect; l: Rect };
type Moves = { w: number; h: number; items: Move[] };
type Phase = "idle" | "first" | "last" | "invert" | "play" | "done";

const sorted = Array.from({ length: COUNT }, (_, i) => i + 1);
const pad = (n: number) => String(n).padStart(2, "0");
const reducedNow = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const phases = [
  { key: "first", label: "First" },
  { key: "last", label: "Last" },
  { key: "invert", label: "Invert" },
  { key: "play", label: "Play" },
] as const;

const explain: Record<Phase, string> = {
  idle: "Shuffle, sort or reverse the tiles. With Step through on, each of the four steps waits for Next step.",
  first: "First: every tile's box is read with getBoundingClientRect. Nothing has moved yet; the dashed boxes are what was read.",
  last: "Last: the DOM is now in its new order and each tile has jumped to its final place. Every box is read again.",
  invert: "Invert: a transform on each tile puts it back where it was. The page looks unchanged, but the layout underneath is already final.",
  play: "Play: the transforms animate to none. Only transform changes, so the browser does no layout while the tiles move.",
  done: "Done. Each line is one tile's move. The followed tile keeps its first box, dashed, and its last, solid. Click another tile to follow it.",
};

/** Fisher and Yates with a seeded generator, so a visit always starts the same. */
function shuffle(order: number[], seed: number) {
  const r = rng(seed);
  const a = [...order];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

const invertOf = (m: Move) => ({ dx: m.f.x - m.l.x, dy: m.f.y - m.l.y, sx: m.f.w / m.l.w, sy: m.f.h / m.l.h });
/** The inverting transform: exact for the animation, rounded to whole pixels for the readout. */
const transformOf = (m: Move, exact = false) => {
  const { dx, dy, sx, sy } = invertOf(m);
  const r = (v: number) => (exact ? +v.toFixed(2) : Math.round(v));
  const scale = Math.abs(sx - 1) > 1e-3 || Math.abs(sy - 1) > 1e-3 ? ` scale(${sx.toFixed(3)}, ${sy.toFixed(3)})` : "";
  return `translate(${r(dx)}px, ${r(dy)}px)${scale}`;
};

export default function Build() {
  const [order, setOrder] = useState(sorted);
  const [moves, setMoves] = useState<Moves | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [stepMode, setStepMode] = useState(false);
  const [slow, setSlow] = useState(false);
  const [ghosts, setGhosts] = useState(true);
  const [tracked, setTracked] = useState(1);

  const grid = useRef<HTMLDivElement>(null);
  const tiles = useRef(new Map<number, HTMLElement>());
  const anims = useRef<Animation[]>([]);
  const first = useRef<Map<number, Rect> | null>(null);
  const pending = useRef<number[] | null>(null);
  const seed = useRef(7);
  // waiting on Next step; Play itself can be interrupted like any move
  const busy = stepMode && (phase === "first" || phase === "last" || phase === "invert");
  // keyboard focus: the buttons that start a move are disabled while it waits on
  // Next step, so focus goes to Next step and comes back when Play starts
  const controls = useRef<HTMLDivElement>(null);
  const nextWrap = useRef<HTMLSpanElement>(null);
  const origin = useRef<HTMLElement | null>(null);

  /** Every tile's box relative to the grid, as drawn now (running transforms included). */
  const measure = () => {
    const g = grid.current;
    const out = new Map<number, Rect>();
    if (!g) return out;
    const o = g.getBoundingClientRect();
    for (const [id, el] of tiles.current) {
      const r = el.getBoundingClientRect();
      out.set(id, { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height });
    }
    return out;
  };

  const stopAll = () => {
    for (const a of anims.current) a.cancel();
    anims.current = [];
    for (const el of tiles.current.values()) el.style.transform = "";
  };

  /** Last: commit the new order synchronously, read every box again, keep the pairs. */
  const commitLast = (next: number[]) => {
    flushSync(() => setOrder(next));
    const last = measure();
    const f = first.current ?? last;
    const items: Move[] = [];
    for (const [id, l] of last) {
      const fr = f.get(id);
      if (fr) items.push({ id, f: fr, l });
    }
    const g = grid.current;
    const m = { w: g?.clientWidth ?? 0, h: g?.clientHeight ?? 0, items };
    setMoves(m);
    return m;
  };

  const invert = (m: Moves) => {
    for (const mv of m.items) {
      const el = tiles.current.get(mv.id);
      if (el) el.style.transform = transformOf(mv, true);
    }
  };

  const play = (m: Moves, then: () => void) => {
    const reduced = reducedNow();
    const list: Animation[] = [];
    for (const mv of m.items) {
      const el = tiles.current.get(mv.id);
      if (!el) continue;
      el.style.transform = "";
      const { dx, dy } = invertOf(mv);
      if (reduced || (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) || typeof el.animate !== "function") continue;
      list.push(
        el.animate([{ transform: transformOf(mv, true) }, { transform: "none" }], {
          duration: DURATION * (slow ? SLOW : 1),
          easing: EASING,
        }),
      );
    }
    anims.current = list;
    if (!list.length) return then();
    Promise.all(list.map((a) => a.finished)).then(
      () => {
        if (anims.current === list) {
          anims.current = [];
          then();
        }
      },
      () => undefined, // cancelled by a newer move
    );
  };

  /** One rearrangement: all four steps at once, or the first of them in step mode. */
  const rearrange = (next: number[]) => {
    // First, read while anything still moving is where it looks; then stop it
    first.current = measure();
    stopAll();
    if (stepMode) {
      const a = document.activeElement;
      origin.current = a instanceof HTMLElement && controls.current?.contains(a) ? a : null;
      if (origin.current) requestAnimationFrame(() => nextWrap.current?.querySelector("button")?.focus());
      pending.current = next;
      const g = grid.current;
      const f = first.current;
      setMoves({ w: g?.clientWidth ?? 0, h: g?.clientHeight ?? 0, items: [...f].map(([id, r]) => ({ id, f: r, l: r })) });
      setPhase("first");
      return;
    }
    const m = commitLast(next);
    invert(m);
    setPhase("play");
    play(m, () => setPhase("done"));
  };

  const step = () => {
    if (phase === "first" && pending.current) {
      commitLast(pending.current);
      pending.current = null;
      setPhase("last");
    } else if (phase === "last" && moves) {
      invert(moves);
      setPhase("invert");
    } else if (phase === "invert" && moves) {
      if (nextWrap.current?.contains(document.activeElement)) requestAnimationFrame(() => origin.current?.focus());
      setPhase("play");
      play(moves, () => setPhase("done"));
    }
  };

  const toggleStep = () => {
    // leaving step mode mid-way finishes the move at once
    if (busy) {
      if (pending.current) {
        commitLast(pending.current);
        pending.current = null;
      }
      stopAll();
      setPhase("done");
    }
    setStepMode((s) => !s);
  };

  // the first state: a shuffle has just happened, ghosts and all
  const latest = useRef(rearrange);
  useEffect(() => {
    latest.current = rearrange;
  });
  useEffect(() => {
    const id = requestAnimationFrame(() => latest.current(shuffle(sorted, seed.current++)));
    return () => cancelAnimationFrame(id);
  }, []);

  // a new width packs the grid differently: old ghosts would point at nothing
  useEffect(() => {
    const g = grid.current;
    if (!g) return;
    let w = g.clientWidth;
    const ro = new ResizeObserver(() => {
      if (g.clientWidth === w) return;
      w = g.clientWidth;
      stopAll();
      pending.current = null;
      setMoves(null);
      setPhase("idle");
    });
    ro.observe(g);
    return () => ro.disconnect();
  }, []);

  const moved = moves?.items.filter((m) => Math.hypot(m.f.x - m.l.x, m.f.y - m.l.y) > 0.5) ?? [];
  const longest = moved.reduce((a, m) => Math.max(a, Math.hypot(m.f.x - m.l.x, m.f.y - m.l.y)), 0);
  const track = moves?.items.find((m) => m.id === tracked);
  const showLast = phase !== "first";
  const activeIndex = phases.findIndex((p) => p.key === phase);

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="border-b border-rule px-4 py-3">
          <ol className="t-meta flex flex-wrap gap-x-5 gap-y-1" aria-label="The four steps">
            {phases.map((p, i) => {
              const on = p.key === phase;
              const past = phase === "done" || (activeIndex >= 0 && i < activeIndex);
              return (
                <li key={p.key} aria-current={on ? "step" : undefined} className={on ? "text-mark" : past ? "text-ink" : "text-ink-3"}>
                  <span className="tabular-nums">{i + 1}</span> {p.label}
                  <span aria-hidden="true" className={`mt-1 block h-px ${on ? "bg-mark" : past ? "bg-ink" : "bg-transparent"}`} />
                </li>
              );
            })}
          </ol>
          <p className="mt-2 max-w-[70ch] text-[0.9375rem] leading-snug text-pretty text-ink-2" aria-live="polite">
            {explain[phase]}
          </p>
        </div>

        <div className="p-3 sm:p-5">
          <div ref={grid} className="relative grid grid-flow-dense auto-rows-[3.25rem] grid-cols-4 gap-2 sm:auto-rows-[4.25rem] sm:grid-cols-6 sm:gap-3">
            {order.map((id) => {
              const on = id === tracked;
              return (
                <button
                  key={id}
                  type="button"
                  ref={(el) => {
                    if (el) tiles.current.set(id, el);
                    else tiles.current.delete(id);
                  }}
                  onClick={() => setTracked(id)}
                  aria-pressed={on}
                  aria-label={`Tile ${id}${on ? ", followed" : ", follow it"}`}
                  className={`relative flex items-start justify-between border bg-paper p-2 text-left will-change-transform ${WIDE.has(id) ? "col-span-2" : ""} ${on ? "z-10 border-mark" : "border-(--rule-strong)"}`}
                >
                  <span className={`t-mono tabular-nums ${on ? "text-mark" : "text-ink"}`}>{pad(id)}</span>
                  {WIDE.has(id) ? <span className="t-meta text-ink-3">2 col</span> : null}
                </button>
              );
            })}

            {ghosts && moves ? (
              <svg
                className="pointer-events-none absolute left-0 top-0 z-20 overflow-visible"
                width={moves.w}
                height={moves.h}
                viewBox={`0 0 ${moves.w} ${moves.h}`}
                aria-hidden="true"
              >
                <defs>
                  <marker id="flip-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                    <path d="M0 0 L8 4 L0 8 Z" fill="var(--ink-3)" />
                  </marker>
                  <marker id="flip-arrow-mark" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
                    <path d="M0 0 L8 4 L0 8 Z" fill="var(--mark)" />
                  </marker>
                </defs>
                {moves.items.map((m) => {
                  const on = m.id === tracked;
                  const still = Math.hypot(m.f.x - m.l.x, m.f.y - m.l.y) < 0.5;
                  if (still && phase !== "first" && !on) return null;
                  const stroke = on ? "var(--mark)" : "var(--ink-3)";
                  // at rest every first box sits on another tile's slot: keep only the followed one's
                  const box = on || phase !== "done";
                  return (
                    <g key={m.id} opacity={!on && phase === "done" ? 0.5 : undefined}>
                      {box ? <rect x={m.f.x + 0.5} y={m.f.y + 0.5} width={m.f.w - 1} height={m.f.h - 1} fill="none" stroke={stroke} strokeDasharray="3 3" strokeWidth={on ? 1.25 : 1} /> : null}
                      {showLast && !still ? (
                        <line
                          x1={m.f.x + m.f.w / 2}
                          y1={m.f.y + m.f.h / 2}
                          x2={m.l.x + m.l.w / 2}
                          y2={m.l.y + m.l.h / 2}
                          stroke={stroke}
                          strokeWidth={on ? 1.25 : 0.75}
                          markerEnd={`url(#${on ? "flip-arrow-mark" : "flip-arrow"})`}
                        />
                      ) : null}
                    </g>
                  );
                })}
                {track && showLast ? (
                  <rect x={track.l.x + 0.5} y={track.l.y + 0.5} width={track.l.w - 1} height={track.l.h - 1} fill="none" stroke="var(--mark)" strokeWidth={1.5} />
                ) : null}
                {track ? (
                  <text
                    x={track.f.x + track.f.w / 2}
                    y={track.f.y + track.f.h - 7}
                    className="t-meta"
                    fill="var(--mark)"
                    stroke="var(--paper)"
                    strokeWidth={4}
                    paintOrder="stroke"
                    textAnchor="middle"
                  >
                    {`First ${pad(track.id)}`}
                  </text>
                ) : null}
              </svg>
            ) : null}
          </div>
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Dashed: a first box. Line: a move from first to last. Click or press a tile to follow it.
        </figcaption>
      </figure>

      <div ref={controls} className="space-y-4">
        <Controls label="Rearrange">
          <Button onClick={() => rearrange(shuffle(order, seed.current++))} disabled={busy}>
            Shuffle
          </Button>
          <Button onClick={() => rearrange(sorted)} disabled={busy}>
            Sort
          </Button>
          <Button onClick={() => rearrange([...order].reverse())} disabled={busy}>
            Reverse
          </Button>
        </Controls>
        <Controls label="How it plays">
          <Button pressed={stepMode} onClick={toggleStep}>
            Step through
          </Button>
          {stepMode ? (
            <span ref={nextWrap} className="contents">
              <Button onClick={step} disabled={!busy}>
                Next step
              </Button>
            </span>
          ) : null}
          <Button pressed={slow} onClick={() => setSlow((s) => !s)}>
            Slow motion ×{SLOW}
          </Button>
          <Button pressed={ghosts} onClick={() => setGhosts((g) => !g)}>
            Ghosts
          </Button>
        </Controls>
        <Hint>Interrupt a move with another: the new First is read from where the tiles are mid-flight, so nothing jumps.</Hint>
      </div>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Tiles moved" value={moves ? `${moved.length} of ${COUNT}` : "none"} />
        <Readout label="Longest move" value={moves ? `${Math.round(longest)} px` : "none"} />
        <Readout label={`Invert, tile ${pad(tracked)}`} value={track && showLast ? transformOf(track) : "none"} />
        <Readout label="Duration" value={`${DURATION * (slow ? SLOW : 1)} ms`} />
      </div>
    </div>
  );
}
