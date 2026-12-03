"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { clamp } from "@/lab/kit";
import { Controls, Hint, Select, Slider } from "@/lab/ui";

const MODES = ["wrap", "balance", "pretty"] as const;
type Mode = (typeof MODES)[number];
const MIN_W = 140;
const GUTTER = 40; // room right of the column for each line's width in px

type Sample = "heading" | "paragraph" | "long";
const samples: Record<Sample, { label: string; text: string; size: number; leading: number; width: number }> = {
  heading: {
    label: "Headline",
    text: "One line of CSS can even out a ragged headline before anyone reads it",
    size: 26,
    leading: 1.15,
    width: 300,
  },
  paragraph: {
    label: "Short paragraph",
    text: "A browser breaks lines greedily: each line takes as many words as fit, and the paragraph ends wherever the last word lands. Sometimes that leaves one short word on a line of its own.",
    size: 17,
    leading: 1.55,
    width: 300,
  },
  long: {
    label: "Long paragraph",
    text: "A browser breaks lines greedily: each line takes as many words as fit, and the paragraph ends wherever the last word lands. Balancing asks for more: it tries widths for the whole block until every line is about as long as the others, which costs time for every line it has to consider. That is why browsers balance only short blocks, a handful of lines, and leave a long paragraph exactly as wrap would set it. Pretty is cheaper, because it only looks again at the last few lines.",
    size: 17,
    leading: 1.55,
    width: 300,
  },
};
const sampleOptions = (Object.keys(samples) as Sample[]).map((k) => ({ value: k, label: samples[k].label }));

type Line = { start: number; end: number; w: number; words: number };

/** Each line of a text node: which words the browser put on it, and how wide they run. */
function readLines(node: Text, range: Range): Line[] {
  const text = node.data;
  const lines: (Line & { top: number; left: number; right: number })[] = [];
  for (const m of text.matchAll(/\S+/g)) {
    range.setStart(node, m.index);
    range.setEnd(node, m.index + m[0].length);
    const rects = range.getClientRects();
    const r = rects[0];
    const last = rects[rects.length - 1];
    if (!r || !last) continue;
    const cur = lines[lines.length - 1];
    if (cur && Math.abs(r.top - cur.top) < r.height / 2) {
      cur.end = m.index + m[0].length;
      cur.right = last.right;
      cur.words++;
    } else lines.push({ start: m.index, end: m.index + m[0].length, top: r.top, left: r.left, right: last.right, w: 0, words: 1 });
  }
  return lines.map((l) => ({ start: l.start, end: l.end, w: l.right - l.left, words: l.words }));
}

/** The breaks of one line set, as a string to compare two settings by. */
const breaks = (ls: Line[]) => ls.map((l) => `${l.start}:${l.end}`).join(" ");

/**
 * A first width worth looking at: the widest one where wrap leaves a single
 * word on the last line, balance breaks differently and pretty mends the last
 * line. Measured on unseen copies of the text set each way; null if none fits.
 */
function telling(host: HTMLElement, smp: (typeof samples)[Sample], from: number) {
  const range = document.createRange();
  const probes = MODES.map((m) => {
    const p = document.createElement("p");
    p.setAttribute("aria-hidden", "true");
    p.className = "pointer-events-none invisible absolute left-0 top-0 font-serif";
    p.style.fontSize = `${smp.size}px`;
    p.style.lineHeight = String(smp.leading);
    p.style.setProperty("text-wrap", m);
    // the site's reduced-motion rule gives every property a 1 ms transition, which would
    // leave each new width unapplied when the lines are read straight after setting it
    p.style.setProperty("transition", "none", "important");
    p.textContent = smp.text;
    host.appendChild(p);
    return p;
  });
  let best: number | null = null;
  let mended: number | null = null; // pretty acts, balance does not
  let stranded: number | null = null; // only wrap's single word
  try {
    for (let w = from; w >= MIN_W && best === null; w -= 2) {
      const [wr, ba, pr] = probes.map((p) => {
        p.style.width = `${w}px`;
        return readLines(p.firstChild as Text, range);
      }) as [Line[], Line[], Line[]];
      if (wr.length < 2 || wr[wr.length - 1]!.words !== 1) continue;
      stranded ??= w;
      if (pr[pr.length - 1]!.words < 2) continue;
      mended ??= w;
      if (breaks(ba) !== breaks(wr)) best = w;
    }
  } finally {
    probes.forEach((p) => p.remove());
  }
  return { best, fallback: mended ?? stranded };
}

