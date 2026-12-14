"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { Button, Controls, Hint, Readout } from "@/lab/ui";
import { greedy as firstOccurrence, score, SCORE, type Cell } from "./fuzzy";

type Command = { id: string; label: string; hint: string; run: "copy" | "scroll" | `/${string}` };

const actions: Command[] = [
  { id: "copy", label: "Copy link to this page", hint: "Clipboard", run: "copy" },
  { id: "how", label: "Scroll to How it works", hint: "This page", run: "scroll" },
  { id: "lab", label: "Open the lab index", hint: "/lab", run: "/lab" },
  { id: "home", label: "Go to the home page", hint: "/", run: "/" },
  { id: "writing", label: "Read the writing", hint: "/writing", run: "/writing" },
];
/** What the palette needs of each experiment: the page passes these in, so
 * the browser never loads the whole lab registry and its notes. */
export type Entry = { slug: string; title: string; index: string; category: string };

const FIRST_QUERY = "hp";
const minus = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);

export default function Build({ experiments }: { experiments: Entry[] }) {
  const commands = useMemo<Command[]>(
    () => [...actions, ...experiments.map((b) => ({ id: b.slug, label: b.title, hint: `Lab ${b.index} · ${b.category}`, run: `/lab/${b.slug}` as const }))],
    [experiments],
  );
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const [query, setQuery] = useState(FIRST_QUERY);
  const [active, setActive] = useState(0);
  const [mac, setMac] = useState(false);
  const [status, setStatus] = useState("Nothing run yet");
  const [live, setLive] = useState("");

  const id = useId();
  const listId = `${id}-list`;
  const optId = (i: number) => `${id}-opt-${i}`;
  const input = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLDivElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const timer = useRef(0);

  const results = useMemo(() => {
    const out: { cmd: Command; s: NonNullable<ReturnType<typeof score>> }[] = [];
    for (const cmd of commands) {
      const s = score(cmd.label, query);
      if (s) out.push({ cmd, s });
    }
    // best score first; a tie goes to the shorter label
    if (query.trim()) out.sort((a, b) => b.s.score - a.s.score || a.cmd.label.length - b.cmd.label.length);
    return out;
  }, [commands, query]);
  const current = results[Math.min(active, results.length - 1)];
  const typed = query.replace(/\s+/g, "");

  const show = (focus: boolean) => {
    if (!open || focus) {
      const a = document.activeElement;
      if (a instanceof HTMLElement && a !== input.current) returnTo.current = a;
    }
    setOpen(true);
    if (focus)
      requestAnimationFrame(() => {
        input.current?.focus();
        input.current?.select();
      });
  };
  const hide = () => {
    setOpen(false);
    const back = returnTo.current?.isConnected ? returnTo.current : opener.current?.querySelector("button");
    back?.focus({ preventScroll: true });
    returnTo.current = null;
  };

  // Ctrl K or Cmd K, anywhere on the page
  useEffect(() => {
    const raf = requestAnimationFrame(() => setMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)));
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        const a = document.activeElement;
        if (a instanceof HTMLElement && a !== input.current) returnTo.current = a;
        setOpen(true);
        requestAnimationFrame(() => {
          input.current?.focus();
          input.current?.select();
        });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
      clearTimeout(timer.current);
    };
  }, []);

  useEffect(() => {
    if (open) document.getElementById(optId(active))?.scrollIntoView({ block: "nearest" });
    // optId depends only on id, which never changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, open]);

  const type = (v: string) => {
    setQuery(v);
    setActive(0);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const n = commands.filter((c) => score(c.label, v)).length;
      setLive(n ? `${n} ${n === 1 ? "command matches" : "commands match"}.` : "No commands match.");
    }, 400);
  };

  const run = (cmd: Command) => {
    if (cmd.run === "copy") {
      const url = location.href;
      (navigator.clipboard?.writeText(url) ?? Promise.reject())
        .then(() => setStatus(`Copied ${url}`))
        .catch(() => setStatus("The clipboard is not available here"));
    } else if (cmd.run === "scroll") {
      document.getElementById("how")?.scrollIntoView({ block: "start" });
      setStatus("Scrolled to How it works");
    } else {
      setStatus(`Opening ${cmd.run}`);
      router.push(cmd.run);
    }
    hide();
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    const n = results.length;
    if (e.key === "ArrowDown" && n) {
      e.preventDefault();
      setActive((a) => (a + 1) % n);
    } else if (e.key === "ArrowUp" && n) {
      e.preventDefault();
      setActive((a) => (a <= 0 ? n - 1 : a - 1));
    } else if (e.key === "Enter" && current) {
      e.preventDefault();
      run(current.cmd);
    } else if (e.key === "Escape") {
      e.preventDefault();
      hide();
    }
  };

  const shortcut = mac ? "⌘ K" : "Ctrl K";
  const naive = current && typed ? firstOccurrence(current.cmd.label, query) : null;
  const greedy = naive?.score ?? null;
  const sums = current ? tally(current.s.cells) : null;

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="grid lg:grid-cols-[minmax(0,27rem)_minmax(0,1fr)]">
          {/* the palette */}
          <div className="min-w-0 p-4 sm:p-6">
            {open ? (
              <div role="group" aria-label="Command palette" className="border border-(--rule-strong) bg-paper">
                <div className="flex items-center gap-3 border-b border-rule px-3">
                  <span className="t-meta text-mark" aria-hidden="true">
                    &rsaquo;
                  </span>
                  <input
                    ref={input}
                    type="text"
                    role="combobox"
                    aria-label="Search commands"
                    aria-expanded="true"
                    aria-controls={listId}
                    aria-autocomplete="list"
                    aria-activedescendant={current ? optId(Math.min(active, results.length - 1)) : undefined}
                    autoComplete="off"
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                    value={query}
                    onChange={(e) => type(e.target.value)}
                    onKeyDown={onKey}
                    placeholder="Type a command"
                    className="t-mono h-12 min-w-0 flex-1 bg-transparent text-base text-ink outline-offset-0 placeholder:text-ink-3 sm:text-[0.9375rem]"
                  />
                  <span className="t-meta shrink-0 border border-rule px-1.5 py-0.5 text-ink-3" aria-hidden="true">
                    Esc
                  </span>
                </div>
                <ul
                  id={listId}
                  role="listbox"
                  aria-label="Commands"
                  onPointerDown={(e) => e.preventDefault()}
                  className="h-[16.5rem] overflow-y-auto overscroll-contain py-1"
                >
                  {results.map(({ cmd, s }, i) => {
                    const on = i === Math.min(active, results.length - 1);
                    const hit = new Set(s.positions);
                    return (
                      <li
                        key={cmd.id}
                        id={optId(i)}
                        role="option"
                        aria-selected={on}
                        onClick={() => run(cmd)}
                        onPointerMove={() => !on && setActive(i)}
                        className={`flex cursor-default items-center justify-between gap-3 border-l-2 px-3 py-1.5 ${on ? "border-mark bg-(--mark-soft)" : "border-transparent"}`}
                      >
                        <span className="min-w-0">
                          <span className="t-mono block text-ink">
                            {[...cmd.label].map((ch, k) =>
                              hit.has(k) ? (
                                <mark key={k} className="bg-transparent text-mark underline decoration-1 underline-offset-[3px]">
                                  {ch}
                                </mark>
                              ) : (
                                <span key={k}>{ch}</span>
                              ),
                            )}
                          </span>
                          <span className="t-meta block text-ink-3">{cmd.hint}</span>
                        </span>
                        {typed ? (
                          <span className={`t-mono shrink-0 tabular-nums ${on ? "text-mark" : "text-ink-2"}`}>
                            <span className="sr-only">score </span>
                            {s.score}
                          </span>
                        ) : null}
                      </li>
                    );
                  })}
                  {!results.length ? <li className="t-meta px-3 py-2 text-ink-3">No command has these letters in this order.</li> : null}
                </ul>
                <p className="t-meta border-t border-rule px-3 py-2 text-ink-3">
                  {results.length} of {commands.length} match
                  <span className="hidden [@media(pointer:fine)]:inline"> · Up and Down move · Enter runs</span>
                  <span className="[@media(pointer:fine)]:hidden"> · Tap one to run it</span>
                </p>
              </div>
            ) : (
              <div className="grid h-[22.25rem] place-content-center gap-2 border border-dashed border-(--rule-strong) p-6 text-center">
                <p className="t-meta text-ink-2">Palette closed</p>
                <p className="t-meta text-ink-3">
                  <span className="hidden [@media(pointer:fine)]:inline">Press {shortcut} anywhere on this page</span>
                  <span className="[@media(pointer:fine)]:hidden">Tap Open palette below</span>
                </p>
              </div>
            )}
            <p className="sr-only" aria-live="polite" aria-atomic="true">
              {live}
            </p>
          </div>

          {/* the score, explained */}
          <div className="min-w-0 border-t border-rule p-4 sm:p-6 lg:border-l lg:border-t-0">
            {current && typed && sums ? (
              <>
                <p className="t-meta text-ink-3">
                  Why <span className="text-ink">{current.cmd.label}</span> scores <span className="text-mark">{current.s.score}</span>
                </p>
                <Alignment title="Best alignment" label={current.cmd.label} cells={current.s.cells} total={current.s.score} />
                {naive && naive.score !== current.s.score ? (
                  <Alignment title="First occurrence" label={current.cmd.label} cells={naive.cells} total={naive.score} muted />
                ) : null}
                <dl className="t-mono mt-6 grid max-w-[24rem] grid-cols-[minmax(0,1fr)_auto] gap-x-6 gap-y-1 text-[0.8125rem]">
                  <dt className="text-ink-3">
                    {sums.matches} letters matched × {SCORE.match}
                  </dt>
                  <dd className="text-right tabular-nums text-ink">{minus(sums.matches * SCORE.match)}</dd>
                  <dt className="text-ink-3">
                    {sums.wordStarts} at a word start × {SCORE.wordStart}
                  </dt>
                  <dd className="text-right tabular-nums text-ink">{minus(sums.wordStarts * SCORE.wordStart)}</dd>
                  <dt className="text-ink-3">
                    {sums.consecutive} right after the last × {SCORE.consecutive}
                  </dt>
                  <dd className="text-right tabular-nums text-ink">{minus(sums.consecutive * SCORE.consecutive)}</dd>
                  <dt className="text-ink-3">
                    {sums.gaps} {sums.gaps === 1 ? "gap" : "gaps"}, {sums.skipped} letters skipped
                  </dt>
                  <dd className="text-right tabular-nums text-ink">{minus(sums.gapCost)}</dd>
                  <dt className="border-t border-(--rule-strong) pt-1 text-ink">Score</dt>
                  <dd className="border-t border-(--rule-strong) pt-1 text-right tabular-nums text-mark">{current.s.score}</dd>
                </dl>
                <p className="mt-4 max-w-[46ch] text-[0.9375rem] leading-snug text-pretty text-ink-2">
                  {greedy === current.s.score
                    ? `Taking each letter's first occurrence, left to right, finds the same ${greedy}.`
                    : `Taking each letter's first occurrence, left to right, scores ${greedy}: ${current.s.score - (greedy ?? 0)} less than the best alignment, which the dynamic program finds.`}
                </p>
              </>
            ) : (
              <p className="t-meta text-ink-3">Type a few letters of a command and its score is taken apart here.</p>
            )}
            <p className="t-meta mt-6 text-ink-3">
              Rules · letter {minus(SCORE.match)} · word start {minus(SCORE.wordStart)} · consecutive {minus(SCORE.consecutive)} · gap {minus(SCORE.gapOpen)} then {minus(SCORE.gapExtend)} a letter
            </p>
          </div>
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          {commands.length} commands: {actions.length} actions and every experiment in the lab
        </figcaption>
      </figure>

      <div ref={opener}>
        <Controls label="Palette">
          <Button onClick={() => (open ? hide() : show(true))}>{open ? (
              "Close palette"
            ) : (
              <>
                Open palette<span className="hidden [@media(pointer:fine)]:inline"> · {shortcut}</span>
              </>
            )}</Button>
          <Button
            onClick={() => {
              type(FIRST_QUERY);
              show(true);
            }}
          >
            Example query
          </Button>
        </Controls>
      </div>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Commands" value={commands.length} />
        <Readout label="Matching" value={results.length} />
        <Readout label="Top score" value={typed && results[0] ? results[0].s.score : "none"} />
        <Readout label="Greedy, active" value={greedy ?? "none"} />
      </div>
      <Readout label="Last run" value={status} live />

      <Hint>{shortcut} opens and focuses the palette · Escape closes it and returns focus</Hint>
    </div>
  );
}

