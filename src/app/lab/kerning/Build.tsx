"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { clamp } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";

type Kerning = "normal" | "none";

const words = [
  { value: "AVATAR", label: "AVATAR" },
  { value: "VOYAGE", label: "VOYAGE" },
  { value: "LAYOUT", label: "LAYOUT" },
  { value: "Yawn", label: "Yawn" },
  { value: "Today", label: "Today" },
] as const;
type Word = (typeof words)[number]["value"];

const kernings = [
  { value: "normal", label: "normal (kerning on)" },
  { value: "none", label: "none (kerning off)" },
] as const satisfies readonly { value: Kerning; label: string }[];

/** Tracking limits, in thousandths of an em; the type size leaves room for the loosest setting. */
const T_MIN = -150;
const T_MAX = 100;
const STEP = 10;

type Rect = { x: number; y: number; w: number; h: number };
type Reading = {
  stageW: number;
  /** The stage's width inside its padding. */
  inner: number;
  /** The visible word's glyph boxes, as rendered, relative to the stage. */
  boxes: Rect[];
  baseline: number;
  /** From the two hidden copies at the same size: each pair's kern and each glyph's own advance, in 1/1000 em. */
  kern: number[];
  natural: number[];
  /** Word widths in px: kerning off, kerning on. */
  offW: number;
  onW: number;
  /** The word's width in em with kerning off, which sets the type size. */
  offEm: number;
  /** The type size these readings were taken at. */
  size: number;
};

const fmt = (u: number) => (u > 0 ? `+${u}` : u < 0 ? `−${-u}` : "0");
const fmtPx = (v: number) => `${v < -0.05 ? "\u2212" : ""}${Math.abs(v).toFixed(1)} px`;

/** Each character's client rect, read with a Range over its own text node. */
function rects(el: HTMLElement, origin: DOMRect, range: Range): Rect[] {
  return [...el.querySelectorAll<HTMLElement>("[data-g]")].map((s) => {
    range.selectNodeContents(s.firstChild ?? s);
    const r = range.getBoundingClientRect();
    return { x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height };
  });
}

