"use client";

import { Fragment, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useFrame } from "@/lab/kit";
import { Button, Controls, Readout, Select, Slider } from "@/lab/ui";
import { KEEP, type Hit, type Job, type Reply } from "./match";

const ROWS = 50;

const presets = [
  {
    value: "dates",
    label: "Dates, named groups",
    source: "(?<year>\\d{4})-(?<month>\\d{2})-(?<day>\\d{2})",
    flags: "g",
    text: "Sample data, a release log:\n2026-12-03 lab opened\n2026-11-28 springs tuned, see 2026-11-02\nnot dates: 26-1-3 and 20261203",
  },
  {
    value: "config",
    label: "Key and value per line",
    source: "^(\\w+)\\s*=\\s*(.*)$",
    flags: "gm",
    text: "# sample config\nname = lab\nport=3000\n  indented = skipped by ^\nmotion = reduced",
  },
  {
    value: "prices",
    label: "Prices, lookbehind",
    source: "(?<=\\$)(\\d+)(\\.\\d\\d)?",
    flags: "g",
    text: "Sample prices: coffee $3.50, tea $2, cake $4.75; 10% and a lone $ do not count.",
  },
  {
    value: "words",
    label: "Whole words, any case",
    source: "\\bthe\\b",
    flags: "gi",
    text: "The theme of the thesis: the other one. THE end, then the rest.",
  },
  {
    value: "runaway",
    label: "Runaway: (a+)+$",
    source: "^(a+)+$",
    flags: "",
    text: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa!",
  },
] as const;
type PresetId = (typeof presets)[number]["value"] | "custom";
const presetOptions = [...presets.map((p) => ({ value: p.value as PresetId, label: p.label })), { value: "custom" as PresetId, label: "Your own" }];

const FLAGS = [
  { f: "g", name: "global: every match, not just the first" },
  { f: "i", name: "ignore case" },
  { f: "m", name: "multiline: ^ and $ at each line" },
  { f: "s", name: "dotAll: . matches newlines" },
  { f: "u", name: "unicode: code points and \\p{...}" },
  { f: "y", name: "sticky: each match must start where the last ended" },
] as const;

type Result =
  | { kind: "done"; hits: Hit[]; total: number; names: (string | null)[]; ms: number }
  | { kind: "error"; message: string }
  | { kind: "stopped"; after: number };

type Runner = { worker: Worker; ready: Promise<void>; resolve: ((r: Reply) => void) | null };

const fmt = (n: number) => n.toLocaleString("en-US");
// the worker's clock is coarsened (to 0.1 ms without cross-origin isolation), so smaller is shown as such
const ms = (v: number) => (v < 0.1 ? "under 0.1 ms" : v < 10 ? `${v.toFixed(1)} ms` : `${Math.round(v)} ms`);

/** The text cut into plain runs and matches, for the layer under the textarea. */
function Highlights({ text, hits }: { text: string; hits: Hit[] }) {
  const out: ReactNode[] = [];
  let at = 0;
  hits.forEach((h, i) => {
    const s = Math.min(h.start, text.length);
    const e = Math.min(h.end, text.length);
    if (s < at) return;
    if (s > at) out.push(text.slice(at, s));
    out.push(
      e === s ? (
        <span key={i} className="-mr-px border-l border-mark" />
      ) : (
        <mark key={i} className="bg-(--mark-soft) text-transparent shadow-[inset_1px_0_var(--mark),inset_0_-1.5px_var(--mark)]">
          {text.slice(s, e)}
        </mark>
      ),
    );
    at = e;
  });
  out.push(text.slice(at));
  return <>{out}</>;
}

function GroupCell({ g }: { g: Hit["groups"][number] }) {
  return g ? (
    <>
      <span className="block break-all text-ink">{g.text === "" ? <span className="text-ink-3">empty</span> : g.text}</span>
      <span className="t-meta block text-ink-3">
        {g.start} to {g.end}
      </span>
    </>
  ) : (
    <span className="t-meta text-ink-3">unmatched</span>
  );
}

