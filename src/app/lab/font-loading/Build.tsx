"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import { faceName, inventory, kb, measure, ms, type FaceRow, type Measure } from "./fonts";

const TEXT =
  "A web font arrives after the text it styles. Until the file is fetched and parsed, the browser draws the words in a fallback face; when the font is ready it draws them again. If the two faces differ in width, lines break in new places, the paragraph changes height and everything under it moves. That jump is the swap, and the fallback decides how far it goes.";
const SHORT = "A web font arrives after the text it styles. Until the file is fetched and parsed, the browser draws the words in a fallback face.";
const TITLE = "A web font arrives after the text it styles";

type FaceKey = "roman" | "italic" | "mono";
type Tier = "body" | "lede" | "display";

/** The site's three serif size tiers, each with its own size-matched fallback face in globals.css. */
const TIERS: Record<Tier, { label: string; size: string; suffix: string; text: string }> = {
  body: { label: "Body", size: "text-[1.0625rem] leading-[1.6]", suffix: "", text: TEXT },
  lede: { label: "Lede", size: "text-[clamp(1.25rem,2vw,1.6rem)] leading-[1.32]", suffix: " Lede", text: SHORT },
  display: { label: "Title", size: "text-[clamp(2.1rem,4.6vw,4rem)] leading-[1.05]", suffix: " Display", text: TITLE },
};
type FallbackKey = "site" | "plain";

/** The three faces the replay can load, with the site's fallback for each and an unadjusted one. */
const FACES: Record<
  FaceKey,
  { label: string; css: "serif" | "mono"; style: "normal" | "italic"; weight: string; site: string; siteName: string; plain: string; plainName: string; size: string }
> = {
  roman: {
    label: "Newsreader roman",
    css: "serif",
    style: "normal",
    weight: "300 400",
    site: '"Newsreader Fallback"',
    siteName: "Newsreader Fallback",
    plain: '"Times New Roman", "Liberation Serif", Tinos, serif',
    plainName: "Times New Roman",
    size: "text-[1.0625rem] leading-[1.6]",
  },
  italic: {
    label: "Newsreader italic",
    css: "serif",
    style: "italic",
    weight: "300 400",
    site: '"Newsreader Fallback"',
    siteName: "Newsreader Fallback",
    plain: '"Times New Roman", "Liberation Serif", Tinos, serif',
    plainName: "Times New Roman",
    size: "text-[1.0625rem] leading-[1.6]",
  },
  mono: {
    label: "IBM Plex Mono 400",
    css: "mono",
    style: "normal",
    weight: "400",
    site: '"Plex Mono Fallback"',
    siteName: "Plex Mono Fallback",
    plain: '"Courier New", "Liberation Mono", Cousine, monospace',
    plainName: "Courier New",
    size: "text-[0.875rem] leading-[1.6]",
  },
};

const MEASURE_MIN = 120;
const MEASURE_MAX = 720;

/** Milliseconds since navigation, read only inside handlers and effects. */
const now = () => performance.now();

type LogKind = "timing" | "paint" | "state" | "event" | "replay";
type Entry = { id: number; t: number; kind: LogKind; text: string };
type Phase = "font" | "waiting" | "loading";

/** The words of the specimen, one span each, so line starts can be read from offsetTop. */
function Words({ text }: { text: string }) {
  const words = text.split(" ");
  return (
    <>
      {words.map((w, i) => (
        <span key={i} data-w="">
          {w}
          {i < words.length - 1 ? " " : ""}
        </span>
      ))}
    </>
  );
}

/** A vertical dimension line of a given height, with end ticks; its label sits below the gutter, one row per line. */
function Dim({ h, x, label, value, mark, top }: { h: number; x: number; label: string; value: string; mark?: boolean; top: number }) {
  const c = mark ? "border-mark" : "border-ink-3";
  return (
    <>
      <div className="absolute top-0" style={{ left: x, height: h }} aria-hidden="true">
        <div className={`absolute left-0 top-0 h-full border-l ${c}`} />
        <div className={`absolute -left-1 top-0 w-2 border-t ${c}`} />
        <div className={`absolute -left-1 bottom-0 w-2 border-t ${c}`} />
      </div>
      <div
        aria-hidden="true"
        className={`t-meta absolute whitespace-nowrap border-l pl-1 text-[0.5625rem] leading-tight ${c} ${mark ? "text-mark" : "text-ink-3"}`}
        style={{ left: x, top }}
      >
        {label}
        <br />
        {value}
      </div>
    </>
  );
}

