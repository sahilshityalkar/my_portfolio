"use client";

import { useEffect, useRef, useState } from "react";
import { useCanvasSize, useTokens, type CanvasSize, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select } from "@/lab/ui";
import { progress, span, type Range } from "./range";

const CARDS = 12;
const START_AT = 200; // the scroll offset shown on arrival: several cards part way through
const pad2 = (n: number) => String(n + 1).padStart(2, "0");

const rangeOptions = [
  { value: "cover", label: "cover (the default)" },
  { value: "contain", label: "contain" },
  { value: "entry", label: "entry" },
  { value: "exit", label: "exit" },
] as const satisfies readonly { value: Range; label: string }[];
const watchOptions = Array.from({ length: CARDS }, (_, i) => ({ value: String(i), label: `Card ${pad2(i)}` }));

/**
 * The page's own stylesheet. Every visual reads two registered custom
 * properties; in the CSS engine a scroll-driven animation moves them, in
 * the fallback a scroll listener writes them. Nothing else differs.
 */
const css = `
@property --stl-p { syntax: "<number>"; inherits: true; initial-value: 0; }
@property --stl-pct { syntax: "<integer>"; inherits: true; initial-value: 0; }
@keyframes stl-progress { from { --stl-p: 0; --stl-pct: 0; } to { --stl-p: 1; --stl-pct: 100; } }
.stl-css .stl-card { animation: stl-progress linear both; animation-timeline: view(); }
.stl-css .stl-bar { animation: stl-progress linear both; animation-timeline: scroll(nearest block); }
.stl-fill { transform: scaleX(var(--stl-p)); transform-origin: left center; }
.stl-fill-y { transform: scaleY(var(--stl-p)); transform-origin: center top; }
.stl-count { counter-reset: stl var(--stl-pct); }
.stl-count::after { content: counter(stl) "%"; }
`;

type Geo = { port: number; max: number; cards: { top: number; size: number }[] };

function niceStep(span: number, n: number) {
  const raw = span / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}