export default function Build() {
  const [word, setWord] = useState<Word>("AVATAR");
  const [kerning, setKerning] = useState<Kerning>("normal");
  const [tracks, setTracks] = useState<number[]>(() => Array(words[0].value.length - 1).fill(0));
  const [sel, setSel] = useState(0);
  const [reading, setReading] = useState<Reading | null>(null);

  const chars = [...word];
  const pairs = chars.length - 1;
  const pairOptions = chars.slice(0, -1).map((c, i) => ({ value: String(i), label: `${i + 1} · ${c} ${chars[i + 1]}` }));

  const stage = useRef<HTMLDivElement>(null);
  const shown = useRef<HTMLDivElement>(null);
  const ghostOn = useRef<HTMLDivElement>(null);
  const ghostOff = useRef<HTMLDivElement>(null);
  const base = useRef<HTMLSpanElement>(null);

  // the type size: the word, kerning off, plus a quarter em of room for tracking, fits the stage;
  // only when the added tracking needs more than that does the type get smaller. Newsreader's optical
  // sizes make the word a little narrower per em at smaller sizes, so a size can fit at n but not at n + 1
  // and back again; growing only by 2 px or more keeps that from flipping between the two forever
  const loosened = tracks.reduce((a, t) => a + Math.max(0, t), 0) / 1000;
  const fit = reading ? Math.floor((reading.inner - 4) / (reading.offEm + Math.max(0.25, loosened))) : 96;
  const fs = reading ? clamp(fit > reading.size && fit < reading.size + 2 ? reading.size : fit, 36, 220) : 96;

  useEffect(() => {
    const st = stage.current;
    const vis = shown.current;
    const on = ghostOn.current;
    const off = ghostOff.current;
    const b = base.current;
    if (!st || !vis || !on || !off || !b) return;
    const range = document.createRange();
    let raf = 0;
    const measure = () => {
      raf = 0;
      const o = st.getBoundingClientRect();
      // hidden (a zero box): keep the last measurement
      if (o.width < 2 || o.height < 2) return;
      const size = parseFloat(getComputedStyle(vis).fontSize) || fs;
      const rOn = rects(on, o, range);
      const rOff = rects(off, o, range);
      const u = (px: number) => Math.round((px / size) * 1000);
      const kern = rOn.slice(0, -1).map((r, i) => u(rOn[i + 1]!.x - r.x - (rOff[i + 1]!.x - rOff[i]!.x)));
      const span = (rs: Rect[]) => (rs.length ? rs[rs.length - 1]!.x + rs[rs.length - 1]!.w - rs[0]!.x : 0);
      setReading({
        stageW: st.clientWidth,
        inner: st.clientWidth - (parseFloat(getComputedStyle(st).paddingLeft) || 0) - (parseFloat(getComputedStyle(st).paddingRight) || 0),
        boxes: rects(vis, o, range),
        baseline: b.getBoundingClientRect().bottom - o.top,
        kern,
        natural: rOff.map((r) => u(r.w)),
        offW: span(rOff),
        onW: span(rOn),
        offEm: span(rOff) / size,
        size,
      });
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    const ro = new ResizeObserver(schedule);
    ro.observe(st);
    ro.observe(vis);
    document.fonts?.ready.then(schedule);
    document.fonts?.addEventListener("loadingdone", schedule);
    schedule();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.fonts?.removeEventListener("loadingdone", schedule);
    };
  }, [word, kerning, tracks, fs]);

  const chooseWord = (w: Word) => {
    setWord(w);
    setTracks(Array(w.length - 1).fill(0));
    setSel(0);
  };
  const nudge = (i: number, d: number) => setTracks((t) => t.map((v, k) => (k === i ? clamp(v + d, T_MIN, T_MAX) : v)));
  const setTrack = (i: number, v: number) => setTracks((t) => t.map((x, k) => (k === i ? clamp(v, T_MIN, T_MAX) : x)));

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const big = e.shiftKey ? 5 : 1;
    if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && e.altKey) nudge(sel, (e.key === "ArrowLeft" ? -STEP : STEP) * big);
    else if (e.key === "ArrowLeft") setSel((s) => Math.max(0, s - 1));
    else if (e.key === "ArrowRight") setSel((s) => Math.min(pairs - 1, s + 1));
    else if (e.key === "ArrowUp") nudge(sel, STEP * big);
    else if (e.key === "ArrowDown") nudge(sel, -STEP * big);
    else if (e.key === "Home") setSel(0);
    else if (e.key === "End") setSel(pairs - 1);
    else if (e.key === "0" || e.key === "Delete" || e.key === "Backspace") setTrack(sel, 0);
    else return;
    e.preventDefault();
  };
  // a click picks the nearest gap between two letters
  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    if (!reading) return;
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
    let best = 0;
    reading.boxes.slice(1).forEach((r, i) => {
      if (Math.abs(r.x - x) < Math.abs(reading.boxes[best + 1]!.x - x)) best = i;
    });
    setSel(best);
  };

  // where each glyph sits: the tracking before it, added up, as a relative offset that leaves the shaping alone
  const offsets = chars.map((_, i) => tracks.slice(0, i).reduce((a, b) => a + b, 0));
  const glyphs = (shift: boolean) =>
    chars.map((c, i) => (
      <span key={i} data-g="" className="relative" style={shift ? { left: `${offsets[i]! / 1000}em` } : undefined}>
        {c}
      </span>
    ));

  const sumTrack = tracks.reduce((a, b) => a + b, 0);
  const selKern = reading?.kern[sel] ?? 0;
  const selTrack = tracks[sel] ?? 0;
  const applied = (kerning === "normal" ? selKern : 0) + selTrack;
  const totalKern = reading ? reading.kern.reduce((a, b) => a + b, 0) : 0;
  const finalW = reading ? (kerning === "normal" ? reading.onW : reading.offW) + (sumTrack / 1000) * fs : 0;

  const summary = reading
    ? `${word} at ${Math.round(fs)} pixels, kerning ${kerning === "normal" ? "on" : "off"}. Pair kerning in thousandths of an em: ${chars
        .slice(0, -1)
        .map((c, i) => `${c}${chars[i + 1]} ${reading.kern[i] ?? 0}${tracks[i] ? `, tracked ${tracks[i]}` : ""}`)
        .join("; ")}. Selected pair ${chars[sel]}${chars[sel + 1]}.`
    : `${word}, measuring.`;

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div
          ref={stage}
          tabIndex={0}
          role="group"
          aria-roledescription="kerning editor"
          aria-label={`${summary} Left and Right choose a pair, Up and Down track it.`}
          onKeyDown={onKey}
          onClick={onClick}
          className="relative cursor-text select-none overflow-hidden px-4 pb-16 pt-12 outline-offset-[-3px] [container-type:inline-size] sm:px-6"
        >
          {/* before the first measurement the size is the same fit worked out in CSS
              (the stage is a size container), so the stage does not grow once
              the script has measured it */}
          <div
            className="relative mx-auto w-fit"
            style={{ fontSize: reading ? fs : "clamp(36px, calc((100cqw - 4px) / 4.6), 220px)", fontWeight: 400, lineHeight: 1.25, whiteSpace: "pre" }}
          >
            <div ref={shown} aria-hidden="true" className="font-serif text-ink" style={{ fontKerning: kerning }}>
              {glyphs(true)}
              <span ref={base} className="inline-block h-0 w-0 align-baseline" />
            </div>
            {/* the same word twice more, unseen and untracked, kerning on and off: the font's own values come from the difference */}
            <div ref={ghostOn} aria-hidden="true" className="invisible absolute left-0 top-0 font-serif" style={{ fontKerning: "normal" }}>
              {glyphs(false)}
            </div>
            <div ref={ghostOff} aria-hidden="true" className="invisible absolute left-0 top-0 font-serif" style={{ fontKerning: "none" }}>
              {glyphs(false)}
            </div>
          </div>
          {reading ? <Drawing reading={reading} tracks={tracks} sel={sel} kerning={kerning} fs={fs} /> : null}
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3 sm:px-6">
          {/* a fixed slot for the size, so the caption wraps the same before and after the measurement */}
          Newsreader at <span className="inline-block min-w-[3ch] text-right tabular-nums">{reading ? Math.round(fs) : "···"}</span> px · boxes: each glyph&apos;s advance from Range rects, width above in 1/1000 em · shaded: what the font&apos;s kern took · bar under the baseline: your tracking · below: kern, then your tracking
        </figcaption>
      </figure>

      <Controls label="Kerning">
        <Select label="Word" value={word} options={words} onChange={chooseWord} />
        <Select label="font-kerning" value={kerning} options={kernings} onChange={setKerning} />
        <Select label="Pair" value={String(sel)} options={pairOptions} onChange={(v) => setSel(Number(v))} />
        <Slider label="Pair tracking" value={selTrack} min={T_MIN} max={T_MAX} step={5} onChange={(v) => setTrack(sel, v)} format={fmt} />
        <Button onClick={() => setTracks(Array(pairs).fill(0))} disabled={!tracks.some(Boolean)}>
          Clear tracking
        </Button>
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout
          label="Selected pair"
          value={reading ? `${chars[sel]} ${chars[sel + 1]} · ${fmt(kerning === "normal" ? selKern : 0)} kern ${fmt(selTrack)} track` : "..."}
        />
        <Readout label="Space between" value={reading ? `${fmt(applied)} · ${fmtPx((applied / 1000) * fs)}` : "..."} live />
        <Readout label="Font kerning, whole word" value={reading ? `${fmt(totalKern)} · ${fmtPx(reading.onW - reading.offW)}` : "..."} />
        <Readout label="Word width" value={reading ? `${finalW.toFixed(1)} px (${reading.offW.toFixed(1)} unkerned)` : "..."} />
      </div>
      <Hint>Click a gap or focus the word: Left and Right choose a pair, Up and Down (or Alt with Left and Right) track it by 10, Shift by 50, 0 clears it.</Hint>
    </div>
  );
}

