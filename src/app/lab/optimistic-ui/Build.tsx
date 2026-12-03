"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { rng, useCanvasSize, useFrame, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Slider } from "@/lab/ui";
import { ROWS, arrival, inFlight, optimistic, pending, sample, send, tick, type Model, type Req } from "./sim";

/**
 * A focused button that becomes disabled drops focus to the page body, and
 * keyboard users lose their place. Before the browser does that, hand focus
 * to the nearest enabled button beside it: the one before, else the one after.
 */
function useFocusOffDisabled() {
  useLayoutEffect(() => {
    const a = document.activeElement;
    if (!(a instanceof HTMLButtonElement) || !a.disabled || !a.parentElement) return;
    const all = [...a.parentElement.querySelectorAll("button")];
    const i = all.indexOf(a);
    const to = all.slice(0, i).reverse().find((b) => !b.disabled) ?? all.slice(i + 1).find((b) => !b.disabled);
    to?.focus();
  });
}

/** Requests drawn: the most recent ones. */
const LANES = 7;

const secs = (ms: number) => `${(ms / 1000).toFixed(2)} S`;
const signed = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : "0");

function laneStatus(m: Model, r: Req) {
  if (r.done !== null) return `${r.fails ? "FAILED" : "OK"} · ${secs(r.latency)}`;
  if (r.arrived) return r.fails ? "REJECTED · REPLY DUE" : "APPLIED · REPLY DUE";
  return `IN FLIGHT · ${secs(m.clock - r.sent)}`;
}