export default function Build() {
  const [support, setSupport] = useState<boolean | null>(null);
  const [fams, setFams] = useState<{ serif: string; mono: string } | null>(null);
  const [rows, setRows] = useState<FaceRow[]>([]);
  const [log, setLog] = useState<Entry[]>([]);
  const [faceKey, setFaceKey] = useState<FaceKey>("roman");
  const [fallback, setFallback] = useState<FallbackKey>("plain");
  const [tier, setTier] = useState<Tier>("display");
  const [measureW, setMeasureW] = useState(420);
  const [delay, setDelay] = useState(1500);
  const [phase, setPhase] = useState<Phase>("font");
  const [replayFamily, setReplayFamily] = useState<string | null>(null);
  const [meas, setMeas] = useState<{ fb: Measure; font: Measure } | null>(null);

  const scriptFaces = useRef(new WeakSet<FontFace>());
  const nextId = useRef(1);
  const [replays, setReplays] = useState(0);
  const lastReplayFace = useRef<FontFace | null>(null);
  const timer = useRef(0);
  const fbClone = useRef<HTMLDivElement>(null);
  const fontClone = useRef<HTMLDivElement>(null);
  const logBox = useRef<HTMLOListElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  // the widest column the stage has room for, so the Measure slider never promises more than it can draw
  const [room, setRoom] = useState<number | null>(null);

  const face = FACES[faceKey];
  const serif = face.css === "serif";
  const tierInfo = TIERS[serif ? tier : "body"];
  const siteFb = serif ? `Newsreader Fallback${tierInfo.suffix}` : face.siteName;
  const fbStack = fallback === "site" ? `"${siteFb}"` : face.plain;
  const fbName = fallback === "site" ? siteFb : face.plainName;
  const text = serif ? tierInfo.text : TEXT;
  const size = serif ? tierInfo.size : face.size;
  const siteFamily = fams ? fams[face.css] : null;
  const maxMeasure = room ? Math.min(MEASURE_MAX, Math.max(MEASURE_MIN, Math.floor(room / 10) * 10)) : MEASURE_MAX;
  const columnW = Math.min(measureW, maxMeasure);

  // setup: inventory, what happened before this script ran, and the FontFaceSet's events
  useEffect(() => {
    const fonts = typeof document !== "undefined" && "fonts" in document ? document.fonts : null;
    const ok = !!fonts && typeof FontFace === "function";
    const push = (items: Omit<Entry, "id">[]) =>
      setLog((l) => [...l, ...items.map((e) => ({ ...e, id: nextId.current++ }))].sort((a, b) => a.t - b.t).slice(-60));
    const refresh = () => setRows(inventory(scriptFaces.current));
    const raf = requestAnimationFrame(() => {
      setSupport(ok);
      if (!ok) return;
      const cs = getComputedStyle(document.documentElement);
      const first = (v: string) => (cs.getPropertyValue(v).split(",")[0] ?? "").trim().replace(/^["']|["']$/g, "");
      setFams({ serif: first("--font-newsreader") || "newsreader", mono: first("--font-plex-mono") || "plexMono" });
      const inv = inventory(scriptFaces.current);
      setRows(inv);
      const early: Omit<Entry, "id">[] = [];
      for (const r of inv)
        if (r.fetch) {
          early.push({ t: r.fetch.start, kind: "timing", text: `${r.source} requested (${r.fetch.via})` });
          early.push({ t: r.fetch.end, kind: "timing", text: `${r.source} arrived, ${r.fetch.cached ? "from the cache" : kb(r.fetch.bytes)}` });
        }
      const fcp = performance.getEntriesByName("first-contentful-paint")[0];
      if (fcp) early.push({ t: fcp.startTime, kind: "paint", text: "first contentful paint" });
      const loaded = inv.filter((r) => r.status === "loaded").length;
      early.push({
        t: now(),
        kind: "state",
        text: `this script runs: document.fonts.status is "${fonts!.status}", ${loaded} of ${inv.length} faces loaded, ${inv.filter((r) => r.status === "unloaded").length} unloaded`,
      });
      push(early);
      if (fonts!.status === "loading")
        void fonts!.ready.then(() => {
          push([{ t: now(), kind: "event", text: "document.fonts.ready resolved" }]);
          refresh();
        });
    });
    if (!ok) return () => cancelAnimationFrame(raf);
    const on = (type: "loading" | "loadingdone" | "loadingerror") => (e: Event) => {
      const list = (e as FontFaceSetLoadEvent).fontfaces ?? [];
      push([{ t: now(), kind: "event", text: `${type}: ${list.length ? list.map(faceName).join(", ") : "no faces"}` }]);
      refresh();
    };
    const handlers = (["loading", "loadingdone", "loadingerror"] as const).map((t) => [t, on(t)] as const);
    for (const [t, h] of handlers) fonts!.addEventListener(t, h);
    return () => {
      cancelAnimationFrame(raf);
      for (const [t, h] of handlers) fonts!.removeEventListener(t, h);
      clearTimeout(timer.current);
      if (lastReplayFace.current) fonts!.delete(lastReplayFace.current);
    };
  }, []);

  // the room left for the column: the stage's content box less the gutter and the gap
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const cs = getComputedStyle(el);
      const inner = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const gutter = parseFloat(cs.gridTemplateColumns.split(" ").at(-1) ?? "0");
      setRoom(Math.floor(inner - gutter - parseFloat(cs.columnGap || "0")));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [support]);

  // measure both versions of the paragraph whenever their box or their fonts change
  useEffect(() => {
    const a = fbClone.current;
    const b = fontClone.current;
    if (!a || !b || !support) return;
    let raf = 0;
    const run = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const fb = measure(a);
        const font = measure(b);
        if (fb && font) setMeas({ fb, font });
      });
    };
    const ro = new ResizeObserver(run);
    ro.observe(a);
    ro.observe(b);
    document.fonts.addEventListener("loadingdone", run);
    run();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.fonts.removeEventListener("loadingdone", run);
    };
  }, [support, faceKey, fallback, siteFamily, tier, columnW]);

  // keep the newest log line in view inside the log's own scroller
  useEffect(() => {
    const el = logBox.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [log]);

  const note = (kind: LogKind, text: string) => setLog((l) => [...l, { id: nextId.current++, t: now(), kind, text }].slice(-60));

  const loadFace = (row: FaceRow) => {
    const t0 = now();
    note("state", `load() on ${faceName(row.face)}`);
    row.face.load().then(
      () => {
        note("state", `${faceName(row.face)} loaded after ${ms(now() - t0)}`);
        setRows(inventory(scriptFaces.current));
      },
      () => {
        note("state", `${faceName(row.face)} failed to load`);
        setRows(inventory(scriptFaces.current));
      },
    );
    setRows(inventory(scriptFaces.current));
  };

  const sourceRow = rows.find((r) => !r.fromScript && r.family === siteFamily && r.style === face.style && r.url);

  const replay = () => {
    if (!sourceRow?.url || phase !== "font") return;
    const k = replays + 1;
    setReplays(k);
    const name = `replay-${k}`;
    const url = sourceRow.url;
    if (lastReplayFace.current) {
      document.fonts.delete(lastReplayFace.current);
      lastReplayFace.current = null;
    }
    setReplayFamily(name);
    setPhase("waiting");
    note("replay", `replay ${k}: the paragraph asks for "${name}", which document.fonts does not hold, so ${fbName} draws it`);
    setRows(inventory(scriptFaces.current));
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const f = new FontFace(name, `url("${url}")`, { style: face.style, weight: face.weight, display: "swap" });
      scriptFaces.current.add(f);
      lastReplayFace.current = f;
      document.fonts.add(f);
      note("replay", `after ${ms(delay)}: new FontFace("${name}"), status "${f.status}"; document.fonts.add(face)`);
      setPhase("loading");
      const t0 = now();
      const p = f.load();
      note("replay", `face.load() called, status "${f.status}"`);
      setRows(inventory(scriptFaces.current));
      p.then(
        () => {
          note("replay", `face.load() resolved after ${ms(now() - t0)}, status "${f.status}": the paragraph swaps to ${face.label}`);
          setPhase("font");
          setRows(inventory(scriptFaces.current));
        },
        () => {
          note("replay", `face.load() rejected, status "${f.status}"`);
          setPhase("font");
          setReplayFamily(null);
          setRows(inventory(scriptFaces.current));
        },
      );
    }, delay);
  };

  const showingFallback = phase !== "font";
  const primary = replayFamily ?? siteFamily;
  const visibleFamily = primary ? `"${primary}", ${fbStack}` : undefined;
  const fontFamilyOf = (fam: string | null) => (fam ? `"${fam}", ${fbStack}` : undefined);
  const textClass = `${size} text-ink`;
  const textStyle = { fontStyle: face.style, fontWeight: 400 } as const;

  const shift = meas ? meas.font.height - meas.fb.height : 0;
  // rounded first, so a match prints as 0.0% rather than -0.0%
