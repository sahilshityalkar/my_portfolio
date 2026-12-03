"use client";

import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from "react";
import { useCanvasSize, useFrame, useReducedMotion, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Slider } from "@/lab/ui";
import {
  clearAll,
  counting,
  dismiss,
  left,
  onScreen,
  pausedTotal,
  queued,
  raise,
  sample,
  setDuration,
  setMax,
  tick,
  type Model,
  type Reason,
  type Toast,
} from "./queue";

/** Lanes in the drawing: the most recent toasts. */
const LANES = 6;

const endLabel: Record<Reason, string> = {
  timer: "TIMER",
  escape: "ESCAPE",
  close: "CLOSED",
  action: "",
  cleared: "CLEARED",
};
const secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/** The words on the right of a lane: how it ended, or what it is doing now. `short` drops the words a narrow lane has no room for. */
function laneStatus(m: Model, t: Toast, short = false) {
  if (t.ended !== null) {
    const how = t.reason === "action" ? (t.action ?? "ACTION").toUpperCase() : endLabel[t.reason ?? "close"];
    if (t.shown === null) return `${how} · ${short ? "UNSEEN" : "NEVER SHOWN"}`;
    return `${how} · ${secs(t.ended - t.shown).toUpperCase()}${short ? "" : " SHOWN"}`;
  }
  if (t.shown === null) return "QUEUED";
  if (t.urgent) return "OPEN · NO TIMER";
  return `${secs(left(m, t)).toUpperCase()} LEFT`;
}

