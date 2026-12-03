"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button, Controls, Hint, Readout, Select } from "@/lab/ui";
import { runSnippet, score, segmentName, segments, type Run } from "./engine";
import { snippets, viaName, type Snippet } from "./snippets";

/** Height of one row of the comparison, in px. */
const ROW = 44;

const options = snippets.map((s, i) => ({
  value: s.id,
  label: `${i + 1}. ${s.title}`,
}));

type Result = { id: string; run: Run };
type Tally = Record<string, Record<string, number>>;

/** Keep a finished run, and count the order it produced among the orders seen for that snippet. */
function record(id: string, r: Run, setResult: (r: Result) => void, setTally: (f: (t: Tally) => Tally) => void) {
  setResult({ id, run: r });
  if (!r.complete) return;
  const key = r.entries.map((e) => e.label).join("");
  setTally((t) => ({
    ...t,
    [id]: { ...t[id], [key]: (t[id]?.[key] ?? 0) + 1 },
  }));
}

/** The code, line numbered, with each log's letter in the pencil colour. */
function Code({ code }: { code: string }) {
  return (
    <pre className="t-mono text-[11px] leading-[1.7] text-ink sm:text-[13px]">
      {code.split("\n").map((line, i) => (
        <span key={i} className="flex">
          <span aria-hidden="true" className="w-6 shrink-0 select-none pr-2 text-right text-ink-3">
            {i + 1}
          </span>
          <code className="min-w-0 whitespace-pre-wrap">
            {line.split(/(log\("[A-Z]"\))/).map((part, j) => {
              const m = /^log\("([A-Z])"\)$/.exec(part);
              return m ? (
                <span key={j}>
                  log(&quot;
                  <span className="font-semibold text-mark">{m[1]}</span>&quot;)
                </span>
              ) : (
                <span key={j}>{part}</span>
              );
            })}
          </code>
        </span>
      ))}
    </pre>
  );
}