const widthDiff = meas && meas.fb.width ? Math.round((meas.font.width / meas.fb.width - 1) * 1000) / 10 || 0 : 0;
  const sameStarts = meas ? meas.font.starts.filter((s) => meas.fb.starts.includes(s)).length : 0;
  const ghostH = meas ? (showingFallback ? meas.font.height : meas.fb.height) : 0;
  const nowH = meas ? (showingFallback ? meas.fb.height : meas.font.height) : 0;
  const gutterH = meas ? Math.max(meas.fb.height, meas.font.height) : 0;

  if (support === false)
    return <p className="t-meta border border-rule bg-paper-2 p-6 text-ink-3">This browser has no FontFace API (document.fonts), so there is nothing to inspect here.</p>;

  const faceOptions = (Object.keys(FACES) as FaceKey[]).map((k) => ({ value: k, label: FACES[k].label }));
  const tierOptions = (Object.keys(TIERS) as Tier[]).map((k) => ({ value: k, label: TIERS[k].label }));
  const fbOptions = [
    { value: "plain" as const, label: `${face.plainName}, unadjusted` },
    { value: "site" as const, label: `${siteFb} (this site's)` },
  ];

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-rule px-4 py-3">
          <p className="t-meta text-ink-3">
            Drawn in{" "}
            <span className={showingFallback ? "text-mark" : "text-ink"} aria-live="polite">
              {showingFallback ? `${fbName}, the fallback` : face.label}
            </span>
            {meas ? ` at ${+meas.font.size.toFixed(1)} px` : ""}
          </p>
          <p className="t-meta text-ink-3">
            {phase === "waiting" ? `load() in ${ms(delay)}` : phase === "loading" ? "loading" : replays ? `replay ${replays} done` : "loaded with the page"}
          </p>
        </div>
        <div ref={stage} className="grid gap-x-3 px-4 pb-20 pt-5 [--g:5.5rem] sm:px-6 sm:[--g:7rem]" style={{ gridTemplateColumns: `minmax(0, ${columnW}px) var(--g)` }}>
          <div className="relative">
            <p className={textClass} style={{ ...textStyle, fontFamily: visibleFamily }}>
              {text}
            </p>
            {/* the other face's bottom edge, dashed */}
            {meas ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-[calc(var(--g)+0.75rem)] left-0 border-t border-dashed border-mark"
                style={{ top: ghostH }}
              />
            ) : null}
            {meas ? (
              <div aria-hidden="true" className="pointer-events-none absolute -right-[calc(var(--g)+0.75rem)] left-0 border-t border-(--rule-strong)" style={{ top: nowH }} />
            ) : null}
            {/* invisible copies, one per face, measured for the dimensions */}
            <div ref={fbClone} aria-hidden="true" className={`invisible absolute inset-x-0 top-0 ${textClass}`} style={{ ...textStyle, fontFamily: fbStack }}>
              <Words text={text} />
            </div>
            <div ref={fontClone} aria-hidden="true" className={`invisible absolute inset-x-0 top-0 ${textClass}`} style={{ ...textStyle, fontFamily: fontFamilyOf(siteFamily) }}>
              <Words text={text} />
            </div>
          </div>
          <div className="relative" style={{ height: gutterH }}>
            {meas ? (
              <>
                <Dim h={meas.fb.height} x={8} top={gutterH + 6} label="Fallback" value={`${Math.round(meas.fb.height)} px`} mark={showingFallback} />
                <Dim h={meas.font.height} x={34} top={gutterH + 34} label="Font" value={`${Math.round(meas.font.height)} px`} mark={!showingFallback} />
              </>
            ) : null}
          </div>
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Solid rule: the paragraph&apos;s bottom now · dashed: where it sits in the other face · heights measured from hidden copies in each face
        </figcaption>
      </figure>

      <Controls label="Replay">
        <Select label="Face" value={faceKey} options={faceOptions} onChange={(v) => {
            if (phase !== "font") return;
            setFaceKey(v);
            setReplayFamily(null);
          }} />
        {serif ? <Select label="Size tier" value={tier} options={tierOptions} onChange={(v) => phase === "font" && setTier(v)} /> : null}
        <div className="max-w-full [&_select]:max-w-full">
          <Select label="Fallback" value={fallback} options={fbOptions} onChange={setFallback} />
        </div>
        <Slider label="Measure" value={columnW} min={MEASURE_MIN} max={maxMeasure} step={10} onChange={setMeasureW} format={(v) => `${v} px`} />
        <Slider label="Wait before load()" value={delay} min={0} max={4000} step={100} onChange={setDelay} format={(v) => `${v} ms`} width="w-48" />
        <Button onClick={replay} disabled={!sourceRow}>
          {phase === "font" ? "Replay the swap" : "Swapping"}
        </Button>
      </Controls>
      <Hint>
        {fallback === "plain"
          ? "Switch the fallback to this site's size-adjusted face, then drag the measure: the closer the width readout is to 0%, the fewer widths make the swap move anything."
          : "This site's fallback is a local Times scaled with size-adjust, or a Courier whose advance already matches, given the web font's ascent and descent. Drag the measure to find widths where it still moves."}
      </Hint>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
        <Readout label="Fallback" value={meas ? `${Math.round(meas.fb.height)} px · ${meas.fb.lines} lines` : "none"} />
        <Readout label={face.label} value={meas ? `${Math.round(meas.font.height)} px · ${meas.font.lines} lines` : "none"} />
        <Readout label="Font width against fallback" value={meas ? `${widthDiff > 0 ? "+" : ""}${widthDiff.toFixed(1)}%` : "none"} />
        <Readout label="Swap moves what follows" value={meas ? `${shift > 0 ? "+" : ""}${Math.round(shift)} px` : "none"} live />
        <Readout label="Lines that start on the same word" value={meas ? `${sameStarts} of ${meas.font.lines}` : "none"} />
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        <figure className="min-w-0 border border-rule bg-paper-2">
          <p className="t-meta border-b border-rule px-4 py-3 text-ink-3">document.fonts · {rows.length} faces</p>
          <ul>
            {rows.map((r, i) => (
              <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 border-t border-rule px-4 py-3 first:border-t-0">
                <div className="min-w-0">
                  <p className="t-mono text-ink">
                    {r.family} <span className="text-ink-3">{r.style} {r.weight}</span>
                  </p>
                  <p className="t-meta mt-1 text-ink-3 [overflow-wrap:anywhere]">
                    {r.source} · display {r.display}
                  </p>
                  {r.fetch ? (
                    <p className="t-meta mt-0.5 text-ink-3">
                      file {ms(r.fetch.start)} to {ms(r.fetch.end)} · {r.fetch.cached ? "cache" : kb(r.fetch.bytes)} · {r.fetch.via}
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-col items-end gap-2">
                  <span className={`t-meta ${r.status === "loaded" ? "text-ink" : r.status === "unloaded" ? "text-ink-3" : "text-mark"}`}>{r.status}</span>
                  {!r.fromScript ? (
                    <Button onClick={() => loadFace(r)} label={`Load ${r.family} ${r.style} ${r.weight}`}>
                      load()
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
          <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">Status read live from each FontFace · file times from Resource Timing, in ms since navigation</figcaption>
        </figure>

        <figure className="min-w-0 border border-rule bg-paper-2">
          <p className="t-meta border-b border-rule px-4 py-3 text-ink-3">The log · ms since navigation</p>
          <ol ref={logBox} role="log" aria-label="Font loading log" tabIndex={0} className="max-h-[30rem] overflow-y-auto px-4 py-2">
            {log.map((e) => (
              <li key={e.id} className="grid grid-cols-[4.25rem_minmax(0,1fr)] gap-x-3 border-t border-rule py-2 first:border-t-0">
                <span className="t-mono tabular-nums text-ink-3">{Math.round(e.t)}</span>
                <span className="t-mono min-w-0 break-words text-ink-2">
                  <span className={`t-meta mr-2 ${e.kind === "event" || e.kind === "replay" ? "text-mark" : "text-ink-3"}`}>{e.kind}</span>
                  {e.text}
                </span>
              </li>
            ))}
          </ol>
          <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
            Timing lines come from Resource Timing and Paint Timing, after the fact · events are heard live from document.fonts
          </figcaption>
        </figure>
      </div>
    </div>
  );
}
