"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Hint, Readout } from "@/lab/ui";
import { match, normalise, rankLabel, readProperties, type PropertyList } from "./properties";

/** How long the count waits after the last keystroke before it is spoken. */
const ANNOUNCE_DELAY = 500;
const FIRST_QUERY = "gap";

type Said = { n: number; text: string; at: number; keys: number };

const sentence = (count: number, q: string, total: number) =>
  !q
    ? `${total} properties. Type to filter.`
    : count === 0
      ? `No properties match ${q}.`
      : `${count} ${count === 1 ? "property matches" : "properties match"} ${q}.`;

export default function Build() {
  const [list, setList] = useState<PropertyList | null>(null);
  const [query, setQuery] = useState(FIRST_QUERY);
  const [open, setOpen] = useState(true);
  const [active, setActive] = useState(-1);
  const [focused, setFocused] = useState(false);
  const [chosen, setChosen] = useState<{ name: string; value: string } | null>(null);
  const [live, setLive] = useState("");
  const [said, setSaid] = useState<Said[]>([]);
  const [keys, setKeys] = useState(0);

  const id = useId();
  const inputId = `${id}-input`;
  const listId = `${id}-list`;
  const optId = (name: string) => `${id}-opt-${name}`;
  const timer = useRef<number>(0);
  const pendingKeys = useRef(0);
  const t0 = useRef(0);

  // the names depend on the browser, so they are read after hydration
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      t0.current = performance.now();
      setList(readProperties());
    });
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer.current);
    };
  }, []);

  const names = list?.names;
  const results = useMemo(() => (names ? match(names, query) : []), [names, query]);
  const q = normalise(query);
  const shown = open && !!list;
  // aria-expanded says whether a popup is on screen: an empty result hides the listbox
  const expanded = shown && results.length > 0;
  const activeName = shown && active >= 0 ? results[active]?.name : undefined;

  // keep the active option in view; DOM focus never leaves the input
  useEffect(() => {
    if (!activeName) return;
    document.getElementById(optId(activeName))?.scrollIntoView({ block: "nearest" });
    // optId is derived from id, which never changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeName]);

  /** Speak the count once the typing pauses, not on every keystroke. */
  const scheduleAnnouncement = (next: string) => {
    if (!names) return;
    pendingKeys.current++;
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const nq = normalise(next);
      const text = sentence(match(names, next).length, nq, names.length);
      const k = pendingKeys.current;
      pendingKeys.current = 0;
      setLive(text);
      setSaid((s) => [{ n: (s[0]?.n ?? 0) + 1, text, at: (performance.now() - t0.current) / 1000, keys: k }, ...s].slice(0, 4));
    }, ANNOUNCE_DELAY);
  };

  const type = (v: string) => {
    setQuery(v);
    setOpen(true);
    setActive(-1);
    setChosen(null);
    setKeys((k) => k + 1);
    scheduleAnnouncement(v);
  };

  const accept = (name: string) => {
    setQuery(name);
    setOpen(false);
    setActive(-1);
    setChosen({ name, value: getComputedStyle(document.body).getPropertyValue(name).trim() });
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    const n = results.length;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActive(e.altKey || !n ? -1 : 0);
      } else if (n) setActive((a) => (a + 1) % n);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActive(n - 1);
      } else if (n) setActive((a) => (a <= 0 ? n - 1 : a - 1));
    } else if (e.key === "Enter") {
      if (open && activeName) {
        e.preventDefault();
        accept(activeName);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      if (open) {
        setOpen(false);
        setActive(-1);
      } else if (query) type("");
    }
  };

  const total = list?.names.length ?? 0;
  const position = activeName ? `${active + 1} of ${results.length}` : null;

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,21rem)]">
          {/* the widget */}
          <div className="min-w-0 p-4 sm:p-6">
            <label htmlFor={inputId} className="t-meta text-ink-3">
              CSS property
            </label>
            <input
              id={inputId}
              type="text"
              role="combobox"
              aria-expanded={expanded}
              aria-controls={listId}
              aria-autocomplete="list"
              aria-activedescendant={activeName ? optId(activeName) : undefined}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              value={query}
              onChange={(e) => type(e.target.value)}
              onKeyDown={onKey}
              onFocus={() => setFocused(true)}
              onBlur={() => {
                setFocused(false);
                setOpen(false);
                setActive(-1);
              }}
              onClick={() => setOpen(true)}
              className="t-mono mt-2 block h-11 w-full border border-(--rule-strong) bg-paper px-3 text-base text-ink placeholder:text-ink-3 sm:text-[0.9375rem]"
              placeholder="gap, flexWrap, inset..."
            />
            <div className="mt-3 h-[17.5rem] border border-rule bg-paper">
              <ul
                id={listId}
                role="listbox"
                aria-label="CSS properties"
                hidden={!shown || !results.length}
                // the input keeps focus while an option is clicked
                onPointerDown={(e) => e.preventDefault()}
                className="h-full overflow-y-auto overscroll-contain"
              >
                {shown
                  ? results.map((r, i) => {
                      const on = i === active;
                      const len = r.at >= 0 ? q.length : 0;
                      return (
                        <li
                          key={r.name}
                          id={optId(r.name)}
                          role="option"
                          aria-selected={on}
                          onClick={() => accept(r.name)}
                          onPointerMove={() => i !== active && setActive(i)}
                          className={`t-mono flex cursor-default items-baseline justify-between gap-3 border-l-2 px-3 py-1.5 ${on ? "border-mark bg-(--mark-soft) text-ink" : "border-transparent text-ink-2"}`}
                        >
                          <span className="min-w-0 break-all">
                            {r.name.slice(0, Math.max(0, r.at))}
                            {len ? <mark className="bg-transparent text-mark underline decoration-1 underline-offset-[3px]">{r.name.slice(r.at, r.at + len)}</mark> : null}
                            {r.name.slice(Math.max(0, r.at) + len)}
                          </span>
                          {q ? (
                            <span className="t-meta shrink-0 text-ink-3" aria-hidden="true">
                              {rankLabel[r.rank]}
                            </span>
                          ) : null}
                        </li>
                      );
                    })
                  : null}
              </ul>
              {!list ? (
                <p className="t-meta p-3 text-ink-3">Reading property names from this browser...</p>
              ) : !shown ? (
                <p className="t-meta p-3 text-ink-3">List closed. Type, click the field or press Down Arrow to open it.</p>
              ) : !results.length ? (
                <p className="t-meta p-3 text-ink-3">No property name contains &ldquo;{q}&rdquo;.</p>
              ) : null}
            </div>
            {chosen ? (
              <p className="t-mono mt-3 break-all text-ink-2">
                <span className="t-meta text-ink-3">Chosen </span>
                {chosen.name}
                <span className="t-meta text-ink-3"> · on this page&apos;s body </span>
                <span className="text-ink">{chosen.value || "(empty string)"}</span>
              </p>
            ) : null}
            {/* what a screen reader is told; polite, so it waits for the reader to finish */}
            <p className="sr-only" aria-live="polite" aria-atomic="true">
              {live}
            </p>
          </div>

          {/* what assistive technology is given */}
          <div aria-hidden="true" className="min-w-0 border-t border-rule p-4 sm:p-6 lg:border-l lg:border-t-0">
            <p className="t-meta text-ink-3">The input, as assistive tech reads it</p>
            <dl className="t-mono mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[0.75rem]">
              <dt className="text-ink-3">role</dt>
              <dd className="text-ink">combobox</dd>
              <dt className="text-ink-3">aria-expanded</dt>
              <dd className={expanded ? "text-mark" : "text-ink"}>{String(expanded)}</dd>
              <dt className="text-ink-3">aria-autocomplete</dt>
              <dd className="text-ink">list</dd>
              <dt className="text-ink-3">aria-activedescendant</dt>
              <dd className={`break-all ${activeName ? "text-mark" : "text-ink-3"}`}>{activeName ? `the option ${activeName}, ${position}` : "not set"}</dd>
              <dt className="text-ink-3">DOM focus</dt>
              <dd className="text-ink">{focused ? "this input" : "elsewhere"}</dd>
            </dl>

            <p className="t-meta mt-6 text-ink-3">Live region · polite · after {ANNOUNCE_DELAY} ms of quiet</p>
            <ol className="mt-3 space-y-2">
              {said.length ? (
                said.map((s, i) => (
                  <li key={s.n} className={i ? "text-ink-3" : "text-ink"}>
                    <span className="t-mono block text-[0.8125rem]">&ldquo;{s.text}&rdquo;</span>
                    <span className="t-meta text-ink-3">
                      No. {s.n} · {s.at.toFixed(2)} s · {s.keys} {s.keys === 1 ? "edit" : "edits"}, one announcement
                    </span>
                  </li>
                ))
              ) : (
                <li className="t-mono text-[0.8125rem] text-ink-3">Nothing said yet. Type, and the count is spoken when you pause.</li>
              )}
            </ol>
          </div>
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          {list ? `${total} property names read from this browser, not a fixed list` : "Property names read from this browser"}
        </figcaption>
      </figure>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Names known" value={list ? total : "..."} />
        <Readout label="From getComputedStyle" value={list ? list.computed : "..."} />
        <Readout label="Only on .style" value={list ? list.styleOnly : "..."} />
        <Readout label="Matching" value={list ? results.length : "..."} />
      </div>
      <Readout label="Edits typed / announcements made" value={`${keys} / ${said.length ? said[0]!.n : 0}`} />

      <Hint>Type to filter · Down and Up move through the list · Enter chooses · Escape closes, then clears</Hint>
    </div>
  );
}
