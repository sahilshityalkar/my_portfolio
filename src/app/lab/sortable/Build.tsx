"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { clamp, rng, useReducedMotion } from "@/lab/kit";
import { Button, Controls, Hint, Readout } from "@/lab/ui";

/** Sample data: the sheets of a drawing set, whose proper order is A0 to A6. */
const SHEETS = ["Cover", "Site plan", "Floor plans", "Sections", "Elevations", "Details", "Schedules"] as const;
const N = SHEETS.length;
const START = [2, 0, 4, 1, 6, 3, 5];
/** Row height in CSS pixels; the drawing beside the list uses the same pitch. */
const ROW = 48;
const LEFT = 30;

const code = (id: number) => `A${id}`;
const nameOf = (id: number) => `${SHEETS[id]}, ${code(id)}`;
const move = (a: number[], from: number, to: number) => {
  const b = [...a];
  const [x] = b.splice(from, 1);
  b.splice(to, 0, x!);
  return b;
};
/** Pairs out of order: the fewest swaps of neighbours that would sort the list. */
const inversions = (a: number[]) => {
  let c = 0;
  for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) if (a[i]! > a[j]!) c++;
  return c;
};

type Lift = { id: number; from: number; snapshot: number[]; swaps: number };
type Drag = { id: number; from: number; startY: number; dy: number; target: number };
type Said = { n: number; text: string };