export default function Build() {
  const [preset, setPreset] = useState<PresetId>("dates");
  const [source, setSource] = useState<string>(presets[0].source);
  const [flags, setFlags] = useState<string>(presets[0].flags);
  const [text, setText] = useState<string>(presets[0].text);
  const [limit, setLimit] = useState(500);
  const [result, setResult] = useState<Result | null>(null);
  const [pending, setPending] = useState(false);
  const [support, setSupport] = useState(true);
  const id = useId();

  const runner = useRef<Runner | null>(null);
  const started = useRef(0);
  const progress = useRef<HTMLParagraphElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const limitRef = useRef(limit);
  useEffect(() => {
    limitRef.current = limit;
  }, [limit]);

  const fresh = (): Runner => {
    const worker = new Worker(new URL("./regex.worker.ts", import.meta.url), { type: "module" });
    const r: Runner = { worker, ready: Promise.resolve(), resolve: null };
    r.ready = new Promise<void>((ok, fail) => {
      worker.onmessage = (e: MessageEvent<Reply>) => (e.data.type === "ready" ? ok() : r.resolve?.(e.data));
      worker.onerror = () => fail(new Error("worker failed"));
    });
    return r;
  };

  // every change of pattern, flags or text is a new job; a job still running is abandoned with its worker
  useEffect(() => {
    if (typeof Worker !== "function") {
      const raf = requestAnimationFrame(() => setSupport(false));
      return () => cancelAnimationFrame(raf);
    }
    let cancelled = false;
    let timer = 0;
    const debounce = window.setTimeout(async () => {
      const r = (runner.current ??= fresh());
      try {
        await r.ready;
      } catch {
        if (!cancelled) setSupport(false);
        return;
      }
      if (cancelled) return;
      const job: Job = { id: Date.now(), source, flags, text };
      setPending(true);
      started.current = performance.now();
      const reply = await new Promise<Reply | null>((resolve) => {
        r.resolve = resolve;
        timer = window.setTimeout(() => resolve(null), limit);
        r.worker.postMessage(job);
      });
      clearTimeout(timer);
      r.resolve = null;
      if (reply === null) {
        // no answer in time: the only way to stop a regular expression is to stop its thread
        r.worker.terminate();
        if (runner.current === r) runner.current = null;
      }
      if (cancelled) return;
      setPending(false);
      if (progress.current) progress.current.textContent = "";
      if (reply === null) setResult({ kind: "stopped", after: limit });
      else if (reply.type === "error") setResult({ kind: "error", message: reply.message });
      else if (reply.type === "done") setResult({ kind: "done", hits: reply.hits, total: reply.total, names: reply.names, ms: reply.ms });
    }, 60);
    return () => {
      cancelled = true;
      clearTimeout(debounce);
      clearTimeout(timer);
      const r = runner.current;
      if (r?.resolve) {
        // the job in flight is out of date and may never answer: its worker goes, and the next job gets a fresh one
        r.worker.terminate();
        runner.current = null;
        r.resolve({ type: "ready" });
      }
    };
  }, [source, flags, text, limit]);

  useEffect(
    () => () => {
      runner.current?.worker.terminate();
      runner.current = null;
    },
    [],
  );

  // while a job runs, count up toward the limit; the page answers throughout
  useFrame(
    () => {
      const el = progress.current;
      if (!el) return;
      const t = performance.now() - started.current;
      el.textContent = t > 120 ? `Running in the worker: ${Math.round(t)} ms of ${limitRef.current} ms` : "";
    },
    pending,
    stage,
  );

  const choose = (p: PresetId) => {
    setPreset(p);
    const found = presets.find((x) => x.value === p);
    if (found) {
      setSource(found.source);
      setFlags(found.flags);
      setText(found.text);
    }
  };
  const toggle = (f: string) => {
    setPreset("custom");
    setFlags((s) => (s.includes(f) ? s.replace(f, "") : FLAGS.map((x) => x.f).filter((x) => x === f || s.includes(x)).join("")));
  };

  const done = result?.kind === "done" ? result : null;
  const hits = done?.hits ?? [];
  const names = done?.names ?? [];
  const shown = hits.slice(0, ROWS);
  const groupHead = (k: number) => `${k + 1}${names[k] ? ` ${names[k]}` : ""}`;

  // the engine escapes what a literal needs (a bare / in the pattern, for one); compiling does not run it
  let literal = `/${source}/${flags}`;
  try {
    literal = String(new RegExp(source, flags));
  } catch {}

  const status =
    result === null
      ? "Starting the worker"
      : result.kind === "done"
        ? `${fmt(result.total)} ${result.total === 1 ? "match" : "matches"} in ${ms(result.ms)}`
        : result.kind === "error"
          ? "Syntax error"
          : `Stopped at ${result.after} ms`;

  return (
    <div className="space-y-8">
      <Controls label="Example and limit">
        <Select label="Example" value={preset} options={presetOptions} onChange={choose} />
        <Slider label="Time limit" value={limit} min={100} max={3000} step={100} onChange={setLimit} format={(v) => `${v} ms`} width="w-52" />
      </Controls>

      <div ref={stage} className="border border-rule bg-paper-2">
        <div className="space-y-3 border-b border-rule p-3 sm:p-4">
          <label htmlFor={`${id}-p`} className="t-meta block text-ink-3">
            Pattern
          </label>
          <div className="t-mono flex items-center gap-1.5 text-ink-3">
            <span aria-hidden="true">/</span>
            <input
              id={`${id}-p`}
              value={source}
              onChange={(e) => {
                setPreset("custom");
                setSource(e.target.value);
              }}
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              className="t-mono h-9 min-w-0 flex-1 border border-(--rule-strong) bg-paper px-2 text-ink"
            />
            <span aria-hidden="true">/{flags}</span>
          </div>
          <div role="group" aria-label="Flags" className="flex flex-wrap gap-2">
            {FLAGS.map(({ f, name }) => (
              <Button key={f} pressed={flags.includes(f)} onClick={() => toggle(f)} label={`${f}, ${name}`}>
                <span className="normal-case">{f}</span>
              </Button>
            ))}
          </div>
          <p className="t-meta text-ink-3">
            {flags
              ? FLAGS.filter((x) => flags.includes(x.f)).map((x, k) => (
                  <Fragment key={x.f}>
                    {k ? " · " : ""}
                    <span className="normal-case text-ink">{x.f}</span> {x.name.split(":")[0]}
                  </Fragment>
                ))
              : "No flags: the first match only"}
          </p>
        </div>

        <div className="space-y-2 border-b border-rule p-3 sm:p-4">
          <div className="t-meta flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <label htmlFor={`${id}-t`} className="text-ink-3">
              Test text{preset !== "custom" ? " · sample data" : ""}
            </label>
            <span className={result?.kind === "done" ? "text-ink" : "text-mark"} aria-live="polite">
              {status}
            </span>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)] border border-(--rule-strong) bg-paper">
            <div aria-hidden="true" className="t-mono col-start-1 row-start-1 whitespace-pre-wrap break-words p-3 leading-[1.7] text-transparent">
              <Highlights text={text} hits={hits} />
              {"\n"}
            </div>
            <textarea
              id={`${id}-t`}
              value={text}
              onChange={(e) => {
                setPreset("custom");
                setText(e.target.value);
              }}
              spellCheck={false}
              autoCapitalize="off"
              className="t-mono col-start-1 row-start-1 resize-none overflow-hidden whitespace-pre-wrap break-words border-0 bg-transparent p-3 leading-[1.7] text-ink caret-mark"
            />
          </div>
          <p ref={progress} className="t-meta min-h-[1.4em] tabular-nums text-mark" aria-hidden="true" />
        </div>

        <div className="p-3 sm:p-4" aria-live="polite">
          {result?.kind === "error" ? (
            <p className="t-mono text-mark">{result.message}</p>
          ) : result?.kind === "stopped" ? (
            <div className="max-w-[62ch] space-y-2">
              <p className="t-meta text-mark">No answer within {result.after} ms</p>
              <p className="text-pretty text-ink-2">
                The worker was terminated, and a fresh one will take the next pattern. Scroll, type or press anything: this page never stopped answering, because the match ran on another thread.
              </p>
              {preset === "runaway" ? (
                <p className="text-pretty text-ink-2">
                  Here (a+)+ can split the 35 a&apos;s between its two loops in 2<sup>34</sup> ways, and the ! at the end makes every one of them fail, so the engine tries them all. Written as ^a+$ it fails at once.
                </p>
              ) : null}
            </div>
          ) : done && done.total === 0 ? (
            <p className="t-meta text-ink-3">No match</p>
          ) : done ? (
            <>
              {/* phones: one block per match */}
              <ol className="space-y-4 sm:hidden">
                {shown.map((h, i) => (
                  <li key={i} className="border-t border-rule pt-3">
                    <p className="t-meta text-ink-3">
                      Match {i + 1} · {h.start} to {h.end}
                    </p>
                    <p className="t-mono mt-1 break-all text-ink">{h.text === "" ? <span className="text-ink-3">empty</span> : h.text}</p>
                    {h.groups.length ? (
                      <dl className="t-mono mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
                        {h.groups.map((g, k) => (
                          <Fragment key={k}>
                            <dt className="t-meta pt-0.5 text-ink-3">{groupHead(k)}</dt>
                            <dd>
                              <GroupCell g={g} />
                            </dd>
                          </Fragment>
                        ))}
                      </dl>
                    ) : null}
                  </li>
                ))}
              </ol>
              {/* wider screens: a table, a column per group */}
              <table className="t-mono hidden w-full table-fixed border-collapse text-left sm:table">
                <thead>
                  <tr className="t-meta text-ink-3">
                    <th scope="col" className="w-10 pb-2 font-normal">
                      #
                    </th>
                    <th scope="col" className="pb-2 pr-3 font-normal">
                      Match
                    </th>
                    {names.map((_, k) => (
                      <th key={k} scope="col" className="pb-2 pr-3 font-normal">
                        Group {groupHead(k)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {shown.map((h, i) => (
                    <tr key={i} className="border-t border-rule align-top">
                      <td className="py-2 text-ink-3">{i + 1}</td>
                      <td className="py-2 pr-3">
                        <GroupCell g={{ text: h.text, start: h.start, end: h.end }} />
                      </td>
                      {h.groups.map((g, k) => (
                        <td key={k} className="py-2 pr-3">
                          <GroupCell g={g} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {done.total > ROWS ? (
                <p className="t-meta mt-3 text-ink-3">
                  Listing the first {ROWS} of {fmt(done.total)} matches{done.total > KEEP ? `; the worker sends back the first ${KEEP}` : ""}
                </p>
              ) : null}
            </>
          ) : (
            <p className="t-meta text-ink-3">{support ? "Starting the worker" : ""}</p>
          )}
        </div>
      </div>

      {!support ? <p className="t-meta text-ink-3">This browser could not start a Web Worker, so patterns cannot run here safely.</p> : null}

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Matches" value={done ? fmt(done.total) : "none"} />
        <Readout label="Capture groups" value={done ? String(done.names.length) : "none"} />
        <Readout label="Time in the worker" value={done ? ms(done.ms) : result?.kind === "stopped" ? `over ${result.after} ms` : "none"} />
        <Readout label="Literal" value={<span className="break-all">{literal}</span>} />
      </div>
    </div>
  );
}