function draw(ctx: CanvasRenderingContext2D, w: number, h: number, tk: Tokens, m: Model) {
  ctx.clearRect(0, 0, w, h);
  const lanes = m.reqs.slice(-LANES);
  const pad = { l: 12, r: 14, t: 6, b: 26 };
  const pw = w - pad.l - pad.r;
  const laneH = (h - pad.t - pad.b) / LANES;
  ctx.font = `10px ${tk.mono}`;
  if (!lanes.length) return;

  const t0 = Math.min(...lanes.map((r) => r.sent));
  const last = Math.max(...lanes.map((r) => (r.done ?? m.clock) - t0));
  const span = Math.max(2000, Math.ceil((last + 150) / 500) * 500);
  const X = (t: number) => pad.l + ((t - t0) / span) * pw;
  const step = [250, 500, 1000, 2000, 5000].find((s) => (span / s) * 44 <= pw) ?? 10000;

  ctx.lineWidth = 1;
  for (let s = 0; s <= span + 1; s += step) {
    const x = Math.round(X(t0 + s)) + 0.5;
    ctx.strokeStyle = s === 0 ? tk.ruleStrong : tk.rule;
    ctx.beginPath();
    ctx.moveTo(x, pad.t);
    ctx.lineTo(x, h - pad.b + 4);
    ctx.stroke();
    ctx.fillStyle = tk.ink3;
    ctx.textAlign = s === 0 ? "left" : x > w - 24 ? "right" : "center";
    ctx.fillText(s === 0 ? "0 s" : String(s / 1000), s === 0 ? x - 0.5 : x, h - 9);
  }

  lanes.forEach((r, i) => {
    const y0 = pad.t + i * laneH;
    const y = Math.round(y0 + laneH - 8) + 0.5;
    const row = ROWS[r.row]!;
    // labels with a paper halo, so the grid lines do not cut through them
    const name = `NO. ${r.id} · ${row.code} ${signed(r.delta)}`;
    const status = laneStatus(m, r);
    ctx.lineWidth = 3;
    ctx.strokeStyle = tk.paper2;
    ctx.textAlign = "left";
    ctx.fillStyle = pending(r) ? tk.ink : tk.ink3;
    ctx.strokeText(name, pad.l + 4, y0 + 14);
    ctx.fillText(name, pad.l + 4, y0 + 14);
    ctx.textAlign = "right";
    ctx.fillStyle = r.fails && r.arrived ? tk.mark : pending(r) ? tk.ink : tk.ink3;
    ctx.strokeText(status, w - pad.r, y0 + 14);
    ctx.fillText(status, w - pad.r, y0 + 14);

    const xs = X(r.sent);
    const xa = X(arrival(r));
    const end = r.done ?? m.clock;
    const xe = X(end);
    // the trip out: solid ink
    ctx.strokeStyle = tk.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(xs, y);
    ctx.lineTo(Math.min(xa, xe), y);
    ctx.stroke();
    // the way back: ink, or dashed pencil when it carries a failure
    if (end > arrival(r)) {
      ctx.strokeStyle = r.fails ? tk.mark : tk.ink;
      ctx.setLineDash(r.fails ? [4, 3] : []);
      ctx.beginPath();
      ctx.moveTo(xa, y);
      ctx.lineTo(xe, y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // sent: a short bar
    ctx.strokeStyle = tk.ink2;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(Math.round(xs) + 0.5, y - 4);
    ctx.lineTo(Math.round(xs) + 0.5, y + 4);
    ctx.stroke();
    // at the server: a ring if applied, a cross if rejected
    if (r.arrived) {
      if (r.fails) {
        ctx.strokeStyle = tk.mark;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(xa - 4, y - 4);
        ctx.lineTo(xa + 4, y + 4);
        ctx.moveTo(xa + 4, y - 4);
        ctx.lineTo(xa - 4, y + 4);
        ctx.stroke();
      } else {
        ctx.fillStyle = tk.paper2;
        ctx.strokeStyle = tk.ink;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(xa, y, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    // answered: an end bar; in flight: a dot at now
    if (r.done !== null) {
      ctx.strokeStyle = r.fails ? tk.mark : tk.ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(xe, y - 5);
      ctx.lineTo(xe, y + 5);
      ctx.stroke();
    } else {
      ctx.fillStyle = tk.mark;
      ctx.beginPath();
      ctx.arc(xe, y, 2.75, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function describe(m: Model) {
  const lanes = m.reqs.slice(-LANES);
  if (!lanes.length) return "No requests yet.";
  return `The last ${lanes.length} requests on a time line. ${lanes
    .map((r) => `Number ${r.id}, ${ROWS[r.row]!.code} ${r.delta > 0 ? "plus" : "minus"} one: ${laneStatus(m, r).toLowerCase().replace(/ · /g, ", ")}`)
    .join(". ")}.`;
}

export default function Build() {
  const [model, setModel] = useState<Model>(sample);
  const [latency, setLatency] = useState(1200);
  const [failure, setFailure] = useState(30);
  const tokens = useTokens();
  const stage = useRef<HTMLElement>(null);
  const dice = useRef(rng(70));
  useFocusOffDisabled();

  const busy = model.reqs.some(pending);
  useFrame((dt) => setModel((m) => tick(m, dt * 1000)), busy, stage);

  /** One click: the server decides now (seeded) how long it takes and whether it fails. */
  const click = (row: number, delta: 1 | -1) => {
    const r = dice.current;
    const lat = Math.round(latency * (0.5 + r()));
    const fails = r() * 100 < failure;
    setModel((m) => send(m, row, delta, lat, fails));
  };
  const burst = () => {
    const r = dice.current;
    // three clicks on A2 in a row; the middle one is made to fail, the first to answer last
    const lats = [latency * 1.4, latency * 0.6, latency * 0.9].map(Math.round);
    const fail1 = r() * 100 < failure / 2;
    const fail3 = r() * 100 < failure / 2;
    setModel((m) => {
      let out = send(m, 1, 1, lats[0]!, fail1);
      out = tick(out, 1);
      out = send(out, 1, 1, lats[1]!, true);
      out = tick(out, 1);
      return send(out, 1, 1, lats[2]!, fail3);
    });
  };

  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);
  useEffect(() => {
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx || !size || !tokens) return;
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    draw(ctx, size.w, size.h, tokens, model);
  }, [size, tokens, model]);

  const flying = inFlight(model);
  const settled = model.reqs.filter((r) => !pending(r));
  const failed = settled.filter((r) => r.fails).length;
  const drift = ROWS.reduce((s, _, i) => s + (inFlight(model, i) ? 0 : Math.abs(model.snapshot[i]! - model.server[i]!)), 0);

  const cols = [
    { key: "opt", label: "Optimistic", sub: "replays pending" },
    { key: "snap", label: "Snapshot", sub: "restores on failure" },
    { key: "wait", label: "Waiting", sub: "shows answers" },
    { key: "server", label: "Server", sub: "the truth" },
  ] as const;

  const cell = (key: (typeof cols)[number]["key"], i: number) => {
    const k = inFlight(model, i);
    // the answer that came back last for this row, by time, not by the order the requests went out
    const lastDone = model.reqs.reduce<Req | undefined>((b, r) => (r.row === i && r.done !== null && (!b || r.done >= b.done!) ? r : b), undefined);
    if (key === "opt") {
      const v = optimistic(model, i);
      const note = k ? `${k} pending` : lastDone?.fails ? "rolled back" : "settled";
      return { v, note, hot: !!k || !!lastDone?.fails, off: false };
    }
    if (key === "snap") {
      const v = model.snapshot[i]!;
      const off = !k && v !== model.server[i];
      return { v, note: off ? `off by ${signed(v - model.server[i]!)}` : k ? `${k} pending` : "settled", hot: !!k, off };
    }
    if (key === "wait") return { v: model.confirmed[i]!, note: k ? `saving · ${k}` : "settled", hot: !!k, off: false };
    return { v: model.server[i]!, note: "stored", hot: false, off: false };
  };

  return (
    <div className="space-y-8">
      <figure ref={stage} className="border border-rule bg-paper-2">
        <div className="p-4 sm:p-6">
          <div className="t-meta hidden grid-cols-[minmax(0,1fr)_auto_repeat(4,minmax(0,6.5rem))] items-end gap-x-4 border-b border-rule pb-2 text-ink-3 md:grid">
            <span>Copies to print · sample data</span>
            <span className="w-[5.25rem]" />
            {cols.map((c) => (
              <span key={c.key} className={c.key === "opt" ? "text-mark" : undefined}>
                {c.label}
                <span className="block normal-case tracking-normal text-ink-3">{c.sub}</span>
              </span>
            ))}
          </div>
          <p className="t-meta border-b border-rule pb-2 text-ink-3 md:hidden">Copies to print · sample data</p>
          <ul>
            {ROWS.map((row, i) => (
              <li
                key={row.code}
                className="grid grid-cols-2 items-center gap-x-3 gap-y-3 border-b border-rule py-3 sm:grid-cols-4 md:grid-cols-[minmax(0,1fr)_auto_repeat(4,minmax(0,6.5rem))] md:gap-x-4"
              >
                <div className="min-w-0 sm:col-span-2 md:col-span-1">
                  <span className="t-meta mr-2 text-ink-3">{row.code}</span>
                  <span className="t-mono text-ink">{row.name}</span>
                </div>
                <div className="flex justify-end gap-2 sm:col-span-2 md:col-span-1">
                  <Button onClick={() => click(i, -1)} disabled={optimistic(model, i) <= 0} label={`One copy fewer of ${row.code} ${row.name}`}>
                    {"−"}
                  </Button>
                  <Button onClick={() => click(i, 1)} label={`One copy more of ${row.code} ${row.name}`}>
                    +
                  </Button>
                </div>
                {cols.map((c) => {
                  const s = cell(c.key, i);
                  return (
                    <div key={c.key} className={`min-w-0 ${c.key === "opt" ? "border-l-2 border-mark pl-2" : "border-l border-rule pl-2"}`}>
                      <span className={`t-meta block md:hidden ${c.key === "opt" ? "text-mark" : "text-ink-3"}`}>{c.label}</span>
                      <span className={`block font-mono text-xl tabular-nums leading-tight ${s.off ? "text-mark" : "text-ink"}`}>{s.v}</span>
                      <span className={`t-meta block truncate ${s.off || (c.key === "opt" && s.note === "rolled back") ? "text-mark" : s.hot ? "text-ink-2" : "text-ink-3"}`}>
                        {s.note}
                      </span>
                    </div>
                  );
                })}
              </li>
            ))}
          </ul>
        </div>

        <div className="border-t border-rule">
          <p className="t-meta px-4 pt-3 text-ink-3 sm:px-6">Requests · last {LANES} · seconds of activity, idle gaps left out</p>
          <canvas ref={canvas} className="block h-[17rem] w-full" role="img" aria-label={describe(model)} />
        </div>

        <figcaption className="t-meta flex flex-wrap gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-ink-3 sm:px-6">
          <span className="inline-flex items-center gap-2">
            <svg width="8" height="10" aria-hidden="true" className="stroke-ink-2">
              <path d="M4 1v8" />
            </svg>
            Sent
          </span>
          <span className="inline-flex items-center gap-2">
            <svg width="10" height="10" aria-hidden="true" className="fill-paper-2 stroke-ink">
              <circle cx="5" cy="5" r="3.5" />
            </svg>
            Applied at the server
          </span>
          <span className="inline-flex items-center gap-2">
            <svg width="10" height="10" aria-hidden="true" className="stroke-mark">
              <path d="M1 1l8 8M9 1l-8 8" strokeWidth="1.5" />
            </svg>
            Rejected
          </span>
          <span className="inline-flex items-center gap-2">
            <svg width="22" height="6" aria-hidden="true" className="stroke-mark">
              <line x1="0" y1="3" x2="22" y2="3" strokeDasharray="4 3" strokeWidth="1.5" />
            </svg>
            Failure on its way back
          </span>
          <span className="inline-flex items-center gap-2">
            <svg width="8" height="10" aria-hidden="true" className="stroke-ink">
              <path d="M4 0v10" strokeWidth="1.5" />
            </svg>
            Answer received
          </span>
        </figcaption>

        <div className="sr-only" role="status" aria-live="polite" aria-atomic="false">
          {model.said.slice(-2).map((s) => (
            <p key={s.n}>{s.text}</p>
          ))}
        </div>
      </figure>

      <Controls label="Server">
        <Slider label="Latency" value={latency} min={100} max={3000} step={50} format={(v) => `${v} ms`} onChange={setLatency} />
        <Slider label="Failure rate" value={failure} min={0} max={80} step={5} format={(v) => `${v}%`} onChange={setFailure} />
        <Button onClick={burst}>Three quick clicks on A2</Button>
        <Button onClick={() => setModel(sample())}>Back to the sample</Button>
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="In flight" value={flying} />
        <Readout label="Answered · failed" value={`${settled.length} · ${failed}`} />
        <Readout label="Rollbacks" value={model.rollbacks} />
        <Readout label="Snapshot off by" value={drift ? `${drift} ${drift === 1 ? "copy" : "copies"}` : "nothing"} />
      </div>

      <Hint>Press + or {"−"} on a sheet, quickly and more than once · each request takes 0.5 to 1.5 times the latency, so answers can come back out of order</Hint>
    </div>
  );
}
