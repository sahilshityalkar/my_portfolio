"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from "react";
import { clamp, useCanvasSize, useFrame, useReducedMotion, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import { kindNames, type Graph, type Kind } from "./kinds";
import { ALPHA_MIN, cool, pin, seed, springs, tick, unpin, type Body, type Params } from "./sim";

const HERE = "/lab/link-graph";
const HUB: Kind[] = ["home", "writing", "lab"];
const PAD = 30;
const GRAVITY = 0.04;

type View = { s: number; ox: number; oy: number };

/** Breadth-first search over directed links: clicks from `src` to every page (-1 when unreachable), and the previous page on a shortest path. */
function bfs(adj: number[][], src: number) {
  const dist = new Array<number>(adj.length).fill(-1);
  const prev = new Array<number>(adj.length).fill(-1);
  dist[src] = 0;
  const q = [src];
  for (let k = 0; k < q.length; k++) {
    const u = q[k]!;
    for (const v of adj[u]!) {
      if (dist[v] !== -1) continue;
      dist[v] = dist[u]! + 1;
      prev[v] = u;
      q.push(v);
    }
  }
  return { dist, prev };
}

function analyse(graph: Graph, header: boolean) {
  const N = graph.nodes.length;
  const at = new Map(graph.nodes.map((n, i) => [n.id, i]));
  const links = graph.links.filter((l) => header || !l.header).map((l) => [at.get(l.from)!, at.get(l.to)!] as const);
  const out: number[][] = Array.from({ length: N }, () => []);
  const inn: number[][] = Array.from({ length: N }, () => []);
  for (const [a, b] of links) {
    out[a]!.push(b);
    inn[b]!.push(a);
  }
  // one drawn line per pair of pages; `oneWay` keeps the direction when only one of them links
  const pairs = new Map<string, { a: number; b: number; oneWay: boolean; header: boolean }>();
  graph.links.forEach((l) => {
    if (!header && l.header) return;
    const a = at.get(l.from)!;
    const b = at.get(l.to)!;
    const key = a < b ? `${a} ${b}` : `${b} ${a}`;
    const p = pairs.get(key);
    if (p) {
      p.oneWay = false;
      p.header &&= l.header;
    } else pairs.set(key, { a, b, oneWay: true, header: l.header });
  });
  const home = at.get("/")!;
  const from = bfs(out, home);
  const back = bfs(inn, home).dist;
  const reach = from.dist.filter((d) => d > 0);
  const far = Math.max(...from.dist);
  return {
    count: links.length,
    out,
    inn,
    pairs: [...pairs.values()],
    from,
    back,
    mean: reach.reduce((s, d) => s + d, 0) / reach.length,
    far,
    farCount: from.dist.filter((d) => d === far).length,
    unreached: from.dist.filter((d) => d < 0).length,
  };
}

const short = (id: string, max = 26) => (id.length > max ? `${id.slice(0, max - 1)}…` : id);

/** The graph is built on the server (page.tsx) and arrives as data. */
export default function Build({ graph }: { graph: Graph }) {
  const N = graph.nodes.length;
  const at = useMemo(() => new Map(graph.nodes.map((n, i) => [n.id, i])), [graph]);
  const pageOptions = useMemo(
    () => graph.nodes.map((n) => ({ value: n.id, label: n.id === HERE ? `${n.id} (this page)` : n.id })),
    [graph],
  );
  const [header, setHeader] = useState(false);
  const [selected, setSelected] = useState(HERE);
  const [distance, setDistance] = useState(30);
  const [repel, setRepel] = useState(80);
  const [pins, setPins] = useState(0);
  const [layout, setLayout] = useState(0);
  const [running, setRunning] = useState(false);
  const tokens = useTokens();
  const reduced = useReducedMotion();
  const g = useMemo(() => analyse(graph, header), [graph, header]);
  const sel = at.get(selected)!;

  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);
  const bodies = useRef<Body[] | null>(null);
  const sim = useRef({ alpha: 0, target: 0 });
  const view = useRef<View | null>(null);
  /** The page being dragged: whether it was pinned before, and whether the pointer has moved far enough to count as a drag. */
  const drag = useRef<{ i: number; id: number; x: number; y: number; was: boolean; moved: boolean } | null>(null);

  const ready = size !== null;
  // the canvas's shape, in quarter steps, sets how hard each axis pulls in
  const aspect = size ? Math.round((size.w / size.h) * 4) / 4 : 1;
  const params: Params = { distance, charge: -repel, gx: GRAVITY / Math.sqrt(aspect), gy: GRAVITY * Math.sqrt(aspect) };
  const wires = useMemo(() => springs(N, g.pairs.map((p) => [p.a, p.b])), [g, N]);

  /** The view that fits every page in the canvas. */
  const fit = (w: number, h: number): View => {
    const bs = bodies.current!;
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const b of bs) {
      x0 = Math.min(x0, b.x);
      x1 = Math.max(x1, b.x);
      y0 = Math.min(y0, b.y);
      y1 = Math.max(y1, b.y);
    }
    const s = Math.min((w - 2 * PAD) / Math.max(1, x1 - x0), (h - 2 * PAD) / Math.max(1, y1 - y0), 3);
    return { s, ox: w / 2 - ((x0 + x1) / 2) * s, oy: h / 2 - ((y0 + y1) / 2) * s };
  };

  /** Run the simulation to rest in one go: the first layout, and every change under reduced motion. */
  const settle = (p: Params, from = 1) => {
    let a = from;
    while (a >= ALPHA_MIN) {
      tick(bodies.current!, wires, p, a);
      a = cool(a, 0);
    }
    sim.current.alpha = 0;
  };

  const draw = (t: Tokens) => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    const v = view.current;
    const bs = bodies.current;
    if (!el || !ctx || !size || !v || !bs) return;
    const { w, h, dpr } = size;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const X = (i: number) => bs[i]!.x * v.s + v.ox;
    const Y = (i: number) => bs[i]!.y * v.s + v.oy;
    const narrow = w < 560;
    const deg = g.inn.map((l) => l.length);
    const radius = (i: number) => {
      const k = graph.nodes[i]!.kind;
      return (HUB.includes(k) ? 5.5 : k === "build" ? 3 : 4) + Math.min(3, Math.sqrt(deg[i]!) * 0.35);
    };
    const arrow = (a: number, b: number) => {
      const dx = X(b) - X(a);
      const dy = Y(b) - Y(a);
      const d = Math.hypot(dx, dy) || 1;
      const ux = dx / d;
      const uy = dy / d;
      const r = radius(b) + 2;
      const tx = X(b) - ux * r;
      const ty = Y(b) - uy * r;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx - ux * 6 - uy * 3, ty - uy * 6 + ux * 3);
      ctx.lineTo(tx - ux * 6 + uy * 3, ty - uy * 6 - ux * 3);
      ctx.closePath();
      ctx.fill();
    };

    // every link, as a hairline; header links fainter, one-way links with a head at the page linked to
    ctx.lineWidth = 1;
    for (const p of g.pairs) {
      ctx.strokeStyle = p.header ? t.ink3 : t.ruleStrong;
      ctx.globalAlpha = p.header ? 0.25 : 1;
      ctx.beginPath();
      ctx.moveTo(X(p.a), Y(p.a));
      ctx.lineTo(X(p.b), Y(p.b));
      ctx.stroke();
      if (p.oneWay && !p.header) {
        ctx.fillStyle = t.ink3;
        arrow(p.a, p.b);
      }
    }
    ctx.globalAlpha = 1;

    // the selected page: its links out solid, its links in dashed, the shortest path from home thick
    ctx.strokeStyle = t.mark;
    ctx.fillStyle = t.mark;
    ctx.lineWidth = 1.25;
    for (const b of g.out[sel]!) {
      ctx.beginPath();
      ctx.moveTo(X(sel), Y(sel));
      ctx.lineTo(X(b), Y(b));
      ctx.stroke();
      arrow(sel, b);
    }
    ctx.setLineDash([3, 3]);
    for (const a of g.inn[sel]!) {
      if (g.out[sel]!.includes(a)) continue;
      ctx.beginPath();
      ctx.moveTo(X(a), Y(a));
      ctx.lineTo(X(sel), Y(sel));
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let u = sel; g.from.prev[u]! >= 0; u = g.from.prev[u]!) {
      const p = g.from.prev[u]!;
      ctx.moveTo(X(p), Y(p));
      ctx.lineTo(X(u), Y(u));
    }
    ctx.stroke();

    // the pages: hubs and notes in ink, experiments lighter; the shape says the kind
    const near = new Set([...g.out[sel]!, ...g.inn[sel]!]);
    for (let i = 0; i < N; i++) {
      const k = graph.nodes[i]!.kind;
      const r = radius(i);
      const x = X(i);
      const y = Y(i);
      const on = i === sel;
      ctx.fillStyle = on ? t.markSoft : t.paper;
      ctx.strokeStyle = on ? t.mark : k === "build" ? (near.has(i) ? t.ink : t.ink2) : t.ink;
      ctx.lineWidth = HUB.includes(k) ? 1.5 : 1.1;
      ctx.beginPath();
      if (k === "work") ctx.rect(x - r, y - r, 2 * r, 2 * r);
      else if (k === "post") {
        ctx.moveTo(x, y - r * 1.3);
        ctx.lineTo(x + r * 1.3, y);
        ctx.lineTo(x, y + r * 1.3);
        ctx.lineTo(x - r * 1.3, y);
        ctx.closePath();
      } else ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (k === "home") {
        ctx.beginPath();
        ctx.arc(x, y, r - 2.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (bs[i]!.fx !== null) {
        // pinned: a filled centre
        ctx.fillStyle = on ? t.mark : t.ink;
        ctx.beginPath();
        ctx.arc(x, y, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      if (on) {
        ctx.strokeStyle = t.mark;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(x, y, r + 4, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // labels: the hubs always, cases and notes when there is room, the selected page and its neighbours
    ctx.font = `10px ${t.mono}`;
    ctx.textBaseline = "middle";
    // placed in order of importance; a label that would cover one already placed is left out
    const placed: [number, number, number, number][] = [];
    const label = (i: number, text: string, color: string, force = false) => {
      const r = radius(i);
      const tw = ctx.measureText(text).width;
      let x = X(i) + r + 5;
      if (x + tw > w - 4) x = X(i) - r - 5 - tw;
      x = clamp(x, 4, w - 4 - tw);
      const y = clamp(Y(i), 8, h - 8);
      const box: [number, number, number, number] = [x - 2, y - 7, tw + 4, 14];
      if (!force && placed.some(([bx, by, bw, bh]) => box[0] < bx + bw && bx < box[0] + box[2] && box[1] < by + bh && by < box[1] + box[3])) return;
      placed.push(box);
      ctx.fillStyle = t.paper2;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(...box);
      ctx.globalAlpha = 1;
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
    };
    label(sel, short(selected, narrow ? 22 : 34), t.mark, true);
    const order: number[] = [];
    for (let i = 0; i < N; i++) if (HUB.includes(graph.nodes[i]!.kind)) order.push(i);
    if (near.size <= 8) order.push(...near);
    if (!narrow) for (let i = 0; i < N; i++) if (["work", "post"].includes(graph.nodes[i]!.kind)) order.push(i);
    for (const i of new Set(order)) if (i !== sel) label(i, short(graph.nodes[i]!.id, narrow ? 18 : 26), near.has(i) ? t.ink : t.ink2);
    ctx.textBaseline = "alphabetic";
  };

  /** The links and forces the bodies last came to rest under. */
  const last = useRef({ wires, distance, repel, aspect });

  // the first layout, computed to rest before anything is drawn; again on Reset
  useEffect(() => {
    if (!ready) return;
    bodies.current = seed(N);
    view.current = null;
    sim.current = { alpha: 0, target: 0 };
    settle(params);
    // already at rest under these: the canvas's first measurement must not reheat it
    last.current = { wires, distance, repel, aspect };
    const id = requestAnimationFrame(() => setPins(0));
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, ready]);

  // a change of links or forces: reheat, and let it run (or settle at once under reduced motion)
  useEffect(() => {
    const l = last.current;
    if (l.wires === wires && l.distance === distance && l.repel === repel && l.aspect === aspect) return;
    last.current = { wires, distance, repel, aspect };
    if (!bodies.current) return;
    if (reduced) {
      settle(params, 0.6);
      if (size) view.current = fit(size.w, size.h);
      if (tokens) draw(tokens);
      return;
    }
    sim.current.alpha = Math.max(sim.current.alpha, 0.6);
    const id = requestAnimationFrame(() => setRunning(true));
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wires, distance, repel, aspect]);

  // draw whenever anything shown changes; fit the view when the canvas is new or resized
  const sized = useRef<string>("");
  useEffect(() => {
    if (!size || !tokens || !bodies.current) return;
    const key = `${size.w}x${size.h}:${layout}`;
    if (!view.current || sized.current !== key) view.current = fit(size.w, size.h);
    sized.current = key;
    draw(tokens);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, tokens, g, selected, pins, layout]);

  useFrame(
    () => {
      const bs = bodies.current;
      if (!bs || !size || !tokens) return false;
      const s = sim.current;
      if (s.alpha >= ALPHA_MIN || s.target > 0) {
        tick(bs, wires, params, s.alpha);
        s.alpha = cool(s.alpha, s.target);
      }
      // the view eases toward the fit, but holds still under a dragged page
      let moving = false;
      if (!drag.current && view.current) {
        const goal = fit(size.w, size.h);
        const v = view.current;
        const e = 0.12;
        v.s += (goal.s - v.s) * e;
        v.ox += (goal.ox - v.ox) * e;
        v.oy += (goal.oy - v.oy) * e;
        moving = Math.abs(goal.s - v.s) > 0.002 || Math.abs(goal.ox - v.ox) > 0.3 || Math.abs(goal.oy - v.oy) > 0.3;
      }
      draw(tokens);
      if (s.alpha < ALPHA_MIN && s.target === 0 && !moving) {
        setRunning(false);
        return false;
      }
    },
    running,
    canvas,
  );

  const toCanvas = (e: RPointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const toSim = (x: number, y: number) => {
    const v = view.current!;
    const w = size?.w ?? 0;
    const h = size?.h ?? 0;
    const cx = clamp(x, PAD / 2, w - PAD / 2);
    const cy = clamp(y, PAD / 2, h - PAD / 2);
    return { x: (cx - v.ox) / v.s, y: (cy - v.oy) / v.s };
  };
  const hit = (x: number, y: number, touch: boolean) => {
    const v = view.current;
    const bs = bodies.current;
    if (!v || !bs) return -1;
    let best = -1;
    let bd = (touch ? 24 : 16) ** 2;
    bs.forEach((b, i) => {
      const d = (b.x * v.s + v.ox - x) ** 2 + (b.y * v.s + v.oy - y) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    return best;
  };
  const countPins = () => setPins(bodies.current!.filter((b) => b.fx !== null).length);

  const onDown = (e: RPointerEvent<HTMLCanvasElement>) => {
    const p = toCanvas(e);
    const i = hit(p.x, p.y, e.pointerType !== "mouse");
    if (i < 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const b = bodies.current![i]!;
    drag.current = { i, id: e.pointerId, x: p.x, y: p.y, was: b.fx !== null, moved: false };
    setSelected(graph.nodes[i]!.id);
    pin(b, b.x, b.y);
  };
  const onMove = (e: RPointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const p = toCanvas(e);
    // a click that wobbles a pixel or two selects without pinning
    if (!d.moved && Math.hypot(p.x - d.x, p.y - d.y) < 4) return;
    if (!d.moved && !reduced) {
      // the drag begins: keep the simulation warm while the page is held
      sim.current.target = 0.3;
      sim.current.alpha = Math.max(sim.current.alpha, 0.3);
      setRunning(true);
    }
    d.moved = true;
    const q = toSim(p.x, p.y);
    pin(bodies.current![d.i]!, q.x, q.y);
    if (reduced && tokens) draw(tokens);
  };
  const onUp = (e: RPointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    sim.current.target = 0;
    // a click only selects: a page that was free stays free
    if (!d.moved && !d.was) unpin(bodies.current![d.i]!);
    if (reduced && d.moved) {
      settle(params, 0.3);
      if (size) view.current = fit(size.w, size.h);
      if (tokens) draw(tokens);
    }
    // the page stays where it was dropped
    countPins();
  };

  const onKey = (e: KeyboardEvent<HTMLCanvasElement>) => {
    const b = bodies.current?.[sel];
    const v = view.current;
    if (!b || !v) return;
    if (e.key === "Escape") {
      if (b.fx === null) return;
      unpin(b);
    } else {
      const step = (e.shiftKey ? 48 : 12) / v.s;
      const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
      const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
      if (!dx && !dy) return;
      const q = toSim(b.x * v.s + v.ox + dx * v.s, b.y * v.s + v.oy + dy * v.s);
      pin(b, q.x, q.y);
    }
    e.preventDefault();
    countPins();
    if (reduced) {
      settle(params, 0.3);
      if (size) view.current = fit(size.w, size.h);
      if (tokens) draw(tokens);
      return;
    }
    sim.current.alpha = Math.max(sim.current.alpha, 0.3);
    setRunning(true);
  };

  const release = () => {
    for (const b of bodies.current ?? []) unpin(b);
    setPins(0);
    if (reduced) {
      settle(params, 0.6);
      if (size) view.current = fit(size.w, size.h);
      if (tokens) draw(tokens);
      return;
    }
    sim.current.alpha = Math.max(sim.current.alpha, 0.6);
    setRunning(true);
  };

  const node = graph.nodes[sel]!;
  const pathTo = (u: number) => {
    const out: string[] = [];
    for (let k = u; k >= 0; k = g.from.prev[k]!) out.unshift(graph.nodes[k]!.id);
    return out;
  };
  const clicks = g.from.dist[sel]!;
  const back = g.back[sel]!;
  const outs = g.out[sel]!.map((i) => graph.nodes[i]!.id);
  const ins = g.inn[sel]!.length;

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <canvas
          ref={canvas}
          tabIndex={0}
          role="application"
          aria-roledescription="link graph"
          aria-label={`This site as a graph: ${N} pages and ${g.count} links${header ? ", header links included" : ""}. Selected ${selected}, ${outs.length} links out and ${ins} in, ${clicks} clicks from the home page. Arrow keys move the selected page, Escape releases it.`}
          className="block h-[clamp(22rem,58vw,38rem)] w-full touch-none"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onKeyDown={onKey}
        />
        <figcaption className="t-meta flex flex-wrap gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-ink-3">
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block size-2.5 rounded-full border-[1.5px] border-ink" />
            Home and indexes
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block size-2 border border-ink" />
            Case studies
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block size-2 rotate-45 border border-ink" />
            Notes
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block size-1.5 rounded-full border border-ink-2" />
            Experiments
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-0.5 w-5 bg-mark" />
            Shortest path from home
          </span>
        </figcaption>
      </figure>

      <Controls label="Link graph">
        <div className="w-full max-w-[22rem] [&_select]:w-full">
          <Select label="Page" value={selected} options={pageOptions} onChange={setSelected} />
        </div>
        <Button pressed={header} onClick={() => setHeader((v) => !v)}>
          Header links
        </Button>
        <Slider label="Link length" value={distance} min={10} max={80} onChange={setDistance} width="w-36" />
        <Slider label="Repulsion" value={repel} min={10} max={240} step={10} onChange={setRepel} width="w-36" />
        <Button onClick={release} disabled={!pins}>
          Release pins{pins ? ` (${pins})` : ""}
        </Button>
        <Button onClick={() => setLayout((k) => k + 1)}>Reset layout</Button>
      </Controls>
      <Hint>Drag a page to pin it where you drop it. With the drawing focused, arrow keys move the selected page and Escape releases it.</Hint>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Pages" value={N} />
        <Readout label="Links" value={g.count} />
        <Readout label="Mean clicks from home" value={g.mean.toFixed(2)} />
        <Readout label="Furthest from home" value={`${g.far} clicks · ${g.farCount} pages`} />
      </div>

      <section aria-label="Selected page" className="border-t border-rule pt-6">
        <p className="t-meta text-ink-3">
          {kindNames[node.kind]}
          {node.id === HERE ? " · this page" : ""}
        </p>
        <p className="mt-2 font-serif text-xl leading-snug text-ink [overflow-wrap:anywhere]">
          {node.title} <span className="t-mono text-mark">{node.id}</span>
        </p>
        <div className="mt-5 grid grid-cols-2 gap-6 sm:grid-cols-4">
          <Readout label="Links out" value={outs.length} live />
          <Readout label="Links in" value={ins} />
          <Readout label="Clicks from home" value={clicks < 0 ? "none" : clicks} />
          <Readout label="Clicks back home" value={back < 0 ? "none" : back} />
        </div>
        <dl className="t-mono mt-5 space-y-2 text-ink-2 [overflow-wrap:anywhere]">
          <div>
            <dt className="t-meta inline text-ink-3">Path from home: </dt>
            <dd className="inline">{clicks < 0 ? "no path" : pathTo(sel).join(" → ")}</dd>
          </div>
          <div>
            <dt className="t-meta inline text-ink-3">Links to: </dt>
            <dd className="inline">
              {outs.length ? outs.slice(0, 8).join(", ") : "nothing"}
              {outs.length > 8 ? `, and ${outs.length - 8} more` : ""}
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