/** Progress against scrollTop: one ramp per card, scroll() as the diagonal, the scroll offset now as a rule. */
function drawPlot(el: HTMLCanvasElement, size: CanvasSize, k: Tokens, g: Geo, range: Range, at: number, watch: number) {
  const ctx = el.getContext("2d");
  if (!ctx) return;
  const { w, h, dpr } = size;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const narrow = w < 440;
  const pad = { l: 42, r: 18, t: 30, b: 50 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;
  const X = (y: number) => pad.l + (y / g.max) * pw;
  const Y = (p: number) => pad.t + (1 - p) * ph;
  ctx.font = `10px ${k.mono}`;
  ctx.lineWidth = 1;

  const xs = niceStep(g.max, narrow ? 3 : 6);
  ctx.textAlign = "center";
  for (let v = 0; v <= g.max + 1e-6; v += xs) {
    const x = Math.round(X(v)) + 0.5;
    ctx.strokeStyle = v === 0 ? k.ruleStrong : k.rule;
    ctx.beginPath();
    ctx.moveTo(x, pad.t);
    ctx.lineTo(x, pad.t + ph);
    ctx.stroke();
    ctx.fillStyle = k.ink3;
    ctx.fillText(String(v), x, pad.t + ph + 14);
  }
  ctx.textAlign = "right";
  for (const p of [0, 0.25, 0.5, 0.75, 1]) {
    const y = Math.round(Y(p)) + 0.5;
    ctx.strokeStyle = p === 0 || p === 1 ? k.ruleStrong : k.rule;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(pad.l + pw, y);
    ctx.stroke();
    ctx.fillStyle = k.ink3;
    ctx.fillText(`${p * 100}%`, pad.l - 6, y + 3);
  }
  ctx.textAlign = "left";
  ctx.fillText("PROGRESS", 8, 14);
  ctx.textAlign = "right";
  ctx.fillText(`SCROLLTOP, PX · MAX ${Math.round(g.max)}`, pad.l + pw, 14);

  /** A card's ramp: flat at 0, linear across its span, flat at 1, clipped to the scroll range. */
  const ramp = (s: [number, number]) => {
    const xs = [0, s[0], s[1], g.max].map((x) => Math.max(0, Math.min(g.max, x)));
    ctx.beginPath();
    xs.forEach((x, j) => (j ? ctx.lineTo(X(x), Y(progress(x, s))) : ctx.moveTo(X(x), Y(progress(x, s)))));
    ctx.stroke();
  };

  // scroll(): the scroller's own progress, a straight line from 0 to max
  ctx.strokeStyle = k.ink2;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(X(0), Y(0));
  ctx.lineTo(X(g.max), Y(1));
  ctx.stroke();
  ctx.setLineDash([]);

  const spans = g.cards.map((c) => span(range, c.top, c.size, g.port));
  ctx.strokeStyle = k.ink3;
  ctx.lineWidth = 1;
  spans.forEach((s, i) => i !== watch && ramp(s));
  const sw = spans[watch]!;
  ctx.strokeStyle = k.mark;
  ctx.lineWidth = 2;
  ramp(sw);

  // the watched card's 0% and 100%, under the axis
  ctx.lineWidth = 1;
  ctx.fillStyle = k.mark;
  ctx.strokeStyle = k.mark;
  const ends: [number, string][] = [
    [sw[0], "0%"],
    [sw[1], "100%"],
  ];
  for (const [v, name] of ends) {
    if (v < 0 || v > g.max) continue;
    const x = Math.round(X(v)) + 0.5;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(x, pad.t);
    ctx.lineTo(x, pad.t + ph + 20);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.textAlign = name === "0%" ? "right" : "left";
    ctx.fillText(`${name} AT ${Math.round(v)}`, x + (name === "0%" ? -4 : 4), pad.t + ph + 32);
  }

  // now
  const xn = Math.round(X(at)) + 0.5;
  ctx.strokeStyle = k.ink;
  ctx.beginPath();
  ctx.moveTo(xn, pad.t - 6);
  ctx.lineTo(xn, pad.t + ph);
  ctx.stroke();
  spans.forEach((s, i) => {
    if (i === watch) return;
    ctx.fillStyle = k.ink2;
    ctx.beginPath();
    ctx.arc(xn, Y(progress(at, s)), 2.5, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = k.ink2;
  ctx.beginPath();
  ctx.arc(xn, Y(at / g.max), 3, 0, Math.PI * 2);
  ctx.fill();
  const pw2 = progress(at, sw);
  ctx.fillStyle = k.mark;
  ctx.beginPath();
  ctx.arc(xn, Y(pw2), 4.5, 0, Math.PI * 2);
  ctx.fill();
  const text = `CARD ${pad2(watch)} ${(pw2 * 100).toFixed(0)}%`;
  const right = xn > pad.l + pw * 0.6;
  ctx.textAlign = right ? "right" : "left";
  const tw = ctx.measureText(text).width;
  const ty = Math.min(pad.t + ph - 6, Math.max(pad.t + 12, Y(pw2) + 4));
  const tx = xn + (right ? -9 : 9);
  ctx.fillStyle = k.paper2;
  ctx.fillRect(right ? tx - tw - 3 : tx - 3, ty - 9, tw + 6, 12);
  ctx.fillStyle = k.mark;
  ctx.fillText(text, tx, ty);
}

export default function Build() {
  const [supported, setSupported] = useState<boolean | null>(null);
  const [forceJs, setForceJs] = useState(false);
  const [range, setRange] = useState<Range>("cover");
  const [watch, setWatch] = useState(4);
  const [geo, setGeo] = useState<Geo | null>(null);
  const [at, setAt] = useState(0);
  const [cssProgress, setCssProgress] = useState<number | null>(null);
  const [writes, setWrites] = useState(0);
  const tokens = useTokens();

  const scroller = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  const bar = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);
  const written = useRef(0);

  const engine: "css" | "js" | null = supported === null ? null : supported && !forceJs ? "css" : "js";

  // the support check: both timeline functions must parse
  useEffect(() => {
    const id = requestAnimationFrame(() =>
      setSupported(typeof CSS !== "undefined" && CSS.supports("animation-timeline: view()") && CSS.supports("animation-timeline: scroll()")),
    );
    return () => cancelAnimationFrame(id);
  }, []);

  // measure the scrollport and every card's place in it; arrive part way down
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const cs = cards.current.map((c) => {
        const b = c!.getBoundingClientRect();
        return { top: b.top - r.top - el.clientTop + el.scrollTop, size: b.height };
      });
      setGeo({ port: el.clientHeight, max: el.scrollHeight - el.clientHeight, cards: cs });
    };
    el.scrollTop = START_AT;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, []);

  // one listener for both engines: the instrument reads the scroll; only the fallback writes styles
  useEffect(() => {
    const el = scroller.current;
    if (!el || !geo || !engine) return;
    const targets = [...cards.current, bar.current];
    let raf = 0;
    let tries = 0;
    const frame = () => {
      raf = 0;
      const y = el.scrollTop;
      if (engine === "js") {
        for (let i = 0; i < CARDS; i++) {
          const c = cards.current[i];
          const g = geo.cards[i];
          if (!c || !g) continue;
          const p = progress(y, span(range, g.top, g.size, geo.port));
          c.style.setProperty("--stl-p", String(p));
          c.style.setProperty("--stl-pct", String(Math.round(p * 100)));
          written.current += 2;
        }
        const p = geo.max > 0 ? y / geo.max : 0;
        bar.current?.style.setProperty("--stl-p", String(p));
        bar.current?.style.setProperty("--stl-pct", String(Math.round(p * 100)));
        written.current += 2;
        setWrites(written.current);
        setCssProgress(null);
      } else {
        // what the browser itself computed for the watched card's animation
        const a = cards.current[watch]?.getAnimations()[0];
        const t = a?.effect?.getComputedTiming().progress;
        setCssProgress(typeof t === "number" ? t : null);
        // the view timeline resolves on the browser's next frame after the animation is created: look again
        if (typeof t !== "number" && tries++ < 10) raf = requestAnimationFrame(frame);
      }
      setAt(y);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
      // hand the properties back to the stylesheet
      for (const c of targets) {
        c?.style.removeProperty("--stl-p");
        c?.style.removeProperty("--stl-pct");
      }
    };
  }, [geo, engine, range, watch]);

  useEffect(() => {
    if (canvas.current && size && tokens && geo && geo.max > 0) drawPlot(canvas.current, size, tokens, geo, range, at, watch);
  }, [size, tokens, geo, range, at, watch]);

  const toggleEngine = () => {
    written.current = 0;
    setWrites(0);
    setForceJs((f) => !f);
  };

  const g = geo?.cards[watch];
  const jsProgress = geo && g ? progress(at, span(range, g.top, g.size, geo.port)) : null;
  const pct = (p: number | null) => (p === null ? "none" : p.toFixed(3));

  return (
    <div className="space-y-8">
      <style>{css}</style>
      <figure className="border border-rule bg-paper-2">
        <div className="grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="p-4">
            <div
              ref={scroller}
              tabIndex={0}
              role="region"
              aria-label="Scroller of sample cards. Use the arrow keys or Page Up and Page Down to scroll it."
              className={`relative h-80 overflow-y-auto overscroll-contain border border-(--rule-strong) bg-paper ${engine === "css" ? "stl-css" : ""}`}
            >
              <div className="grid grid-cols-[minmax(0,1fr)_3.75rem]">
                <div className="space-y-2.5 px-3 py-4">
                  {Array.from({ length: CARDS }, (_, i) => (
                    <div
                      key={i}
                      ref={(el) => {
                        cards.current[i] = el;
                      }}
                      className={`stl-card border px-3 py-2.5 ${i === watch ? "border-mark" : "border-rule"}`}
                      style={{ animationRange: range }}
                    >
                      <div className="t-meta flex items-baseline justify-between">
                        <span className={i === watch ? "text-mark" : "text-ink-2"}>Card {pad2(i)}</span>
                        <span className="stl-count tabular-nums text-ink" />
                      </div>
                      <div className="mt-2 h-2 border border-rule">
                        <div className={`stl-fill h-full ${i === watch ? "bg-mark" : "bg-ink-3"}`} />
                      </div>
                    </div>
                  ))}
                </div>
                <div ref={bar} className="stl-bar sticky top-0 flex h-80 flex-col items-center gap-2 self-start border-l border-rule py-3" aria-hidden="true">
                  <span className="t-meta normal-case text-ink-3">scroll()</span>
                  <div className="w-2 flex-1 border border-rule">
                    <div className="stl-fill-y h-full w-full bg-ink-2" />
                  </div>
                  <span className="stl-count t-meta tabular-nums text-ink" />
                </div>
              </div>
            </div>
          </div>
          <canvas
            ref={canvas}
            className="block h-[clamp(17rem,30vw,22rem)] w-full border-t border-rule lg:h-full lg:border-l lg:border-t-0"
            role="img"
            aria-label={
              geo && g
                ? `Progress of each card's view timeline against scrollTop, range ${range}. scrollTop is ${Math.round(at)} of ${Math.round(geo.max)} pixels. Card ${pad2(watch)} goes from 0 to 100 percent between ${Math.round(span(range, g.top, g.size, geo.port)[0])} and ${Math.round(span(range, g.top, g.size, geo.port)[1])} pixels and is at ${Math.round((jsProgress ?? 0) * 100)} percent.`
                : "Progress of each card's view timeline against scrollTop."
            }
          />
        </div>
        <div className="grid gap-4 border-t border-rule p-4 sm:grid-cols-2">
          <pre className="t-mono overflow-x-auto whitespace-pre text-[0.6875rem] text-ink-2 sm:text-[0.8125rem]">
            <span className="text-ink-3">{"/* each card */\n"}</span>
            {".card {\n  animation: progress linear both;\n  animation-timeline: view();\n  animation-range: "}
            <span className="text-mark">{range}</span>
            {";\n}"}
          </pre>
          <pre className="t-mono overflow-x-auto whitespace-pre text-[0.6875rem] text-ink-2 sm:text-[0.8125rem]">
            <span className="text-ink-3">{"/* the bar beside them */\n"}</span>
            {".bar {\n  animation: progress linear both;\n  animation-timeline: scroll(nearest block);\n}"}
          </pre>
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Grey ramps: each card&apos;s view() progress against the scroll offset. Pencil: the watched card. Dashed: scroll(). Every card&apos;s bar and percentage come
          from one registered custom property that the animation, or the fallback, moves.
        </figcaption>
      </figure>

      <div className="space-y-4">
        <Controls label="Scroll timeline">
          <Select label="animation-range" value={range} options={rangeOptions} onChange={setRange} />
          <Select label="Watch" value={String(watch)} options={watchOptions} onChange={(v) => setWatch(Number(v))} />
          <Button pressed={engine === "js"} disabled={supported !== true} onClick={toggleEngine}>
            JavaScript fallback
          </Button>
        </Controls>
        <Hint>
          {supported === false
            ? "This browser does not support animation-timeline, so the JavaScript fallback is running: a scroll listener computes the same progress."
            : supported
              ? "This browser supports animation-timeline: view() and scroll(). Scroll the list; switch on the fallback and the cards look the same, but now script writes every value."
              : "Checking for animation-timeline support."}
        </Hint>
      </div>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="scrollTop" value={geo ? `${Math.round(at)} of ${Math.round(geo.max)} px` : "none"} />
        <Readout label="scroll() progress" value={geo && geo.max > 0 ? `${Math.round((at / geo.max) * 100)}%` : "none"} />
        <Readout
          label={`Card ${pad2(watch)} · view()`}
          value={engine === "css" ? `browser ${pct(cssProgress)} · ours ${pct(jsProgress)}` : `ours ${pct(jsProgress)}`}
        />
        <Readout
          label="Driven by"
          value={engine === null ? "none" : engine === "css" ? "CSS · 0 style writes" : `script · ${writes} style writes`}
        />
      </div>
    </div>
  );
}