function tally(cells: Cell[]) {
  let matches = 0;
  let wordStarts = 0;
  let consecutive = 0;
  let gaps = 0;
  let skipped = 0;
  let gapCost = 0;
  for (const c of cells) {
    if (c.kind === "match") {
      matches++;
      if (c.wordStart) wordStarts++;
      if (c.consecutive) consecutive++;
    } else if (c.kind === "gap") {
      skipped++;
      gapCost += c.cost;
      if (c.cost === SCORE.gapOpen) gaps++;
    }
  }
  return { matches, wordStarts, consecutive, gaps, skipped, gapCost };
}

function describe(label: string, cells: Cell[], total: number) {
  const parts = cells.flatMap((c, k) =>
    c.kind === "match"
      ? [`${label[k]} ${c.base}${c.wordStart ? ` plus ${c.wordStart} word start` : ""}${c.consecutive ? ` plus ${c.consecutive} consecutive` : ""}`]
      : [],
  );
  return `${label}: ${parts.join(", ")}, gaps ${tally(cells).gapCost}, total ${total}.`;
}

/** A label drawn as cells, each with what it added or cost; the column sums to the total. */
function Alignment({ title, label, cells, total, muted }: { title: string; label: string; cells: Cell[]; total: number; muted?: boolean }) {
  return (
    <div className="mt-5">
      <p className="t-meta text-ink-3">
        {title} · <span className={muted ? "text-ink-2" : "text-mark"}>{total}</span>
      </p>
      <div className="mt-2 flex flex-wrap gap-y-2" role="img" aria-label={`${title}: ${describe(label, cells, total)}`}>
        {words(label).map(([from, to]) => (
          // a word and the space after it never break apart
          // a word with no points under any letter keeps no room for them, so a
          // wrapped line of plain letters leaves no empty band on a phone
          <span key={from} className="flex">
            {[...label.slice(from, to)].map((ch, k) => (
              <CellView
                key={from + k}
                ch={ch}
                cell={cells[from + k]!}
                muted={muted}
                bare={cells.slice(from, to).every((c) => c.kind !== "match" && c.kind !== "gap")}
              />
            ))}
          </span>
        ))}
      </div>
    </div>
  );
}

