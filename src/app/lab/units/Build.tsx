"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { clamp, useCanvasSize, useTokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";

type Unit = "px" | "rem" | "em" | "ch" | "vw";
const UNITS: readonly Unit[] = ["px", "rem", "em", "ch", "vw"];
const unitOptions = UNITS.map((u) => ({ value: u, label: u })) as readonly { value: Unit; label: string }[];

type Font = "monospace" | "sans-serif" | "serif";
const fontOptions = [
  { value: "monospace", label: "monospace" },
  { value: "sans-serif", label: "sans-serif" },
  { value: "serif", label: "serif" },
] as const satisfies readonly { value: Font; label: string }[];

/** The value slider for each unit: its range and step. Each reaches about 1920 px at the largest context. */
const RANGE: Record<Unit, { max: number; step: number }> = {
  px: { max: 1920, step: 1 },
  rem: { max: 80, step: 0.125 },
  em: { max: 48, step: 0.125 },
  ch: { max: 80, step: 0.25 },
  vw: { max: 100, step: 0.25 },
};

/** The ruler's span in px: the first that holds the length with room to spare. */
const SPANS = [32, 64, 128, 256, 512, 1024, 2048];
const spanFor = (px: number) => SPANS.find((s) => s >= px * 1.15) ?? SPANS[SPANS.length - 1]!;

/** A number to at most four decimals, trailing zeros dropped. */
const n4 = (v: number) => String(Number(v.toFixed(4)));
const snapTo = (v: number, step: number, max: number) => clamp(Math.round(v / step) * step, 0, max);

/** The measuring room: a real document whose viewport is the simulated one. */
const SRCDOC = `<!doctype html><html><head><style>html{overflow:hidden}body{margin:0}#p div{height:1px}</style></head><body><div id="p">${[...UNITS.map((u) => `<div id="len-${u}"></div>`), ...UNITS.map((u) => `<div id="one-${u}" style="width:100${u}"></div>`)].join("")}</div></body></html>`;

type Measured = { one: Record<Unit, number>; len: Record<Unit, number> };

