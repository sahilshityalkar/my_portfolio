"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Controls, Hint, Readout, Slider } from "@/lab/ui";

/** The sample text, set twice. Blocks that open with a quotation mark carry `hang`. */
const P1 = "“The left edge of a column is the line the eye comes back to.” “Anything that dents it,” the rule goes on, “is seen on every pass down the page.”";
const P2 =
  "Quotation marks and bullets are small and light. Set inside the measure, they push the first letter of their line in by their own width, and the edge looks notched even though every box is aligned.";
const ITEMS = [
  "Opening quotes, single and double, hang their full width into the margin, kerning included.",
  "Bullets sit outside the measure, so the first letter of every line of the item starts on the edge.",
  "When an item runs to a second line, that line comes back to the same edge as the first.",
];
const PULL = "“Align the letters, not the boxes.”";

type Line = { top: number; bottom: number; x: number; punct: number };
type Side = { lines: Line[]; edge: number; w: number; h: number };
type Reading = { inside: Side; hung: Side; hang: number[]; fs: number[]; pull: number[]; pulledAtStart: boolean[] };

/**
 * A paragraph whose later opening quotes may land at the start of a line,
 * where text-indent cannot reach them. Each one gets a push and a pull: an
 * empty span before the space with margin-right w, and the quoted word with
 * margin-left minus w. Mid line they cancel; when the line breaks at that
 * space, the push is left at the end of the line above and the pull hangs the
 * mark. The pulled span holds the whole word, so the mark keeps its kerning
 * with the letter after it.
 */
function Quoted({ text, pulls }: { text: string; pulls?: number[] }) {
  const parts = text.split(/ (?=[\u201c\u2018])/);
  return (
    <>
      {parts.map((part, k) => {
        if (k === 0) return part;
        const w = pulls?.[k - 1] ?? 0;
        const cut = part.indexOf(" ");
        const head = cut < 0 ? part : part.slice(0, cut);
        const tail = cut < 0 ? "" : part.slice(cut);
        return (
          <span key={k}>
            <span style={w ? { marginRight: w } : undefined} />{" "}
            <span data-pull="" style={w ? { marginLeft: -w } : undefined}>
              {head}
            </span>
            {tail}
          </span>
        );
      })}
    </>
  );
}

/** Each line's first letter (and first mark of any kind), from the Range rects of the words in a column. */
function readSide(wrap: HTMLElement, col: HTMLElement, range: Range): Side {
  const o = wrap.getBoundingClientRect();
  const edge = col.getBoundingClientRect().left - o.left;
  const lines: Line[] = [];
  const walk = document.createTreeWalker(col, NodeFilter.SHOW_TEXT);
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    const text = node.textContent ?? "";
    for (const m of text.matchAll(/\S+/g)) {
      const at = m[0].search(/[\p{L}\p{N}]/u);
      if (at < 0) continue;
      range.setStart(node, m.index);
      range.setEnd(node, m.index + m[0].length);
      const word = range.getClientRects()[0];
      if (!word) continue;
      const cur = lines[lines.length - 1];
      if (cur && Math.abs(word.top - o.top - cur.top) < word.height / 2) {
        cur.bottom = Math.max(cur.bottom, word.bottom - o.top);
        continue;
      }
      range.setStart(node, m.index + at);
      range.setEnd(node, m.index + at + 1);
      const letter = range.getBoundingClientRect();
      lines.push({ top: word.top - o.top, bottom: word.bottom - o.top, x: letter.left - o.left, punct: word.left - o.left });
    }
  }
  return { lines, edge, w: o.width, h: o.height };
}

/** The later quotes: how many start a line (and are hung by their pull), and by how much. */
function laterQuotes(r: Reading) {
  const hung = r.pull.filter((_, i) => r.pulledAtStart[i]);
  const of = `${hung.length} of ${r.pull.length} start a line`;
  return hung.length ? `${of}, hung ${hung.map((w) => w.toFixed(1)).join(", ")} px` : `${of}, net 0 px`;
}

/** How far each line's first letter sits from the measure, in px. */
const offsets = (s: Side) => s.lines.map((l) => l.x - s.edge);
const stats = (s: Side) => {
  const off = offsets(s);
  const out = off.filter((d) => Math.abs(d) > 0.5);
  return { out: out.length, of: off.length, widest: Math.max(0, ...off.map(Math.abs)) };
};

