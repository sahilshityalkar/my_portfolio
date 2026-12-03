"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { clamp, useCanvasSize, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Select, Slider } from "@/lab/ui";
import { leaves, sample, sampleOptions, sliceAndDice, squarified, stats, type Layout, type SampleId } from "./treemap";

const TOP = 26;
const RUG = 58;
const SIDE = 12;
const f2 = (v: number) => (Number.isFinite(v) ? v.toFixed(2) : "∞");
const f1 = (v: number) => (v >= 100 ? v.toFixed(0) : v.toFixed(1));
const keyOf = (l: { group: string; name: string }) => `${l.group}/${l.name}`;

/** The leaf that slice and dice draws thinnest: the first thing worth looking at. */
function thinnest(id: SampleId, aspect: number) {
  const l = sliceAndDice(sample(id), { x: 0, y: 0, w: aspect, h: 1 }).leaves;
  return keyOf(l.reduce((a, b) => (b.ratio > a.ratio ? b : a)));
}

type PanelProps = {
  title: string;
  layout: Layout;
  aspect: number;
  rugTop: number;
  selected: string;
  order: boolean;
  unit: string;
  tokens: Tokens | null;
  onPick: (key: string) => void;
};

function Panel({ title, layout, aspect, rugTop, selected, order, unit, tokens, onPick }: PanelProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);
  const s = stats(layout);
  const sel = layout.leaves.find((l) => keyOf(l) === selected);

  /** Where the box sits in the canvas, and its scale (box height 1 becomes `k` pixels). */
  const frame = (w: number, h: number) => {
    const k = Math.min((w - 2 * SIDE) / aspect, h - TOP - RUG);
    // a wide box leaves room above and below: share it out, so the drawing sits in the middle
    return { k, x0: (w - aspect * k) / 2, y0: TOP + (h - TOP - RUG - k) / 2 };
  };

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens) return;
    const t = tokens;
    const { w, h, dpr } = size;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.font = `10px ${t.mono}`;
    const { k, x0, y0 } = frame(w, h);
    const R = (r: { x: number; y: number; w: number; h: number }) => {
      // snap to whole pixels so neighbours share an edge exactly
      const a = Math.round(x0 + r.x * k);
      const b = Math.round(y0 + r.y * k);
      return { x: a, y: b, w: Math.round(x0 + (r.x + r.w) * k) - a, h: Math.round(y0 + (r.y + r.h) * k) - b };
    };

    // header: the name, and the numbers this panel is about
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.fillStyle = t.ink;
    ctx.fillText(title.toUpperCase(), x0, y0 - 10);
    ctx.textAlign = "right";
    ctx.fillStyle = t.mark;
    ctx.fillText(`MEAN ${f2(s.mean)} · WORST ${f1(s.worst)}`, x0 + aspect * k, y0 - 10);

    // leaves, toned by group
    const groupIndex = new Map(layout.groups.map((g, i) => [g.name, i]));
    for (const l of layout.leaves) {
      const r = R(l);
      const on = keyOf(l) === selected;
      ctx.fillStyle = on ? t.markSoft : t.ink;
      ctx.globalAlpha = on ? 1 : [0.04, 0.1, 0.16][groupIndex.get(l.group)! % 3]!;
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = t.ruleStrong;
      ctx.lineWidth = 1;
      ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
    }
    // groups, in ink
    ctx.strokeStyle = t.ink;
    ctx.lineWidth = 1.5;
    for (const g of layout.groups) {
      const r = R(g);
      ctx.strokeRect(r.x + 0.75, r.y + 0.75, r.w - 1.5, r.h - 1.5);
    }
    if (sel) {
      const r = R(sel);
      ctx.strokeStyle = t.mark;
      ctx.lineWidth = 2;
      ctx.strokeRect(r.x + 1, r.y + 1, Math.max(0, r.w - 2), Math.max(0, r.h - 2));
    }

    // labels: the group's name in its corner, each leaf's name and ratio where they fit
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    const corner = new Set<string>();
    for (const g of layout.groups) {
      const r = R(g);
      const text = g.name.toUpperCase();
      const tw = ctx.measureText(text).width;
      if (r.w < tw + 10 || r.h < 18) continue;
      ctx.fillStyle = t.paper2;
      ctx.fillRect(r.x + 2, r.y + 2, tw + 6, 13);
      ctx.fillStyle = t.ink;
      ctx.fillText(text, r.x + 5, r.y + 4);
      const first = layout.leaves.find((l) => l.group === g.name && Math.abs(l.x - g.x) < 1e-9 && Math.abs(l.y - g.y) < 1e-9);
      if (first) corner.add(keyOf(first));
    }
    const fit = (text: string, max: number) => {
      if (ctx.measureText(text).width <= max) return text;
      let s2 = text;
      while (s2.length > 1 && ctx.measureText(`${s2}…`).width > max) s2 = s2.slice(0, -1);
      return s2.length > 1 ? `${s2}…` : "";
    };
    let tag: { r: { x: number; y: number; w: number; h: number }; text: string } | null = null;
    for (const l of layout.leaves) {
      const r = R(l);
      const on = keyOf(l) === selected;
      const dy = corner.has(keyOf(l)) ? 15 : 0;
      const room = r.h - dy;
      const lines: [string, string][] = [];
      const head = order ? `#${l.order}` : l.name;
      if (r.w >= 30 && room >= 28) {
        lines.push([fit(head, r.w - 8), on ? t.mark : order ? t.mark : t.ink2]);
        lines.push([fit(f1(l.ratio), r.w - 8), on ? t.mark : t.ink3]);
      } else if (r.w >= 22 && room >= 15) lines.push([fit(order ? head : f1(l.ratio), r.w - 6), on ? t.mark : order ? t.mark : t.ink3]);
      lines.forEach(([text, color], i) => {
        if (!text) return;
        ctx.fillStyle = color;
        ctx.fillText(text, r.x + 4, r.y + 4 + dy + i * 12);
      });
      if (on && !lines.some(([text]) => text)) tag = { r, text: `${order ? `#${l.order}` : l.name} ${f1(l.ratio)}` };
    }
    // the selected item, when it is too thin for a label: a tag beside it, below if there is room, else above
    if (tag) {
      const { r, text } = tag;
      const tw = ctx.measureText(text).width + 8;
      // right-aligned, since every label in the map sits at the left of its box
      const bx = clamp(r.x + r.w - tw, x0, x0 + aspect * k - tw);
      const by = r.y + r.h + 18 <= y0 + k ? r.y + r.h + 3 : r.y - 17;
      ctx.fillStyle = t.paper2;
      ctx.fillRect(bx, by, tw, 14);
      ctx.strokeStyle = t.mark;
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, by + 0.5, tw - 1, 13);
      ctx.fillStyle = t.mark;
      ctx.fillText(text, bx + 4, by + 2);
    }
    ctx.textBaseline = "alphabetic";

    // the ratio of every leaf on a log axis from 1, with the mean
    const ax0 = x0;
    const ax1 = x0 + aspect * k;
    const ay = y0 + k + 22;
    const L = (v: number) => ax0 + (Math.log10(clamp(v, 1, rugTop)) / Math.log10(rugTop)) * (ax1 - ax0);
    ctx.strokeStyle = t.ruleStrong;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ax0, Math.round(ay) + 0.5);
    ctx.lineTo(ax1, Math.round(ay) + 0.5);
    ctx.stroke();
    ctx.fillStyle = t.ink3;
    ctx.textAlign = "center";
    let lastX = -Infinity;
    for (let p = 1; p <= rugTop; p *= 10) {
      for (const m of [1, 2, 5]) {
        const v = p * m;
        if (v > rugTop) continue;
        const x = Math.round(L(v)) + 0.5;
        ctx.beginPath();
        ctx.moveTo(x, ay);
        ctx.lineTo(x, ay + 4);
        ctx.stroke();
        if (x - lastX >= 22) {
          ctx.fillText(String(v), x, ay + 15);
          lastX = x;
        }
      }
    }
    ctx.textAlign = "left";
    ctx.fillText("ASPECT RATIO, LONG SIDE ÷ SHORT SIDE", ax0, ay + 30);
    ctx.strokeStyle = t.ink;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    for (const l of layout.leaves) {
      const x = Math.round(L(l.ratio)) + 0.5;
      ctx.moveTo(x, ay - 9);
      ctx.lineTo(x, ay);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    // the mean, as a vermilion pointer
    const mx = L(s.mean);
    ctx.fillStyle = t.mark;
    ctx.beginPath();
    ctx.moveTo(mx, ay - 10);
    ctx.lineTo(mx - 4, ay - 17);
    ctx.lineTo(mx + 4, ay - 17);
    ctx.closePath();
    ctx.fill();
    if (sel) {
      const x = Math.round(L(sel.ratio)) + 0.5;
      ctx.strokeStyle = t.mark;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, ay - 12);
      ctx.lineTo(x, ay + 2);
      ctx.stroke();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, tokens, layout, aspect, rugTop, selected, order, title]);

  const pick = (e: RPointerEvent<HTMLCanvasElement>) => {
    if (!size) return;
    const r = e.currentTarget.getBoundingClientRect();
    const { k, x0, y0 } = frame(size.w, size.h);
    const bx = (e.clientX - r.left - x0) / k;
    const by = (e.clientY - r.top - y0) / k;
    const hit = layout.leaves.find((l) => bx >= l.x && bx < l.x + l.w && by >= l.y && by < l.y + l.h);
    if (hit) onPick(keyOf(hit));
  };

  return (
    <figure className="min-w-0 border-rule [&+&]:border-t md:[&+&]:border-l md:[&+&]:border-t-0">
      <canvas
        ref={canvas}
        className="block h-[clamp(19rem,34vw,28rem)] w-full"
        role="img"
        aria-label={`${title} treemap of ${layout.leaves.length} items in a box ${aspect.toFixed(1)} times as wide as it is tall: mean aspect ratio ${f2(s.mean)}, worst ${f1(s.worst)}, ${s.slivers} items at least five times longer than wide.${sel ? ` Selected ${keyOf(sel)}, ${sel.size} ${unit}, aspect ratio ${f1(sel.ratio)}.` : ""}`}
        onPointerMove={(e) => e.pointerType === "mouse" && pick(e)}
        onPointerDown={pick}
      />
    </figure>
  );
}

