"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Button, Readout, Select } from "@/lab/ui";
import { jqPath, jsPath, lineCol, parse, pointerOf, utf8, type JNode, type Kind } from "./parse";
import { firstClosed, firstPick, sampleOptions, samples, type Sample } from "./samples";

/** Children listed per container before a "show more" row. */
const PAGE = 100;

type Row =
  | { type: "node"; id: string; node: JNode; parent: string | null; pos: number; size: number }
  | { type: "more"; id: string; owner: JNode; left: number; depth: number };

const fmt = (v: number) => v.toLocaleString("en-GB");
const bytesText = (b: number) => (b < 1024 ? `${b} B` : `${(b / 1024).toFixed(b < 10240 ? 2 : 1)} kB`);
const plural = (n: number, one: string, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`;

/** Every ancestor of a pointer, open, so the node it names is on screen. */
function openTo(pointer: string, closed: string[] = []) {
  const m = new Map<string, boolean>(closed.map((p) => [p, false]));
  const parts = pointer.split("/");
  for (let k = 1; k < parts.length; k++) m.set(parts.slice(0, k).join("/"), true);
  return m;
}

/**
 * A row id for every node. The JSON Pointer would do, except that an object
 * may repeat a name: an earlier, replaced copy gets its source offset added,
 * and its descendants inherit the difference.
 */
type Placed = JNode & { id: string };

function index(root: JNode) {
  const byId = new Map<string, Placed>();
  const counts: Record<Kind, number> = { object: 0, array: 0, string: 0, number: 0, boolean: 0, null: 0 };
  let deepest = 0;
  let lossy = 0;
  let shadowed = 0;
  const walk = (n: JNode, parent: string | null) => {
    const own = parent === null ? "" : `${parent}/${String(n.key).replace(/~/g, "~0").replace(/\//g, "~1")}${n.shadowed ? `@${n.start}` : ""}`;
    byId.set(own, Object.assign(n, { id: own }));
    counts[n.kind]++;
    deepest = Math.max(deepest, n.depth);
    if (n.lossy) lossy++;
    if (n.shadowed) shadowed++;
    n.children?.forEach((c) => walk(c, own));
  };
  walk(root, null);
  return { byId, counts, deepest, lossy, shadowed };
}

function preview(n: JNode, open: boolean) {
  if (n.kind === "object") return open ? "{" : `{…} ${plural(n.children!.length, "key")}`;
  if (n.kind === "array") return open ? "[" : `[…] ${plural(n.children!.length, "item")}`;
  if (n.kind === "string") {
    const s = JSON.stringify(n.value);
    return s.length > 64 ? `${s.slice(0, 62)}…"` : s;
  }
  return String(n.value);
}

/** The row id index() gave a node. */
const idOf = (n: JNode) => (n as Placed).id;

export default function Build() {
  const id = useId();
  const [sample, setSample] = useState<Sample>("order");
  const [text, setText] = useState(samples.order);
  const [pick, setPick] = useState(firstPick.order);
  const [opened, setOpened] = useState(() => openTo(firstPick.order, firstClosed.order));
  const [limits, setLimits] = useState(() => new Map<string, number>());
  const [copied, setCopied] = useState<string | null>(null);
  // bumped when an example loads: scroll the tree (not the page) to its selection
  const [reveal, setReveal] = useState(0);

  const result = useMemo(() => parse(text), [text]);
  const info = useMemo(() => (result.ok ? index(result.root) : null), [result]);
  const typed = useMemo(() => utf8(text), [text]);

  const isOpen = (n: JNode) => !!n.children?.length && (opened.get(idOf(n)) ?? n.depth < 2);

  const rows = useMemo(() => {
    if (!result.ok || !info) return [] as Row[];
    const out: Row[] = [];
    const visit = (n: JNode, parent: string | null, pos: number, size: number) => {
      out.push({ type: "node", id: idOf(n), node: n, parent, pos, size });
      if (!n.children?.length || !(opened.get(idOf(n)) ?? n.depth < 2)) return;
      const shown = Math.min(n.children.length, limits.get(idOf(n)) ?? PAGE);
      for (let k = 0; k < shown; k++) visit(n.children[k]!, idOf(n), k + 1, n.children.length);
      if (shown < n.children.length) out.push({ type: "more", id: `more:${idOf(n)}`, owner: n, left: n.children.length - shown, depth: n.depth + 1 });
    };
    visit(result.root, null, 1, 1);
    return out;
  }, [result, info, opened, limits]);

  const selected = result.ok && info ? (info.byId.get(pick) ?? (result.root as Placed)) : null;
  // the row that takes Tab: the selected one if it is on screen, else the first
  const focusId = rows.some((r) => r.id === pick) ? pick : rows[0]?.id;

  const choose = (s: Sample) => {
    setSample(s);
    if (s === "custom") return;
    setText(samples[s]);
    setPick(firstPick[s]);
    setOpened(openTo(firstPick[s], firstClosed[s]));
    setReveal((r) => r + 1);
    setLimits(new Map());
  };

  const toggle = (n: JNode, open = !isOpen(n)) => {
    if (!n.children?.length) return;
    setOpened((m) => new Map(m).set(idOf(n), open));
  };
  const more = (owner: JNode) => setLimits((m) => new Map(m).set(idOf(owner), (m.get(idOf(owner)) ?? PAGE) + PAGE));

  // keyboard focus follows the selection, after the rows for it exist
  const tree = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<string | null>(null);
  useEffect(() => {
    const want = pendingFocus.current;
    if (want === null) return;
    pendingFocus.current = null;
    const el = tree.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(want)}"]`);
    el?.focus();
  });
  useEffect(() => {
    const box = tree.current;
    const el = box?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!box || !el) return;
    const top = el.offsetTop;
    if (top < box.scrollTop || top + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = Math.max(0, top - box.clientHeight / 2);
  }, [reveal]);
  const go = (rowId: string) => {
    pendingFocus.current = rowId;
    if (!rowId.startsWith("more:")) setPick(rowId);
    else tree.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(rowId)}"]`)?.focus();
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const current = (e.target as HTMLElement).closest<HTMLElement>("[data-row]")?.dataset.row;
    const at = rows.findIndex((r) => r.id === current);
    if (at < 0) return;
    const row = rows[at]!;
    const k = e.key;
    let handled = true;
    if (k === "ArrowDown") {
      if (at + 1 < rows.length) go(rows[at + 1]!.id);
    } else if (k === "ArrowUp") {
      if (at > 0) go(rows[at - 1]!.id);
    } else if (k === "Home") go(rows[0]!.id);
    else if (k === "End") go(rows[rows.length - 1]!.id);
    else if (k === "ArrowRight") {
      if (row.type === "node" && row.node.children?.length) {
        if (!isOpen(row.node)) toggle(row.node, true);
        else if (rows[at + 1]) go(rows[at + 1]!.id);
      }
    } else if (k === "ArrowLeft") {
      if (row.type === "node" && isOpen(row.node)) toggle(row.node, false);
      else {
        const parent = row.type === "node" ? row.parent : idOf(row.owner);
        if (parent !== null) go(parent);
      }
    } else if (k === "Enter" || k === " ") {
      if (row.type === "more") {
        more(row.owner);
        pendingFocus.current = idOf(row.owner.children![limits.get(idOf(row.owner)) ?? PAGE]!);
        setPick(pendingFocus.current);
      } else toggle(row.node);
    } else handled = false;
    if (handled) e.preventDefault();
  };

  // the source: select a node's text, or the character where parsing stopped
  const area = useRef<HTMLTextAreaElement>(null);
  const showInSource = (start: number, end: number) => {
    const ta = area.current;
    if (!ta) return;
    ta.focus();
    ta.setSelectionRange(start, end);
    const lh = parseFloat(getComputedStyle(ta).lineHeight) || 20;
    ta.scrollTop = Math.max(0, (lineCol(text, start).line - 3) * lh);
  };

  const copyTimer = useRef(0);
  useEffect(() => () => clearTimeout(copyTimer.current), []);
  const copy = (key: string, value: string) => {
    const done = () => {
      setCopied(key);
      clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(null), 1600);
    };
    const select = () => {
      const node = document.getElementById(`${id}-${key}`);
      const sel = getSelection();
      if (!node || !sel) return;
      const r = document.createRange();
      r.selectNodeContents(node);
      sel.removeAllRanges();
      sel.addRange(r);
    };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(value).then(done, select);
    else select();
  };

  // what the browser's own parser says about the same text, for comparison
  const native = useMemo(() => {
    if (result.ok) return null;
    try {
      JSON.parse(text);
      return "accepts it";
    } catch (e) {
      return e instanceof Error ? e.message : String(e);
    }
  }, [result, text]);

  const err = result.ok ? null : result.error;
  const excerpt = useMemo(() => {
    if (!err) return null;
    const lines = text.split("\n");
    const from = Math.max(0, err.line - 3);
    const width = 56;
    // a long line is shown as a window around the column
    const off = Math.max(0, err.col - 1 - Math.floor(width * 0.6));
    const clip = (s: string) => {
      const t = s.replace(/\t/g, " ").replace(/\r/g, "");
      return (off ? "…" : "") + t.slice(off, off + width) + (t.length > off + width ? "…" : "");
    };
    const gutter = String(err.line).length;
    const out = lines.slice(from, err.line).map((l, k) => `${String(from + k + 1).padStart(gutter)} │ ${clip(l)}`);
    out.push(`${" ".repeat(gutter)} │ ${" ".repeat(err.col - 1 - off + (off ? 1 : 0))}^`);
    return out.join("\n");
  }, [err, text]);

  const paths = selected
    ? [
        { key: "js", label: "JavaScript", value: jsPath(selected.path) },
        { key: "jq", label: "jq", value: jqPath(selected.path) },
        { key: "ptr", label: "JSON Pointer", value: pointerOf(selected.path) },
      ]
    : [];
  const total = result.ok ? result.root.bytes : 0;
  const from = selected ? lineCol(text, selected.start) : null;
  const to = selected ? lineCol(text, selected.end) : null;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
        <Select label="Example" value={sample} options={sampleOptions} onChange={choose} />
      </div>

      <div className="border border-rule bg-paper-2">
        <div className="grid lg:grid-cols-2 lg:divide-x lg:divide-rule">
          {/* the source */}
          <div className="min-w-0">
            <div className="t-meta flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-rule px-4 py-3">
              <label htmlFor={`${id}-src`} className="text-ink-3">
                JSON{sample !== "custom" && sample !== "literal" ? " · sample data" : ""}
              </label>
              <span className={err ? "text-mark" : "text-ink"} aria-live="polite">
                {err ? `Not JSON · line ${err.line}, column ${err.col}` : `Valid · ${plural(info!.byId.size, "value")}`}
              </span>
            </div>
            <textarea
              ref={area}
              id={`${id}-src`}
              value={text}
              onChange={(e) => {
                setSample("custom");
                setText(e.target.value);
              }}
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              wrap="off"
              className="t-mono block h-64 w-full resize-none bg-paper p-3 leading-[1.6] text-ink caret-mark focus-visible:outline-offset-[-2px] sm:p-4 lg:h-[30rem]"
            />
          </div>

          {/* the tree, or why there is none */}
          <div className="min-w-0 border-t border-rule lg:border-t-0">
            <div className="t-meta flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-rule px-4 py-3">
              <span id={`${id}-tree`} className="text-ink-3">
                {err ? "Where it breaks" : "Tree · bytes without whitespace"}
              </span>
              {result.ok ? (
                <span className="flex gap-4">
                  <button
                    type="button"
                    className="t-meta inline-flex min-h-6 items-center text-ink-3 hover:text-ink"
                    onClick={() => setOpened(new Map([...info!.byId.values()].filter((n) => n.children?.length).map((n) => [idOf(n), true])))}
                  >
                    Expand all
                  </button>
                  <button type="button" className="t-meta inline-flex min-h-6 items-center text-ink-3 hover:text-ink" onClick={() => setOpened(new Map([...info!.byId.values()].filter((n) => n.children?.length).map((n) => [idOf(n), n.depth === 0])))}>
                    Collapse
                  </button>
                </span>
              ) : null}
            </div>

            {result.ok ? (
              <div
                ref={tree}
                role="tree"
                aria-labelledby={`${id}-tree`}
                onKeyDown={onKey}
                className="relative h-80 overflow-y-auto overflow-x-hidden py-1 lg:h-[30rem]"
              >
                {rows.map((r) => {
                  if (r.type === "more") {
                    return (
                      <div
                        key={r.id}
                        data-row={r.id}
                        role="treeitem"
                        aria-level={r.depth + 1}
                        aria-selected={false}
                        tabIndex={focusId === r.id ? 0 : -1}
                        onClick={() => more(r.owner)}
                        className="t-meta flex h-7 cursor-pointer items-center text-mark hover:text-ink focus-visible:outline-offset-[-2px]"
                        style={{ paddingLeft: 16 + r.depth * 14 + 16 }}
                      >
                        Show {fmt(Math.min(PAGE, r.left))} more of {fmt(r.left)}
                      </div>
                    );
                  }
                  const n = r.node;
                  const open = isOpen(n);
                  const isSel = selected?.id === idOf(n);
                  const share = total ? n.bytes / total : 0;
                  return (
                    <div
                      key={r.id}
                      data-row={r.id}
                      role="treeitem"
                      aria-level={n.depth + 1}
                      aria-setsize={r.size}
                      aria-posinset={r.pos}
                      aria-expanded={n.children?.length ? open : undefined}
                      aria-selected={isSel}
                      aria-label={`${n.key === null ? "Root" : typeof n.key === "number" ? `Item ${n.key}` : n.key === "" ? "Empty name" : n.key}: ${preview(n, false)}, ${bytesText(n.bytes)}${n.lossy ? `, read as ${n.lossy}` : ""}${n.shadowed ? ", replaced by a later key of the same name" : ""}`}
                      tabIndex={focusId === r.id ? 0 : -1}
                      onClick={() => setPick(idOf(n))}
                      onFocus={() => setPick(idOf(n))}
                      className={`t-mono flex h-7 cursor-default items-center gap-3 pr-4 focus-visible:outline-offset-[-2px] ${isSel ? "bg-(--mark-soft)" : "hover:bg-paper"}`}
                      style={{ paddingLeft: 16 + n.depth * 14 }}
                    >
                      <span className="flex min-w-0 flex-1 items-center gap-1.5 whitespace-nowrap">
                        <span
                          aria-hidden="true"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPick(idOf(n));
                            toggle(n);
                          }}
                          className={`inline-block w-3 shrink-0 text-center text-ink-3 ${n.children?.length ? "cursor-pointer hover:text-mark" : ""}`}
                        >
                          {n.children?.length ? (open ? "▾" : "▸") : ""}
                        </span>
                        {n.key !== null ? (
                          <span className={`shrink-0 ${n.shadowed ? "text-ink-3 line-through" : typeof n.key === "number" ? "text-ink-3" : "text-ink"}`}>
                            {typeof n.key === "number" ? n.key : JSON.stringify(n.key)}
                            <span className="text-ink-3">:</span>
                          </span>
                        ) : (
                          <span className="shrink-0 text-ink-3">root</span>
                        )}
                        <span className={`truncate ${n.kind === "number" ? "shrink-0" : "min-w-0"} ${n.children ? "text-ink-3" : n.kind === "string" ? "text-ink-2" : "text-ink"}`}>{preview(n, open)}</span>
                        {n.lossy ? <span className="t-meta min-w-0 truncate text-mark">read as {n.lossy}</span> : null}
                        {n.shadowed ? <span className="t-meta shrink-0 text-mark">replaced</span> : null}
                      </span>
                      <span className="t-meta w-14 shrink-0 text-right tabular-nums text-ink-3">{bytesText(n.bytes)}</span>
                      <span aria-hidden="true" className="hidden h-1.5 w-12 shrink-0 border border-(--rule-strong) sm:block">
                        <span className="block h-full bg-ink-3" style={{ width: `${Math.max(share * 100, share ? 2 : 0)}%` }} />
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-4 p-4 sm:p-5" aria-live="polite">
                <p className="t-meta text-mark">
                  Line {err!.line}, column {err!.col} · character {fmt(err!.pos + 1)}
                </p>
                <p className="max-w-[48ch] text-pretty font-serif text-lg leading-snug text-ink">{err!.message}.</p>
                <pre className="t-mono overflow-x-auto border border-rule bg-paper p-3 leading-relaxed text-ink" aria-label={`The text up to line ${err!.line}, with a caret under column ${err!.col}`}>
                  {excerpt}
                </pre>
                <Button onClick={() => showInSource(err!.pos, Math.min(err!.pos + 1, text.length))}>Go to the error</Button>
                <p className="t-meta text-ink-3">
                  This browser&apos;s JSON.parse says: <span className="normal-case tracking-normal text-ink-2">{native}</span>
                </p>
              </div>
            )}
          </div>
        </div>

        {/* the selected node: where it is and how big */}
        {selected && from && to ? (
          <div className="space-y-4 border-t border-rule p-4 sm:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
              <p className="t-meta text-ink-3">
                Selected · <span className="text-ink">{selected.kind}</span>
                {selected.children ? ` · ${plural(selected.children.length, selected.kind === "object" ? "key" : "item")} · ${plural(selected.count - 1, "value")} under it` : ""}
              </p>
              <button type="button" className="t-meta inline-flex min-h-6 items-center text-ink-3 hover:text-ink" onClick={() => showInSource(selected.start, selected.end)}>
                Show in the source · {from.line}:{from.col} to {to.line}:{to.col}
              </button>
            </div>
            <dl className="grid gap-3">
              {paths.map((p) => (
                <div key={p.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 sm:grid-cols-[8rem_minmax(0,1fr)_auto]">
                  <dt className="t-meta col-span-2 text-ink-3 sm:col-span-1">{p.label}</dt>
                  <dd id={`${id}-${p.key}`} className="t-mono min-w-0 break-all text-ink">
                    {p.value === "" ? <span className="text-ink-3">&quot;&quot; (the whole document)</span> : p.value}
                  </dd>
                  <dd>
                    <Button onClick={() => copy(p.key, p.value)} disabled={p.value === ""} label={`Copy the ${p.label} path`}>
                      {copied === p.key ? "Copied" : "Copy"}
                    </Button>
                  </dd>
                </div>
              ))}
            </dl>
            <p className="t-mono text-[0.75rem] text-ink-3">
              {bytesText(selected.bytes)}, {total ? ((selected.bytes / total) * 100).toFixed(1) : "0"}% of the document without whitespace
              {selected.lossy
                ? `. JSON.parse reads ${selected.value} as ${selected.lossy}: ${
                    selected.lossy === "0"
                      ? "a double holds nothing smaller than about 5e-324, so the number underflows"
                      : selected.lossy.includes("Infinity")
                        ? "a double holds nothing past about 1.8e308, so the number overflows"
                        : "a double holds every integer only up to 2^53, and rounds past it"
                  }`
                : ""}
              {selected.shadowed ? ". A later key with the same name replaces this one: JSON.parse keeps only the last" : ""}
            </p>
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Values" value={info ? fmt(info.byId.size) : "none"} />
        <Readout label="Deepest level" value={info ? String(info.deepest) : "none"} />
        <Readout label="As typed" value={bytesText(typed)} />
        <Readout label="Without whitespace" value={result.ok ? `${bytesText(total)} · ${typed ? Math.round((total / typed) * 100) : 0}%` : "none"} />
      </div>
      {info ? (
        <p className="t-meta text-ink-3">
          {(["object", "array", "string", "number", "boolean", "null"] as Kind[]).map((k, i) => (
            <span key={k}>
              {i ? " · " : ""}
              <span className="text-ink">{fmt(info.counts[k])}</span> {info.counts[k] === 1 ? k : `${k}s`}
            </span>
          ))}
          {info.lossy ? <span className="text-mark"> · {plural(info.lossy, "number")} JavaScript cannot hold</span> : null}
          {info.shadowed ? <span className="text-mark"> · {plural(info.shadowed, "key")} replaced by a later one</span> : null}
        </p>
      ) : null}
    </div>
  );
}