export default function Build() {
  const [fs, setFs] = useState(18);
  const [measure, setMeasure] = useState(48);
  const [native, setNative] = useState(false);
  const [reading, setReading] = useState<Reading | null>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => setNative(typeof CSS !== "undefined" && CSS.supports("hanging-punctuation", "first")));
    return () => cancelAnimationFrame(id);
  }, []);

  const wrapIn = useRef<HTMLDivElement>(null);
  const colIn = useRef<HTMLDivElement>(null);
  const wrapHung = useRef<HTMLDivElement>(null);
  const colHung = useRef<HTMLDivElement>(null);

  // the hung column's indents come from the opening marks as set in the other column, so there is no second guess
  const hang = reading?.hang ?? [];
  const pull = reading?.pull ?? [];
  const hangKey = [...hang, ...pull].map((h) => h.toFixed(2)).join();

  useEffect(() => {
    const els = [wrapIn.current, colIn.current, wrapHung.current, colHung.current];
    if (els.some((e) => !e)) return;
    const [wi, ci, wh, ch] = els as HTMLElement[];
    const range = document.createRange();
    let raf = 0;
    const measureAll = () => {
      raf = 0;
      const marks = [...ci!.querySelectorAll<HTMLElement>("[data-hang]")];
      const firstWidth = (el: Element) => {
        const first = el.firstChild;
        if (!first || first.nodeType !== Node.TEXT_NODE) return 0;
        range.setStart(first, 0);
        range.setEnd(first, 1);
        return range.getBoundingClientRect().width;
      };
      const widths = marks.map(firstWidth);
      const pull = [...ci!.querySelectorAll("[data-pull]")].map(firstWidth);
      setReading({
        inside: readSide(wi!, ci!, range),
        hung: readSide(wh!, ch!, range),
        hang: widths,
        pull,
        // a pulled quote is at the start of its line when the pull carried its mark past the measure
        pulledAtStart: [...ch!.querySelectorAll("[data-pull]")].map((el) => {
          const first = el.firstChild;
          if (!first) return false;
          range.setStart(first, 0);
          range.setEnd(first, 1);
          return range.getBoundingClientRect().left < ch!.getBoundingClientRect().left - 0.5;
        }),
        fs: marks.map((el) => parseFloat(getComputedStyle(el).fontSize) || 16),
      });
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(measureAll);
    };
    const ro = new ResizeObserver(schedule);
    for (const e of els) ro.observe(e!);
    document.fonts?.ready.then(schedule);
    document.fonts?.addEventListener("loadingdone", schedule);
    schedule();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.fonts?.removeEventListener("loadingdone", schedule);
    };
  }, [fs, measure, native, hangKey]);

  const hangStyle = (i: number): CSSProperties | undefined =>
    native ? ({ hangingPunctuation: "first" } as CSSProperties) : hang[i] ? { textIndent: -hang[i] } : undefined;

  const text = (hung: boolean) => (
    <div className="space-y-[0.9em] leading-[1.55] text-ink [hyphens:manual]">
      <p data-hang="" style={hung ? hangStyle(0) : undefined}>
        <Quoted text={P1} pulls={hung ? pull : undefined} />
      </p>
      <p>{P2}</p>
      <ul className={`list-disc ${hung ? "pl-0" : "pl-[1.25em]"}`}>
        {ITEMS.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
      <blockquote className="border-0 text-[1.45em] italic leading-[1.3] text-ink">
        <p data-hang="" style={hung ? hangStyle(1) : undefined}>
          {PULL}
        </p>
      </blockquote>
    </div>
  );

  const sIn = reading ? stats(reading.inside) : null;
  const sHung = reading ? stats(reading.hung) : null;
  const method = native ? "hanging-punctuation: first" : "text-indent, measured";

  const column = (hung: boolean) => {
    const s = hung ? sHung : sIn;
    const side = reading ? (hung ? reading.hung : reading.inside) : null;
    return (
      <div className={`min-w-0 ${hung ? "border-t border-rule md:border-l md:border-t-0" : ""}`}>
        <p className="t-meta flex flex-wrap justify-between gap-x-3 px-4 pt-4 text-ink-3 sm:px-6">
          <span className="text-ink">{hung ? "Hung outside the measure" : "Set inside the measure"}</span>
          <span className={s && s.out ? "text-mark" : ""}>{s ? `${s.out} of ${s.of} lines off the edge` : "..."}</span>
        </p>
        <div ref={hung ? wrapHung : wrapIn} className="relative pb-6 pr-4 pt-8 sm:pr-6" style={{ paddingLeft: `${Math.max(2.4 * fs, 40)}px` }}>
          <div ref={hung ? colHung : colIn} className="max-w-full font-serif" style={{ width: `${measure}ch`, fontSize: fs }}>
            {text(hung)}
          </div>
          {side ? <Edge side={side} hung={hung} /> : null}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="grid md:grid-cols-2">
          {column(false)}
          {column(true)}
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3 sm:px-6">
          Sample text · dashed: the measure&apos;s left edge · pencil: the optical edge, where each line&apos;s first letter starts · numbers, px: how far the first letter sits in from the measure, or (minus) how far the mark hangs out of it
        </figcaption>
      </figure>

      <Controls label="Hanging punctuation">
        <Slider label="Text size" value={fs} min={14} max={24} onChange={setFs} format={(v) => `${v} px`} />
        <Slider label="Measure" value={measure} min={30} max={64} onChange={setMeasure} format={(v) => `${v} ch`} />
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
        <Readout label="Quote hung by" value={reading && reading.hang[0] ? `${(reading.hang[0] / reading.fs[0]!).toFixed(3)} em · ${reading.hang[0].toFixed(1)} px` : "..."} />
        <Readout label="Pull quote hung by" value={reading && reading.hang[1] ? `${(reading.hang[1] / reading.fs[1]!).toFixed(3)} em · ${reading.hang[1].toFixed(1)} px` : "..."} />
        <Readout
          label="Later quotes, push and pull"
          value={reading && reading.pull.length ? laterQuotes(reading) : "..."}
          live
        />
        <Readout label="Widest notch, inside" value={sIn ? `${sIn.widest.toFixed(1)} px` : "..."} />
        <Readout label="Widest notch, hung" value={sHung ? `${sHung.widest.toFixed(1)} px` : "..."} live />
      </div>
      <Hint>
        {native
          ? "This browser supports hanging-punctuation: first, so the right column uses it for the opening marks, push and pull for the later quotes, and list-style-position: outside for the bullets."
          : "This browser does not support hanging-punctuation (only Safari does), so the right column hangs each opening mark with a negative text-indent of its measured width, the later quotes with push and pull, and the bullets with list-style-position: outside."}{" "}
        Method: {method}.
      </Hint>
    </div>
  );
}

/** The measure's edge and the optical edge of one column, with each notch measured. */
function Edge({ side, hung }: { side: Side; hung: boolean }) {
  const { lines, edge, h } = side;
  const x0 = Math.round(edge) + 0.5;
  let d = "";
  let prev: number | null = null;
  const notes: { y: number; v: number }[] = [];
  lines.forEach((l) => {
    const x = l.x;
    d += prev === null ? `M ${x} ${l.top} V ${l.bottom}` : `H ${x} V ${l.bottom}`;
    const off = x - edge;
    if (Math.abs(off) > 0.5 && (prev === null || Math.abs(x - prev) > 0.5)) notes.push({ y: (l.top + l.bottom) / 2, v: off });
    prev = x;
  });
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
      <line x1={x0} x2={x0} y1={10} y2={h - 6} stroke="var(--ink-3)" strokeDasharray="3 3" />
      <text x={x0 + 4} y={18} fill="var(--ink-3)" fontSize={9} style={{ fontFamily: "var(--mono)" }}>
        MEASURE
      </text>
      <path d={d} fill="none" stroke="var(--mark)" strokeWidth={1.5} />
      {notes.map((n, i) => (
        <text key={i} x={x0 - 5} y={n.y + 3} textAnchor="end" fill="var(--mark)" fontSize={10} style={{ fontFamily: "var(--mono)" }}>
          {n.v > 0 ? "+" : "\u2212"}
          {Math.abs(n.v).toFixed(1)}
        </text>
      ))}
      {/* in the hung column, the width each opening mark hangs, dimensioned under it */}
      {hung
        ? lines
            .filter((l) => l.x - l.punct > 0.5)
            .map((l, i) => (
              <g key={`h${i}`}>
                <g stroke="var(--mark)" strokeWidth={1}>
                  <line x1={l.punct} x2={l.x} y1={l.bottom + 1.5} y2={l.bottom + 1.5} />
                  <line x1={l.punct + 0.5} x2={l.punct + 0.5} y1={l.bottom - 1.5} y2={l.bottom + 4.5} />
                </g>
                <text x={Math.min(l.punct, x0) - 5} y={(l.top + l.bottom) / 2 + 3} textAnchor="end" fill="var(--mark)" fontSize={10} style={{ fontFamily: "var(--mono)" }}>
                  {"\u2212"}
                  {(l.x - l.punct).toFixed(1)}
                </text>
              </g>
            ))
        : null}
    </svg>
  );
}