export default function Build() {
  const [value, setValue] = useState(2.5);
  const [unit, setUnit] = useState<Unit>("rem");
  const [root, setRoot] = useState(16);
  const [parent, setParent] = useState(20);
  const [viewport, setViewport] = useState(1280);
  const [font, setFont] = useState<Font>("monospace");
  const [ready, setReady] = useState(false);
  const [measured, setMeasured] = useState<Measured | null>(null);
  const [held, setHeld] = useState<number | null>(null);
  const tokens = useTokens();

  // what one of each unit is worth here; ch depends on the font's 0 glyph, so the browser measures it
  const ch = measured?.one.ch ?? null;
  const per = useMemo<Record<Unit, number | null>>(() => ({ px: 1, rem: root, em: parent, ch, vw: viewport / 100 }), [root, parent, ch, viewport]);
  const len = value * (per[unit] ?? 0);
  const inUnit = (u: Unit) => (per[u] ? len / per[u]! : null);
  const span = held ?? spanFor(len);

  // a new unit keeps the length (40px becomes 3.322ch, not the nearest step of the ch slider),
  // unless it is past the end of that unit's slider
  const changeUnit = (u: Unit) => {
    const p = per[u];
    if (p) setValue(Math.min(RANGE[u].max, Number((len / p).toFixed(4))));
    setUnit(u);
  };

  // the measuring room, kept in step with the context, then read back
  const room = useRef<HTMLIFrameElement>(null);
  // the room may finish loading before hydration attaches onLoad: look once as well
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (room.current?.contentDocument?.getElementById("p")) setReady(true);
    });
    return () => cancelAnimationFrame(id);
  }, []);
  useEffect(() => {
    const doc = room.current?.contentDocument;
    if (!ready || !doc) return;
    const p = doc.getElementById("p");
    if (!p) return;
    doc.documentElement.style.setProperty("font-size", `${root}px`);
    p.style.setProperty("font-size", `${parent}px`);
    p.style.setProperty("font-family", font);
    const id = requestAnimationFrame(() => {
      const w = (sel: string) => doc.getElementById(sel)?.getBoundingClientRect().width ?? 0;
      // a box 100 units wide, divided by 100, keeps layout rounding out of the unit
      const one = Object.fromEntries(UNITS.map((u) => [u, w(`one-${u}`) / 100])) as Record<Unit, number>;
      // every unit's version of the length, written as a declaration and laid out
      const lenPx = value * (unit === "ch" ? one.ch : unit === "px" ? 1 : unit === "rem" ? root : unit === "em" ? parent : viewport / 100);
      const theory: Record<Unit, number> = { px: 1, rem: root, em: parent, ch: one.ch, vw: viewport / 100 };
      for (const u of UNITS) {
        const el = doc.getElementById(`len-${u}`);
        el?.style.setProperty("width", `${n4(lenPx / theory[u])}${u}`);
      }
      const lenOut = Object.fromEntries(UNITS.map((u) => [u, w(`len-${u}`)])) as Record<Unit, number>;
      setMeasured({ one, len: lenOut });
    });
    return () => cancelAnimationFrame(id);
  }, [ready, root, parent, font, viewport, value, unit]);

  // the scales
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useCanvasSize(canvas);
  const PAD_L = 14;
  const PAD_R = 18;
  const ROW = 50;
  const TOP = 8;

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !box || !tokens) return;
    const t = tokens;
    const { w, h, dpr } = box;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const snap = (v: number) => (Math.round(v * dpr) + 0.5) / dpr;
    const x0 = PAD_L;
    const x1 = w - PAD_R;
    const scale = (x1 - x0) / span;
    const X = (px: number) => x0 + px * scale;
    ctx.font = `10px ${t.mono}`;
    ctx.lineWidth = 1;

    const lx = X(len);
    const rowLabels: number[] = [];
    UNITS.forEach((u, row) => {
      const y = TOP + row * ROW;
      const base = y + 22;
      const p = per[u];
      const current = u === unit;
      // the row's name and what one unit is worth
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = current ? t.ink : t.ink3;
      const name = p ? `${u.toUpperCase()} · 1${u} = ${n4(p)} PX` : `${u.toUpperCase()} · MEASURING`;
      ctx.fillText(name, x0, y + 11);
      rowLabels.push(x0 + ctx.measureText(name).width);
      // the rule
      ctx.strokeStyle = current ? t.ink : t.ruleStrong;
      ctx.beginPath();
      ctx.moveTo(x0, snap(base));
      ctx.lineTo(x1, snap(base));
      ctx.stroke();
      if (!p) return;
      // ticks every k units, labels every m units, both chosen so they never crowd
      const sp = p * scale;
      const minor = [0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((k) => k * sp >= 7) ?? 1000;
      const major = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000].find((k) => k * sp >= 36 && Number.isInteger(Number((k / minor).toFixed(6)))) ?? 2000;
      const ratio = Math.round(major / minor);
      ctx.strokeStyle = t.ink3;
      ctx.beginPath();
      for (let i = 0; i * minor * p <= span + 1e-9; i++) {
        const x = snap(X(i * minor * p));
        const big = i % ratio === 0;
        const mid = !big && ratio % 2 === 0 && i % (ratio / 2) === 0;
        ctx.moveTo(x, base);
        ctx.lineTo(x, base + (big ? 9 : mid ? 6 : 4));
      }
      ctx.stroke();
      ctx.fillStyle = t.ink3;
      for (let k = 0; k * p <= span + 1e-9; k += major) {
        const x = X(k * p);
        // the pencil line carries its own value: leave its neighbourhood clear
        if (Math.abs(x - lx) < 10) continue;
        ctx.textAlign = x > x1 - 12 ? "right" : x < x0 + 8 ? "left" : "center";
        ctx.fillText(String(k), x, base + 20);
      }
      // one unit, drawn heavy from 0
      if (p * scale > 2) {
        ctx.strokeStyle = current ? t.mark : t.ink;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x0, base - 1.5);
        ctx.lineTo(Math.min(x1, X(p)), base - 1.5);
        ctx.stroke();
        ctx.lineWidth = 1;
      }
    });

    // the length itself, one vertical line through every scale
    ctx.strokeStyle = t.mark;
    ctx.lineWidth = 1.5;
    // broken where it would cross a row's name, so the names stay legible near zero
    ctx.beginPath();
    let from = TOP + 14;
    for (let row = 1; row < UNITS.length; row++) {
      if (lx > rowLabels[row]! + 3) continue;
      ctx.moveTo(snap(lx), from);
      ctx.lineTo(snap(lx), TOP + row * ROW);
      from = TOP + row * ROW + 15;
    }
    ctx.moveTo(snap(lx), from);
    ctx.lineTo(snap(lx), TOP + UNITS.length * ROW - 14);
    ctx.stroke();
    ctx.lineWidth = 1;
    // its value on each scale, beside the line and clear of the row's name
    ctx.font = `11px ${t.mono}`;
    ctx.fillStyle = t.mark;
    const inUnit = (u: Unit) => (per[u] ? len / per[u]! : null);
    ctx.textBaseline = "alphabetic";
    UNITS.forEach((u, row) => {
      const v = inUnit(u);
      if (v === null) return;
      const s = `${n4(Number(v.toFixed(3)))}${u}`;
      const sw = ctx.measureText(s).width;
      const y = TOP + row * ROW + 11;
      let x = lx + 6;
      ctx.textAlign = "left";
      if (x + sw > x1) x = lx - 6 - sw;
      if (x < rowLabels[row]! + 10) x = Math.max(rowLabels[row]! + 10, lx + 6);
      ctx.fillText(s, x, y);
    });
  }, [box, tokens, span, len, unit, per]);

  // drag along the scales to set the length
  const dragging = useRef(false);
  const fromPointer = (e: PointerEvent<HTMLCanvasElement>, s: number) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = clamp(((e.clientX - r.left - PAD_L) / (r.width - PAD_L - PAD_R)) * s, 0, s);
    const p = per[unit];
    if (p) setValue(snapTo(px / p, RANGE[unit].step, RANGE[unit].max));
  };
  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragging.current = true;
    setHeld(span);
    fromPointer(e, span);
  };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (dragging.current) fromPointer(e, span);
  };
  const onUp = () => {
    dragging.current = false;
    setHeld(null);
  };

  const rows = UNITS.map((u) => {
    const p = per[u];
    const v = p ? len / p : null;
    const arith = !p || v === null ? "..." : u === "px" ? n4(len) : u === "vw" ? `${n4(v)} × ${viewport} ÷ 100` : `${n4(v)} × ${n4(p)}`;
    return { u, v, arith, got: measured?.len[u] ?? null };
  });
  const worst = measured ? Math.max(...rows.map((r) => (r.got === null ? 0 : Math.abs(r.got - len)))) : null;

  const label = `Five scales, px, rem, em, ch and vw, drawn to the same length in px. The length is ${n4(len)} px: ${UNITS.map((u) => {
    const v = inUnit(u);
    return v === null ? `${u} still measuring` : `${n4(Number(v.toFixed(3)))} ${u}`;
  }).join(", ")}. Root font size ${root} px, parent ${parent} px, viewport ${viewport} px wide, font ${font}.`;

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <canvas
          ref={canvas}
          role="img"
          aria-label={label}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          className="block h-[16.5rem] w-full cursor-ew-resize touch-none"
        />
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          One length on five scales · heavy segment: one unit · pencil line: {n4(value)}
          {unit} = {n4(len)} px
        </figcaption>
      </figure>

      <div className="space-y-5">
        <Controls label="Length">
          <Slider label="Value" value={value} min={0} max={RANGE[unit].max} step={RANGE[unit].step} onChange={setValue} format={(v) => `${n4(v)}${unit}`} width="w-52" />
          <Select label="Unit" value={unit} options={unitOptions} onChange={changeUnit} />
        </Controls>
        <Controls label="Context">
          <Slider label="Root font size" value={root} min={10} max={24} onChange={setRoot} format={(v) => `${v} px`} />
          <Slider label="Parent font size" value={parent} min={10} max={40} onChange={setParent} format={(v) => `${v} px`} />
          <Slider label="Viewport" value={viewport} min={320} max={1920} step={10} onChange={setViewport} format={(v) => `${v} px`} width="w-48" />
          <Select label="Parent font" value={font} options={fontOptions} onChange={setFont} />
          <Button onClick={() => setViewport(clamp(Math.round(window.innerWidth), 320, 1920))}>Use this window</Button>
        </Controls>
        <Hint>Drag along the scales to set the length. Change the root and the length in rem moves; change the parent and em moves; change the viewport and vw moves.</Hint>
      </div>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="1rem, root" value={`${root} px`} />
        <Readout label="1em, parent" value={`${parent} px`} />
        <Readout label={`1ch, ${font}`} value={ch === null ? "..." : `${n4(ch)} px`} />
        <Readout label="1vw" value={`${n4(viewport / 100)} px`} />
      </div>

      <div className="space-y-3 border-t border-rule pt-8">
        <p className="t-meta text-ink-3">The same width written five ways, laid out by your browser</p>
        <div className="overflow-x-auto">
          <table className="t-mono w-full min-w-[17rem] border-collapse text-left tabular-nums">
            <thead>
              <tr className="t-meta text-ink-3">
                <th scope="col" className="border-b border-rule py-2 pr-3 font-normal">
                  Declaration
                </th>
                <th scope="col" className="hidden border-b border-rule py-2 pr-3 font-normal sm:table-cell">
                  Arithmetic, px
                </th>
                <th scope="col" className="border-b border-rule py-2 text-right font-normal">
                  Measured, px
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.u} className={r.u === unit ? "text-mark" : "text-ink"}>
                  <th scope="row" className="border-b border-rule py-2 pr-3 font-normal">
                    width: {r.v === null ? "..." : `${n4(r.v)}${r.u}`}
                  </th>
                  <td className="hidden border-b border-rule py-2 pr-3 text-ink-2 sm:table-cell">{r.arith}</td>
                  <td className="border-b border-rule py-2 text-right">{r.got === null ? "..." : r.got.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="t-meta text-ink-3">
          Measured with getBoundingClientRect in a hidden document {viewport} px wide.{" "}
          {worst === null ? "" : `Largest difference from ${n4(len)} px: ${worst.toFixed(3)} px.`}
        </p>
      </div>

      <iframe
        ref={room}
        title="Measuring room"
        srcDoc={SRCDOC}
        onLoad={() => setReady(true)}
        aria-hidden="true"
        tabIndex={-1}
        className="pointer-events-none invisible fixed top-0 h-24 border-0"
        style={{ width: viewport, left: -12000 }}
      />
    </div>
  );
}
