"use client";

import { useEffect, useId, useReducer, useRef, useState, type KeyboardEvent } from "react";
import { useReducedMotion } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Slider } from "@/lab/ui";
import { PANELS } from "./drawings";

type Mode = "auto" | "manual";
const N = PANELS.length;

type Line = { n: number; text: string };
type Side = {
  /** Where the keyboard is in the list: the tab that has, or last had, focus. */
  cursor: number;
  /** The tab with aria-selected="true": its panel is the one on show. */
  selected: number;
  /** The panel whose (simulated) load has finished and is drawn. */
  shown: number;
  /** The load in flight, if any. */
  pending: { tab: number; n: number } | null;
  keys: number;
  requested: number;
  dropped: number;
  drawn: number;
  log: Line[];
  lines: number;
};
type State = Record<Mode, Side>;
type Action =
  | { side: Mode; type: "key"; key: string; delay: number }
  | { side: Mode; type: "focus"; i: number; delay: number }
  | { side: Mode; type: "click"; i: number; delay: number }
  | { side: Mode; type: "loaded"; n: number }
  | { type: "reset" };

const fresh = (): Side => ({ cursor: 0, selected: 0, shown: 0, pending: null, keys: 0, requested: 0, dropped: 0, drawn: 0, log: [], lines: 0 });
const initial: State = { auto: fresh(), manual: fresh() };

const KEY_NAME: Record<string, string> = { ArrowRight: "→", ArrowLeft: "←", Home: "Home", End: "End", Enter: "Enter", " ": "Space" };
const name = (i: number) => PANELS[i]!.name;

function say(s: Side, text: string): Side {
  const n = s.lines + 1;
  return { ...s, lines: n, log: [{ n, text }, ...s.log].slice(0, 4) };
}

/** Select a tab and start loading its panel; a load still in flight is thrown away. */
function select(s: Side, tab: number, delay: number, how: string): Side {
  if (tab === s.selected) return say(s, `${how} ${name(tab)}: already selected, nothing loads`);
  const n = s.requested + 1;
  const dropped = s.pending ? `, load #${s.pending.n} thrown away` : "";
  const next: Side = { ...s, selected: tab, requested: n, dropped: s.dropped + (s.pending ? 1 : 0) };
  if (delay === 0) return say({ ...next, shown: tab, pending: null, drawn: s.drawn + 1 }, `${how} ${name(tab)}: select, load #${n} drawn at once${dropped}`);
  return say({ ...next, pending: { tab, n } }, `${how} ${name(tab)}: select, load #${n} starts${dropped}`);
}

function reduce(state: State, a: Action): State {
  if (a.type === "reset") return initial;
  const s = state[a.side];
  let next = s;
  if (a.type === "loaded") {
    if (s.pending?.n !== a.n) return state;
    next = say({ ...s, shown: s.pending.tab, pending: null, drawn: s.drawn + 1 }, `Load #${a.n} done: ${name(s.pending.tab)} drawn`);
  } else if (a.type === "click") {
    next = select({ ...s, cursor: a.i }, a.i, a.delay, "Click");
  } else if (a.type === "focus") {
    if (a.i === s.cursor) return state;
    // focus came back into the list from outside (Tab or Shift Tab)
    const moved = { ...s, cursor: a.i };
    next = a.side === "auto" ? select(moved, a.i, a.delay, "Focus") : say(moved, `Tab in: focus lands on ${name(a.i)}, the tab with tabindex 0`);
  } else {
    const k = KEY_NAME[a.key] ?? a.key;
    const counted = { ...s, keys: s.keys + 1 };
    if (a.key === "Enter" || a.key === " ") {
      next = a.side === "manual" ? select(counted, s.cursor, a.delay, k) : say(counted, `${k}: ${name(s.cursor)} is already selected`);
    } else {
      const to =
        a.key === "ArrowRight" ? (s.cursor + 1) % N : a.key === "ArrowLeft" ? (s.cursor + N - 1) % N : a.key === "Home" ? 0 : a.key === "End" ? N - 1 : -1;
      if (to < 0) return state;
      const moved = { ...counted, cursor: to };
      next = a.side === "auto" ? select(moved, to, a.delay, k) : say(moved, `${k} ${name(to)}: focus only, panel unchanged`);
    }
  }
  return { ...state, [a.side]: next };
}