export default function Build() {
  const [id, setId] = useState(snippets[0]!.id);
  const snippet = snippets.find((s) => s.id === id)!;
  // the first snippet starts with the reading order as its prediction, already run
  const [predicted, setPredicted] = useState<string[]>(() => snippets[0]!.logs.map((l) => l.label));
  const [result, setResult] = useState<Result | null>(null);
  const [tally, setTally] = useState<Tally>({});
  const busy = useRef(false);
  const panel = useRef<HTMLDivElement>(null);
  const helpId = useId();

  /** A button that disables itself would drop keyboard focus on the page; hand it to the next useful control instead. */
  const refocus = (selector: string) =>
    requestAnimationFrame(() => {
      const el = panel.current?.querySelector<HTMLButtonElement>(selector);
      if (el && (document.activeElement === document.body || (document.activeElement as HTMLButtonElement | null)?.disabled)) el.focus();
    });

  const run = (s: Snippet) => {
    if (busy.current) return;
    busy.current = true;
    // no state is set until the run is over, so React's own work stays out of the queues
    runSnippet(s).then((r) => {
      busy.current = false;
      record(s.id, r, setResult, setTally);
    });
  };

  // run the first snippet once, so the page opens on a finished comparison
  useEffect(() => {
    let live = true;
    const raf = requestAnimationFrame(() => {
      busy.current = true;
      runSnippet(snippets[0]!).then((r) => {
        busy.current = false;
        if (live) record(snippets[0]!.id, r, setResult, setTally);
      });
    });
    return () => {
      live = false;
      cancelAnimationFrame(raf);
    };
  }, []);

  const choose = (next: string) => {
    setId(next);
    setPredicted([]);
  };

  const shown = result && result.id === snippet.id ? result.run : null;
  const actual = shown?.entries.map((e) => e.label) ?? [];
  const n = snippet.logs.length;
  const segs = shown ? segments(shown.entries, snippet) : [];
  const sc = shown ? score(predicted, actual) : null;
  const seen = tally[snippet.id] ?? {};
  const runs = Object.values(seen).reduce((a, b) => a + b, 0);
  const orders = Object.keys(seen).length;
  const viaOf = (label: string) => snippet.logs.find((l) => l.label === label)?.via ?? "sync";
  const remaining = snippet.logs.filter((l) => !predicted.includes(l.label));

  const pick = (label: string) => {
    setPredicted((p) => [...p, label]);
    const next = remaining.find((l) => l.label !== label);
    refocus(next ? `[data-letter="${next.label}"] button` : "[data-run] button");
  };
  const undo = () => {
    setPredicted((p) => p.slice(0, -1));
    refocus(`[data-letter="${predicted.at(-1)}"] button`);
  };
  const clear = () => {
    setPredicted([]);
    refocus(`[data-letter="${snippet.logs[0]!.label}"] button`);
  };

  const summary = shown
    ? `${predicted.length ? `Predicted: ${predicted.join(", ")}. ` : ""}Logged in this order: ${actual.join(", ")}.${sc && predicted.length ? ` ${sc.inPlace} of ${n} in place.` : ""}`
    : "";

  return (
    <div className="space-y-8">
      <Controls label="Snippet">
        <Select label="Snippet" value={id} options={options} onChange={choose} />
      </Controls>

      <div className="grid border border-rule bg-paper-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-5 border-b border-rule p-3 sm:p-6 lg:border-b-0 lg:border-r">
          <p className="t-meta text-ink-3">
            Snippet {snippets.indexOf(snippet) + 1} of {snippets.length} · {snippet.title}
            {snippet.varies ? " · order can vary" : ""}
          </p>
          <Code code={snippet.code} />

          <div ref={panel} className="space-y-3 border-t border-rule pt-4">
            <p className="t-meta text-ink-3" id={helpId}>
              {remaining.length
                ? predicted.length
                  ? `Next: which log comes ${ordinal(predicted.length + 1)}?`
                  : "Your prediction: pick the logs in the order you expect"
                : "Prediction complete"}
            </p>
            <div role="group" aria-labelledby={helpId} className="flex flex-wrap gap-2">
              {snippet.logs.map((l) => (
                <span key={l.label} data-letter={l.label} className="contents">
                  <Button disabled={predicted.includes(l.label)} onClick={() => pick(l.label)} label={`Predict ${l.label} next`}>
                    {l.label}
                  </Button>
                </span>
              ))}
            </div>
            <Controls label="Prediction">
              <Button disabled={!predicted.length} onClick={undo}>
                Undo
              </Button>
              <Button disabled={!predicted.length} onClick={clear}>
                Clear
              </Button>
              <span data-run className="contents">
                <Button onClick={() => run(snippet)}>{shown ? "Run again" : "Run"}</Button>
              </span>
            </Controls>
          </div>
        </div>

        <figure className="p-3 sm:p-6">
          <div className="t-meta grid grid-cols-[3rem_minmax(1.25rem,1fr)_7rem_4.5rem] text-ink-3 sm:grid-cols-[4rem_minmax(3rem,1fr)_8rem_7rem]">
            <span>Predicted</span>
            <span />
            <span>Actual</span>
            <span>Loop step</span>
          </div>
          <div
            className="relative mt-2 grid grid-cols-[3rem_minmax(1.25rem,1fr)_7rem_4.5rem] sm:grid-cols-[4rem_minmax(3rem,1fr)_8rem_7rem]"
            style={{ height: n * ROW }}
            aria-hidden="true"
          >
            {/* predicted column */}
            <div className="relative">
              {Array.from({ length: n }, (_, i) => {
                const l = predicted[i];
                const ok = shown && l !== undefined && actual[i] === l;
                return (
                  <div key={i} className="absolute inset-x-0 flex items-center gap-2" style={{ top: i * ROW, height: ROW }}>
                    <span className="t-meta w-3 text-right text-ink-3">{i + 1}</span>
                    {l ? (
                      <span
                        className={`grid h-8 w-8 place-items-center border font-serif text-xl leading-none ${shown && !ok ? "border-mark text-mark" : "border-(--rule-strong) text-ink"}`}
                      >
                        {l}
                      </span>
                    ) : (
                      <span className="h-8 w-8 border border-dashed border-rule" />
                    )}
                  </div>
                );
              })}
            </div>

            {/* connectors: the same letter in both columns */}
            <div className="relative">
              <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox={`0 0 100 ${n * ROW}`} preserveAspectRatio="none">
                {shown &&
                  predicted.map((l, i) => {
                    const j = actual.indexOf(l);
                    if (j < 0) return null;
                    const same = i === j;
                    return (
                      <line
                        key={l}
                        x1={4}
                        x2={96}
                        y1={i * ROW + ROW / 2}
                        y2={j * ROW + ROW / 2}
                        stroke={same ? "var(--ink-3)" : "var(--mark)"}
                        strokeWidth={same ? 1 : 1.25}
                        vectorEffect="non-scaling-stroke"
                      />
                    );
                  })}
              </svg>
            </div>

            {/* actual column */}
            <div className="relative">
              {Array.from({ length: n }, (_, i) => {
                const e = shown?.entries[i];
                return (
                  <div key={i} className="absolute inset-x-0 flex items-center gap-2 pl-1 sm:pl-3" style={{ top: i * ROW, height: ROW }}>
                    {e ? (
                      <>
                        <span className="grid h-8 w-8 shrink-0 place-items-center border border-(--rule-strong) bg-paper font-serif text-xl leading-none text-ink">
                          {e.label}
                        </span>
                        <span className="t-meta min-w-0 leading-tight">
                          <span className="block text-ink-2">{viaName[viaOf(e.label)]}</span>
                          <span className="block tabular-nums text-ink-3">{e.t.toFixed(1)} ms</span>
                        </span>
                      </>
                    ) : (
                      <span className="t-meta grid h-8 w-8 place-items-center border border-dashed border-rule text-ink-3">?</span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* the loop's steps, bracketed */}
            <div className="relative">
              {segs.map((s, k) => (
                <div
                  key={k}
                  className={`absolute left-1 right-0 flex items-center border-y border-l pl-2 ${s.kind === "micro" ? "border-dashed border-ink-3" : "border-ink-2"}`}
                  style={{
                    top: s.from * ROW + 5,
                    height: (s.to - s.from + 1) * ROW - 10,
                  }}
                >
                  <span className={`t-meta leading-tight ${s.kind === "micro" ? "text-ink-3" : "text-ink"}`}>
                    {s.kind === "micro" ? (
                      <>
                        <span className="sm:hidden">Micro</span>
                        <span className="hidden sm:inline">Microtasks</span>
                      </>
                    ) : (
                      segmentName(s)
                    )}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <figcaption className="t-meta mt-4 border-t border-rule pt-3 text-ink-3">
            {shown
              ? shown.complete
                ? "Lines join each letter's predicted place to where it really ran. Times are from performance.now(), which browsers round."
                : "The run stopped after a second with logs missing."
              : `Not run yet: ${remaining.length ? `pick ${remaining.length === n ? "the" : "the remaining"} ${remaining.length} ${remaining.length === 1 ? "log" : "logs"}, then Run` : "press Run"}.`}
          </figcaption>
          <p className="sr-only" aria-live="polite" aria-atomic="true">
            {summary}
          </p>
        </figure>
      </div>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="In place" value={sc ? `${sc.inPlace} of ${n}` : "not run"} />
        <Readout label="Pairs in order" value={sc && sc.pairs ? `${sc.right} of ${sc.pairs}` : "not run"} />
        <Readout label="Last log after" value={shown?.entries.length ? `${shown.entries.at(-1)!.t.toFixed(1)} ms` : "not run"} />
        <Readout label="Runs · orders seen" value={`${runs} · ${orders}`} />
      </div>

      {shown ? (
        <p className="max-w-[62ch] text-pretty text-[1.0625rem] leading-relaxed text-ink-2">{snippet.lesson}</p>
      ) : (
        <Hint>Pick every letter in the order you think it will be logged, then press Run to see the real order.</Hint>
      )}
    </div>
  );
}

function ordinal(k: number) {
  const s = ["th", "st", "nd", "rd"];
  const v = k % 100;
  return `${k}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
}