function draw(ctx: CanvasRenderingContext2D, w: number, h: number, tk: Tokens, m: Model) {
  ctx.clearRect(0, 0, w, h);
  const lanes = m.toasts.slice(-LANES);
  const pad = { l: 12, r: 14, t: 6, b: 26 };
  const pw = w - pad.l - pad.r;
  const laneH = (h - pad.t - pad.b) / LANES;
  const end = (t: Toast) => t.ended ?? m.clock;

  // the span covers every lane except an alert still open (it has no end)
  let longest = 0;
  for (const t of lanes) if (!(t.urgent && t.ended === null)) longest = Math.max(longest, end(t) - t.raised);
  const span = Math.min(60000, Math.max(8000, Math.ceil((longest + 500) / 2000) * 2000));
  const X = (ms: number) => pad.l + Math.min(1, ms / span) * pw;
  const step = [1000, 2000, 5000, 10000].find((s) => (span / s) * 34 <= pw) ?? 20000;

  ctx.font = `10px ${tk.mono}`;
  ctx.lineWidth = 1;
  ctx.textBaseline = "alphabetic";
  // time grid
  ctx.textAlign = "center";
  for (let s = 0; s <= span + 1; s += step) {
    const x = Math.round(X(s)) + 0.5;
    ctx.strokeStyle = s === 0 ? tk.ruleStrong : tk.rule;
    ctx.beginPath();
    ctx.moveTo(x, pad.t);
    ctx.lineTo(x, h - pad.b + 4);
    ctx.stroke();
    ctx.fillStyle = tk.ink3;
    const label = s === 0 ? "0 s" : String(s / 1000);
    ctx.textAlign = s === 0 ? "left" : x > w - 20 ? "right" : "center";
    ctx.fillText(label, s === 0 ? x - 0.5 : x, h - 9);
  }

  lanes.forEach((t, i) => {
    const y0 = pad.t + i * laneH;
    const y = Math.round(y0 + laneH - 8) + 0.5;
    // lane labels: shortened until both fit on a narrow stage, with a paper halo over the grid
    let name = `NO. ${t.id} ${t.title.toUpperCase()}`;
    let status = laneStatus(m, t);
    const room = () => ctx.measureText(name).width + ctx.measureText(status).width + 14 <= pw - 4;
    if (!room()) status = laneStatus(m, t, true);
    if (!room()) name = `NO. ${t.id}`;
    ctx.lineWidth = 3;
    ctx.strokeStyle = tk.paper2;
    ctx.textAlign = "left";
    ctx.fillStyle = t.ended === null ? tk.ink : tk.ink3;
    ctx.strokeText(name, pad.l + 4, y0 + 14);
    ctx.fillText(name, pad.l + 4, y0 + 14);
    ctx.textAlign = "right";
    ctx.fillStyle = t.ended === null && t.shown !== null ? tk.mark : tk.ink3;
    ctx.strokeText(status, w - pad.r, y0 + 14);
    ctx.fillText(status, w - pad.r, y0 + 14);
    ctx.lineWidth = 1;

    const e = end(t) - t.raised;
    const shownAt = t.shown === null ? null : t.shown - t.raised;
    // waiting in the queue: dashed
    const qEnd = shownAt ?? e;
    if (qEnd > 0) {
      ctx.strokeStyle = tk.ink3;
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(X(0), y);
      ctx.lineTo(X(qEnd), y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // on screen: solid
    if (shownAt !== null) {
      ctx.strokeStyle = t.ended === null ? tk.ink : tk.ink2;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(X(shownAt), y);
      ctx.lineTo(X(e), y);
      ctx.stroke();
      // paused: a thick band in the pencil colour
      ctx.fillStyle = tk.mark;
      for (const [a, b] of t.pauses) {
        const x1 = X(a - t.raised);
        const x2 = X((b ?? m.clock) - t.raised);
        if (x2 - x1 > 0.5) ctx.fillRect(x1, y - 2.5, x2 - x1, 5);
      }
      // the deadline, pushed right by every pause
      if (!t.urgent && t.ended === null) {
        const due = shownAt + m.duration + pausedTotal(t, m.clock);
        const x = Math.round(X(due)) + 0.5;
        ctx.strokeStyle = tk.ink3;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y - 6);
        ctx.lineTo(x, y + 6);
        ctx.moveTo(x - 3, y - 6);
        ctx.lineTo(x + 3, y - 6);
        ctx.stroke();
      }
    }
    // the end: a bar; still open: a dot at now
    const xe = X(e);
    if (t.ended !== null) {
      ctx.strokeStyle = tk.ink2;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(xe, y - 5);
      ctx.lineTo(xe, y + 5);
      ctx.stroke();
    } else {
      ctx.fillStyle = t.shown === null ? tk.ink3 : tk.mark;
      ctx.beginPath();
      ctx.arc(xe, y, 2.75, 0, Math.PI * 2);
      ctx.fill();
    }
    // past the right edge: an arrow says it runs on
    if (e > span) {
      ctx.strokeStyle = tk.ink2;
      ctx.lineWidth = 1;
      const x = pad.l + pw;
      ctx.beginPath();
      ctx.moveTo(x - 5, y - 4);
      ctx.lineTo(x, y);
      ctx.lineTo(x - 5, y + 4);
      ctx.stroke();
    }
  });
}

function describe(m: Model) {
  const lanes = m.toasts.slice(-LANES);
  if (!lanes.length) return "No toasts raised yet.";
  return `Lifetimes of the last ${lanes.length} toasts. ${lanes
    .map((t) => `Number ${t.id}, ${t.title}: ${laneStatus(m, t).toLowerCase().replace(/ · /g, ", ")}`)
    .join(". ")}.`;
}

export default function Build() {
  const [model, setModel] = useState<Model>(sample);
  const reduced = useReducedMotion();
  const tokens = useTokens();

  const stage = useRef<HTMLElement>(null);
  const region = useRef<HTMLElement>(null);
  const hover = useRef(false);
  const returnTo = useRef<HTMLElement | null>(null);
  const animated = useRef(new Set<number>());
  const controls = useRef<HTMLDivElement>(null);

  // the clock: runs only while a timed toast is on screen, the tab is visible and the stage in view
  useFrame(
    (dt) => {
      const r = region.current;
      const by = r && r.contains(document.activeElement) ? "focus" : hover.current ? "pointer" : null;
      setModel((m) => tick(m, dt * 1000, by));
    },
    counting(model),
    stage,
  );

  const vis = onScreen(model);
  const wait = queued(model);

  const el = (id: number) => region.current?.querySelector<HTMLElement>(`[data-toast="${id}"]`) ?? null;

  /** Dismiss one toast; if focus was inside it, hand focus to a neighbour or back to where it came from. */
  const remove = (id: number, reason: Reason) => {
    const box = el(id);
    if (box && box.contains(document.activeElement)) {
      const i = vis.findIndex((t) => t.id === id);
      const next = vis[i + 1] ?? vis[i - 1];
      // last resort: the first control under the stage, never the body
      const target = next
        ? el(next.id)
        : returnTo.current?.isConnected
          ? returnTo.current
          : (controls.current?.querySelector<HTMLElement>("button") ?? null);
      if (target) target.focus();
      else (document.activeElement as HTMLElement | null)?.blur();
    }
    setModel((m) => dismiss(m, id, reason));
  };

  // F8 jumps to the newest toast and back again
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "F8") return;
      const r = region.current;
      if (!r) return;
      const active = document.activeElement as HTMLElement | null;
      if (r.contains(active)) {
        e.preventDefault();
        if (returnTo.current?.isConnected) returnTo.current.focus();
        return;
      }
      const first = r.querySelector<HTMLElement>("[data-toast]");
      if (!first) return;
      e.preventDefault();
      returnTo.current = active && active !== document.body ? active : null;
      first.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const onRegionFocus = (e: FocusEvent<HTMLElement>) => {
    const from = e.relatedTarget as HTMLElement | null;
    if (from && !e.currentTarget.contains(from)) returnTo.current = from;
  };
  const onToastKey = (e: KeyboardEvent<HTMLElement>, id: number) => {
    if (e.key !== "Escape") return;
    e.preventDefault();
    remove(id, "escape");
  };

  const enter = (node: HTMLElement | null, t: Toast) => {
    if (!node || animated.current.has(t.id)) return;
    animated.current.add(t.id);
    // the sample burst is already in place on load; later arrivals ease in
    if (reduced || !t.shown) return;
    node.animate(
      [
        { opacity: 0, transform: "translateY(-0.5rem)" },
        { opacity: 1, transform: "none" },
      ],
      {
        duration: 180,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
    );
  };

  // the drawing
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);
  useEffect(() => {
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx || !size || !tokens) return;
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    draw(ctx, size.w, size.h, tokens, model);
  }, [size, tokens, model]);

  const timed = vis.some((t) => !t.urgent);
  const timers = !timed
    ? "None counting"
    : model.pausedBy === "focus"
      ? "Paused · focus"
      : model.pausedBy === "pointer"
        ? "Paused · pointer"
        : "Running";
  const said = model.said;
  const total = said[said.length - 1]?.n ?? 0;

  return (
    <div className="space-y-8">
      <figure ref={stage} className="border border-rule bg-paper-2">
        <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,19rem)]">
          <div className="min-w-0 p-4 sm:p-6">
            <div className="relative min-h-[24rem] border border-(--rule-strong) bg-paper">
              <div className="flex items-baseline justify-between gap-3 border-b border-rule px-3 py-2">
                <span className="t-meta text-ink-3">Sample app · sheet A2</span>
                <span className="t-meta text-ink-3">F8 · notifications</span>
              </div>
              {/* the sheet the app is editing, drawn faintly under the stack */}
              <svg
                aria-hidden="true"
                className="absolute inset-x-3 bottom-3 top-12 h-[calc(100%-3.75rem)] w-[calc(100%-1.5rem)] stroke-(--rule)"
                fill="none"
              >
                {[18, 34, 50, 66, 82].map((p) => (
                  <line key={p} x1={`${p}%`} y1="0" x2={`${p}%`} y2="100%" strokeDasharray="2 4" />
                ))}
                <line x1="0" y1="30%" x2="100%" y2="30%" strokeDasharray="2 4" />
                <line x1="0" y1="62%" x2="100%" y2="62%" strokeDasharray="2 4" />
              </svg>

              <section
                ref={region}
                aria-label="Notifications, press F8 to reach them"
                onPointerEnter={() => (hover.current = true)}
                onPointerLeave={() => (hover.current = false)}
                onFocus={onRegionFocus}
                className="relative ml-auto w-full max-w-[21rem] p-3"
              >
                <ol className="space-y-2">
                  {vis.map((t) => {
                    // under reduced motion the countdown steps once a second instead of sliding
                    const ms = reduced ? Math.ceil(left(model, t) / 1000) * 1000 : left(model, t);
                    const paused = !t.urgent && !!model.pausedBy;
                    return (
                      <li key={t.id} ref={(n) => enter(n, t)}>
                        <div
                          role="group"
                          tabIndex={0}
                          data-toast={t.id}
                          aria-label={`${t.urgent ? "Alert" : "Status"}: ${t.title}. ${t.body}.`}
                          onKeyDown={(e) => onToastKey(e, t.id)}
                          className={`relative border border-(--rule-strong) bg-paper-2 px-3 pb-3 pt-2 ${t.urgent ? "border-l-2 border-l-mark" : ""}`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className={`t-meta ${t.urgent ? "text-mark" : "text-ink-3"}`}>
                              {t.urgent ? "Alert" : "Status"} · No. {t.id}
                            </span>
                            <button
                              type="button"
                              onClick={() => remove(t.id, "close")}
                              aria-label={`Dismiss ${t.title}`}
                              className="-mr-1.5 grid h-6 w-6 place-items-center text-ink-3 hover:text-ink"
                            >
                              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" className="stroke-current">
                                <path d="M1 1l8 8M9 1l-8 8" strokeWidth="1.25" />
                              </svg>
                            </button>
                          </div>
                          <p className="mt-0.5 font-serif text-lg leading-tight text-ink">{t.title}</p>
                          <p className="t-mono mt-0.5 text-[0.75rem] text-ink-2">{t.body}</p>
                          <div className="mt-2 flex min-h-9 items-center justify-between gap-3">
                            {t.action ? <Button onClick={() => remove(t.id, "action")}>{t.action}</Button> : <span />}
                            <span className={`t-meta tabular-nums ${paused ? "text-mark" : "text-ink-3"}`}>
                              {t.urgent ? "Stays until dismissed" : `${paused ? "Paused · " : ""}${reduced ? `${ms / 1000} s` : secs(ms)} left`}
                            </span>
                          </div>
                          {t.urgent ? null : (
                            <div className="absolute inset-x-0 bottom-0 h-0.5 bg-(--rule)" aria-hidden="true">
                              <div
                                className={`h-full ${paused ? "bg-mark" : "bg-ink-3"}`}
                                style={{
                                  width: `${(ms / model.duration) * 100}%`,
                                }}
                              />
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
                {wait.length ? (
                  <p className="t-meta mt-2 border border-dashed border-(--rule-strong) bg-paper px-3 py-2 text-ink-3">
                    {wait.length} waiting · {wait.map((t) => `No. ${t.id}`).join(", ")}
                  </p>
                ) : null}
                {!vis.length && !wait.length ? (
                  <p className="t-meta border border-dashed border-(--rule-strong) bg-paper px-3 py-2 text-ink-3">No toasts. Raise some below.</p>
                ) : null}
              </section>
            </div>
          </div>

          <div aria-hidden="true" className="min-w-0 border-t border-rule p-4 sm:p-6 lg:border-l lg:border-t-0">
            <p className="t-meta text-ink-3">Announced · as each appears</p>
            <ol className="mt-3 space-y-2.5">
              {said
                .slice(-6)
                .reverse()
                .map((s, i) => (
                  <li key={s.n} className={`t-mono text-[0.8125rem] leading-snug ${i ? "text-ink-3" : "text-ink"}`}>
                    <span className={`t-meta mr-2 ${s.urgent ? "text-mark" : "text-ink-3"}`}>
                      {s.n} {s.urgent ? "alert" : "polite"}
                    </span>
                    {s.text}
                  </li>
                ))}
            </ol>
          </div>
        </div>

        <div className="border-t border-rule">
          <p className="t-meta px-4 pt-3 text-ink-3">Lifetimes · last {LANES} toasts · seconds since each was raised</p>
          <canvas ref={canvas} className="block h-[16rem] w-full" role="img" aria-label={describe(model)} />
        </div>

        <figcaption className="t-meta flex flex-wrap gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-ink-3">
          <span>Sample messages</span>
          <span className="inline-flex items-center gap-2">
            <svg width="22" height="6" aria-hidden="true" className="stroke-ink-3">
              <line x1="0" y1="3" x2="22" y2="3" strokeDasharray="3 3" />
            </svg>
            Queued
          </span>
          <span className="inline-flex items-center gap-2">
            <svg width="22" height="6" aria-hidden="true" className="stroke-ink">
              <line x1="0" y1="3" x2="22" y2="3" strokeWidth="1.5" />
            </svg>
            On screen
          </span>
          <span className="inline-flex items-center gap-2">
            <svg width="22" height="6" aria-hidden="true" className="fill-mark">
              <rect x="0" y="0.5" width="22" height="5" />
            </svg>
            Paused
          </span>
          <span className="inline-flex items-center gap-2">
            <svg width="8" height="12" aria-hidden="true" className="stroke-ink-3">
              <path d="M4 0v12M1 0.5h6" />
            </svg>
            Due
          </span>
        </figcaption>

        {/* the live regions: present from the first render, each message added as its own node */}
        <div className="sr-only" role="status" aria-live="polite" aria-atomic="false">
          {said
            .filter((s) => !s.urgent)
            .slice(-3)
            .map((s) => (
              <p key={s.n}>{s.text}</p>
            ))}
        </div>
        <div className="sr-only" role="alert" aria-atomic="false">
          {said
            .filter((s) => s.urgent)
            .slice(-2)
            .map((s) => (
              <p key={s.n}>{s.text}</p>
            ))}
        </div>
      </figure>

      <div ref={controls}>
        <Controls label="Raise a toast">
          <Button onClick={() => setModel((m) => raise(m, "saved"))}>Save</Button>
          <Button onClick={() => setModel((m) => raise(m, "deleted"))}>Delete layer</Button>
          <Button onClick={() => setModel((m) => raise(m, "failed"))}>Fail upload</Button>
          <Button onClick={() => setModel((m) => raise(m, "saved", "deleted", "export", "saved", "failed"))}>Five at once</Button>
          <Button onClick={() => setModel(clearAll)}>Clear all</Button>
        </Controls>
      </div>
      <Controls label="Queue">
        <Slider
          label="Time on screen"
          value={model.duration / 1000}
          min={2}
          max={12}
          step={0.5}
          format={(v) => `${v.toFixed(1)} s`}
          onChange={(v) => setModel((m) => setDuration(m, v * 1000))}
        />
        <Slider label="Stack holds" value={model.max} min={1} max={5} onChange={(v) => setModel((m) => setMax(m, v))} />
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="On screen" value={`${vis.length} of ${model.max}`} />
        <Readout label="Waiting" value={wait.length} />
        <Readout label="Timers" value={timers} />
        <Readout label="Announced" value={total} />
      </div>

      <Hint>
        F8 jumps to the newest toast and back · Tab moves through the stack · Escape dismisses the focused toast · pointer or focus on the stack
        pauses every timer
      </Hint>
    </div>
  );
}
