"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { clamp, useReducedMotion } from "@/lab/kit";
import { Button, Controls, Hint, Readout } from "@/lab/ui";

/** Sizes of the sheet list, in percent of the whole width. */
const MIN = 20; // smallest open size
const MIN_PX = 120; // and never narrower than this, so a phone still reads the sheet names
const MAX = 75;
const SNAP = 10; // a drag released below this collapses the list
const STEP = 2;
const BIG = 10;
const START = 32;

/** Sample data: the sheets of a drawing set. */
const SHEETS = [
  ["A0", "Cover"],
  ["A1", "Site plan"],
  ["A2", "Floor plans"],
  ["A3", "Sections"],
  ["A4", "Elevations"],
  ["A5", "Details"],
  ["A6", "Schedules"],
] as const;

const TEXT =
  "Ground floor plan at 1:100. The partition between living room and kitchen stands 5.0 metres from the west wall, with a 900 millimetre opening. Windows on the north wall are 1.4 metres wide; the front door opens inward against the west wall. Dimensions are to the structural face unless noted.";

type Attr = [string, string];
const SHOWN = [
  "role",
  "aria-orientation",
  "aria-controls",
  "aria-valuenow",
  "aria-valuemin",
  "aria-valuemax",
  "aria-valuetext",
  "tabindex",
];

