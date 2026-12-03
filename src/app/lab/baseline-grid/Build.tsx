"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useCanvasSize, useTokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Slider } from "@/lab/ui";

const BODY = 17; // body size in px
const HEAD = { h2: { size: 28, lh: 1.2 }, h3: { size: 20, lh: 1.3 } } as const;
const CAP = { size: 11, lh: 1.5 };
const RATIO = 0.42; // image height over column width
const GL = 26; // left margin: the brackets of the blocks that move the grid
const GR = 54; // right margin: each baseline's distance from the grid
const PAD = 28; // above and below the article
const EPS = 0.25; // closer than this to a grid line counts as on it (layout works in 1/64 px)

type Kind = "h2" | "h3" | "p" | "figure";
const ARTICLE: { kind: Kind; text: string }[] = [
  {
    kind: "p",
    text: "A baseline grid is a set of horizontal lines, one unit apart, that every line of text sits on. When the body text's line height is a whole number of units, line after line lands on the grid without any help.",
  },
  { kind: "h2", text: "Headings bring their own height" },
  {
    kind: "p",
    text: "A heading at a larger size brings its own line height, an image brings its own height, and a caption brings a third. Each pushes the text below it down by whatever it measures, which is rarely a whole number of units.",
  },
  { kind: "figure", text: "Fig. 1 · An image placeholder, its height a fixed ratio of the column width" },
  { kind: "h3", text: "Where the rhythm slips" },
  {
    kind: "p",
    text: "If the block above a paragraph ended between two grid lines, every baseline that follows is off by the same amount, until another block happens to push it back.",
  },
  {
    kind: "p",
    text: "The fix is arithmetic: round every block's height up to a whole number of units, then nudge its text onto the line with relative positioning, which moves the glyphs without moving anything after them.",
  },
];
const KIND_LABEL: Record<Kind, string> = { h2: "Heading", h3: "Subheading", p: "Paragraph", figure: "Figure and caption" };

/** The signed distance from d to the nearest multiple of u, in (-u/2, u/2]. */
function phase(d: number, u: number) {
  let r = ((d % u) + u) % u;
  if (r > u / 2) r -= u;
  return Math.abs(r) < 1e-6 ? 0 : r;
}
const signed = (v: number, digits = 1) => {
  const s = Math.abs(v).toFixed(digits);
  return Number(s) === 0 ? s : `${v > 0 ? "+" : "−"}${s}`;
};

const units = (v: number) => {
  const n = Number(v.toFixed(2));
  return `${n} ${n === 1 ? "unit" : "units"}`;
};

type Line = { y: number; x0: number; x1: number };
type Blk = { top: number; advance: number | null; lines: Line[]; img: { w: number; h: number } | null };
type Measure = {
  key: string; // the L and unit the probes were read at
  w: number;
  h: number;
  artL: number;
  artR: number;
  artW: number;
  origin: number;
  probes: { body: number; h2: number; h3: number; cap: number };
  blocks: Blk[];
};

/** The lines of a text holder (an empty inline-block marker, then text) and each line's baseline. */
function textLines(el: Element, range: Range, ox: number, oy: number): Line[] {
  const marker = el.firstElementChild;
  const node = el.lastChild;
  if (!marker || !node || node.nodeType !== Node.TEXT_NODE) return [];
  const text = (node as Text).data;
  const rows: { top: number; h: number; left: number; right: number }[] = [];
  for (const m of text.matchAll(/\S+/g)) {
    range.setStart(node, m.index);
    range.setEnd(node, m.index + m[0].length);
    const rects = range.getClientRects();
    const r = rects[0];
    const last = rects[rects.length - 1];
    if (!r || !last) continue;
    const cur = rows[rows.length - 1];
    if (cur && Math.abs(r.top - cur.top) < r.height / 2) cur.right = last.right;
    else rows.push({ top: r.top, h: r.height, left: r.left, right: last.right });
  }
  if (!rows.length) return [];
  // a zero-height inline-block's box sits on the baseline of the line it is on
  const asc = marker.getBoundingClientRect().top - rows[0]!.top;
  return rows.map((r) => ({ y: r.top + asc - oy, x0: r.left - ox, x1: r.right - ox }));
}