export default function Build() {
  const [id, setId] = useState<SampleId>("bundle");
  const [aspect, setAspect] = useState(1.6);
  const [selected, setSelected] = useState(() => thinnest("bundle", 1.6));
  const [order, setOrder] = useState(false);
  const tokens = useTokens();

  const groups = useMemo(() => sample(id), [id]);
  const all = useMemo(() => leaves(groups), [groups]);
  const box = useMemo(() => ({ x: 0, y: 0, w: aspect, h: 1 }), [aspect]);
  const sq = useMemo(() => squarified(groups, box), [groups, box]);
  const sd = useMemo(() => sliceAndDice(groups, box), [groups, box]);
  const a = stats(sq);
  const b = stats(sd);
  const rugTop = 10 ** Math.max(1, Math.ceil(Math.log10(Math.max(a.worst, b.worst))));
  const unit = id === "bundle" ? "KB" : "units";
  const itemOptions = all.map((l) => ({ value: keyOf(l), label: `${keyOf(l)} · ${l.size} ${unit}` }));
  const find = (l: Layout) => l.leaves.find((p) => keyOf(p) === selected);
  const sqSel = find(sq);
  const sdSel = find(sd);

  const choose = (v: SampleId) => {
    setId(v);
    setSelected(thinnest(v, aspect));
  };

  const rows: [string, string, string][] = [
    ["Mean aspect ratio", f2(a.mean), f2(b.mean)],
    ["Worst", f1(a.worst), f1(b.worst)],
    ["At least 5 : 1", `${a.slivers} of ${all.length}`, `${b.slivers} of ${all.length}`],
    [`Selected, ${selected}`, sqSel ? f1(sqSel.ratio) : "", sdSel ? f1(sdSel.ratio) : ""],
    ["Data order kept", "no, largest first", "yes"],
  ];

  return (
    <div className="space-y-8">
      <div className="border border-rule bg-paper-2">
        <div className="grid md:grid-cols-2">
          <Panel title="Squarified" layout={sq} aspect={aspect} rugTop={rugTop} selected={selected} order={order} unit={unit} tokens={tokens} onPick={setSelected} />
          <Panel title="Slice and dice" layout={sd} aspect={aspect} rugTop={rugTop} selected={selected} order={order} unit={unit} tokens={tokens} onPick={setSelected} />
        </div>
        <p className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Sample data · the same {all.length} items in {groups.length} groups · aspect ratio is the long side over the short side, 1 is a square
        </p>
      </div>

      <Controls label="Treemap">
        <Select label="Sample" value={id} options={sampleOptions} onChange={choose} />
        <Slider label="Box shape" value={aspect} min={0.5} max={3} step={0.1} onChange={setAspect} format={(v) => `${v.toFixed(1)} : 1`} width="w-48" />
        <div className="w-full max-w-[18rem] [&_select]:w-full">
          <Select label="Item" value={selected} options={itemOptions} onChange={setSelected} />
        </div>
        <Button pressed={order} onClick={() => setOrder((v) => !v)}>
          Number in data order
        </Button>
      </Controls>
      <Hint>Point at or tap an item to find it in both maps. The ticks under each map are every item&apos;s ratio; the pointer is the mean.</Hint>

      <table className="t-mono w-full max-w-2xl border-collapse text-left tabular-nums">
        <caption className="t-meta pb-3 text-left text-ink-3">
          Box {aspect.toFixed(1)} : 1, {all.length} items
        </caption>
        <thead>
          <tr className="t-meta text-ink-3">
            <th scope="col" className="border-b border-rule py-2 pr-3 font-normal">
              Measure
            </th>
            <th scope="col" className="border-b border-rule py-2 pr-3 text-right font-normal text-mark">
              Squarified
            </th>
            <th scope="col" className="border-b border-rule py-2 text-right font-normal">
              Slice and dice
            </th>
          </tr>
        </thead>
        <tbody aria-live="polite">
          {rows.map(([k, x, y]) => (
            <tr key={k}>
              <th scope="row" className="t-meta border-b border-rule py-2 pr-3 font-normal text-ink-3 [overflow-wrap:anywhere]">
                {k}
              </th>
              <td className="border-b border-rule py-2 pr-3 text-right text-ink">{x}</td>
              <td className="border-b border-rule py-2 text-right text-ink">{y}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