export default function Build() {
  /** The size asked for; the size shown is this held to the open range at the current width. */
  const [asked, setPct] = useState(START);
  /** Where Enter puts the separator back after a collapse. */
  const [restore, setRestore] = useState(START);
  const [animate, setAnimate] = useState(false);
  const [drag, setDrag] = useState<{ from: number; restore: number } | null>(
    null,
  );
  const [width, setWidth] = useState<number | null>(null);
  const [last, setLast] = useState("None yet");
  // one line per attribute from the first paint, values filled in once read
  const [attrs, setAttrs] = useState<Attr[]>(() => SHOWN.map((n) => [n, "···"]));
  const reduced = useReducedMotion();

  const box = useRef<HTMLDivElement>(null);
  const sep = useRef<HTMLDivElement>(null);
  const listId = useId();
  // the open minimum in percent: 20, or more where 20 percent is under MIN_PX
  const lo =
    width === null
      ? MIN
      : Math.min(MAX - 10, Math.max(MIN, Math.ceil((MIN_PX / width) * 100)));
  const pct = asked === 0 ? 0 : clamp(asked, lo, MAX);
  const collapsed = pct === 0;
  const now = Math.round(pct);

  // the panes' width in pixels, for the labels
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // the attribute panel reads the separator back from the DOM, not from state
  useEffect(() => {
    const el = sep.current;
    if (!el) return;
    const read = () =>
      setAttrs(
        SHOWN.filter((n) => el.hasAttribute(n)).map((n) => [
          n,
          el.getAttribute(n) ?? "",
        ]),
      );
    const id = requestAnimationFrame(read);
    const mo = new MutationObserver(read);
    mo.observe(el, { attributes: true });
    return () => {
      cancelAnimationFrame(id);
      mo.disconnect();
    };
  }, []);

  const leftPx = width === null ? null : Math.round((width * pct) / 100);
  const rightPx =
    width === null || leftPx === null ? null : Math.round(width) - leftPx;
  const back = Math.round(clamp(restore, lo, MAX));
  const valueText = collapsed
    ? `Sheet list collapsed, Enter restores ${back} percent`
    : `Sheet list ${now} percent${leftPx === null ? "" : `, ${leftPx} pixels`}`;

  /** Move by keys or buttons: animated (unless reduced motion), always inside the open range or at 0. */
  const go = (to: number, what: string) => {
    setAnimate(!reduced);
    setPct(to);
    setLast(what);
  };
  const collapse = (what: string) => {
    if (collapsed) return setLast(`${what}: already collapsed`);
    setRestore(pct);
    go(0, `${what}: collapsed, restores to ${now}%`);
  };
  const reopen = (what: string) =>
    go(back, `${what}: restored to ${back}%`);
  const toggle = (what: string) => (collapsed ? reopen(what) : collapse(what));

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const big = e.shiftKey;
    const from = Math.round(pct);
    let to: number | null = null;
    let what = "";
    switch (e.key) {
      case "ArrowLeft":
      case "ArrowRight": {
        const d = (e.key === "ArrowLeft" ? -1 : 1) * (big ? BIG : STEP);
        const k = big
          ? `Shift ${e.key === "ArrowLeft" ? "←" : "→"}`
          : e.key === "ArrowLeft"
            ? "←"
            : "→";
        if (collapsed) {
          if (d < 0) {
            e.preventDefault();
            setLast(`${k}: already collapsed`);
            return;
          }
          to = lo;
        } else to = clamp(from + d, lo, MAX);
        what =
          to === from
            ? `${k}: held at ${to === lo ? "the minimum" : "the maximum"}, ${to}%`
            : `${k}: ${from}% to ${to}%`;
        break;
      }
      case "PageUp":
      case "PageDown":
        if (collapsed && e.key === "PageDown") {
          e.preventDefault();
          setLast("PageDown: already collapsed");
          return;
        }
        to = collapsed
          ? lo
          : clamp(from + (e.key === "PageUp" ? BIG : -BIG), lo, MAX);
        what =
          to === from
            ? `${e.key}: held at ${to === lo ? "the minimum" : "the maximum"}, ${to}%`
            : `${e.key}: ${collapsed ? 0 : from}% to ${to}%`;
        break;
      case "Home":
        e.preventDefault();
        return collapse("Home");
      case "End":
        to = MAX;
        what = `End: ${collapsed ? 0 : from}% to the maximum, ${MAX}%`;
        break;
      case "Enter":
        e.preventDefault();
        return toggle("Enter");
      case "Escape":
        if (!drag) return;
        e.preventDefault();
        setPct(drag.from);
        setRestore(drag.restore);
        setDrag(null);
        setLast(`Escape: drag cancelled, back to ${Math.round(drag.from)}%`);
        return;
      default:
        return;
    }
    e.preventDefault();
    go(to, what);
  };

  // the pointer: the separator follows it; below SNAP it collapses, between SNAP and the minimum it holds there
  const fromPointer = (x: number) => {
    const r = box.current?.getBoundingClientRect();
    if (!r || !r.width) return pct;
    const raw = ((x - r.left) / r.width) * 100;
    return raw < SNAP ? 0 : clamp(raw, lo, MAX);
  };
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus({ preventScroll: true });
    setDrag({ from: pct, restore });
    setAnimate(false);
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    const to = fromPointer(e.clientX);
    // a drag into the snap zone remembers where it started, so Enter can bring it back
    if (to === 0 && pct !== 0) setRestore(drag.from || restore);
    setPct(to);
  };
  const onUp = () => {
    if (!drag) return;
    setDrag(null);
    setLast(
      pct === 0
        ? `Drag: collapsed, restores to ${Math.round(clamp(drag.from || restore, lo, MAX))}%`
        : `Drag: ${Math.round(drag.from)}% to ${now}%`,
    );
  };

  const ease = animate ? "transition-[width,left] duration-200 ease-out" : "";

  // before the box is measured, CSS applies the same pixel floor, so a phone's
  // first paint already has the list at its open minimum and nothing moves
  const pos = width === null && asked === START ? `max(${START}%, ${MIN_PX}px)` : `${pct}%`;
  const caretRight = pct > 55;

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="p-4 sm:p-6">
          {/* the ruler: percent of the width, the zones a drag passes through, and where the separator is */}
          <div className="relative" aria-hidden="true">
            <svg className="block h-14 w-full overflow-visible">
              <defs>
                <pattern
                  id={`${listId}-hatch`}
                  width="5"
                  height="5"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(45)"
                >
                  <line
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="5"
                    className="stroke-ink-3"
                    strokeWidth="1"
                  />
                </pattern>
              </defs>
              {Array.from({ length: 21 }, (_, i) => i * 5).map((t) => {
                const major = t % 25 === 0;
                return (
                  <g key={t}>
                    <line
                      x1={`${t}%`}
                      x2={`${t}%`}
                      y1={major ? 32 : t % 10 === 0 ? 36 : 39}
                      y2={42}
                      className={major ? "stroke-ink-2" : "stroke-ink-3"}
                      strokeWidth={1}
                    />
                    {major ? (
                      <text
                        x={`${t}%`}
                        y={28}
                        textAnchor={
                          t === 0 ? "start" : t === 100 ? "end" : "middle"
                        }
                        className="fill-ink-3 font-mono text-[10px]"
                      >
                        {t === 100 ? "100%" : t}
                      </text>
                    ) : null}
                  </g>
                );
              })}
              <line
                x1="0"
                x2="100%"
                y1={42}
                y2={42}
                className="stroke-ink-2"
                strokeWidth={1}
              />
              {/* zones: hatched collapses, dotted holds at the minimum, solid is the open range */}
              <rect
                x="0"
                width={`${SNAP}%`}
                y={46}
                height={6}
                fill={`url(#${listId}-hatch)`}
              />
              <rect
                x="0"
                width={`${SNAP}%`}
                y={46}
                height={6}
                className="fill-none stroke-ink-3"
                strokeWidth={0.75}
              />
              <line
                x1={`${SNAP}%`}
                x2={`${lo}%`}
                y1={49}
                y2={49}
                className="stroke-ink-3"
                strokeWidth={1}
                strokeDasharray="1 3"
              />
              <rect
                x={`${lo}%`}
                width={`${MAX - lo}%`}
                y={47.5}
                height={3}
                className="fill-ink-3"
              />
            </svg>
            {/* the separator's place, in HTML so it can move with the pane */}
            <div
              className={`absolute top-1 h-[38px] w-px bg-mark ${ease}`}
              style={{ left: pos }}
            >
              <span
                className={`absolute top-0 whitespace-nowrap font-mono text-[10px] uppercase leading-none text-mark ${caretRight ? "right-1.5" : "left-1.5"}`}
              >
                {collapsed
                  ? `Collapsed · restores ${back}%`
                  : `${now}%${leftPx === null ? "" : ` · ${leftPx} px`}`}
              </span>
            </div>
          </div>

          <div
            ref={box}
            className="relative mt-2 flex h-[clamp(17rem,36vw,22rem)] overflow-hidden border border-(--rule-strong) bg-paper"
          >
            <section
              id={listId}
              aria-label="Sheet list"
              className={`min-w-0 shrink-0 overflow-hidden ${ease}`}
              style={{ width: pos }}
              inert={collapsed}
            >
              <div className="t-meta flex flex-wrap items-baseline justify-between gap-x-2 border-b border-rule px-3 py-2 text-ink-3">
                <span>Sheets</span>
                <span className="shrink-0 tabular-nums">
                  {leftPx === null ? "··· px" : `${leftPx} px`}
                </span>
              </div>
              <ol className="font-mono text-[12px]">
                {SHEETS.map(([code, title], i) => (
                  <li
                    key={code}
                    className={`flex gap-3 truncate border-b border-rule px-3 py-2 ${i === 2 ? "text-mark" : "text-ink-2"}`}
                  >
                    <span className="text-ink-3">{code}</span>
                    <span className="truncate">{title}</span>
                  </li>
                ))}
              </ol>
            </section>

            <div
              ref={sep}
              role="separator"
              tabIndex={0}
              aria-orientation="vertical"
              aria-controls={listId}
              aria-label="Resize the sheet list"
              aria-valuenow={now}
              aria-valuemin={0}
              aria-valuemax={MAX}
              aria-valuetext={valueText}
              onKeyDown={onKey}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              onDoubleClick={() => toggle("Double click")}
              className={`group absolute inset-y-0 z-10 w-5 -translate-x-1/2 cursor-col-resize touch-none outline-offset-[-3px] ${ease}`}
              style={{ left: pos }}
            >
              <span
                className={`absolute inset-y-0 left-1/2 w-px -translate-x-1/2 ${drag ? "bg-mark" : "bg-(--rule-strong) group-hover:bg-ink group-focus-visible:bg-mark"}`}
              />
              <span className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col gap-[3px] border border-(--rule-strong) bg-paper px-[3px] py-1.5">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className={`block h-px w-1.5 ${drag ? "bg-mark" : "bg-ink-2"}`}
                  />
                ))}
              </span>
            </div>

            <section
              aria-label="Sheet viewer"
              className="min-w-0 flex-1 overflow-hidden"
            >
              <div className="t-meta flex flex-wrap items-baseline justify-between gap-x-2 border-b border-rule px-4 py-2 text-ink-3">
                <span>A2 · Floor plans</span>
                <span className="shrink-0 tabular-nums">
                  {rightPx === null ? "··· px" : `${rightPx} px`}
                </span>
              </div>
              <p className="max-w-[60ch] px-4 py-3 text-[0.9rem] leading-relaxed text-ink-2 sm:px-5 sm:text-[0.95rem]">
                {TEXT}
              </p>
            </section>
          </div>

          {/* the separator's attributes, read back from the DOM */}
          <pre
            className="mt-4 overflow-x-auto whitespace-pre-wrap break-all font-mono text-[11px] leading-relaxed text-ink-3"
            aria-label="The separator's attributes as the DOM has them now"
          >
            {"<div"}
            {attrs.map(([n, v]) => (
              <span key={n} className="block pl-4">
                {n}=&quot;
                <span
                  className={
                    n.startsWith("aria-value") &&
                    n !== "aria-valuemin" &&
                    n !== "aria-valuemax"
                      ? "text-mark"
                      : "text-ink-2"
                  }
                >
                  {v}
                </span>
                &quot;
              </span>
            ))}
            {">"}
          </pre>
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3 sm:px-6">
          Sample data · ruler in percent of the width · hatched: release here
          and the list collapses · dotted: held at {lo}%
          {lo > MIN ? ` (${MIN_PX} px at this width)` : ""} · solid: open, {lo}{" "}
          to {MAX}%
        </figcaption>
      </figure>

      <Controls label="Split pane">
        <Button onClick={() => toggle("Button")}>
          {collapsed ? `Restore to ${back}%` : "Collapse"}
        </Button>
        <Button
          onClick={() => {
            setRestore(START);
            go(START, `Reset: ${Math.round(clamp(START, lo, MAX))}%`);
          }}
        >
          Reset
        </Button>
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="aria-valuenow" value={now} />
        <Readout
          label="Sheet list · viewer"
          value={leftPx === null ? "measuring" : `${leftPx} · ${rightPx} px`}
        />
        <Readout
          label="Enter will"
          value={
            collapsed
              ? `restore ${back}%`
              : `collapse, saving ${now}%`
          }
        />
        <Readout label="Last action" value={last} live />
      </div>

      <Hint>
        Tab to the separator · ← → step {STEP}% · Shift or Page keys step {BIG}%
        · Home collapses · End to {MAX}% · Enter collapses and restores · or
        drag it
      </Hint>
    </div>
  );
}