const HANDLED = new Set(["ArrowRight", "ArrowLeft", "Home", "End", "Enter", " "]);

function Panel({ i, side, ids, delay, reduced }: { i: number; side: Side; ids: { tab: string; panel: string }; delay: number; reduced: boolean }) {
  const bar = useRef<HTMLDivElement>(null);
  const uid = useId();
  const loading = side.pending?.tab === i;
  const n = side.pending?.n;
  useEffect(() => {
    if (!loading || reduced || !bar.current) return;
    const anim = bar.current.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: delay, easing: "linear", fill: "forwards" });
    return () => anim.cancel();
  }, [loading, n, delay, reduced]);
  const p = PANELS[i]!;
  return (
    <div
      role="tabpanel"
      id={ids.panel}
      aria-labelledby={ids.tab}
      aria-busy={loading || undefined}
      hidden={i !== side.selected}
      tabIndex={0}
      className="border-x border-b border-(--rule-strong) bg-paper"
    >
      {loading ? (
        <div className="grid h-52 place-items-center px-4 text-center sm:h-60">
          <div className="w-full max-w-[16rem] space-y-3">
            <p className="t-meta text-ink-3">
              Loading {p.name} · load #{n} · {delay} ms
            </p>
            <div className="h-px w-full bg-rule">
              <div ref={bar} className="h-px w-full origin-left bg-mark" style={{ transform: reduced ? "scaleX(1)" : "scaleX(0)" }} />
            </div>
          </div>
        </div>
      ) : (
        <figure>
          <svg viewBox="0 0 300 172" className="block h-52 w-full sm:h-60" role="img" aria-label={`Sample drawing: ${p.caption}`}>
            <p.Draw uid={uid} />
          </svg>
        </figure>
      )}
    </div>
  );
}