/** [start, end) of each word with its trailing space. */
function words(label: string) {
  const out: [number, number][] = [];
  const re = /\S+\s*/g;
  for (let m = re.exec(label); m; m = re.exec(label)) out.push([m.index, m.index + m[0].length]);
  return out;
}

/** One character of the label with the points it earned or cost written under it. */
function CellView({ ch, cell, muted, bare }: { ch: string; cell: Cell; muted?: boolean; bare?: boolean }) {
  const space = ch === " ";
  const lines: string[] =
    cell.kind === "match"
      ? [String(cell.base), ...(cell.wordStart ? [minus(cell.wordStart)] : []), ...(cell.consecutive ? [minus(cell.consecutive)] : [])]
      : cell.kind === "gap"
        ? [minus(cell.cost)]
        : [];
  return (
    <span className="flex w-[1.375rem] flex-col items-center sm:w-[1.625rem]" aria-hidden="true">
      <span
        className={`t-mono grid h-7 w-[1.25rem] place-items-center sm:w-[1.5rem] text-[0.9375rem] ${
          cell.kind === "match" ? (muted ? "border border-ink-2 text-ink" : "border border-mark bg-(--mark-soft) text-mark") : cell.kind === "gap" ? "border-b border-dashed border-ink-3 text-ink-3" : "text-ink-3"
        }`}
      >
        {space ? "·" : ch}
      </span>
      <span className={`mt-1 flex flex-col items-center font-mono ${bare ? "" : "min-h-[1.9rem]"} text-[0.625rem] leading-[0.95rem] tabular-nums`}>
        {lines.map((l, i) => (
          <span key={i} className={cell.kind === "match" ? (i ? "text-ink-2" : "text-ink") : "text-ink-3"}>
            {l}
          </span>
        ))}
      </span>
    </span>
  );
}