/** The construction drawing over the word: glyph boxes, the baseline, each pair's kern and the selected gap. */
function Drawing({ reading, tracks, sel, kerning, fs }: { reading: Reading; tracks: number[]; sel: number; kerning: Kerning; fs: number }) {
  const { boxes, baseline, kern } = reading;
  if (!boxes.length) return null;
  const top = Math.min(...boxes.map((b) => b.y));
  const bottom = Math.max(...boxes.map((b) => b.y + b.h));
  const left = boxes[0]!.x;
  const right = boxes[boxes.length - 1]!.x + boxes[boxes.length - 1]!.w;
  const on = kerning === "normal";
  const px = (u: number) => (u / 1000) * fs;
  const snap = (v: number) => Math.round(v) + 0.5;
  const charW = 6.2; // the mono label face at 10px, per character

  // the pair labels, in two rows where they would collide
  const ends = [-Infinity, -Infinity];
  const labels = boxes.slice(1).map((b, i) => {
    const k = kern[i] ?? 0;
    const t = tracks[i] ?? 0;
    const text = t ? `${on ? fmt(k) : "0"} ${fmt(t)}` : on ? fmt(k) : `0 (${fmt(k)})`;
    const w = text.length * charW;
    const x0 = b.x - w / 2;
    const row = x0 > ends[0]! + 6 ? 0 : 1;
    ends[row] = x0 + w;
    return { x: b.x, text, row, k, t };
  });

  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
      {/* the font's kern for each pair: the advance taken out of (or added to) the left glyph */}
      {boxes.slice(0, -1).map((b, i) => {
        const k = kern[i] ?? 0;
        if (!k) return null;
        // kerning on: the box has lost (or gained) k, so its old edge is k past it; off: it would
        const r = b.x + b.w;
        const s = px(on ? -k : k);
        return (
          <rect
            key={`k${i}`}
            x={Math.min(r, r + s)}
            y={top}
            width={Math.abs(s)}
            height={bottom - top}
            fill={on ? "var(--mark-soft)" : "none"}
            stroke="var(--mark)"
            strokeWidth={1}
            strokeDasharray={on ? undefined : "3 3"}
          />
        );
      })}
      {/* glyph boxes */}
      {boxes.map((b, i) => (
        <rect key={`b${i}`} x={b.x + 0.5} y={snap(b.y)} width={Math.max(0, b.w - 1)} height={Math.round(b.h) - 1} fill="none" stroke="var(--ink-3)" strokeWidth={1} />
      ))}
      {/* each box's width in units, above it */}
      {boxes.map((b, i) => {
        const u = Math.round((b.w / fs) * 1000);
        const text = String(u);
        if (text.length * charW > b.w - 4) return null;
        return (
          <text key={`w${i}`} x={b.x + b.w / 2} y={top - 8} textAnchor="middle" fill={u !== reading.natural[i] ? "var(--mark)" : "var(--ink-3)"} fontSize={10} style={{ fontFamily: "var(--mono)" }}>
            {text}
          </text>
        );
      })}
      {/* your tracking, dimensioned on the baseline between the two boxes: a gap when it opens, an overlap when it closes */}
      {boxes.slice(0, -1).map((b, i) => {
        const t = tracks[i] ?? 0;
        if (!t) return null;
        const a = b.x + b.w;
        const z = boxes[i + 1]!.x;
        const y = snap(baseline) + 7;
        return (
          <g key={`t${i}`} stroke="var(--mark)" strokeWidth={1.5}>
            <line x1={a} x2={z} y1={y} y2={y} />
            <line x1={snap(a)} x2={snap(a)} y1={y - 4} y2={y + 4} strokeWidth={1} />
            <line x1={snap(z)} x2={snap(z)} y1={y - 4} y2={y + 4} strokeWidth={1} />
          </g>
        );
      })}
      {/* the baseline */}
      <line x1={left - 10} x2={right + 10} y1={snap(baseline)} y2={snap(baseline)} stroke="var(--ink-2)" strokeWidth={1} />
      {/* the selected gap */}
      {boxes[sel + 1] ? (
        <g stroke="var(--mark)" fill="var(--mark)">
          <line x1={snap(boxes[sel + 1]!.x)} x2={snap(boxes[sel + 1]!.x)} y1={top - 22} y2={bottom + 6} strokeWidth={1.5} />
          <path d={`M ${boxes[sel + 1]!.x - 5} ${top - 28} h 10 l -5 6 z`} stroke="none" />
        </g>
      ) : null}
      {/* pair values under the word */}
      {labels.map((l, i) => (
        <g key={`l${i}`}>
          <line x1={snap(l.x)} x2={snap(l.x)} y1={bottom + 2} y2={bottom + 10 + l.row * 16} stroke={i === sel ? "var(--mark)" : "var(--rule-strong)"} />
          <text
            x={l.x}
            y={bottom + 22 + l.row * 16}
            textAnchor="middle"
            fill={i === sel || (on && l.k) || l.t ? "var(--mark)" : "var(--ink-3)"}
            fontSize={10}
            fontWeight={i === sel ? 600 : 400}
            style={{ fontFamily: "var(--mono)" }}
          >
            {l.text}
          </text>
        </g>
      ))}
      {right + 74 < reading.stageW ? (
        <text x={right + 16} y={snap(baseline) + 3} fill="var(--ink-3)" fontSize={9} style={{ fontFamily: "var(--mono)" }}>
          BASELINE
        </text>
      ) : null}
    </svg>
  );
}
