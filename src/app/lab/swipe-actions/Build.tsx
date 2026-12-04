"use client";

import { useEffect, useRef, useState, type FocusEvent, type MouseEvent, type PointerEvent } from "react";
import { Spring } from "@/lib/spring";
import { clamp, useCanvasSize, useFrame, useReducedMotion, useTokens, type CanvasSize } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import {
  BTN,
  decide,
  demoOptions,
  demoSamples,
  fullDistance,
  kindLabel,
  LEAD_W,
  restOf,
  ROW_SPRING,
  settle,
  TRAIL_W,
  velocity,
  WINDOW,
  type Demo,
  type Kind,
  type Outcome,
  type Sample,
  type Thresholds,
} from "./engine";

type Msg = { id: number; from: string; subject: string; time: string; unread: boolean; flagged: boolean; archived: boolean };

/** Sample data: an inbox of five made-up messages. */
const INBOX: Msg[] = [
  { id: 1, from: "Build server", subject: "Nightly run finished, 412 tests passed", time: "06:10", unread: true, flagged: false, archived: false },
  { id: 2, from: "Priya", subject: "Notes from Thursday's review", time: "09:42", unread: true, flagged: false, archived: false },
  { id: 3, from: "Calendar", subject: "Design crit moved to 15:00", time: "10:05", unread: false, flagged: true, archived: false },
  { id: 4, from: "Ana", subject: "Photos from the coast", time: "12:30", unread: false, flagged: false, archived: false },
  { id: 5, from: "Invoices", subject: "Receipt for November", time: "14:18", unread: false, flagged: false, archived: false },
];

const START_TH: Thresholds = { open: 56, fling: 400, full: 0.7 };

type Gesture = {
  row: number;
  label: string;
  samples: Sample[];
  release: { t: number; x: number; v: number } | null;
  /** The settle after release, t in ms since release. */
  after: Sample[];
  outcome: Outcome | null;
  /** True while the row is still settling from this release toward `to`; only that motion is recorded as the settle. */
  settling: boolean;
  to: number;
};
type Last = { label: string; x: number; v: number; outcome: Outcome };

// the page opens on a sample flick that row 2 has just answered by opening
const SAMPLE_ROW = 2;
const SAMPLE_SAMPLES = demoSamples("flick", 600);
const SAMPLE_REL = SAMPLE_SAMPLES[SAMPLE_SAMPLES.length - 1]!;
const SAMPLE_V = velocity(SAMPLE_SAMPLES, SAMPLE_REL.t);
const SAMPLE_OUT = decide(SAMPLE_REL.x, SAMPLE_V, 600, START_TH);
const sampleGesture = (): Gesture => ({
  row: SAMPLE_ROW,
  label: "Sample flick",
  samples: SAMPLE_SAMPLES,
  release: { t: SAMPLE_REL.t, x: SAMPLE_REL.x, v: SAMPLE_V },
  after: settle(SAMPLE_REL.x, SAMPLE_V, restOf(SAMPLE_OUT.kind, 600)),
  outcome: SAMPLE_OUT,
  settling: false,
  to: restOf(SAMPLE_OUT.kind, 600),
});

const signedPx = (v: number) => `${v < 0 ? "−" : v > 0 ? "+" : ""}${Math.round(Math.abs(v))}`;
/** A tick step for `span` ms that leaves at most `ticks` intervals. */
const niceStep = (span: number, ticks: number) => [50, 100, 200, 250, 500, 1000, 2000].find((s) => span / s <= ticks) ?? 5000;

/** Point a spring at a new rest, optionally with a starting speed (kept outside the component: it mutates). */
function aim(s: Spring, target: number, v?: number) {
  s.target = target;
  if (v !== undefined) s.velocity = v;
}

type Drag = { id: number; pid: number; x0: number; y0: number; off0: number; t0: number; lock: "x" | null; last: number };

