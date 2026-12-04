"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useCanvasSize, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout } from "@/lab/ui";
import { CHANNEL, clamp01, stamp, tabId, wins, type Marker, type Msg } from "./protocol";

type Peer = { id: string; heard: number };
type TapeRow = { key: number; dir: "out" | "in"; t: Msg["t"]; why?: string; from: string; count: number; bytes: number; delay?: number };
type Stats = { out: number; in: number; delays: number[] };
type Api = { move: (x: number, y: number) => void; take: (x?: number, y?: number) => void; pass: (to: string) => void };

const TRAIL = 48;
const PAD = { l: 40, r: 18, t: 26, b: 18 };
const fmtMs = (v: number) => (v < 10 ? v.toFixed(2) : v.toFixed(1));
const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

function draw(ctx: CanvasRenderingContext2D, w: number, h: number, tk: Tokens, marker: Marker | null, me: string | null, trail: { x: number; y: number }[]) {
  ctx.clearRect(0, 0, w, h);
  const pw = w - PAD.l - PAD.r;
  const ph = h - PAD.t - PAD.b;
  const X = (v: number) => PAD.l + v * pw;
  const Y = (v: number) => PAD.t + v * ph;
  ctx.font = `10px ${tk.mono}`;
  ctx.lineWidth = 1;

  // the sheet: a grid every tenth, labelled every quarter
  for (let i = 0; i <= 10; i++) {
    const major = i % 5 === 0;
    ctx.strokeStyle = major ? tk.ruleStrong : tk.rule;
    const x = Math.round(X(i / 10)) + 0.5;
    const y = Math.round(Y(i / 10)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, PAD.t);
    ctx.lineTo(x, PAD.t + ph);
    ctx.moveTo(PAD.l, y);
    ctx.lineTo(PAD.l + pw, y);
    ctx.stroke();
  }
  // quarter labels, leaving room for the marker's own coordinate tags
  ctx.fillStyle = tk.ink3;
  for (const q of [0, 0.25, 0.5, 0.75, 1]) {
    const lw = ctx.measureText(String(q)).width;
    const lx = q === 0 ? X(q) + lw / 2 : q === 1 ? X(q) - lw / 2 : X(q);
    if (!marker || Math.abs(lx - X(marker.x)) > lw / 2 + 20) {
      ctx.textAlign = q === 0 ? "left" : q === 1 ? "right" : "center";
      ctx.fillText(String(q), X(q), PAD.t - 8);
    }
    if (!marker || Math.abs(Y(q) - Y(marker.y)) > 12) {
      ctx.textAlign = "right";
      ctx.fillText(String(q), PAD.l - 8, Y(q) + 3.5);
    }
  }

  // each dot is one message: sent from here, or heard from another tab
  trail.forEach((p, i) => {
    ctx.globalAlpha = 0.25 + (0.75 * (i + 1)) / trail.length;
    ctx.fillStyle = tk.ink3;
    ctx.beginPath();
    ctx.arc(X(p.x), Y(p.y), 1.6, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;

  if (!marker) {
    ctx.fillStyle = tk.ink3;
    ctx.textAlign = "center";
    ctx.fillText("LISTENING FOR OTHER TABS", PAD.l + pw / 2, PAD.t + ph / 2);
    return;
  }
  const mine = marker.owner === me;
  const mx = X(marker.x);
  const my = Y(marker.y);
  const col = mine ? tk.mark : tk.ink2;

  // extension lines to the axes, with the coordinates
  ctx.strokeStyle = mine ? tk.mark : tk.ink3;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(mx, my);
  ctx.lineTo(mx, PAD.t);
  ctx.moveTo(mx, my);
  ctx.lineTo(PAD.l, my);
  ctx.stroke();
  ctx.setLineDash([]);

  // the marker: solid where it is held, a dashed outline everywhere else
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.5;
  if (mine) {
    ctx.fillStyle = tk.markSoft;
    ctx.beginPath();
    ctx.arc(mx, my, 11, 0, Math.PI * 2);
    ctx.fill();
  } else ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.arc(mx, my, 11, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const) {
    ctx.moveTo(mx + dx * 5, my + dy * 5);
    ctx.lineTo(mx + dx * 17, my + dy * 17);
  }
  ctx.stroke();
  ctx.lineWidth = 1;

  // coordinate tags on the axes, drawn over the quarter labels' row
  const tag = (text: string, x: number, y: number, align: CanvasTextAlign) => {
    ctx.textAlign = align;
    const tw = ctx.measureText(text).width;
    const left = align === "center" ? x - tw / 2 : align === "right" ? x - tw : x;
    ctx.fillStyle = tk.paper2;
    ctx.fillRect(left - 3, y - 10, tw + 6, 14);
    ctx.fillStyle = mine ? tk.mark : tk.ink;
    ctx.fillText(text, x, y);
  };
  const xs = marker.x.toFixed(2);
  const tx = Math.min(Math.max(mx, PAD.l + ctx.measureText(xs).width / 2), PAD.l + pw - ctx.measureText(xs).width / 2);
  tag(xs, tx, PAD.t - 8, "center");
  tag(marker.y.toFixed(2), PAD.l - 8, my + 3.5, "right");

  // who holds it, beside the marker, kept on the sheet
  const label = mine ? "HELD BY THIS TAB" : `HELD BY TAB ${marker.owner}`;
  const lw = ctx.measureText(label).width;
  const right = mx + 22 + lw < PAD.l + pw;
  ctx.textAlign = right ? "left" : "right";
  ctx.fillStyle = col;
  ctx.fillText(label, right ? mx + 22 : mx - 22, my < PAD.t + 20 ? my + 14 : my - 8);
}

export default function Build() {
  const [support, setSupport] = useState<boolean | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const [marker, setMarker] = useState<Marker | null>(null);
  const [peers, setPeers] = useState<Peer[]>([]);
  const [tape, setTape] = useState<TapeRow[]>([]);
  const [trail, setTrail] = useState<{ x: number; y: number }[]>([]);
  const [stats, setStats] = useState<Stats>({ out: 0, in: 0, delays: [] });
  const [secondTab, setSecondTab] = useState<string | null>(null);
  const api = useRef<Api | null>(null);
  const dragging = useRef(false);

  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);
  const tokens = useTokens();

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") {
      const r = requestAnimationFrame(() => setSupport(false));
      return () => cancelAnimationFrame(r);
    }
    const id = tabId();
    const ch = new BroadcastChannel(CHANNEL);
    let current: Marker | null = null;
    const roster = new Map<string, Peer>();
    let tapeKey = 1;
    let moveFrame = 0;
    // only a tab that said hello says bye (React's development double mount never gets to hello)
    let announced = false;

    const addTrail = (m: Marker) => setTrail((t) => [...t, { x: m.x, y: m.y }].slice(-TRAIL));
    const record = (dir: "out" | "in", msg: Msg, delay?: number) => {
      const why = msg.t === "state" ? msg.why : undefined;
      const bytes = JSON.stringify(msg).length;
      setTape((rows) => {
        const last = rows.at(-1);
        if (last && why === "move" && last.why === "move" && last.dir === dir && last.from === msg.from)
          return [...rows.slice(0, -1), { ...last, count: last.count + 1, delay, bytes }];
        return [...rows, { key: tapeKey++, dir, t: msg.t, why, from: msg.from, count: 1, bytes, delay }].slice(-12);
      });
    };
    const post = (msg: Msg) => {
      ch.postMessage(msg);
      record("out", msg);
      setStats((s) => ({ ...s, out: s.out + 1 }));
      if (msg.t === "state") addTrail(msg.marker);
    };
    const set = (m: Marker) => {
      current = m;
      setMarker(m);
    };
    const syncPeers = () => setPeers([...roster.values()].sort((a, b) => a.id.localeCompare(b.id)));
    /** The holder left: the remaining tab with the lowest id takes over, and every tab works that out alike. */
    const adopt = (leaving: string, last: Marker | null) => {
      const base = last && wins(last, current) ? last : current;
      if (!base || base.owner !== leaving) return;
      const heir = [id, ...roster.keys()].sort()[0]!;
      const m = { ...base, owner: heir, v: base.v + 1, seq: 0 };
      set(m);
      if (heir === id) post({ t: "state", from: id, sent: stamp(), marker: m, why: "adopt" });
    };

    ch.onmessage = (e: MessageEvent<Msg>) => {
      const msg = e.data;
      if (!msg || typeof msg !== "object" || typeof msg.from !== "string") return;
      const delay = stamp() - msg.sent;
      record("in", msg, delay);
      setStats((s) => ({ ...s, in: s.in + 1, delays: [...s.delays, delay].slice(-50) }));
      if (msg.t === "bye") {
        roster.delete(msg.from);
        syncPeers();
        adopt(msg.from, msg.marker);
        return;
      }
      const p = roster.get(msg.from);
      roster.set(msg.from, { id: msg.from, heard: (p?.heard ?? 0) + 1 });
      syncPeers();
      if (msg.t === "hello") post({ t: "here", from: id, sent: stamp(), marker: current });
      else if (msg.marker && wins(msg.marker, current)) {
        set(msg.marker);
        if (msg.t === "state") addTrail(msg.marker);
      }
    };

    const start = requestAnimationFrame(() => {
      setSupport(true);
      setMe(id);
      announced = true;
      post({ t: "hello", from: id, sent: stamp() });
    });
    // nobody answered with a marker: this tab makes it
    const lonely = window.setTimeout(() => {
      if (current) return;
      const m: Marker = { owner: id, x: 0.3, y: 0.42, v: 1, seq: 0 };
      set(m);
      post({ t: "state", from: id, sent: stamp(), marker: m, why: "create" });
    }, 300);
    const onHide = () => announced && ch.postMessage({ t: "bye", from: id, sent: stamp(), marker: current } satisfies Msg);
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) post({ t: "hello", from: id, sent: stamp() });
    };
    window.addEventListener("pagehide", onHide);
    window.addEventListener("pageshow", onShow);

    api.current = {
      move(x, y) {
        if (!current || current.owner !== id) return;
        set({ ...current, x: clamp01(x), y: clamp01(y), seq: current.seq + 1 });
        // at most one message per frame, carrying the latest position
        if (!moveFrame)
          moveFrame = requestAnimationFrame(() => {
            moveFrame = 0;
            if (current && current.owner === id) post({ t: "state", from: id, sent: stamp(), marker: current, why: "move" });
          });
      },
      take(x, y) {
        if (!current || current.owner === id) return;
        const m = { owner: id, x: clamp01(x ?? current.x), y: clamp01(y ?? current.y), v: current.v + 1, seq: 0 };
        set(m);
        post({ t: "state", from: id, sent: stamp(), marker: m, why: "take" });
      },
      pass(to) {
        if (!current || current.owner !== id) return;
        const m = { ...current, owner: to, v: current.v + 1, seq: 0 };
        set(m);
        post({ t: "state", from: id, sent: stamp(), marker: m, why: "pass" });
      },
    };

    return () => {
      cancelAnimationFrame(start);
      cancelAnimationFrame(moveFrame);
      clearTimeout(lonely);
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("pageshow", onShow);
      onHide();
      ch.close();
      api.current = null;
    };
  }, []);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens) return;
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    draw(ctx, size.w, size.h, tokens, marker, me, trail);
  }, [size, tokens, marker, me, trail]);

  const toSheet = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: (e.clientX - r.left - PAD.l) / (r.width - PAD.l - PAD.r), y: (e.clientY - r.top - PAD.t) / (r.height - PAD.t - PAD.b) };
  };
  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!marker || !me) return;
    const p = toSheet(e);
    if (marker.owner === me) api.current?.move(p.x, p.y);
    else api.current?.take(p.x, p.y);
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!dragging.current) return;
    const p = toSheet(e);
    api.current?.move(p.x, p.y);
  };
  const onUp = () => {
    dragging.current = false;
  };
  const onKey = (e: KeyboardEvent<HTMLCanvasElement>) => {
    if (!marker || !me) return;
    if (marker.owner !== me) {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        api.current?.take();
      }
      return;
    }
    const step = e.shiftKey ? 0.05 : 0.01;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d) return;
    e.preventDefault();
    api.current?.move(marker.x + d[0]!, marker.y + d[1]!);
  };

  if (support === false)
    return <p className="t-meta border border-rule bg-paper-2 p-6 text-ink-3">This browser has no BroadcastChannel, so tabs cannot talk to each other here.</p>;

  const mine = !!marker && marker.owner === me;
  const others = peers.length;
  const med = median(stats.delays);
  const passTo = peers[0]?.id;
  const where = marker ? `at x ${marker.x.toFixed(2)}, y ${marker.y.toFixed(2)}` : "";
  const ariaLabel = !marker
    ? "Shared sheet, listening for other tabs"
    : mine
      ? `Shared marker ${where}, held by this tab. Arrow keys move it, Shift for larger steps.`
      : `Shared marker ${where}, held by tab ${marker.owner}. Press Enter to take it.`;

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-rule px-4 py-3">
          <p className="t-meta text-ink-3">
            new BroadcastChannel(&quot;{CHANNEL}&quot;) · this tab <span className="text-mark">{me ?? "...."}</span>
          </p>
          <p className="t-meta text-ink-3" aria-live="polite">
            {others ? `${others + 1} tabs on the channel` : "no other tab yet"}
          </p>
        </div>
        <canvas
          ref={canvas}
          tabIndex={0}
          role="application"
          aria-roledescription="shared sheet"
          aria-label={ariaLabel}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onKeyDown={onKey}
          className={`block h-[clamp(16rem,46vw,28rem)] w-full touch-none ${mine ? "cursor-move" : "cursor-pointer"}`}
        />
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Coordinates run 0 to 1 on both axes, so tabs of any size agree · each dot is one message, sent or heard
        </figcaption>
      </figure>

      <Controls label="Marker">
        <a
          href="/lab/broadcast"
          target="_blank"
          rel="noopener"
          onClick={() => setSecondTab("opened")}
          className="t-meta inline-flex h-9 items-center border border-(--rule-strong) px-3 text-ink transition-colors hover:border-ink"
        >
          Open a second tab ↗
        </a>
        {mine ? (
          <Button onClick={() => passTo && api.current?.pass(passTo)} disabled={!passTo}>
            {passTo ? `Pass to tab ${passTo}` : "Pass (no other tab)"}
          </Button>
        ) : (
          <Button onClick={() => api.current?.take()} disabled={!marker}>
            Take the marker
          </Button>
        )}
      </Controls>
      <Hint>
        {!others
          ? secondTab
            ? "Put the two tabs side by side, or switch between them: the marker is in exactly one."
            : "Open a second tab and place the windows side by side. Drag the marker in one; the other follows. Click in the other to take it."
          : mine
            ? "Drag the marker or move it with the arrow keys: the other tab follows, one message per frame."
            : "Click the sheet or press Enter on it to take the marker into this tab."}
      </Hint>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6">
        <Readout label="This tab" value={me ?? "none"} />
        <Readout label="Tabs listening" value={me ? String(others + 1) : "none"} />
        <Readout label="Marker held by" value={marker ? (mine ? "this tab" : `tab ${marker.owner}`) : "nobody yet"} live />
        <Readout label="Holder changes" value={marker ? String(marker.v) : "none"} />
        <Readout label="Delivery, median" value={med === null ? "none heard" : `${fmtMs(med)} ms`} />
        <Readout label="Sent · heard" value={`${stats.out} · ${stats.in}`} />
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <figure className="min-w-0 border border-rule bg-paper-2">
          <p className="t-meta border-b border-rule px-4 py-3 text-ink-3">The tape · last 12 entries, moves grouped</p>
          <ol className="px-4 py-1">
            {tape.map((r) => (
              <li key={r.key} className="grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-baseline gap-x-3 border-t border-rule py-2 first:border-t-0">
                <span className={`t-meta ${r.dir === "out" ? "text-mark" : "text-ink-3"}`}>{r.dir === "out" ? "sent" : "heard"}</span>
                <span className="t-mono min-w-0 break-words text-ink">
                  {r.t}
                  {r.why ? <span className="text-ink-2"> · {r.why}</span> : null}
                  {r.count > 1 ? <span className="text-mark"> ×{r.count}</span> : null}
                  <span className="text-ink-3"> · from {r.from === me ? "this tab" : r.from}</span>
                </span>
                <span className="t-meta whitespace-nowrap text-right tabular-nums text-ink-3">
                  {r.bytes} B{r.delay !== undefined ? ` · ${fmtMs(r.delay)} ms` : ""}
                </span>
              </li>
            ))}
          </ol>
          <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">Size as JSON text · delay from the sender&apos;s clock to this tab&apos;s</figcaption>
        </figure>

        <figure className="min-w-0 border border-rule bg-paper-2">
          <p className="t-meta border-b border-rule px-4 py-3 text-ink-3">On the channel</p>
          <ul className="px-4 py-1">
            {me ? (
              <li className="flex items-baseline justify-between gap-3 border-t border-rule py-2 first:border-t-0">
                <span className="t-mono text-ink">{me}</span>
                <span className="t-meta text-mark">this tab{mine ? " · holds it" : ""}</span>
              </li>
            ) : null}
            {peers.map((p) => (
              <li key={p.id} className="flex items-baseline justify-between gap-3 border-t border-rule py-2">
                <span className="t-mono text-ink">{p.id}</span>
                <span className="t-meta text-ink-3">
                  {p.heard} heard{marker?.owner === p.id ? " · holds it" : ""}
                </span>
              </li>
            ))}
          </ul>
          <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">Built from hello, here and bye: the channel itself keeps no list</figcaption>
        </figure>
      </div>
    </div>
  );
}