function Card({
  mode,
  side,
  dispatch,
  delay,
  reduced,
}: {
  mode: Mode;
  side: Side;
  dispatch: (a: Action) => void;
  delay: number;
  reduced: boolean;
}) {
  const base = useId();
  const ids = PANELS.map((_, i) => ({ tab: `${base}-tab-${i}`, panel: `${base}-panel-${i}` }));
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const list = useRef<HTMLDivElement>(null);
  const pointer = useRef(false);
  const [hasFocus, setHasFocus] = useState(false);
  const auto = mode === "auto";

  // the roving part: when the cursor moves while the list has focus, focus follows it
  useEffect(() => {
    const el = tabs.current[side.cursor];
    if (el && list.current?.contains(document.activeElement) && document.activeElement !== el) el.focus();
  }, [side.cursor]);

  // automatic: tabindex 0 follows focus (which is also the selection).
  // manual: tabindex 0 stays on the selected tab, so Tab back in lands there.
  const stop = auto ? side.cursor : side.selected;

  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!HANDLED.has(e.key) || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    if (e.repeat && (e.key === "Enter" || e.key === " ")) return;
    dispatch({ side: mode, type: "key", key: e.key, delay });
  };

  const panelState = (i: number) => (side.pending?.tab === i ? "loading" : i === side.selected ? "drawn" : "hidden");

  return (
    <section aria-labelledby={`${base}-h`} className="min-w-0 p-4 sm:p-6">
      <h3 id={`${base}-h`} className="t-meta text-ink">
        {auto ? "Automatic activation" : "Manual activation"}
      </h3>
      <p className="t-meta mt-1 text-ink-3">{auto ? "Selection follows focus" : "Arrows move focus · Enter or Space selects"}</p>

      <div
        ref={list}
        role="tablist"
        aria-label={`House drawings, ${auto ? "automatic" : "manual"} activation`}
        className="mt-5 flex min-w-0 border-b border-(--rule-strong)"
        onFocus={() => setHasFocus(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHasFocus(false);
        }}
      >
        {PANELS.map((p, i) => {
          const sel = i === side.selected;
          return (
            <button
              key={p.name}
              ref={(el) => {
                tabs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={ids[i]!.tab}
              aria-selected={sel}
              aria-controls={ids[i]!.panel}
              tabIndex={i === stop ? 0 : -1}
              onKeyDown={onKey}
              onPointerDown={() => {
                pointer.current = true;
              }}
              onFocus={() => {
                // a click focuses the tab first; the click itself does the work
                if (pointer.current) pointer.current = false;
                else dispatch({ side: mode, type: "focus", i, delay });
              }}
              onClick={() => {
                pointer.current = false;
                dispatch({ side: mode, type: "click", i, delay });
              }}
              className={`t-meta relative -mb-px min-w-0 border px-1.5 py-2.5 tracking-normal sm:px-3 sm:tracking-[0.04em] ${
                sel ? "border-(--rule-strong) border-b-paper bg-paper text-mark" : "border-transparent text-ink-2 hover:text-ink"
              }`}
            >
              {p.name}
            </button>
          );
        })}
      </div>
      {PANELS.map((p, i) => (
        <Panel key={p.name} i={i} side={side} ids={ids[i]!} delay={delay} reduced={reduced} />
      ))}

      {/* the attributes each tab carries right now */}
      <table className="mt-5 w-full table-fixed border-collapse font-mono text-[11px] tabular-nums">
        <caption className="sr-only">State of each tab in the {auto ? "automatic" : "manual"} list</caption>
        <thead>
          <tr className="border-b border-rule text-ink-3">
            <th scope="col" className="w-[38%] py-1.5 text-left font-normal">
              <span className="sr-only">Attribute</span>
            </th>
            {PANELS.map((p) => (
              <th key={p.name} scope="col" className="truncate py-1.5 text-left font-normal uppercase">
                <abbr title={p.name} className="no-underline sm:hidden">
                  {p.short}
                </abbr>
                <span className="hidden sm:inline">{p.name}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="text-ink-2">
          <tr className="border-b border-rule">
            <th scope="row" className="py-1.5 text-left font-normal text-ink-3">
              tabindex
            </th>
            {PANELS.map((p, i) => (
              <td key={p.name} className={i === stop ? "text-mark" : ""}>
                {i === stop ? "0" : "-1"}
              </td>
            ))}
          </tr>
          <tr className="border-b border-rule">
            <th scope="row" className="py-1.5 text-left font-normal text-ink-3">
              aria-selected
            </th>
            {PANELS.map((p, i) => (
              <td key={p.name} className={i === side.selected ? "text-mark" : ""}>
                {String(i === side.selected)}
              </td>
            ))}
          </tr>
          <tr className="border-b border-rule">
            <th scope="row" className="py-1.5 text-left font-normal text-ink-3">
              focus
            </th>
            {PANELS.map((p, i) => (
              <td key={p.name} className={i === side.cursor && hasFocus ? "text-mark" : ""}>
                {i === side.cursor ? (hasFocus ? "here" : "last") : ""}
              </td>
            ))}
          </tr>
          <tr className="border-b border-rule">
            <th scope="row" className="py-1.5 text-left font-normal text-ink-3">
              panel hidden
            </th>
            {PANELS.map((p, i) => {
              const st = panelState(i);
              return (
                <td key={p.name} className={st === "loading" ? "text-mark" : st === "drawn" ? "text-ink" : ""}>
                  {st === "loading" ? "busy" : st === "drawn" ? "false" : "true"}
                </td>
              );
            })}
          </tr>
        </tbody>
      </table>

      <dl className="mt-5 grid grid-cols-4 gap-3">
        {[
          ["Keys", side.keys],
          ["Loads", side.requested],
          ["Thrown", side.dropped],
          ["Drawn", side.drawn],
        ].map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="t-meta truncate text-ink-3">{k}</dt>
            <dd className={`t-mono mt-1 tabular-nums ${k === "Thrown" && Number(v) > 0 ? "text-mark" : "text-ink"}`}>{v}</dd>
          </div>
        ))}
      </dl>

      <ol className="mt-5 min-h-[5.5rem] space-y-1 border-t border-rule pt-3 font-mono text-[11px] leading-snug text-ink-2" aria-label="Event log, newest first">
        {side.log.length ? (
          side.log.map((l, i) => (
            <li key={l.n} className={i ? "text-ink-3" : "text-ink"}>
              <span className="text-ink-3 tabular-nums">{String(l.n).padStart(2, "0")} </span>
              {l.text}
            </li>
          ))
        ) : (
          <li className="text-ink-3">No events yet. Focus the {auto ? "automatic" : "manual"} tabs and press →.</li>
        )}
      </ol>
    </section>
  );
}

const SCRIPT = ["ArrowRight", "ArrowRight", "ArrowRight", "Enter"] as const;

export default function Build() {
  const [state, dispatch] = useReducer(reduce, initial);
  const [delay, setDelay] = useState(400);
  const [playing, setPlaying] = useState(false);
  const reduced = useReducedMotion();
  const timers = useRef<number[]>([]);

  // each list's load in flight finishes after the simulated delay
  const autoPending = state.auto.pending;
  const manualPending = state.manual.pending;
  useEffect(() => {
    if (!autoPending) return;
    const t = window.setTimeout(() => dispatch({ side: "auto", type: "loaded", n: autoPending.n }), delay);
    return () => clearTimeout(t);
  }, [autoPending, delay]);
  useEffect(() => {
    if (!manualPending) return;
    const t = window.setTimeout(() => dispatch({ side: "manual", type: "loaded", n: manualPending.n }), delay);
    return () => clearTimeout(t);
  }, [manualPending, delay]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const send = (key: string) => {
    dispatch({ side: "auto", type: "key", key, delay });
    dispatch({ side: "manual", type: "key", key, delay });
  };
  /** The same four keys to both lists, a little faster than a load. */
  const play = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    if (reduced) {
      SCRIPT.forEach(send);
      return;
    }
    const gap = Math.max(120, Math.round(delay * 0.6));
    setPlaying(true);
    SCRIPT.forEach((k, i) => {
      timers.current.push(window.setTimeout(() => send(k), i * gap));
    });
    timers.current.push(window.setTimeout(() => setPlaying(false), (SCRIPT.length - 1) * gap + 1));
  };
  const reset = () => {
    timers.current.forEach(clearTimeout);
    setPlaying(false);
    dispatch({ type: "reset" });
  };

  const a = state.auto;
  const m = state.manual;

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="grid divide-y divide-rule lg:grid-cols-2 lg:divide-x lg:divide-y-0">
          <Card mode="auto" side={a} dispatch={dispatch} delay={delay} reduced={reduced} />
          <Card mode="manual" side={m} dispatch={dispatch} delay={delay} reduced={reduced} />
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3 sm:px-6">
          Sample drawings · each selection loads its panel after a simulated {delay} ms · the table is each tab&apos;s attributes as rendered, busy while a panel loads
        </figcaption>
      </figure>

      <Controls label="Tabs">
        <Slider label="Panel load" value={delay} min={0} max={1200} step={50} onChange={setDelay} format={(v) => `${v} ms`} width="w-48" />
        <Button onClick={play} disabled={playing}>
          Send → → → Enter to both
        </Button>
        <Button onClick={reset}>Start over</Button>
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Loads · automatic" value={`${a.requested} started · ${a.dropped} thrown`} />
        <Readout label="Loads · manual" value={`${m.requested} started · ${m.dropped} thrown`} />
        <Readout label="Manual · focus, selected" value={`${name(m.cursor)}, ${name(m.selected)}`} />
        <Readout label="On show · auto, manual" value={`${name(a.shown)}, ${name(m.shown)}`} />
      </div>

      <Hint>Tab into a list · ← → move · Home and End jump · Enter or Space selects in the manual list · Tab again reaches the panel</Hint>
    </div>
  );
}
