"use client";

import { useEffect, useLayoutEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from "react";
import { clamp } from "@/lab/kit";
import { Button, Controls, Hint, Readout } from "@/lab/ui";
import {
  COLS,
  ROWS,
  apply,
  cancels,
  describe,
  fits,
  freeSpot,
  invert,
  letter,
  redo,
  run,
  sample,
  scrub,
  target,
  undo,
  verb,
  type Cmd,
  type Doc,
  type Shape,
  type State,
} from "./history";

/**
 * A focused button that becomes disabled drops focus to the page body, and
 * keyboard users lose their place. Before the browser does that, hand focus
 * to the nearest enabled button beside it: the one before, else the one after.
 */
function useFocusOffDisabled() {
  useLayoutEffect(() => {
    const a = document.activeElement;
    if (!(a instanceof HTMLButtonElement) || !a.disabled || !a.parentElement) return;
    const all = [...a.parentElement.querySelectorAll("button")];
    const i = all.indexOf(a);
    const to = all.slice(0, i).reverse().find((b) => !b.disabled) ?? all.slice(i + 1).find((b) => !b.disabled);
    to?.focus();
  });
}

/** The CSS box of an element, kept current with a ResizeObserver. */
function useBox(ref: RefObject<Element | null>) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      const w = Math.round(r.width);
      const h = Math.round(r.height);
      setBox((b) => (b && b.w === w && b.h === h ? b : { w, h }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return box;
}

type Drag = { id: string; mode: "move" | "resize"; sx: number; sy: number; dx: number; dy: number; n: number };

const origin = (c: Cmd) =>
  c.via === "drag" ? `${c.n} pointer moves` : c.via === "keys" ? `${c.n} ${c.n === 1 ? "key" : "keys"}` : c.via === "click" ? "a click" : c.via === "button" ? "a button" : "sample";

const shapeName = (s: Shape) => `${s.kind === "block" ? "Block" : "Round"} ${s.id}`;
const shapeLabel = (s: Shape) => `${shapeName(s)}, ${s.w} by ${s.h}, at column ${s.x}, row ${s.y}${s.hatch ? ", hatched" : ""}`;

export default function Build() {
  const [st, setSt] = useState<State>(sample);
  const [sel, setSel] = useState<string | null>("C");
  const [drag, setDrag] = useState<Drag | null>(null);
  useFocusOffDisabled();
  const uid = useId();
  const hatchId = `${uid}-hatch`.replace(/:/g, "");

  const wrap = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const box = useBox(svg);
  const lastKey = useRef<{ id: string; type: string; t: number } | null>(null);
  const refocus = useRef(false);

  const { doc, history, cursor } = st;
  const len = history.length;

  // when a change takes the focused shape away, keep focus in the experiment so Ctrl Z still works
  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    const a = document.activeElement;
    if (!a || a === document.body || !wrap.current?.contains(a)) svg.current?.focus({ preventScroll: true });
  });
  const keepFocus = () => {
    if (wrap.current?.contains(document.activeElement)) refocus.current = true;
  };

  const doUndo = (n = 1) => {
    keepFocus();
    setSt((s) => undo(s, n));
  };
  const doRedo = (n = 1) => {
    keepFocus();
    setSt((s) => redo(s, n));
  };
  const goTo = (to: number) => {
    keepFocus();
    setSt((s) => scrub(s, clamp(to, 0, s.history.length)));
  };

  /** Run a command if its result is a legal drawing. */
  const tryRun = (c: Cmd, merge = false) => {
    let ok = true;
    if (c.type === "move" || c.type === "resize") {
      const sh = doc.find((s) => s.id === c.id);
      const next = sh && apply([sh], c)[0];
      ok = !!next && fits(doc, next);
    }
    if (ok) setSt((s) => run(s, c, merge));
    return ok;
  };

  const add = (kind: Shape["kind"], at?: { x: number; y: number }) => {
    const w = kind === "block" ? 3 : 2;
    const h = 2;
    const id = letter(st.made);
    let spot = at ?? freeSpot(doc, w, h);
    if (at && !fits(doc, { id, kind, x: at.x, y: at.y, w, h, hatch: false })) spot = fits(doc, { id, kind, x: at.x, y: at.y, w: 1, h: 1, hatch: false }) ? at : null;
    if (!spot) return;
    const small = at && !fits(doc, { id, kind, x: spot.x, y: spot.y, w, h, hatch: false });
    const shape: Shape = { id, kind, x: spot.x, y: spot.y, w: small ? 1 : w, h: small ? 1 : h, hatch: false };
    setSt((s) => run(s, { type: "add", shape, index: s.doc.length, via: at ? "click" : "button", n: 1 }));
    setSel(id);
  };
  const remove = (id: string, via: "keys" | "button") => {
    const i = doc.findIndex((s) => s.id === id);
    if (i < 0) return;
    keepFocus();
    setSt((s) => run(s, { type: "delete", shape: doc[i]!, index: i, via, n: 1 }));
    setSel(null);
    // from the keyboard, focus moves on to a neighbouring shape so editing can go on
    const next = doc[i + 1] ?? doc[i - 1];
    if (via === "keys" && next) wrap.current?.querySelector<SVGGElement>(`[data-shape="${next.id}"]`)?.focus();
  };
  const hatch = (id: string, via: "keys" | "button") => {
    if (doc.some((s) => s.id === id)) setSt((s) => run(s, { type: "hatch", id, via, n: 1 }));
  };

  // geometry: a grid of COLS by ROWS cells, centred in the stage
  const pad = { l: 24, t: 20, r: 8, b: 8 };
  const W = box?.w ?? 640;
  const H = box?.h ?? 380;
  const cell = Math.max(8, Math.floor(Math.min((W - pad.l - pad.r) / COLS, (H - pad.t - pad.b) / ROWS)));
  const gx = Math.round(pad.l + (W - pad.l - pad.r - cell * COLS) / 2);
  const gy = Math.round(pad.t + (H - pad.t - pad.b - cell * ROWS) / 2);

  const toCell = (e: { clientX: number; clientY: number }) => {
    const r = svg.current!.getBoundingClientRect();
    return { x: Math.floor((e.clientX - r.left - gx) / cell), y: Math.floor((e.clientY - r.top - gy) / cell) };
  };

  // the drawing as it stands, with a drag in progress previewed
  const shown: Doc = drag
    ? doc.map((s) =>
        s.id !== drag.id ? s : drag.mode === "move" ? { ...s, x: s.x + drag.dx, y: s.y + drag.dy } : { ...s, w: s.w + drag.dx, h: s.h + drag.dy },
      )
    : doc;

  // what undo would do: the shape as it was before the command at the cursor
  const prevCmd = cursor > 0 ? history[cursor - 1]! : null;
  const nextCmd = cursor < len ? history[cursor]! : null;
  const ghost = prevCmd && !drag ? apply(doc, invert(prevCmd)).find((s) => s.id === target(prevCmd)) ?? (prevCmd.type === "add" ? prevCmd.shape : null) : null;

  const onShapeDown = (e: PointerEvent<SVGGElement>, s: Shape, mode: Drag["mode"]) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    (e.currentTarget.closest("[data-shape]") as SVGGElement | null)?.focus({ preventScroll: true });
    setSel(s.id);
    setDrag({ id: s.id, mode, sx: e.clientX, sy: e.clientY, dx: 0, dy: 0, n: 0 });
  };
  const onShapeMove = (e: PointerEvent<SVGGElement>) => {
    if (!drag) return;
    const s = doc.find((x) => x.id === drag.id);
    if (!s) return;
    const dx = Math.round((e.clientX - drag.sx) / cell);
    const dy = Math.round((e.clientY - drag.sy) / cell);
    const next = drag.mode === "move" ? { ...s, x: s.x + dx, y: s.y + dy } : { ...s, w: s.w + dx, h: s.h + dy };
    // a position that collides or leaves the sheet is skipped; the preview stays at the last legal one
    const legal = fits(doc, next);
    setDrag({ ...drag, n: drag.n + 1, dx: legal ? dx : drag.dx, dy: legal ? dy : drag.dy });
  };
  const onShapeUp = () => {
    if (!drag) return;
    const { id, dx, dy, n, mode } = drag;
    setDrag(null);
    if (!dx && !dy) return;
    // one drag, however many pointer moves, is one command
    if (mode === "move") setSt((s) => run(s, { type: "move", id, dx, dy, via: "drag", n }));
    else setSt((s) => run(s, { type: "resize", id, dw: dx, dh: dy, via: "drag", n }));
  };

  const onShapeKey = (e: KeyboardEvent<SVGGElement>, s: Shape) => {
    const dirs: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const d = dirs[e.key];
    if (d && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      const type = e.shiftKey ? "resize" : "move";
      const now = e.timeStamp;
      const lk = lastKey.current;
      // nudges of the same shape less than a second apart fold into one command
      const merge = !!lk && lk.id === s.id && lk.type === type && now - lk.t < 1000;
      const c: Cmd = type === "move" ? { type, id: s.id, dx: d[0], dy: d[1], via: "keys", n: 1 } : { type, id: s.id, dw: d[0], dh: d[1], via: "keys", n: 1 };
      // a run that cancels itself out removes its command, so the next nudge starts a new one
      const gone = merge && cancels(st, c);
      if (tryRun(c, merge)) lastKey.current = gone ? null : { id: s.id, type, t: now };
      return;
    }
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      lastKey.current = null;
      remove(s.id, "keys");
    } else if (e.key === "h" || e.key === "H") {
      e.preventDefault();
      lastKey.current = null;
      hatch(s.id, "keys");
    } else if (e.key === "Escape" && drag) {
      setDrag(null);
    }
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === "z") {
      e.preventDefault();
      lastKey.current = null;
      if (e.shiftKey) doRedo();
      else doUndo();
    } else if (k === "y") {
      e.preventDefault();
      lastKey.current = null;
      doRedo();
    }
  };

  // the timeline
  const line = useRef<HTMLDivElement>(null);
  const lbox = useBox(line);
  const LW = lbox?.w ?? 600;
  const dropped = st.dropped;
  const slots = Math.max(len, dropped ? dropped.at + dropped.cmds.length : 0, 1);
  const tl = { l: 14, r: 14, y: 30, by: 64 };
  const gap = (LW - tl.l - tl.r) / slots;
  const NX = (i: number) => tl.l + i * gap;
  const scrubFrom = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    goTo(Math.round((e.clientX - r.left - tl.l) / gap));
  };
  const onLineKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const to =
      e.key === "ArrowLeft" || e.key === "ArrowDown"
        ? cursor - 1
        : e.key === "ArrowRight" || e.key === "ArrowUp"
          ? cursor + 1
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? len
              : e.key === "PageDown"
                ? cursor - 5
                : e.key === "PageUp"
                  ? cursor + 5
                  : null;
    if (to === null) return;
    e.preventDefault();
    goTo(to);
  };
  const every = gap >= 22 ? 1 : gap >= 9 ? 5 : 10;

  // the stack beside the drawing: a window of rows around the cursor
  const from = clamp(cursor - 5, 0, Math.max(0, len - 8));
  const rows = history.slice(from, from + 8);
  const inputs = history.reduce((a, c) => a + c.n, 0);

  const ghostLabel = prevCmd ? describe(invert(prevCmd)) : "nothing";

  return (
    <div className="space-y-8" onKeyDown={onKey}>
      <figure ref={wrap} className="border border-rule bg-paper-2">
        <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,21rem)]">
          <div className="min-w-0">
            <svg
              ref={svg}
              tabIndex={-1}
              className="block aspect-[16/10] w-full select-none"
              role="group"
              aria-label={`Sample drawing on a ${COLS} by ${ROWS} grid. ${doc.length ? `${doc.length} ${doc.length === 1 ? "shape" : "shapes"}: ${doc.map(shapeLabel).join("; ")}.` : "No shapes."}`}
            >
              <defs>
                <pattern id={hatchId} patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
                  <line x1="0" y1="0" x2="0" y2="6" className="stroke-ink-3" strokeWidth="1" />
                </pattern>
              </defs>
              {/* the grid, numbered on two edges */}
              <rect
                x={gx}
                y={gy}
                width={cell * COLS}
                height={cell * ROWS}
                className="fill-paper stroke-(--rule-strong)"
                onClick={(e) => {
                  const c = toCell(e);
                  if (c.x >= 0 && c.y >= 0 && c.x < COLS && c.y < ROWS) add("block", c);
                }}
              />
              <g className="pointer-events-none stroke-(--rule)" aria-hidden="true">
                {Array.from({ length: COLS - 1 }, (_, i) => (
                  <line key={`c${i}`} x1={gx + (i + 1) * cell + 0.5} y1={gy} x2={gx + (i + 1) * cell + 0.5} y2={gy + ROWS * cell} />
                ))}
                {Array.from({ length: ROWS - 1 }, (_, i) => (
                  <line key={`r${i}`} x1={gx} y1={gy + (i + 1) * cell + 0.5} x2={gx + COLS * cell} y2={gy + (i + 1) * cell + 0.5} />
                ))}
              </g>
              <g className="pointer-events-none fill-ink-3 font-mono text-[9px]" aria-hidden="true">
                {Array.from({ length: COLS }, (_, i) =>
                  cell >= 16 || i % 2 === 0 ? (
                    <text key={`n${i}`} x={gx + i * cell + cell / 2} y={gy - 6} textAnchor="middle">
                      {i}
                    </text>
                  ) : null,
                )}
                {Array.from({ length: ROWS }, (_, i) => (
                  <text key={`m${i}`} x={gx - 6} y={gy + i * cell + cell / 2 + 3} textAnchor="end">
                    {i}
                  </text>
                ))}
              </g>

              {shown.map((s) => {
                const x = gx + s.x * cell;
                const y = gy + s.y * cell;
                const w = s.w * cell;
                const h = s.h * cell;
                const on = sel === s.id;
                const stroke = on ? "stroke-mark" : "stroke-ink";
                return (
                  <g
                    key={s.id}
                    data-shape={s.id}
                    role="button"
                    tabIndex={0}
                    aria-roledescription="shape"
                    aria-label={shapeLabel(s)}
                    aria-pressed={on}
                    onFocus={() => setSel(s.id)}
                    onKeyDown={(e) => onShapeKey(e, s)}
                  >
                    <g onPointerDown={(e) => onShapeDown(e, s, "move")} onPointerMove={onShapeMove} onPointerUp={onShapeUp} onPointerCancel={() => setDrag(null)} className="cursor-move touch-none">
                      {s.kind === "block" ? (
                        <rect x={x + 0.5} y={y + 0.5} width={w - 1} height={h - 1} className={`${stroke} fill-paper-2`} strokeWidth={on ? 1.75 : 1.25} />
                      ) : (
                        <ellipse cx={x + w / 2} cy={y + h / 2} rx={w / 2 - 0.5} ry={h / 2 - 0.5} className={`${stroke} fill-paper-2`} strokeWidth={on ? 1.75 : 1.25} />
                      )}
                      {s.hatch ? (
                        s.kind === "block" ? (
                          <rect x={x + 1} y={y + 1} width={w - 2} height={h - 2} fill={`url(#${hatchId})`} />
                        ) : (
                          <ellipse cx={x + w / 2} cy={y + h / 2} rx={w / 2 - 1} ry={h / 2 - 1} fill={`url(#${hatchId})`} />
                        )
                      ) : null}
                      <text x={x + (s.kind === "block" ? 5 : w / 2)} y={y + (s.kind === "block" ? 13 : h / 2 + 4)} textAnchor={s.kind === "block" ? "start" : "middle"} strokeWidth="3" style={{ paintOrder: "stroke" }} className={`stroke-paper-2 font-mono text-[11px] ${on ? "fill-mark" : "fill-ink"}`}>
                        {s.id}
                      </text>
                      {s.kind === "block" && w >= 56 && h >= 34 ? (
                        <text x={x + w - 5} y={y + h - 6} textAnchor="end" strokeWidth="3" style={{ paintOrder: "stroke" }} className="fill-ink-3 stroke-paper-2 font-mono text-[9px]">
                          {s.w} × {s.h}
                        </text>
                      ) : null}
                    </g>
                    {on ? (
                      <rect
                        x={x + w - 4}
                        y={y + h - 4}
                        width={8}
                        height={8}
                        className="cursor-nwse-resize touch-none fill-paper stroke-mark"
                        onPointerDown={(e) => onShapeDown(e, s, "resize")}
                        onPointerMove={onShapeMove}
                        onPointerUp={onShapeUp}
                        onPointerCancel={() => setDrag(null)}
                      />
                    ) : null}
                  </g>
                );
              })}

              {/* the undo ghost: where the last command came from */}
              {ghost ? (
                <g className="pointer-events-none" aria-hidden="true">
                  {ghost.kind === "block" ? (
                    <rect
                      x={gx + ghost.x * cell + 2.5}
                      y={gy + ghost.y * cell + 2.5}
                      width={ghost.w * cell - 5}
                      height={ghost.h * cell - 5}
                      className="fill-none stroke-mark"
                      strokeDasharray="4 3"
                    />
                  ) : (
                    <ellipse
                      cx={gx + (ghost.x + ghost.w / 2) * cell}
                      cy={gy + (ghost.y + ghost.h / 2) * cell}
                      rx={(ghost.w * cell) / 2 - 2.5}
                      ry={(ghost.h * cell) / 2 - 2.5}
                      className="fill-none stroke-mark"
                      strokeDasharray="4 3"
                    />
                  )}
                  {prevCmd?.type === "add" ? (
                    <path
                      d={(() => {
                        // corner to corner, or across the ellipse at 45 degrees for a round
                        const k = ghost.kind === "round" ? (1 - Math.SQRT1_2) / 2 : 0;
                        const ix = k * ghost.w * cell + 2.5;
                        const iy = k * ghost.h * cell + 2.5;
                        return `M${gx + ghost.x * cell + ix} ${gy + ghost.y * cell + iy}L${gx + (ghost.x + ghost.w) * cell - ix} ${gy + (ghost.y + ghost.h) * cell - iy}`;
                      })()}
                      className="stroke-mark"
                      strokeDasharray="4 3"
                    />
                  ) : null}
                </g>
              ) : null}
            </svg>

            {/* the timeline: every state the history can reach */}
            <div className="border-t border-rule px-4 pb-3 pt-3 sm:px-6">
              <div className="t-meta flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <span className="text-ink-3">History · drag or use the arrow keys to scrub</span>
                <span className="tabular-nums text-mark">
                  {cursor} of {len} applied
                </span>
              </div>
              <div
                ref={line}
                role="slider"
                tabIndex={0}
                aria-label="History position"
                aria-valuemin={0}
                aria-valuemax={len}
                aria-valuenow={cursor}
                aria-valuetext={`${cursor} of ${len} commands applied${prevCmd ? `, last: ${describe(prevCmd)}` : ""}`}
                onKeyDown={onLineKey}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  scrubFrom(e);
                }}
                onPointerMove={(e) => {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) scrubFrom(e);
                }}
                className="mt-2 h-[5.5rem] w-full cursor-ew-resize touch-none select-none"
              >
                <svg className="block h-full w-full overflow-visible" aria-hidden="true">
                  {/* applied, then redoable */}
                  <line x1={NX(0)} y1={tl.y + 0.5} x2={NX(cursor)} y2={tl.y + 0.5} className="stroke-ink" strokeWidth="1.5" />
                  <line x1={NX(cursor)} y1={tl.y + 0.5} x2={NX(len)} y2={tl.y + 0.5} className="stroke-ink-3" strokeDasharray="3 3" />
                  {history.map((c, i) =>
                    gap >= 24 ? (
                      <text key={`v${i}`} x={(NX(i) + NX(i + 1)) / 2} y={tl.y - (gap >= 50 || i % 2 === 0 ? 8 : 19)} textAnchor="middle" className={`font-mono text-[9px] ${i < cursor ? "fill-ink-2" : "fill-ink-3"}`}>
                        {verb(c)} {target(c)}
                      </text>
                    ) : null,
                  )}
                  {Array.from({ length: len + 1 }, (_, i) => (
                    <g key={`p${i}`}>
                      <circle cx={NX(i)} cy={tl.y + 0.5} r={i === cursor ? 5 : 2.75} className={i === cursor ? "fill-mark" : i < cursor ? "fill-ink" : "fill-paper-2 stroke-ink-3"} />
                      {i % every === 0 || i === len ? (
                        <text x={NX(i)} y={tl.y + 18} textAnchor="middle" className={`font-mono text-[9px] ${i === cursor ? "fill-mark" : "fill-ink-3"}`}>
                          {i}
                        </text>
                      ) : null}
                    </g>
                  ))}
                  {/* the branch the last new command threw away */}
                  {dropped ? (
                    <g>
                      <path
                        d={`M${NX(dropped.at)} ${tl.y + 0.5} L${NX(dropped.at) + Math.min(gap, 16)} ${tl.by} L${NX(dropped.at + dropped.cmds.length)} ${tl.by}`}
                        className="fill-none stroke-ink-3"
                        strokeDasharray="2 3"
                      />
                      {dropped.cmds.map((_, k) => (
                        <path
                          key={`d${k}`}
                          d={`M${NX(dropped.at + k + 1) - 3} ${tl.by - 3}l6 6m0 -6l-6 6`}
                          className="stroke-ink-3"
                        />
                      ))}
                      <text
                        x={NX(dropped.at) + Math.min(gap, 16) + 140 < LW ? NX(dropped.at) + Math.min(gap, 16) + 4 : LW - 4}
                        y={tl.by + 14}
                        textAnchor={NX(dropped.at) + Math.min(gap, 16) + 140 < LW ? "start" : "end"}
                        className="fill-ink-3 font-mono text-[9px]"
                      >
                        DROPPED · {dropped.cmds.length} {dropped.cmds.length === 1 ? "COMMAND" : "COMMANDS"}
                      </text>
                    </g>
                  ) : null}
                </svg>
              </div>
            </div>
          </div>

          <div className="min-w-0 border-t border-rule p-4 sm:p-6 lg:border-l lg:border-t-0">
            <p className="t-meta text-ink-3">The stack · each command and its inverse</p>
            <ol className="mt-3 space-y-3" aria-label="Commands near the cursor">
              {rows.map((c, k) => {
                const i = from + k;
                const applied = i < cursor;
                return (
                  <li key={i} className={`border-l-2 pl-3 ${i === cursor - 1 ? "border-mark" : "border-transparent"}`}>
                    <p className={`t-mono text-[0.8125rem] leading-snug ${applied ? "text-ink" : "text-ink-3"}`}>
                      <span className="t-meta mr-2 text-ink-3">{i + 1}</span>
                      {describe(c)}
                    </p>
                    <p className="t-meta mt-1 text-ink-3">
                      Undo: {describe(invert(c))} · from {origin(c)}
                      {applied ? "" : " · can redo"}
                    </p>
                  </li>
                );
              })}
              {!rows.length ? <li className="t-mono text-[0.8125rem] text-ink-3">Empty. Click the grid to add a block.</li> : null}
            </ol>
          </div>
        </div>

        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Sample drawing · dashed pencil: what undo would restore, crossed if undo removes it · Undo next: <span className="text-ink">{ghostLabel}</span>
          {nextCmd ? (
            <>
              {" "}
              · Redo next: <span className="text-ink">{describe(nextCmd)}</span>
            </>
          ) : null}
        </figcaption>
      </figure>

      <Controls label="History">
        <Button onClick={() => doUndo()} disabled={!cursor}>
          Undo
        </Button>
        <Button onClick={() => doRedo()} disabled={cursor >= len}>
          Redo
        </Button>
        <Button onClick={() => add("block")}>Add block</Button>
        <Button onClick={() => add("round")}>Add round</Button>
        <Button onClick={() => sel && hatch(sel, "button")} disabled={!sel || !doc.some((s) => s.id === sel)}>
          Hatch {sel ?? ""}
        </Button>
        <Button onClick={() => sel && remove(sel, "button")} disabled={!sel || !doc.some((s) => s.id === sel)}>
          Delete {sel ?? ""}
        </Button>
        <Button
          onClick={() => {
            setSt(sample());
            setSel("C");
          }}
        >
          Start over
        </Button>
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Applied" value={`${cursor} of ${len}`} />
        <Readout label="Last jump" value={st.last ? `${st.last.steps} ${st.last.dir} ${st.last.steps === 1 ? "call" : "calls"}` : "none yet"} />
        <Readout label="Inputs · commands" value={`${inputs} · ${len}`} />
        <Readout label="Shapes" value={doc.length} />
      </div>

      <Hint>
        Drag a shape or its corner · or Tab to it: arrows move, Shift and arrows resize, H hatches, Delete removes · Ctrl Z undoes, Ctrl Shift Z or Ctrl Y redoes · click empty grid to add
      </Hint>
    </div>
  );
}
