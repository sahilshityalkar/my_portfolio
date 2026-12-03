"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useCanvasSize, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Slider } from "@/lab/ui";
import { ALL, arcs, hash, keyName, layout, loads, moved, type Layout, type Node } from "./engine";

type History = { prev: Node[]; cur: Node[] };

const fmt = (n: number) => n.toLocaleString("en-US");
const pct = (a: number, b: number) => `${Math.round((a / b) * 100)}%`;
const TAU = Math.PI * 2;
/** Ring position to angle: 0 at twelve o'clock, increasing clockwise, 2^32 back at the top. */
const angle = (h: number) => -Math.PI / 2 + (h / 2 ** 32) * TAU;
const list = (xs: Node[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

function drawRing(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: Tokens,
  before: Layout,
  after: Layout,
  which: boolean[],
  added: Node[],
  removed: Node[],
  nodes: number,
  vnodes: number,
  count: number,
) {
  ctx.clearRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h / 2;
  const R = Math.min(w, h) / 2 - 30;
  const P = (a: number, r: number) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as const;

  // the ring
  ctx.strokeStyle = t.ruleStrong;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, TAU);
  ctx.stroke();

  // arcs: the stretch of ring each new node took over, or each removed node gave up
  const arcs = (pts: Layout["points"], of: Node[], dashed: boolean) => {
    if (!of.length || !pts.length) return;
    ctx.strokeStyle = t.mark;
    ctx.lineWidth = 3;
    ctx.setLineDash(dashed ? [4, 3] : []);
    pts.forEach((p, i) => {
      if (!of.includes(p.node)) return;
      const from = pts[(i - 1 + pts.length) % pts.length]!;
      let a0 = angle(from.at);
      const a1 = angle(p.at);
      if (pts.length === 1) a0 = a1 - TAU;
      else if (a0 > a1) a0 -= TAU;
      ctx.beginPath();
      ctx.arc(cx, cy, R, a0, a1);
      ctx.stroke();
    });
    ctx.setLineDash([]);
  };
  arcs(after.points, added, false);
  arcs(before.points, removed, true);

  // keys: a dot at each key's hash, in the pencil if it moved
  for (let i = 0; i < after.keys.length; i++) {
    const m = which[i];
    const [x, y] = P(angle(after.keys[i]!), m ? R - 13 : R - 10);
    ctx.fillStyle = m ? t.mark : t.ink3;
    ctx.beginPath();
    ctx.arc(x, y, m ? 2.25 : 1.5, 0, TAU);
    ctx.fill();
  }

  // node points: a tick across the ring and the node's letter outside it
  ctx.font = `10px ${t.mono}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  type Label = { text: string; a: number; mark: boolean };
  const labels: Label[] = [];
  for (const p of after.points) {
    const a = angle(p.at);
    const isNew = added.includes(p.node);
    const [x0, y0] = P(a, R - 6);
    const [x1, y1] = P(a, R + 6);
    ctx.strokeStyle = isNew ? t.mark : t.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    labels.push({ text: p.node, a, mark: isNew });
  }
  for (const p of before.points) {
    if (!removed.includes(p.node)) continue;
    const a = angle(p.at);
    const [x, y] = P(a, R);
    ctx.strokeStyle = t.mark;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, TAU);
    ctx.stroke();
    labels.push({ text: p.node, a, mark: true });
  }
  // letters that would sit on top of one another are left out, the changed node's first;
  // the top is kept clear for the zero mark
  const kept: [number, number][] = [];
  const [tx, ty] = P(-Math.PI / 2, R + 16);
  kept.push([tx, ty]);
  for (const l of [...labels.filter((l) => l.mark), ...labels.filter((l) => !l.mark)]) {
    const [lx, ly] = P(l.a, R + 16);
    if (kept.some(([x, y]) => Math.hypot(x - lx, y - ly) < 12)) continue;
    kept.push([lx, ly]);
    ctx.fillStyle = l.mark ? t.mark : t.ink2;
    ctx.fillText(l.text, lx, ly);
  }

  // zero at the top, and the direction a key looks in
  ctx.strokeStyle = t.ink3;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(tx, cy - R - 4);
  ctx.lineTo(tx, cy - R - 20);
  ctx.stroke();
  ctx.fillStyle = t.ink3;
  ctx.textAlign = "right";
  ctx.fillText("0", tx - 5, cy - R - 14);
  ctx.textAlign = "left";
  ctx.fillText("2³²", tx + 5, cy - R - 14);
  const ar = R - 26;
  const a0 = -Math.PI / 2 + 0.12;
  const a1 = -Math.PI / 2 + 0.5;
  ctx.strokeStyle = t.ink3;
  ctx.beginPath();
  ctx.arc(cx, cy, ar, a0, a1);
  ctx.stroke();
  const [hx, hy] = P(a1, ar);
  const tang = a1 + Math.PI / 2;
  ctx.fillStyle = t.ink3;
  ctx.beginPath();
  ctx.moveTo(hx + Math.cos(tang) * 5, hy + Math.sin(tang) * 5);
  ctx.lineTo(hx + Math.cos(tang + 2.6) * 5, hy + Math.sin(tang + 2.6) * 5);
  ctx.lineTo(hx + Math.cos(tang - 2.6) * 5, hy + Math.sin(tang - 2.6) * 5);
  ctx.closePath();
  ctx.fill();

  // the count, in the middle
  ctx.textAlign = "center";
  ctx.fillStyle = t.ink3;
  const small = R < 110;
  ctx.fillText(`${nodes} NODES × ${vnodes} ${vnodes === 1 ? "POINT" : "POINTS"}`, cx, cy - (small ? 14 : 18));
  ctx.fillText(`${fmt(after.keys.length)} KEYS`, cx, cy - (small ? 1 : 3));
  ctx.fillStyle = t.mark;
  ctx.font = `${small ? 12 : 14}px ${t.mono}`;
  ctx.fillText(`${fmt(count)} MOVED`, cx, cy + (small ? 15 : 18));
  ctx.textBaseline = "alphabetic";
}

function drawKeys(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: Tokens,
  blocks: { title: string; short: string; owners: Node[]; which: boolean[] }[],
) {
  ctx.clearRect(0, 0, w, h);
  const head = 22;
  const gap = 18;
  const bh = (h - gap * (blocks.length - 1)) / blocks.length - head;
  const K = blocks[0]!.owners.length;
  // the largest square cell that fits every key in the block
  let cell = Math.floor(Math.sqrt((w * bh) / K));
  let cols = Math.floor(w / cell);
  while (cell > 2 && Math.ceil(K / cols) * cell > bh) {
    cell--;
    cols = Math.floor(w / cell);
  }
  const rows = Math.ceil(K / cols);
  const gw = cols * cell;
  const ox = Math.round((w - gw) / 2);
  const letters = cell >= 13;

  blocks.forEach((b, k) => {
    const top = k * (bh + head + gap);
    ctx.font = `10px ${t.mono}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = t.ink2;
    ctx.fillText(ctx.measureText(b.title).width <= w - ox ? b.title : b.short, ox, top + 12);
    const y0 = top + head;
    ctx.font = `${Math.min(11, Math.round(cell * 0.6))}px ${t.mono}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < K; i++) {
      const x = ox + (i % cols) * cell;
      const y = y0 + Math.floor(i / cols) * cell;
      const m = b.which[i];
      if (m) {
        ctx.globalAlpha = letters ? 0.18 : 0.85;
        ctx.fillStyle = t.mark;
        ctx.fillRect(x + 1, y + 1, cell - 1, cell - 1);
        ctx.globalAlpha = 1;
      } else if (!letters) {
        ctx.fillStyle = t.rule;
        ctx.fillRect(x + 1, y + 1, cell - 1, cell - 1);
      }
      if (letters) {
        ctx.fillStyle = m ? t.mark : t.ink3;
        ctx.fillText(b.owners[i]!, x + cell / 2 + 0.5, y + cell / 2 + 1);
      }
    }
    if (letters) {
      ctx.strokeStyle = t.rule;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let c = 0; c <= cols; c++) {
        const x = ox + c * cell + 0.5;
        const r = c <= K % cols || K % cols === 0 ? rows : rows - 1;
        ctx.moveTo(x, y0 + 0.5);
        ctx.lineTo(x, y0 + r * cell + 0.5);
      }
      for (let r = 0; r <= rows; r++) {
        const y = y0 + r * cell + 0.5;
        const c = r < rows ? cols : K % cols || cols;
        ctx.moveTo(ox + 0.5, y);
        ctx.lineTo(ox + c * cell + 0.5, y);
      }
      ctx.stroke();
    }
  });
  ctx.textBaseline = "alphabetic";
}

export default function Build() {
  const [hist, setHist] = useState<History>({ prev: ["A", "B", "C", "D"], cur: ["A", "B", "C", "D", "E"] });
  const [count, setCount] = useState(300);
  const [vexp, setVexp] = useState(3);
  const vnodes = 2 ** vexp;
  const tokens = useTokens();

  const toggle = (n: Node) =>
    setHist((h) => {
      const on = h.cur.includes(n);
      if (on && h.cur.length === 1) return h;
      const cur = ALL.filter((x) => (x === n ? !on : h.cur.includes(x)));
      return { prev: h.cur, cur };
    });

  const keyHashes = useMemo(() => Array.from({ length: count }, (_, i) => hash(keyName(i))), [count]);
  const before = useMemo(() => layout(hist.prev, keyHashes, vnodes), [hist.prev, keyHashes, vnodes]);
  const after = useMemo(() => layout(hist.cur, keyHashes, vnodes), [hist.cur, keyHashes, vnodes]);
  const onRing = useMemo(() => moved(before.ring, after.ring), [before, after]);
  const onMod = useMemo(() => moved(before.modulo, after.modulo), [before, after]);
  const added = useMemo(() => hist.cur.filter((n) => !hist.prev.includes(n)), [hist]);
  const removed = useMemo(() => hist.prev.filter((n) => !hist.cur.includes(n)), [hist]);
  const n0 = hist.prev.length;
  const n1 = hist.cur.length;
  // on average a change of one node has to move this many keys whatever the scheme
  const minimum = count / Math.max(n0, n1);
  const fair = count / n1;
  // the node with the most ring: virtual nodes even this out; its key count also carries chance
  const share = arcs(after.points);
  const [busiest, most] = [...share.entries()].reduce((a, b) => (b[1] > a[1] ? b : a));
  const held = loads(after.ring, hist.cur).get(busiest) ?? 0;

  const change = added.length ? `Added ${list(added)}` : removed.length ? `Removed ${list(removed)}` : "No change";
  const dest = (to: Map<Node, number>, c: number): string => {
    if (!c) return "";
    if (added.length === 1) {
      const k = to.get(added[0]!) ?? 0;
      return k === c ? ` · ALL TO ${added[0]}` : ` · ${fmt(k)} TO ${added[0]}, ${fmt(c - k)} BETWEEN OTHERS`;
    }
    return ` · TO ${to.size} ${to.size === 1 ? "NODE" : "NODES"}`;
  };

  const ringRef = useRef<HTMLCanvasElement>(null);
  const ringSize = useCanvasSize(ringRef);
  useEffect(() => {
    const ctx = ringRef.current?.getContext("2d");
    if (!ctx || !ringSize || !tokens) return;
    ctx.setTransform(ringSize.dpr, 0, 0, ringSize.dpr, 0, 0);
    drawRing(ctx, ringSize.w, ringSize.h, tokens, before, after, onRing.which, added, removed, n1, vnodes, onRing.count);
  }, [ringSize, tokens, before, after, onRing, added, removed, n1, vnodes]);

  const ringTitle = `RING · ${fmt(onRing.count)} OF ${fmt(count)} MOVED${dest(onRing.to, onRing.count)}`;
  const modTitle = `HASH MOD ${n1} · ${fmt(onMod.count)} OF ${fmt(count)} MOVED${dest(onMod.to, onMod.count)}`;
  const keysRef = useRef<HTMLCanvasElement>(null);
  const keysSize = useCanvasSize(keysRef);
  useEffect(() => {
    const ctx = keysRef.current?.getContext("2d");
    if (!ctx || !keysSize || !tokens) return;
    ctx.setTransform(keysSize.dpr, 0, 0, keysSize.dpr, 0, 0);
    drawKeys(ctx, keysSize.w, keysSize.h, tokens, [
      { title: ringTitle, short: `RING · ${fmt(onRing.count)} MOVED`, owners: after.ring, which: onRing.which },
      { title: modTitle, short: `MOD ${n1} · ${fmt(onMod.count)} MOVED`, owners: after.modulo, which: onMod.which },
    ]);
  }, [keysSize, tokens, after, onRing, onMod, ringTitle, modTitle, n1]);

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="grid gap-px bg-rule md:grid-cols-2">
          <div className="min-w-0 bg-paper-2 p-4">
            <p className="t-meta text-ink">The ring</p>
            <p className="t-meta mt-1 text-ink-3">a key belongs to the next node point clockwise</p>
            <canvas
              ref={ringRef}
              role="img"
              aria-label={`A hash ring with ${n1} nodes (${hist.cur.join(", ")}), ${vnodes} ${vnodes === 1 ? "point" : "points"} each, and ${count} keys. ${change}: ${onRing.count} keys moved on the ring.`}
              className="mx-auto mt-3 block aspect-square w-full max-w-[34rem]"
            />
          </div>
          <div className="flex min-w-0 flex-col bg-paper-2 p-4">
            <p className="t-meta text-ink">The same keys, in order</p>
            <p className="t-meta mt-1 text-ink-3">each square is one key, lettered with its node now</p>
            <canvas
              ref={keysRef}
              role="img"
              aria-label={`${count} keys under each scheme after the change. On the ring ${onRing.count} moved; with hash mod ${n1}, ${onMod.count} moved.`}
              className="mt-3 block aspect-square w-full flex-1 md:aspect-auto md:min-h-80"
            />
          </div>
        </div>
        <figcaption className="t-meta flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-ink-3">
          <span className="text-ink">
            {change} · {n0} to {n1} nodes
          </span>
          <span className="flex items-center gap-1.5">
            <i aria-hidden="true" className="inline-block size-2 rounded-full bg-mark" /> key that moved
          </span>
          <span className="flex items-center gap-1.5">
            <i aria-hidden="true" className="inline-block h-0.5 w-4 bg-mark" /> ring taken by the new node
          </span>
          <span className="flex items-center gap-1.5">
            <i aria-hidden="true" className="inline-block w-4 border-t-2 border-dashed border-mark" /> ring given up by a removed node
          </span>
        </figcaption>
      </figure>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4" aria-live="polite">
        <Readout label="Moved, ring" value={`${fmt(onRing.count)} · ${pct(onRing.count, count)}`} />
        <Readout label={`Moved, mod ${n1}`} value={`${fmt(onMod.count)} · ${pct(onMod.count, count)}`} />
        <Readout label="Must move, on average" value={`${fmt(Math.round(minimum))} · ${pct(minimum, count)}`} />
        <Readout label="Most ring, one node" value={`${busiest} · ${(most * n1).toFixed(2)}× fair share`} />
      </div>

      <Controls label="Nodes">
        <div role="group" aria-label="Nodes in the cluster" className="flex flex-col gap-1.5">
          <span className="t-meta text-ink-3">Nodes: press to add or remove</span>
          <div className="flex flex-wrap gap-2">
            {ALL.map((n) => (
              <Button
                key={n}
                pressed={hist.cur.includes(n)}
                disabled={hist.cur.length === 1 && hist.cur.includes(n)}
                onClick={() => toggle(n)}
                label={`Node ${n}`}
              >
                {n}
              </Button>
            ))}
          </div>
        </div>
      </Controls>
      <Controls label="Keys and points">
        <Slider label="Keys" value={count} min={50} max={1000} step={50} onChange={setCount} />
        <Slider label="Points per node" value={vexp} min={0} max={7} onChange={setVexp} format={(e) => String(2 ** e)} />
      </Controls>

      <Hint>
        Fair share is {fmt(Math.round(fair))} keys for each of {n1} nodes; {busiest}, with the most ring, holds {fmt(held)}. Raise the points per node to even out the ring; modulo hashing does not use them, so its count stays put.
      </Hint>
    </div>
  );
}