export default function Build() {
  const [order, setOrder] = useState(START);
  const [lift, setLift] = useState<Lift | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [focusId, setFocusId] = useState(START[0]!);
  const [said, setSaid] = useState<Said[]>([]);
  const [live, setLive] = useState("");
  const [swaps, setSwaps] = useState(0);
  /** Pairs out of order when this run began: the fewest swaps that can finish it. */
  const [base, setBase] = useState(() => inversions(START));
  const reduced = useReducedMotion();

  const id = useId();
  const helpId = `${id}-help`;
  const rows = useRef(new Map<number, HTMLDivElement>());
  const list = useRef<HTMLOListElement>(null);
  const seed = useRef(11);

  const say = (text: string) => {
    setLive(text);
    setSaid((s) => [{ n: (s[0]?.n ?? 0) + 1, text }, ...s].slice(0, 5));
  };

  // what is drawn: the committed order, or where a drag would drop
  const shown = drag ? move(order, drag.from, drag.target) : order;
  const inv = inversions(shown);
  const placed = shown.filter((v, i) => v === i).length;
  const tail = (o: number[], made = swaps) => {
    const k = inversions(o);
    return k
      ? `${k} ${k === 1 ? "pair" : "pairs"} out of order.`
      : `The set is in order after ${made} ${made === 1 ? "swap" : "swaps"}; the fewest possible was ${base}.`;
  };

  // a keyed reorder can move the focused node; put focus back on the lifted row
  useEffect(() => {
    if (!lift) return;
    const el = rows.current.get(lift.id);
    if (el && document.activeElement !== el) el.focus({ preventScroll: true });
  }, [order, lift]);

  // leaving the list with Tab or a click drops the lifted sheet where it is
  useEffect(() => {
    if (!lift || drag) return;
    const onFocusIn = (e: FocusEvent) => {
      if (list.current?.contains(e.target as Node)) return;
      const at = order.indexOf(lift.id);
      setLift(null);
      say(`${SHEETS[lift.id]} dropped at position ${at + 1} of ${N}. ${tail(order)}`);
    };
    document.addEventListener("focusin", onFocusIn);
    return () => document.removeEventListener("focusin", onFocusIn);
  });

  const pickUp = (sheet: number) => {
    const at = order.indexOf(sheet);
    setLift({ id: sheet, from: at, snapshot: order, swaps });
    say(`Lifted ${nameOf(sheet)}, position ${at + 1} of ${N}. Arrow keys move it, Space drops it, Escape cancels.`);
  };
  const drop = (o = order) => {
    if (!lift) return;
    const at = o.indexOf(lift.id);
    setLift(null);
    say(
      at === lift.from
        ? `${SHEETS[lift.id]} dropped back at position ${at + 1} of ${N}.`
        : `${SHEETS[lift.id]} dropped at position ${at + 1} of ${N}, from ${lift.from + 1}. ${tail(o)}`,
    );
  };
  const cancel = () => {
    if (!lift) return;
    setOrder(lift.snapshot);
    setSwaps(lift.swaps);
    setLift(null);
    say(`Move cancelled. ${SHEETS[lift.id]} is back at position ${lift.from + 1} of ${N}.`);
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>, sheet: number) => {
    const at = order.indexOf(sheet);
    const lifted = lift?.id === sheet;
    let to = -1;
    if (e.key === "ArrowUp") to = at - 1;
    else if (e.key === "ArrowDown") to = at + 1;
    else if (e.key === "Home") to = 0;
    else if (e.key === "End") to = N - 1;
    else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (lifted) drop();
      else pickUp(sheet);
      return;
    } else if (e.key === "Escape" && (lifted || drag)) {
      e.preventDefault();
      if (drag) onCancel();
      else cancel();
      return;
    } else return;
    e.preventDefault();
    if (!lifted) {
      // not lifted: the arrows move focus, one tab stop for the whole list
      const next = order[clamp(to, 0, N - 1)]!;
      setFocusId(next);
      rows.current.get(next)?.focus();
      return;
    }
    if (to < 0 || to >= N) {
      say(`${SHEETS[sheet]} is already at the ${to < 0 ? "top" : "bottom"}.`);
      return;
    }
    if (to === at) return;
    setOrder(move(order, at, to));
    setSwaps((n) => n + Math.abs(to - at));
    say(`${SHEETS[sheet]} moved to position ${to + 1} of ${N}.`);
  };

  // the pointer: drag by the grip; rows in between slide out of the way
  const onDown = (e: PointerEvent<HTMLSpanElement>, sheet: number) => {
    if (e.button !== 0 || lift) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const at = order.indexOf(sheet);
    setFocusId(sheet);
    rows.current.get(sheet)?.focus({ preventScroll: true });
    setDrag({ id: sheet, from: at, startY: e.clientY, dy: 0, target: at });
    say(`Lifted ${nameOf(sheet)}, position ${at + 1} of ${N}.`);
  };
  const onMove = (e: PointerEvent<HTMLSpanElement>) => {
    if (!drag) return;
    const dy = clamp(e.clientY - drag.startY, -drag.from * ROW, (N - 1 - drag.from) * ROW);
    const target = clamp(drag.from + Math.round(dy / ROW), 0, N - 1);
    if (target !== drag.target) say(`${SHEETS[drag.id]} moved to position ${target + 1} of ${N}.`);
    setDrag({ ...drag, dy, target });
  };
  const onUp = () => {
    if (!drag) return;
    const o = move(order, drag.from, drag.target);
    const made = swaps + Math.abs(drag.target - drag.from);
    setOrder(o);
    setDrag(null);
    setSwaps(made);
    say(
      drag.target === drag.from
        ? `${SHEETS[drag.id]} dropped back at position ${drag.from + 1} of ${N}.`
        : `${SHEETS[drag.id]} dropped at position ${drag.target + 1} of ${N}, from ${drag.from + 1}. ${tail(o, made)}`,
    );
  };
  const onCancel = () => {
    if (!drag) return;
    setDrag(null);
    say(`Move cancelled. ${SHEETS[drag.id]} is back at position ${drag.from + 1} of ${N}.`);
  };

  const reset = (o: number[], text: string) => {
    setOrder(o);
    setLift(null);
    setDrag(null);
    setSwaps(0);
    setBase(inversions(o));
    say(`${text} ${tail(o, 0)}`);
  };
  const shuffle = () => {
    const r = rng(seed.current++);
    const a = [...order];
    do {
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1));
        [a[i], a[j]] = [a[j]!, a[i]!];
      }
    } while (!inversions(a));
    reset(a, "Shuffled.");
  };

  const offset = (i: number, sheet: number) => {
    if (!drag) return 0;
    if (sheet === drag.id) return drag.dy;
    if (drag.from < drag.target && i > drag.from && i <= drag.target) return -ROW;
    if (drag.target < drag.from && i >= drag.target && i < drag.from) return ROW;
    return 0;
  };
  const moving = lift?.id ?? drag?.id;

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
          <div className="min-w-0 p-4 sm:p-6">
            <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] sm:grid-cols-[10rem_minmax(0,1fr)] lg:grid-cols-[15rem_minmax(0,1fr)]">
              <p className="t-meta border-b border-rule pb-2 text-ink-3">Set order</p>
              <p className="t-meta border-b border-rule pb-2 pl-3 text-ink-3">Your order</p>

              {/* each sheet's place in the set, joined to its place in the list */}
              <svg className="block w-full overflow-visible" style={{ height: N * ROW }} aria-hidden="true">
                {SHEETS.map((_, k) => (
                  <text key={k} x={0} y={k * ROW + ROW / 2 + 4} className="fill-ink-3 font-mono text-[11px]">
                    {code(k)}
                  </text>
                ))}
                {shown.map((sheet, i) => {
                  const hot = sheet === moving;
                  const straight = sheet === i;
                  return (
                    <g key={sheet} className={hot ? "stroke-mark" : straight ? "stroke-ink-2" : "stroke-ink-3"}>
                      <line x1={LEFT} y1={sheet * ROW + ROW / 2} x2="100%" y2={i * ROW + ROW / 2} strokeWidth={hot ? 1.75 : 1} strokeDasharray={straight || hot ? undefined : "3 3"} />
                      <circle cx={LEFT} cy={sheet * ROW + ROW / 2} r={2.25} className={hot ? "fill-mark" : "fill-paper-2"} />
                    </g>
                  );
                })}
              </svg>

              <ol ref={list} aria-label="Drawing set, in your order" className="relative min-w-0" style={{ height: N * ROW }}>
                {order.map((sheet, i) => {
                  const lifted = lift?.id === sheet;
                  const dragged = drag?.id === sheet;
                  const dy = offset(i, sheet);
                  return (
                    <li
                      key={sheet}
                      className={`relative border-b border-rule ${dragged ? "z-10" : ""} ${drag && !dragged && !reduced ? "transition-transform duration-150 ease-out" : ""}`}
                      style={{ height: ROW, transform: dy ? `translateY(${dy}px)` : undefined }}
                    >
                      <div
                        ref={(el) => {
                          if (el) rows.current.set(sheet, el);
                          else rows.current.delete(sheet);
                        }}
                        role="button"
                        tabIndex={sheet === focusId ? 0 : -1}
                        aria-roledescription="sortable sheet"
                        aria-describedby={helpId}
                        aria-pressed={lifted || dragged}
                        aria-label={`${nameOf(sheet)}, position ${i + 1} of ${N}`}
                        onKeyDown={(e) => onKey(e, sheet)}
                        onFocus={() => {
                          setFocusId(sheet);
                          // clicking another row while one is lifted puts the lifted one down
                          if (lift && lift.id !== sheet) drop();
                        }}
                        className={`flex h-full items-center gap-1.5 border-l-2 pr-2 sm:pr-3 outline-offset-[-2px] sm:gap-3 ${
                          lifted || dragged ? "border-mark bg-paper" : "border-transparent bg-paper-2"
                        }`}
                      >
                        <span
                          onPointerDown={(e) => onDown(e, sheet)}
                          onPointerMove={onMove}
                          onPointerUp={onUp}
                          onPointerCancel={onCancel}
                          className={`grid h-full w-7 shrink-0 touch-none sm:w-9 place-items-center ${dragged ? "cursor-grabbing text-mark" : "cursor-grab text-ink-3 hover:text-ink"}`}
                          aria-hidden="true"
                        >
                          <svg width="8" height="14" viewBox="0 0 8 14" className="fill-current">
                            {[0, 1].map((c) => [0, 1, 2].map((r) => <circle key={`${c}${r}`} cx={1.5 + c * 5} cy={2 + r * 5} r={1.25} />))}
                          </svg>
                        </span>
                        <span className={`t-meta w-5 shrink-0 ${lifted || dragged ? "text-mark" : "text-ink-3"}`}>{code(sheet)}</span>
                        <span className="t-mono min-w-0 flex-1 truncate text-ink">{SHEETS[sheet]}</span>
                        <span className={`t-meta hidden shrink-0 sm:inline ${sheet === i ? "text-ink-2" : "text-ink-3"}`} aria-hidden="true">
                          {lifted ? "lifted" : sheet === i ? "in place" : ""}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
            <p id={helpId} className="sr-only">
              Press Space to lift a sheet. While lifted, the Up and Down arrows move it, Home and End send it to the top or bottom, Space drops it and Escape cancels.
            </p>
            <p className="sr-only" aria-live="polite" aria-atomic="true">
              {live}
            </p>
          </div>

          <div aria-hidden="true" className="min-w-0 border-t border-rule p-4 sm:p-6 lg:border-l lg:border-t-0">
            <p className="t-meta text-ink-3">Announced · polite live region</p>
            <ol className="mt-3 space-y-2.5">
              {said.length ? (
                said.map((s, i) => (
                  <li key={s.n} className={`t-mono text-[0.8125rem] leading-snug ${i ? "text-ink-3" : "text-ink"}`}>
                    <span className="t-meta mr-2 text-ink-3">{s.n}</span>
                    {s.text}
                  </li>
                ))
              ) : (
                <li className="t-mono text-[0.8125rem] leading-snug text-ink-3">
                  Nothing yet. Tab to the list and press Space, or drag a sheet by its grip. What a screen reader is told appears here.
                </li>
              )}
            </ol>
          </div>
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Sample data · Each line joins a sheet&apos;s place in the set to its place in your list · {inv} {inv === 1 ? "crossing" : "crossings"}, {inv}{" "}
          {inv === 1 ? "pair" : "pairs"} out of order
        </figcaption>
      </figure>

      <Controls label="List">
        <Button onClick={shuffle}>Shuffle</Button>
        <Button onClick={() => reset([...SHEETS.keys()].reverse(), "Reversed.")}>Reverse</Button>
        <Button onClick={() => reset(START, "Back to the first order.")}>Start over</Button>
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Pairs out of order" value={inv} />
        <Readout label="Swaps made · fewest" value={`${swaps} · ${base}`} />
        <Readout label="Sheets in place" value={`${placed} of ${N}`} />
        <Readout label="Lifted" value={moving === undefined ? "none" : `${code(moving)} ${SHEETS[moving]}`} />
      </div>

      <Hint>Tab to the list · Space lifts · Up and Down move · Space drops · Escape cancels · or drag a grip</Hint>
    </div>
  );
}