export default function Build() {
  const [picked, setPicked] = useState<Sample | null>(null); // null: the first state chooses
  const [width, setWidth] = useState<number | null>(null); // null: the first state chooses
  const [track, setTrack] = useState<number | null>(null);
  const [lines, setLines] = useState<Record<Mode, Line[]> | null>(null);
  const [support, setSupport] = useState<Record<Mode, boolean>>({ wrap: true, balance: true, pretty: true });

  useEffect(() => {
    const id = requestAnimationFrame(() =>
      setSupport({ wrap: true, balance: CSS.supports("text-wrap", "balance"), pretty: CSS.supports("text-wrap", "pretty") }),
    );
    return () => cancelAnimationFrame(id);
  }, []);

  const maxW = track === null ? 600 : Math.max(MIN_W, Math.floor(track - GUTTER));
  // until the reader picks a width: a telling one, found by measuring; with no sample picked
  // either, the short paragraph if some width shows all three at work, else the headline
  const [auto, setAuto] = useState<{ key: string; sample: Sample; w: number } | null>(null);
  const autoKey = `${picked ?? "any"}:${maxW}`;
  const sample = picked ?? auto?.sample ?? "paragraph";
  const s = samples[sample];
  const W = clamp(width ?? (auto?.key === autoKey ? auto.w : s.width), MIN_W, maxW);

  const fig = useRef<HTMLElement>(null);
  useEffect(() => {
    const host = fig.current;
    if (width !== null || track === null || !host) return;
    let id = 0;
    let gone = false;
    const search = () => {
      const order: Sample[] = picked ? [picked] : ["paragraph", "heading"];
      const found = order.map((k) => ({ k, ...telling(host, samples[k], Math.min(samples[k].width + 40, maxW)) }));
      const pick = found.find((f) => f.best !== null) ?? found.find((f) => f.fallback !== null) ?? found[0]!;
      setAuto({ key: autoKey, sample: pick.k, w: pick.best ?? pick.fallback ?? Math.min(samples[pick.k].width, maxW) });
    };
    // measure in the real face, not the fallback
    (document.fonts?.ready ?? Promise.resolve()).then(() => {
      if (!gone) id = requestAnimationFrame(search);
    });
    return () => {
      gone = true;
      cancelAnimationFrame(id);
    };
  }, [width, track, maxW, picked, autoKey]);

  // read every column's lines whenever anything that moves them changes
  const texts = useRef<(HTMLParagraphElement | null)[]>([]);
  const firstTrack = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const range = document.createRange();
    // under reduced motion the site gives every property a 1 ms transition: keep the column
    // width from transitioning, so the lines read below are the ones at the new width
    texts.current.forEach((el) => el?.parentElement?.style.setProperty("transition", "none", "important"));
    let raf = 0;
    const schedule = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const t = firstTrack.current;
        if (t) setTrack(t.clientWidth);
        const out = {} as Record<Mode, Line[]>;
        MODES.forEach((m, i) => {
          const node = texts.current[i]?.firstChild;
          out[m] = node && node.nodeType === Node.TEXT_NODE ? readLines(node as Text, range) : [];
        });
        setLines(out);
      });
    };
    const ro = new ResizeObserver(schedule);
    if (firstTrack.current) ro.observe(firstTrack.current);
    texts.current.forEach((el) => el && ro.observe(el));
    document.fonts?.addEventListener("loadingdone", schedule);
    document.fonts?.ready.then(schedule);
    schedule();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.fonts?.removeEventListener("loadingdone", schedule);
    };
  }, [W, sample]);

  // the column edge as a handle
  const drag = useRef<number | null>(null);
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    drag.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (e.currentTarget.tabIndex >= 0) e.currentTarget.focus();
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current !== e.pointerId) return;
    const col = e.currentTarget.parentElement;
    if (!col) return;
    setWidth(Math.round(clamp(e.clientX - col.getBoundingClientRect().left, MIN_W, maxW)));
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current === e.pointerId) drag.current = null;
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 20 : 4;
    const next = ({ ArrowLeft: W - step, ArrowDown: W - step, ArrowRight: W + step, ArrowUp: W + step, Home: MIN_W, End: maxW } as Record<string, number>)[e.key];
    if (next === undefined) return;
    e.preventDefault();
    setWidth(clamp(next, MIN_W, maxW));
  };

  // the numbers for each column; the last line is left out of the rag, it ends where the text ends
  const wrapBreaks = new Set((lines?.wrap ?? []).map((l) => `${l.start}:${l.end}`));
  const stats = (m: Mode) => {
    const ls = lines?.[m] ?? [];
    const body = ls.slice(0, -1).map((l) => l.w);
    const last = ls[ls.length - 1];
    return {
      ls,
      count: ls.length,
      spread: body.length ? Math.max(...body) - Math.min(...body) : 0,
      shortest: body.length ? Math.min(...body) : last?.w ?? 0,
      last,
      moved: m === "wrap" ? 0 : ls.filter((l) => !wrapBreaks.has(`${l.start}:${l.end}`)).length,
    };
  };

  return (
    <div className="space-y-8">
      <figure ref={fig} className="relative overflow-hidden border border-rule bg-paper-2">
        <div className="grid gap-x-6 gap-y-10 px-4 pb-6 pt-5 sm:px-6 lg:grid-cols-3">
          {MODES.map((m, i) => {
            const st = stats(m);
            const lastPct = st.last ? Math.round((st.last.w / W) * 100) : 0;
            return (
              <div key={m} ref={i === 0 ? firstTrack : undefined} className="min-w-0">
                <p className="t-mono text-ink">
                  text-wrap: <span className="text-mark">{m}</span>
                </p>
                <p className="t-meta mt-1 min-h-4 text-ink-3 lg:min-h-[2.8em]">
                  {!support[m]
                    ? "Not in this browser: set as wrap"
                    : m === "balance" && lines && st.count > 1 && st.moved === 0 && wrapBreaks.size === st.count && st.count > 6
                      ? `Unchanged: ${st.count} lines is too long to balance here`
                      : m === "wrap" ? "Greedy, line by line" : m === "balance" ? "Even lines, short blocks" : "Looks again at the last lines"}
                </p>
                <div className="relative mt-4" style={{ width: W }}>
                  <p
                    ref={(el) => {
                      texts.current[i] = el;
                    }}
                    className="font-serif text-ink"
                    style={{ fontSize: s.size, lineHeight: s.leading, textWrap: m } as CSSProperties}
                  >
                    {s.text}
                  </p>

                  {/* each line's width, at the same scale as the text above */}
                  <div className="mt-5 space-y-1" aria-hidden="true">
                    {st.ls.map((l, k) => {
                      const isLast = k === st.ls.length - 1;
                      const moved = m !== "wrap" && !wrapBreaks.has(`${l.start}:${l.end}`);
                      return (
                        <div key={`${l.start}`} className="relative h-3">
                          <div
                            className={`absolute left-0 top-1/2 h-1.5 -translate-y-1/2 ${isLast ? "border border-ink-3" : moved ? "bg-mark" : "bg-ink-2"}`}
                            style={{ width: l.w }}
                          />
                          <span className={`t-meta absolute top-1/2 -translate-y-1/2 tabular-nums ${moved ? "text-mark" : "text-ink-3"}`} style={{ left: W + 6 }}>
                            {Math.round(l.w)}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* the column's edge, through the text and the chart */}
                  <span aria-hidden="true" className="pointer-events-none absolute -top-2 bottom-0 right-0 border-r border-dashed border-(--rule-strong)" />
                  <div
                    role={i === 0 ? "separator" : undefined}
                    aria-orientation={i === 0 ? "vertical" : undefined}
                    aria-label={i === 0 ? "Column width in pixels, all three columns" : undefined}
                    aria-valuenow={i === 0 ? W : undefined}
                    aria-valuemin={i === 0 ? MIN_W : undefined}
                    aria-valuemax={i === 0 ? maxW : undefined}
                    aria-hidden={i === 0 ? undefined : true}
                    tabIndex={i === 0 ? 0 : -1}
                    onPointerDown={onDown}
                    onPointerMove={onMove}
                    onPointerUp={onUp}
                    onPointerCancel={onUp}
                    onKeyDown={onKey}
                    className="group absolute -top-2 bottom-0 right-0 w-4 translate-x-1/2 cursor-col-resize touch-none"
                  >
                    <span className="absolute left-1/2 top-8 ml-0.5 h-10 w-2 -translate-y-1/2 border border-(--rule-strong) bg-paper group-hover:border-mark group-focus-visible:border-mark" />
                  </div>
                </div>

                <dl className="t-meta mt-5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 border-t border-rule pt-3">
                  <dt className="text-ink-3">Lines</dt>
                  <dd className="tabular-nums text-ink">{st.count || "..."}</dd>
                  <dt className="text-ink-3">Rag spread</dt>
                  <dd className="tabular-nums text-ink">{st.count > 1 ? `${Math.round(st.spread)} px` : "one line"}</dd>
                  <dt className="text-ink-3">Last line</dt>
                  <dd className={`tabular-nums ${st.last?.words === 1 && st.count > 1 ? "text-mark" : "text-ink"}`}>
                    {st.last ? `${lastPct}%, ${st.last.words} ${st.last.words === 1 ? "word" : "words"}` : "..."}
                  </dd>
                  <dt className="text-ink-3">Changed from wrap</dt>
                  <dd className={`tabular-nums ${st.moved ? "text-mark" : "text-ink"}`}>{m === "wrap" ? "·" : lines ? `${st.moved} of ${st.count}` : "..."}</dd>
                </dl>
              </div>
            );
          })}
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3 sm:px-6">
          Sample text at {W} px · bars: each line&apos;s width at the scale of the text · pencil: a line that breaks differently from wrap · hollow: the last line
        </figcaption>
      </figure>

      <div className="space-y-4">
        <Controls label="Text wrap">
          <Select label="Sample" value={sample} options={sampleOptions} onChange={setPicked} />
          <Slider label="Column width" value={W} min={MIN_W} max={maxW} onChange={setWidth} format={(v) => `${v} px`} />
        </Controls>
        <Hint>Drag a column&apos;s dashed edge, or focus the first one and use the arrow keys (Shift for steps of 20 px). All three columns share one width.</Hint>
      </div>
    </div>
  );
}