/** Half a device pixel off a whole one, so a 1 px line lands crisp. */
const crisp = (v: number, dpr: number) => (Math.round(v * dpr) + (dpr % 2 ? 0.5 : 0)) / dpr;

function Marker() {
  return <span aria-hidden="true" className="inline-block h-0 w-0 align-baseline" />;
}

export default function Build() {
  const [L, setL] = useState(24);
  const [unit, setUnit] = useState(24);
  const [snap, setSnap] = useState(false);
  const [m, setM] = useState<Measure | null>(null);
  const tokens = useTokens();

  const key = `${L}:${unit}`;
  const probes = m?.key === key ? m.probes : null;
  const up = (v: number) => Math.max(1, Math.ceil(v / unit - 1e-6)) * unit;
  // line heights in px, free (as a stylesheet would set them) or rounded up to whole units
  const lh = {
    h2: snap ? up(HEAD.h2.size * HEAD.h2.lh) : HEAD.h2.size * HEAD.h2.lh,
    h3: snap ? up(HEAD.h3.size * HEAD.h3.lh) : HEAD.h3.size * HEAD.h3.lh,
    cap: snap ? up(CAP.size * CAP.lh) : CAP.size * CAP.lh,
  };
  const nudge = (p: "h2" | "h3" | "cap") => (snap && probes ? phase(probes.body - probes[p], unit) : 0);
  const n2 = nudge("h2");
  const n3 = nudge("h3");
  const nc = nudge("cap");
  const artW = m?.artW ?? null;
  const imgH = snap && artW ? up(artW * RATIO) : null;

  // measure the article: baselines of every line, block tops, and the probes the nudges come from
  const sheet = useRef<HTMLDivElement>(null);
  const article = useRef<HTMLDivElement>(null);
  const blockEls = useRef<(HTMLElement | null)[]>([]);
  const probeEls = useRef<Record<"body" | "h2" | "h3" | "cap", HTMLElement | null>>({ body: null, h2: null, h3: null, cap: null });
  useEffect(() => {
    const sh = sheet.current;
    const art = article.current;
    if (!sh || !art) return;
    const range = document.createRange();
    let raf = 0;
    const run = () => {
      raf = 0;
      const sr = sh.getBoundingClientRect();
      const ar = art.getBoundingClientRect();
      const ox = sr.left;
      const oy = sr.top;
      const pb = (k: keyof typeof probeEls.current) => {
        const mk = probeEls.current[k]?.firstElementChild;
        return mk ? mk.getBoundingClientRect().top - ar.top : 0;
      };
      const pr = { body: pb("body"), h2: pb("h2"), h3: pb("h3"), cap: pb("cap") };
      const raw = blockEls.current.map((el) => {
        if (!el) return { top: 0, lines: [], img: null };
        const holders = el.matches("[data-t]") ? [el] : [...el.querySelectorAll("[data-t]")];
        const img = el.querySelector("[data-img]")?.getBoundingClientRect();
        return {
          top: el.getBoundingClientRect().top - oy,
          lines: holders.flatMap((t) => textLines(t, range, ox, oy)),
          img: img ? { w: img.width, h: img.height } : null,
        };
      });
      const blocks: Blk[] = raw.map((b, i) => ({ ...b, advance: i < raw.length - 1 ? raw[i + 1]!.top - b.top : null }));
      setM({
        key,
        w: sr.width,
        h: sr.height,
        artL: ar.left - ox,
        artR: ar.right - ox,
        artW: ar.width,
        origin: ar.top - oy + pr.body,
        probes: pr,
        blocks,
      });
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(run);
    };
    const ro = new ResizeObserver(schedule);
    ro.observe(sh);
    ro.observe(art);
    document.fonts?.addEventListener("loadingdone", schedule);
    document.fonts?.ready.then(schedule);
    schedule();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.fonts?.removeEventListener("loadingdone", schedule);
    };
  }, [key, snap, n2, n3, nc, imgH]);

  // what the measurements say
  const fresh = m?.key === key ? m : null;
  const lines = (fresh?.blocks ?? []).flatMap((b) => b.lines.map((l) => ({ ...l, off: phase(l.y - fresh!.origin, unit) })));
  const on = lines.filter((l) => Math.abs(l.off) < EPS).length;
  const worst = lines.reduce((a, l) => Math.max(a, Math.abs(l.off)), 0);
  const bodySlip = phase(L, unit);
  const bodyOff = Math.abs(bodySlip) >= EPS;
  const culprits = (fresh?.blocks ?? [])
    .map((b, i) => ({ i, kind: ARTICLE[i]!.kind, text: ARTICLE[i]!.text, advance: b.advance, top: b.top, shift: b.advance === null ? 0 : phase(b.advance, unit) }))
    .filter((c) => c.advance !== null && Math.abs(c.shift) >= EPS && !(bodyOff && c.kind === "p"));
  const fig = fresh?.blocks.find((b) => b.img)?.img ?? null;

  // the drawing behind the article
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens) return;
    const { w, h, dpr } = size;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!fresh) return;
    ctx.lineWidth = 1;
    ctx.font = `10px ${tokens.mono}`;

    // the grid: a hairline every unit, through the first body baseline
    ctx.strokeStyle = tokens.rule;
    ctx.beginPath();
    const k0 = Math.ceil(-fresh.origin / unit);
    for (let y = fresh.origin + k0 * unit; y <= h; y += unit) {
      const cy = crisp(y, dpr);
      ctx.moveTo(0, cy);
      ctx.lineTo(w, cy);
    }
    ctx.stroke();

    // each baseline: a tick in the right margin, and off the grid a pencil line and its distance
    ctx.textAlign = "left";
    for (const l of lines) {
      const cy = crisp(l.y, dpr);
      const off = Math.abs(l.off) >= EPS;
      ctx.strokeStyle = off ? tokens.mark : tokens.ink3;
      if (off) {
        ctx.setLineDash([3, 2]);
        ctx.beginPath();
        ctx.moveTo(l.x0, cy);
        ctx.lineTo(l.x1, cy);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.beginPath();
      ctx.moveTo(fresh.artR + 5, cy);
      ctx.lineTo(fresh.artR + 12, cy);
      ctx.stroke();
      ctx.fillStyle = off ? tokens.mark : tokens.ink3;
      ctx.fillText(off ? signed(l.off) : "0", fresh.artR + 16, l.y + 3.5);
    }

    // the blocks that move what follows: a numbered bracket over the space each one advances
    ctx.strokeStyle = tokens.mark;
    ctx.fillStyle = tokens.mark;
    ctx.textAlign = "center";
    const bx = fresh.artL - 9;
    culprits.forEach((c, n) => {
      const y0 = crisp(c.top, dpr) + 1;
      const y1 = crisp(c.top + c.advance!, dpr) - 2;
      ctx.beginPath();
      ctx.moveTo(bx + 4, y0);
      ctx.lineTo(bx, y0);
      ctx.lineTo(bx, y1);
      ctx.lineTo(bx + 4, y1);
      ctx.stroke();
      ctx.fillText(String(n + 1 + (bodyOff ? 1 : 0)), bx - 9, Math.min(y1, c.top + 12));
    });
    if (bodyOff) {
      // the body itself drifts: mark its first line
      const p = fresh.blocks.find((_, i) => ARTICLE[i]!.kind === "p");
      if (p?.lines[0]) ctx.fillText("1", bx - 9, p.lines[0].y + 3.5);
    }
  }, [size, tokens, fresh, unit, lines, culprits, bodyOff]);

  const textStyle = (s: number, lineH: number): CSSProperties => ({ fontSize: s, lineHeight: `${lineH}px` });
  const headStyle = (k: "h2" | "h3", first: boolean): CSSProperties => ({
    ...textStyle(HEAD[k].size, lh[k]),
    margin: `${first ? 0 : L}px 0 ${snap ? 0 : HEAD[k].size * 0.4}px`,
  });
  const nudged = (n: number): CSSProperties => ({ position: "relative", top: n });

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="grid lg:grid-cols-[minmax(0,39rem)_minmax(0,1fr)]">
          <div ref={sheet} className="relative">
            <canvas
              ref={canvas}
              className="pointer-events-none absolute inset-0 block h-full w-full"
              role="img"
              aria-label={`A baseline grid every ${unit} px behind the sample article. ${on} of ${lines.length} baselines sit on it; the farthest is ${worst.toFixed(1)} px off.`}
            />
            <div
              ref={article}
              className="relative font-serif text-ink transition-none! [&_*]:transition-none!"
              style={{ marginLeft: GL, marginRight: GR, paddingTop: PAD, paddingBottom: PAD }}
            >
              {ARTICLE.map((b, i) => {
                const ref = (el: HTMLElement | null) => {
                  blockEls.current[i] = el;
                };
                if (b.kind === "h2" || b.kind === "h3") {
                  const Tag = b.kind;
                  return (
                    <Tag key={i} ref={ref} className="font-normal text-balance" style={headStyle(b.kind, i === 0)}>
                      <span data-t="" className="block" style={nudged(b.kind === "h2" ? n2 : n3)}>
                        <Marker />
                        {b.text}
                      </span>
                    </Tag>
                  );
                }
                if (b.kind === "figure")
                  return (
                    <figure key={i} ref={ref} style={{ margin: `0 0 ${L}px` }}>
                      <div
                        data-img=""
                        className="relative border border-(--rule-strong) bg-paper"
                        style={imgH ? { height: imgH } : { aspectRatio: `1 / ${RATIO}` }}
                      >
                        <svg className="absolute inset-0 h-full w-full" preserveAspectRatio="none" viewBox="0 0 100 100" aria-hidden="true">
                          <path d="M0 0L100 100M100 0L0 100" stroke="var(--rule-strong)" strokeWidth="1" vectorEffect="non-scaling-stroke" fill="none" />
                        </svg>
                        <span className="t-meta absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap bg-paper px-2 py-1 tabular-nums text-ink-3">
                          {fig ? `Image ${Math.round(fig.w)} × ${fig.h.toFixed(1)} px` : "Image"}
                        </span>
                      </div>
                      <figcaption
                        className="font-mono uppercase tracking-[0.04em] text-ink-3"
                        style={{ ...textStyle(CAP.size, lh.cap), marginTop: snap ? 0 : 8 }}
                      >
                        <span data-t="" className="block" style={nudged(nc)}>
                          <Marker />
                          {b.text}
                        </span>
                      </figcaption>
                    </figure>
                  );
                return (
                  <p key={i} ref={ref} data-t="" style={{ ...textStyle(BODY, L), margin: `0 0 ${i === ARTICLE.length - 1 ? 0 : L}px` }}>
                    <Marker />
                    {b.text}
                  </p>
                );
              })}

              {/* probes at the top of the article: where a first baseline falls in each style, unnudged */}
              <div aria-hidden="true" className="invisible absolute inset-x-0" style={{ top: PAD }}>
                <p ref={(el) => void (probeEls.current.body = el)} className="absolute left-0 top-0" style={textStyle(BODY, L)}>
                  <Marker />x
                </p>
                <p ref={(el) => void (probeEls.current.h2 = el)} className="absolute left-0 top-0" style={textStyle(HEAD.h2.size, up(HEAD.h2.size * HEAD.h2.lh))}>
                  <Marker />x
                </p>
                <p ref={(el) => void (probeEls.current.h3 = el)} className="absolute left-0 top-0" style={textStyle(HEAD.h3.size, up(HEAD.h3.size * HEAD.h3.lh))}>
                  <Marker />x
                </p>
                <p
                  ref={(el) => void (probeEls.current.cap = el)}
                  className="absolute left-0 top-0 font-mono uppercase tracking-[0.04em]"
                  style={textStyle(CAP.size, up(CAP.size * CAP.lh))}
                >
                  <Marker />x
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-6 border-t border-rule px-4 py-5 sm:px-6 lg:border-l lg:border-t-0">
            <div>
              <p className="t-meta text-ink-3">What moves the grid</p>
              <ol className="mt-3 space-y-3 text-[0.95rem] leading-snug text-ink-2" aria-live="polite">
                {bodyOff ? (
                  <li className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2">
                    <span className="t-mono text-mark">1</span>
                    <span>
                      <span className="text-ink">Body text.</span> A line height of {L} px is {units(L / unit)}, so every line slips{" "}
                      {signed(bodySlip)} px against the one before. No rounding of other blocks can fix that.
                    </span>
                  </li>
                ) : null}
                {culprits.map((c, n) => (
                  <li key={c.i} className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2">
                    <span className="t-mono text-mark">{n + 1 + (bodyOff ? 1 : 0)}</span>
                    <span>
                      <span className="text-ink">{KIND_LABEL[c.kind]}.</span> Advances {c.advance!.toFixed(1)} px, {units(c.advance! / unit)}: what follows moves{" "}
                      {Math.abs(c.shift).toFixed(1)} px {c.shift > 0 ? "down" : "up"} against the grid.
                    </span>
                  </li>
                ))}
                {fresh && !bodyOff && !culprits.length ? (
                  <li className="text-ink">Every block advances a whole number of units, so the rhythm holds from top to bottom.</li>
                ) : null}
              </ol>
            </div>
            <ul className="t-meta space-y-2 border-t border-rule pt-4 text-ink-3">
              <li className="flex items-center gap-3">
                <span aria-hidden="true" className="w-6 border-t border-(--rule-strong)" />
                Grid line every {unit} px
              </li>
              <li className="flex items-center gap-3">
                <span aria-hidden="true" className="w-6 border-t border-dashed border-mark" />
                <span>A baseline off the grid, with its distance in px</span>
              </li>
              <li className="flex items-center gap-3">
                <span aria-hidden="true" className="flex w-6 justify-center">
                  <span className="h-3 w-1.5 border-y border-l border-mark" />
                </span>
                <span>A block that is not a whole number of units</span>
              </li>
            </ul>
          </div>
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3 sm:px-6">
          Sample text, body {BODY} px serif · every baseline measured from the page, not computed from the CSS
        </figcaption>
      </figure>

      <div className="space-y-4">
        <Controls label="Baseline grid">
          <Slider label="Line height" value={L} min={16} max={40} onChange={setL} format={(v) => `${v} px`} />
          <Slider label="Grid unit" value={unit} min={4} max={40} onChange={setUnit} format={(v) => `${v} px`} />
          <Button pressed={snap} onClick={() => setSnap((s) => !s)}>
            Round blocks to the unit
          </Button>
        </Controls>
        <Hint>Line height {L} px is {units(L / unit)}. Try 24 on 8, then 26 on 8, then round the blocks.</Hint>
      </div>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="On the grid" value={fresh ? `${on} of ${lines.length}` : "..."} />
        <Readout label="Farthest off" value={fresh ? `${worst.toFixed(1)} px` : "..."} />
        <Readout label="Blocks off the unit" value={fresh ? String(culprits.length + (bodyOff ? 1 : 0)) : "..."} />
        <Readout label="Heading line box" value={`${Number(lh.h2.toFixed(1))} px`} />
      </div>
    </div>
  );
}