export default function Build() {
  const [msgs, setMsgs] = useState<Msg[]>(INBOX);
  const [th, setTh] = useState<Thresholds>(START_TH);
  const [last, setLast] = useState<Last>({ label: "Sample flick", x: SAMPLE_REL.x, v: SAMPLE_V, outcome: SAMPLE_OUT });
  const [running, setRunning] = useState(false);
  const [demo, setDemo] = useState<Demo>("flick");
  const [said, setSaid] = useState("");
  const [rowW, setRowW] = useState(600);
  const tokens = useTokens();
  const reduced = useReducedMotion();

  const list = useRef<HTMLUListElement>(null);
  const stage = useRef<HTMLElement>(null);
  const fgs = useRef(new Map<number, HTMLDivElement>());
  const leads = useRef(new Map<number, HTMLDivElement>());
  const trails = useRef(new Map<number, HTMLDivElement>());
  const springs = useRef(new Map<number, Spring>());
  const drag = useRef<Drag | null>(null);
  const gesture = useRef<Gesture>(sampleGesture());
  const replay = useRef<{ row: number; samples: Sample[]; t: number; label: string } | null>(null);
  const archiving = useRef(new Set<number>());
  const focusNext = useRef<number | "restore" | null>(null);
  const restoreBtn = useRef<HTMLDivElement>(null);
  const thRef = useRef(th);
  const tokRef = useRef(tokens);
  const sizeRef = useRef<CanvasSize | null>(null);
  const msgsRef = useRef(msgs);
  const reducedRef = useRef(reduced);

  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);

  const rowWidth = () => list.current?.clientWidth || 600;
  const spring = (id: number) => {
    let s = springs.current.get(id);
    if (!s) {
      s = new Spring(id === SAMPLE_ROW ? -TRAIL_W : 0, ROW_SPRING);
      springs.current.set(id, s);
    }
    return s;
  };

  /** Write a row's offset to the DOM: the row, the actions it uncovers, and whether letting go would commit. */
  const apply = (id: number) => {
    const fg = fgs.current.get(id);
    if (!fg) return;
    const x = spring(id).value;
    fg.style.transform = `translateX(${x}px)`;
    const full = fullDistance(rowWidth(), thRef.current.full);
    const lead = leads.current.get(id);
    const trail = trails.current.get(id);
    if (lead) {
      lead.style.width = `${Math.max(LEAD_W, x)}px`;
      lead.dataset.armed = String(x >= full);
    }
    if (trail) {
      trail.style.width = `${Math.max(TRAIL_W, -x)}px`;
      trail.dataset.armed = String(-x >= full);
    }
  };

  const drawPlot = () => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    const sz = sizeRef.current;
    const t = tokRef.current;
    if (!el || !ctx || !sz || !t) return;
    const { w, h, dpr } = sz;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const W = rowWidth();
    const cur = thRef.current;
    const full = fullDistance(W, cur.full);
    const g = gesture.current;
    const rel = g.release;
    const pts = [...g.samples, ...(rel ? g.after.map((p) => ({ t: rel.t + p.t, x: p.x })) : [])];
    const end = pts.length ? pts[pts.length - 1]!.t : 0;
    const pad = { l: 46, r: 12, t: 30, b: 26 };
    const pw = w - pad.l - pad.r;
    const step = niceStep(Math.max(300, end + 20), Math.max(2, Math.min(7, Math.floor(pw / 60))));
    const T = Math.max(300, Math.ceil((end + 20) / step) * step);

    const ph = h - pad.t - pad.b;
    // the offset scale fits the gesture and the open thresholds; a full-swipe line beyond it is noted at the edge
    const reach = Math.max(...pts.map((p) => Math.abs(p.x)), 0);
    const R = Math.min(W, Math.ceil((Math.max(TRAIL_W * 1.5, cur.open * 1.4, reach * 1.12) + 1) / 20) * 20);
    const X = (ms: number) => pad.l + (ms / T) * pw;
    const Y = (x: number) => pad.t + ph / 2 - (x / R) * (ph / 2);
    const snap = (v: number) => Math.round(v) + 0.5;

    ctx.font = `10px ${t.mono}`;
    ctx.lineWidth = 1;
    // time grid
    ctx.textAlign = "center";
    for (let ms = 0; ms <= T + 1e-6; ms += step) {
      const x = snap(X(ms));
      ctx.strokeStyle = t.rule;
      ctx.beginPath();
      ctx.moveTo(x, pad.t);
      ctx.lineTo(x, pad.t + ph);
      ctx.stroke();
      ctx.fillStyle = t.ink3;
      const label = ms >= 1000 ? `${(ms / 1000).toFixed(ms % 1000 ? 2 : 1)} s` : `${ms} ms`;
      if (X(ms) + ctx.measureText(label).width / 2 < w) ctx.fillText(label, X(ms), h - 8);
    }
    // offset axis: the row's full width either way
    ctx.textAlign = "right";
    for (const v of [R, 0, -R]) {
      const y = snap(Y(v));
      ctx.strokeStyle = v === 0 ? t.ruleStrong : t.rule;
      ctx.beginPath();
      ctx.moveTo(pad.l, y);
      ctx.lineTo(pad.l + pw, y);
      ctx.stroke();
      ctx.fillStyle = t.ink3;
      ctx.fillText(signedPx(v), pad.l - 6, y + 3);
    }
    // thresholds
    const line = (v: number, color: string, dash: number[], label: string) => {
      const y = snap(Y(v));
      ctx.strokeStyle = color;
      ctx.setLineDash(dash);
      ctx.beginPath();
      ctx.moveTo(pad.l, y);
      ctx.lineTo(pad.l + pw, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = color;
      ctx.textAlign = "right";
      ctx.fillText(label, pad.l + pw - 2, v > 0 ? y - 4 : y + 12);
    };
    for (const s of [1, -1]) {
      line(s * cur.open, t.ink3, [3, 3], `OPEN ${signedPx(s * cur.open)}`);
      if (full <= R) line(s * full, t.mark, [6, 3], `FULL ${signedPx(s * full)}`);
      else {
        ctx.fillStyle = t.mark;
        ctx.textAlign = "right";
        ctx.fillText(`FULL ${signedPx(s * full)}, OFF SCALE`, pad.l + pw - 2, s > 0 ? Y(R) + 12 : Y(-R) - 4);
      }
    }

    // the velocity window and the fitted throw
    if (rel) {
      ctx.fillStyle = t.markSoft;
      const x0 = X(Math.max(0, rel.t - WINDOW));
      ctx.fillRect(x0, pad.t, X(rel.t) - x0, ph);
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad.l, pad.t - 2, pw, ph + 4);
    ctx.clip();
    // the drag, in ink
    ctx.strokeStyle = t.ink;
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    g.samples.forEach((p, i) => (i ? ctx.lineTo(X(p.t), Y(p.x)) : ctx.moveTo(X(p.t), Y(p.x))));
    ctx.stroke();
    if (rel) {
      // the settle after release, lighter
      ctx.strokeStyle = t.ink3;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(X(rel.t), Y(rel.x));
      for (const p of g.after) ctx.lineTo(X(rel.t + p.t), Y(p.x));
      ctx.stroke();
      const restAt = g.after.length ? g.after[g.after.length - 1]! : null;
      if (restAt && !replay.current && !drag.current) {
        ctx.fillStyle = t.ink3;
        ctx.textAlign = "right";
        const ry = Y(restAt.x);
        ctx.fillText(`RESTS ${signedPx(restAt.x)}`, Math.min(pad.l + pw - 2, X(rel.t + restAt.t)), restAt.x > 0 ? ry - 5 : ry + 13);
      }
      // the release velocity as a tangent, 100 ms either side
      ctx.strokeStyle = t.mark;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(X(rel.t - WINDOW), Y(rel.x - (rel.v * WINDOW) / 1000));
      ctx.lineTo(X(rel.t + WINDOW), Y(rel.x + (rel.v * WINDOW) / 1000));
      ctx.stroke();
    }
    ctx.restore();
    if (rel) {
      ctx.fillStyle = t.mark;
      ctx.beginPath();
      ctx.arc(X(rel.t), Y(rel.x), 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // legend
    ctx.textAlign = "left";
    ctx.fillStyle = t.ink;
    const what = g.outcome ? kindLabel[g.outcome.kind] : "dragging";
    // on a narrow plot the legend starts at the left edge, and drops the gesture's name if it still does not fit
    let head = `${g.label} · ${what}`.toUpperCase();
    if (ctx.measureText(head).width > w - 8) head = what.toUpperCase();
    const hx = ctx.measureText(head).width > w - pad.l - 4 ? 4 : pad.l;
    ctx.fillText(head, hx, 12);
    if (rel) {
      ctx.fillStyle = t.mark;
      ctx.fillText(`RELEASED ${signedPx(rel.x)} PX AT ${signedPx(rel.v)} PX/S`, hx, 24);
    }
  };

  // keep the refs the frame loop and handlers read in step with state
  useEffect(() => {
    thRef.current = th;
    tokRef.current = tokens;
    sizeRef.current = size;
    msgsRef.current = msgs;
    reducedRef.current = reduced;
    for (const m of msgs) if (!m.archived) apply(m.id);
    drawPlot();
  });

  // the row width, for the full-swipe distance shown in the controls
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setRowW(el.clientWidth || 600));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // after an archive from the keyboard, hand focus to the next row's Archive (which opens it)
  useEffect(() => {
    const next = focusNext.current;
    if (next === null) return;
    focusNext.current = null;
    if (next === "restore") restoreBtn.current?.querySelector("button")?.focus();
    else trails.current.get(next)?.querySelectorAll("button")[1]?.focus();
  }, [msgs]);

  const others = (id: number) => {
    for (const [k, s] of springs.current) {
      if (k === id || s.target === 0 || archiving.current.has(k)) continue;
      aim(s, 0);
      if (reducedRef.current) {
        s.snap(0);
        apply(k);
      }
    }
  };

  const archive = (id: number) => {
    archiving.current.delete(id);
    spring(id).snap(-rowWidth());
    const m = msgsRef.current.find((x) => x.id === id);
    setMsgs((all) => all.map((x) => (x.id === id ? { ...x, archived: true } : x)));
    setSaid(`Archived: ${m?.subject ?? ""}`);
  };

  /** Send a row to where an outcome leaves it, carrying the release velocity into the spring. */
  const act = (id: number, kind: Kind, v: number) => {
    const s = spring(id);
    const W = rowWidth();
    if (kind === "commit-leading") {
      const m = msgsRef.current.find((x) => x.id === id);
      setMsgs((all) => all.map((x) => (x.id === id ? { ...x, unread: !x.unread } : x)));
      setSaid(`Marked ${m?.unread ? "read" : "unread"}: ${m?.subject ?? ""}`);
    }
    if (kind === "commit-trailing") archiving.current.add(id);
    if (kind.startsWith("open")) others(id);
    aim(s, restOf(kind, W), v);
    if (reducedRef.current) {
      s.snap(s.target);
      apply(id);
      if (kind === "commit-trailing") archive(id);
      drawPlot();
      return;
    }
    setRunning(true);
  };

  const release = (id: number, x: number, at: number, label: string) => {
    const g = gesture.current;
    const v = velocity(g.samples, at);
    const W = rowWidth();
    const outcome = decide(x, v, W, thRef.current);
    g.release = { t: at, x, v };
    g.outcome = outcome;
    g.after = [];
    setLast({ label, x, v, outcome });
    act(id, outcome.kind, v);
    g.to = spring(id).target;
    // with reduced motion the row jumps to its rest: the plot shows that jump, not a settle that did not happen
    g.settling = !reducedRef.current;
    if (reducedRef.current) g.after = [{ t: 0, x: g.to }];
    drawPlot();
  };

  useFrame(
    (dt) => {
      const rp = replay.current;
      if (rp) {
        rp.t += dt * 1000;
        const g = gesture.current;
        while (g.samples.length < rp.samples.length && rp.samples[g.samples.length]!.t <= rp.t) {
          const p = rp.samples[g.samples.length]!;
          g.samples.push(p);
          spring(rp.row).snap(p.x);
          apply(rp.row);
        }
        if (g.samples.length === rp.samples.length) {
          replay.current = null;
          const end = rp.samples[rp.samples.length - 1]!;
          release(rp.row, end.x, end.t, rp.label);
        }
      }
      const g = gesture.current;
      let moving = !!replay.current || !!drag.current;
      for (const [id, s] of springs.current) {
        if (drag.current?.id === id || replay.current?.row === id) continue;
        if (s.value === s.target && s.velocity === 0) continue;
        const still = s.step(dt);
        apply(id);
        // record the settle from the release only: a later close (another row opened, a tap, a focus) is not part of it
        if (id === g.row && g.release && g.settling) {
          if (s.target !== g.to) g.settling = false;
          else {
            const prev = g.after.length ? g.after[g.after.length - 1]!.t : 0;
            g.after.push({ t: prev + dt * 1000, x: s.value });
            if (!still) g.settling = false;
          }
        }
        if (archiving.current.has(id) && s.value <= -rowWidth() + 1) archive(id);
        else moving ||= still;
      }
      drawPlot();
      if (!moving) setRunning(false);
    },
    running,
    stage,
  );

  const onDown = (e: PointerEvent<HTMLDivElement>, id: number) => {
    if (e.button !== 0 || replay.current || archiving.current.has(id)) return;
    drag.current = { id, pid: e.pointerId, x0: e.clientX, y0: e.clientY, off0: spring(id).value, t0: e.timeStamp, lock: null, last: spring(id).value };
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pid) return;
    const dx = e.clientX - d.x0;
    const dy = e.clientY - d.y0;
    if (!d.lock) {
      if (Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) {
        d.lock = "x";
        e.currentTarget.setPointerCapture(e.pointerId);
        others(d.id);
        setRunning(true);
        const m = msgsRef.current.find((x) => x.id === d.id);
        gesture.current = { row: d.id, label: `Your swipe on ${m?.from ?? "a row"}`, samples: [{ t: 0, x: d.off0 }], release: null, after: [], outcome: null, settling: false, to: 0 };
      } else if (Math.abs(dy) > 6) {
        drag.current = null;
      }
      if (!d.lock) return;
    }
    const W = rowWidth();
    const x = clamp(d.off0 + dx, -W, W);
    d.last = x;
    spring(d.id).snap(x);
    apply(d.id);
    gesture.current.samples.push({ t: e.timeStamp - d.t0, x });
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pid) return;
    drag.current = null;
    if (d.lock !== "x") {
      // a tap on an open row closes it
      const s = spring(d.id);
      if (s.value !== 0) act(d.id, "close", 0);
      return;
    }
    const at = e.timeStamp - d.t0;
    const g = gesture.current;
    // a pointer that stopped before letting go: record the stop, so the fit sees it
    if (at > g.samples[g.samples.length - 1]!.t) g.samples.push({ t: at, x: d.last });
    const m = msgsRef.current.find((x) => x.id === d.id);
    release(d.id, d.last, at, `Your swipe on ${m?.from ?? "a row"}`);
  };

  /** Keyboard and focus: a focused action opens its row, so the ring is never under the row. */
  const reveal = (id: number, side: "leading" | "trailing") => {
    const s = spring(id);
    const to = side === "leading" ? LEAD_W : -TRAIL_W;
    if (s.target === to || drag.current?.id === id || archiving.current.has(id)) return;
    act(id, side === "leading" ? "open-leading" : "open-trailing", 0);
  };
  const leave = (e: FocusEvent<HTMLLIElement>, id: number) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    if (drag.current?.id === id || archiving.current.has(id)) return;
    if (spring(id).target !== 0) act(id, "close", 0);
  };
  const toggle = (e: MouseEvent<HTMLButtonElement>, id: number, key: "unread" | "flagged") => {
    const m = msgsRef.current.find((x) => x.id === id);
    if (!m) return;
    setMsgs((all) => all.map((x) => (x.id === id ? { ...x, [key]: !x[key] } : x)));
    setSaid(key === "unread" ? `Marked ${m.unread ? "read" : "unread"}: ${m.subject}` : `${m.flagged ? "Unflagged" : "Flagged"}: ${m.subject}`);
    // a pointer click closes the row; from the keyboard (detail 0) it stays open around the focused button
    if (e.detail !== 0) act(id, "close", 0);
  };
  const archiveBtn = (e: MouseEvent<HTMLButtonElement>, id: number) => {
    if (e.detail === 0) {
      const live = msgsRef.current.filter((x) => !x.archived);
      const i = live.findIndex((x) => x.id === id);
      focusNext.current = live[i + 1]?.id ?? live[i - 1]?.id ?? "restore";
    }
    act(id, "commit-trailing", 0);
  };

  const play = () => {
    const live = msgsRef.current.filter((x) => !x.archived);
    const row = live[0];
    if (!row) return;
    for (const [k, s] of springs.current) {
      if (archiving.current.has(k)) continue;
      s.snap(0);
      apply(k);
    }
    const samples = demoSamples(demo, rowWidth());
    const label = demoOptions.find((o) => o.value === demo)!.label;
    gesture.current = { row: row.id, label, samples: [], release: null, after: [], outcome: null, settling: false, to: 0 };
    if (reducedRef.current) {
      gesture.current.samples = samples;
      const end = samples[samples.length - 1]!;
      release(row.id, end.x, end.t, label);
      return;
    }
    replay.current = { row: row.id, samples, t: 0, label };
    setRunning(true);
    // the controls can sit below the fold on a phone: bring the rows into view to watch
    const top = list.current?.getBoundingClientRect().top ?? 0;
    if (top < 0 || top > innerHeight - 80) list.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  };
  const restore = () => {
    for (const m of msgsRef.current) if (m.archived) spring(m.id).snap(0);
    setMsgs((all) => all.map((x) => ({ ...x, archived: false })));
    setSaid("Restored the archived rows");
  };

  const shown = msgs.filter((m) => !m.archived);
  const archivedCount = msgs.length - shown.length;
  const W = rowW;
  const now = decide(last.x, last.v, W, th);
  const full = fullDistance(W, th.full);

  return (
    <div className="space-y-8">
      <figure ref={stage} className="border border-rule bg-paper-2">
        <div className="t-meta flex flex-wrap justify-between gap-x-4 gap-y-1 border-b border-rule px-4 py-3">
          <span className="text-ink">Inbox · sample data</span>
          <span className="text-ink-3">swipe right to mark read, left for flag and archive</span>
        </div>
        <ul ref={list} aria-label="Sample inbox" className="relative">
          {shown.length === 0 ? (
            <li className="t-meta px-4 py-6 text-ink-3">Every row is archived. Restore them below.</li>
          ) : null}
          {shown.map((m) => (
            <li key={m.id} className="relative overflow-hidden border-b border-rule last:border-b-0" onBlur={(e) => leave(e, m.id)}>
              <div
                ref={(el) => {
                  if (el) leads.current.set(m.id, el);
                  else leads.current.delete(m.id);
                }}
                data-armed="false"
                className="group absolute inset-y-0 left-0 flex bg-(--paper-3) data-[armed=true]:bg-ink"
                style={{ width: LEAD_W }}
              >
                <button
                  type="button"
                  onFocus={() => reveal(m.id, "leading")}
                  onClick={(e) => toggle(e, m.id, "unread")}
                  aria-label={`${m.unread ? "Mark read" : "Mark unread"}: ${m.subject}`}
                  className="t-meta flex-1 px-2 text-left text-ink outline-offset-[-4px] group-data-[armed=true]:text-paper"
                >
                  <span className="block w-14 text-center">{m.unread ? "Read" : "Unread"}</span>
                </button>
              </div>
              <div
                ref={(el) => {
                  if (el) trails.current.set(m.id, el);
                  else trails.current.delete(m.id);
                }}
                data-armed="false"
                className="group absolute inset-y-0 right-0 flex"
                style={{ width: TRAIL_W }}
              >
                <button
                  type="button"
                  onFocus={() => reveal(m.id, "trailing")}
                  onClick={(e) => toggle(e, m.id, "flagged")}
                  aria-label={`${m.flagged ? "Unflag" : "Flag"}: ${m.subject}`}
                  className="t-meta shrink-0 border-l border-rule bg-(--paper-3) text-ink outline-offset-[-4px] group-data-[armed=true]:hidden"
                  style={{ width: BTN }}
                >
                  {m.flagged ? "Unflag" : "Flag"}
                </button>
                <button
                  type="button"
                  onFocus={() => reveal(m.id, "trailing")}
                  onClick={(e) => archiveBtn(e, m.id)}
                  aria-label={`Archive: ${m.subject}`}
                  className="t-meta flex-1 border-l border-rule bg-(--mark-soft) pr-4 text-right text-mark outline-offset-[-4px] group-data-[armed=true]:bg-mark group-data-[armed=true]:text-paper"
                >
                  <span className="group-data-[armed=true]:hidden">Archive</span>
                  <span className="hidden group-data-[armed=true]:inline">Release to archive</span>
                </button>
              </div>
              <div
                ref={(el) => {
                  if (el) fgs.current.set(m.id, el);
                  else fgs.current.delete(m.id);
                }}
                onPointerDown={(e) => onDown(e, m.id)}
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerCancel={onUp}
                style={m.id === SAMPLE_ROW ? { transform: `translateX(${-TRAIL_W}px)` } : undefined}
                className="relative flex cursor-grab touch-pan-y select-none items-baseline gap-3 border-x border-(--rule-strong) bg-paper-2 px-4 py-3 active:cursor-grabbing"
              >
                <span aria-hidden="true" className={`size-1.5 shrink-0 translate-y-[-1px] rounded-full ${m.unread ? "bg-mark" : "bg-transparent"}`} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className={`t-mono truncate ${m.unread ? "text-ink" : "text-ink-2"}`}>
                      {m.from}
                      {m.unread ? <span className="sr-only">, unread</span> : null}
                    </span>
                    <span className="t-meta shrink-0 text-ink-3">
                      {m.flagged ? <span className="mr-2 text-mark">Flagged</span> : null}
                      {m.time}
                    </span>
                  </span>
                  <span className="block truncate font-serif text-[1.0625rem] text-ink-2">{m.subject}</span>
                </span>
              </div>
            </li>
          ))}
        </ul>
        <div className="border-t border-rule px-4 pt-3">
          <canvas
            ref={canvas}
            role="img"
            aria-label={`Offset of the last swipe against time. ${last.label}: released at ${signedPx(last.x)} px moving at ${signedPx(last.v)} px per second; it ${kindLabel[last.outcome.kind].toLowerCase()} because ${last.outcome.reason}. Open distance ${th.open} px, fling speed ${th.fling} px per second, full swipe ${full} px.`}
            className="block h-[clamp(13rem,26vw,17rem)] w-full"
          />
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Offset in px against time, up is right · shaded: the last {WINDOW} ms, fitted for the release speed
        </figcaption>
      </figure>

      <p className="sr-only" aria-live="polite">
        {said}
      </p>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Released at" value={`${signedPx(last.x)} px`} />
        <Readout label={`Speed, last ${WINDOW} ms`} value={`${signedPx(last.v)} px/s`} />
        <Readout label="Decided" value={kindLabel[last.outcome.kind]} />
        <Readout label="At these settings" value={kindLabel[now.kind]} />
      </div>
      <Hint>
        {last.label}: {last.outcome.reason}.
        {now.kind !== last.outcome.kind ? ` With the thresholds as they are now it would be different: ${now.reason}.` : ""}
      </Hint>

      <Controls label="Thresholds">
        <Slider label="Open distance" value={th.open} min={16} max={120} step={4} onChange={(v) => setTh((c) => ({ ...c, open: v }))} format={(v) => `${v} px`} />
        <Slider label="Fling speed" value={th.fling} min={100} max={1500} step={50} onChange={(v) => setTh((c) => ({ ...c, fling: v }))} format={(v) => `${v} px/s`} />
        <Slider
          label="Full swipe"
          value={th.full}
          min={0.5}
          max={0.9}
          step={0.05}
          onChange={(v) => setTh((c) => ({ ...c, full: v }))}
          format={(v) => `${Math.round(v * 100)}% · ${fullDistance(W, v)} px`}
          width="w-48"
        />
      </Controls>
      <Controls label="Play a gesture">
        <Select label="Gesture on the first row" value={demo} options={demoOptions} onChange={setDemo} />
        <Button onClick={play}>Play</Button>
        <div ref={restoreBtn}>
          <Button onClick={restore} disabled={archivedCount === 0}>
            Restore archived ({archivedCount})
          </Button>
        </div>
      </Controls>
      <Hint>
        Drag a row sideways with a mouse, finger or pen. With a keyboard, Tab to a row&apos;s actions: the row opens to show the one in focus, and Enter
        runs it.
      </Hint>
    </div>
  );
}
