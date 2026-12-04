"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { clamp, useCanvasSize, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import { beat, fringePair, fringePath, gratingPath, type Kind, type Pt, type Setup } from "./fringes";

const kinds = [
  { value: "lines", label: "Lines" },
  { value: "circles", label: "Circles" },
] as const satisfies readonly { value: Kind; label: string }[];

const MINUS = "−";
/** Frequencies are shown in cycles per 100 px, so they read as whole-ish numbers. */
const per100 = (v: number) => (v * 100).toFixed(2);
const fmtPx = (v: number) => (isFinite(v) ? `${v.toFixed(1)} px` : "none");

function arrow(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, head = 7) {
  const a = Math.atan2(y1 - y0, x1 - x0);
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  if (Math.hypot(x1 - x0, y1 - y0) < head * 1.2) return;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - head * Math.cos(a - 0.38), y1 - head * Math.sin(a - 0.38));
  ctx.lineTo(x1 - head * Math.cos(a + 0.38), y1 - head * Math.sin(a + 0.38));
  ctx.closePath();
  ctx.fill();
}

/** A label on a chip of paper, so it stays legible over the gratings. */
function chip(ctx: CanvasRenderingContext2D, t: Tokens, text: string, x: number, y: number, colour: string) {
  ctx.font = `11px ${t.mono}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  const w = ctx.measureText(text).width + 10;
  ctx.fillStyle = t.paper;
  ctx.fillRect(x, y - 9, w, 18);
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1;
  ctx.strokeRect(Math.round(x) + 0.5, Math.round(y - 9) + 0.5, Math.round(w) - 1, 17);
  ctx.fillStyle = colour;
  ctx.fillText(text, x + 5, y + 0.5);
  return w;
}

export default function Build() {
  const [kind, setKind] = useState<Kind>("lines");
  const [p1, setP1] = useState(10);
  const [scale, setScale] = useState(1);
  const [angle, setAngle] = useState(7);
  const [o, setO] = useState<Pt>({ x: 0, y: 0 });
  const [predict, setPredict] = useState(true);
  const tokens = useTokens();

  const stage = useRef<HTMLCanvasElement>(null);
  const plane = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(stage);
  const psize = useCanvasSize(plane);
  const w = size?.w ?? 0;
  const h = size?.h ?? 0;

  const p2 = p1 * scale;
  const setup: Setup = useMemo(
    () => ({ kind, p1, p2, alpha: (angle * Math.PI) / 180, o, c: { x: w / 2, y: h / 2 } }),
    [kind, p1, p2, angle, o, w, h],
  );
  const b = useMemo(() => beat(setup), [setup]);
  const mag = isFinite(b.P) ? b.P / p2 : Infinity;
  // the angle between the fringes and A's lines (lines only): fringes run at right angles to k1 - k2
  const fringeAngle = isFinite(b.P) ? ((Math.atan2(b.g.y, b.g.x) * 180) / Math.PI + 360) % 180 : 0;
  const toLines = Math.min(fringeAngle, 180 - fringeAngle);

  const choose = (k: Kind) => {
    setKind(k);
    setO({ x: 0, y: 0 });
    // concentric rings of one period print no fringes at all: start the circles a little apart in scale
    if (k === "circles" && scale === 1) setScale(1.06);
  };

  // the stage: both gratings in ink, then the prediction in pencil
  useEffect(() => {
    const el = stage.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens) return;
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    ctx.fillStyle = tokens.paper;
    ctx.fillRect(0, 0, size.w, size.h);
    ctx.strokeStyle = tokens.ink;
    ctx.lineCap = "butt";
    ctx.lineWidth = setup.p1 / 2;
    ctx.stroke(gratingPath(setup, "A", size.w, size.h));
    ctx.lineWidth = setup.p2 / 2;
    ctx.stroke(gratingPath(setup, "B", size.w, size.h));

    if (predict) {
      const fp = fringePath(setup, size.w, size.h);
      ctx.strokeStyle = tokens.paper;
      ctx.lineWidth = 3;
      ctx.stroke(fp);
      ctx.strokeStyle = tokens.mark;
      ctx.lineWidth = 1.25;
      ctx.stroke(fp);

      // the period, measured between two neighbouring fringe centres
      const pair = fringePair(setup, Math.min(size.w, size.h) * 0.8);
      if (pair) {
        const { dir, t0, t1 } = pair;
        const nx = -dir.y;
        const ny = dir.x;
        // set a little to the side of the origins, so the handles stay clear
        const side = setup.kind === "lines" ? -Math.min(size.w * 0.28, 240) : Math.min(36, size.h * 0.12);
        const ax = setup.c.x + dir.x * t0 + nx * side;
        const ay = setup.c.y + dir.y * t0 + ny * side;
        const bx = setup.c.x + dir.x * t1 + nx * side;
        const by = setup.c.y + dir.y * t1 + ny * side;
        for (const [col, lw] of [
          [tokens.paper, 4],
          [tokens.mark, 1.5],
        ] as const) {
          ctx.strokeStyle = col;
          ctx.fillStyle = col;
          ctx.lineWidth = lw;
          arrow(ctx, (ax + bx) / 2, (ay + by) / 2, ax, ay, 6);
          arrow(ctx, (ax + bx) / 2, (ay + by) / 2, bx, by, 6);
          ctx.beginPath();
          for (const [x, y] of [
            [ax, ay],
            [bx, by],
          ] as const) {
            ctx.moveTo(x - nx * 7, y - ny * 7);
            ctx.lineTo(x + nx * 7, y + ny * 7);
          }
          ctx.stroke();
        }
        const label = `P ${b.P.toFixed(1)} px`;
        ctx.font = `11px ${tokens.mono}`;
        const lw = ctx.measureText(label).width + 10;
        const mx = clamp((ax + bx) / 2 + nx * 18 - lw / 2, 4, size.w - lw - 4);
        const my = clamp((ay + by) / 2 + ny * 18, 14, size.h - 14);
        chip(ctx, tokens, label, mx, my, tokens.mark);
      }
    }

    // the two origins
    const cross = (x: number, y: number, col: string, r: number) => {
      ctx.strokeStyle = tokens.paper;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x - r, y);
      ctx.lineTo(x + r, y);
      ctx.moveTo(x, y - r);
      ctx.lineTo(x, y + r);
      ctx.stroke();
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    };
    const B = { x: setup.c.x + setup.o.x, y: setup.c.y + setup.o.y };
    cross(setup.c.x, setup.c.y, tokens.ink, 7);
    chip(ctx, tokens, "A", setup.c.x - 26, setup.c.y - 16, tokens.ink);
    cross(B.x, B.y, tokens.mark, 10);
    chip(ctx, tokens, "B", B.x + 10, B.y - 16, tokens.mark);
  }, [size, tokens, setup, predict, b.P]);

  // the frequency plane: k1, k2 and their difference, with the tips magnified below
  useEffect(() => {
    const el = plane.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !psize || !tokens) return;
    const { w: W, h: H, dpr } = psize;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // rings are drawn turned so the arrow's direction points right
    const turn = kind === "circles" ? -Math.atan2(b.dir.y, b.dir.x) : 0;
    const rot = (v: Pt) => ({ x: v.x * Math.cos(turn) - v.y * Math.sin(turn), y: v.x * Math.sin(turn) + v.y * Math.cos(turn) });
    const k1 = rot(b.k1);
    const k2 = rot(b.k2);
    const O = { x: 16, y: 40 };
    const kmax = Math.max(Math.hypot(k1.x, k1.y), Math.hypot(k2.x, k2.y));
    const sc = (W - 16 - 44) / kmax;
    const X = (v: Pt) => O.x + v.x * sc;
    const Y = (v: Pt) => O.y + v.y * sc;

    const title = kind === "lines" ? "CYCLES PER 100 PX" : "CYCLES PER 100 PX, RADIAL";
    ctx.font = `10px ${tokens.mono}`;
    ctx.fillStyle = tokens.ink3;
    ctx.textBaseline = "alphabetic";
    // the axis, ticked above
    ctx.strokeStyle = tokens.ruleStrong;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(O.x, Math.round(O.y) + 0.5);
    ctx.lineTo(W - 8, Math.round(O.y) + 0.5);
    ctx.stroke();
    const unit = [1, 2, 5, 10, 20].find((u) => (u / 100) * sc >= 10) ?? 50;
    ctx.textAlign = "center";
    for (let v = 0; O.x + (v / 100) * sc <= W - 10; v += unit) {
      const x = Math.round(O.x + (v / 100) * sc) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, O.y - 3);
      ctx.lineTo(x, O.y);
      ctx.stroke();
      if (v % (unit * 4) === 0) ctx.fillText(String(v), x, O.y - 6);
    }

    const vec = (from: Pt, to: Pt, col: string, lw: number, X2: (v: Pt) => number, Y2: (v: Pt) => number, head = 7) => {
      ctx.strokeStyle = col;
      ctx.fillStyle = col;
      ctx.lineWidth = lw;
      arrow(ctx, X2(from), Y2(from), X2(to), Y2(to), head);
    };
    const zero = { x: 0, y: 0 };
    vec(zero, k1, tokens.ink, 1.75, X, Y);
    vec(zero, k2, tokens.ink2, 1.25, X, Y);
    if (kind === "lines" && angle > 0) {
      ctx.strokeStyle = tokens.ruleStrong;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(O.x, O.y, 46, 0, (angle * Math.PI) / 180);
      ctx.stroke();
      ctx.fillStyle = tokens.ink3;
      ctx.textAlign = "left";
      const a = (angle * Math.PI) / 180;
      ctx.fillText(`${angle.toFixed(1)}°`, O.x + 52 * Math.cos(a), O.y + 52 * Math.sin(a) + 10);
    }

    // the detail: a box round the tips, drawn again magnified
    const D = { x: 12, y: Math.max(84, H * 0.33), w: W - 24, h: 0 };
    D.h = H - D.y - 12;
    const M = { x: (k1.x + k2.x) / 2, y: (k1.y + k2.y) / 2 };
    const gl = Math.hypot(k1.x - k2.x, k1.y - k2.y) * sc;
    const Z = clamp(gl > 0 ? (D.w * 0.45) / gl : 8, 1, 60);
    const XD = (v: Pt) => D.x + D.w / 2 + (X(v) - X(M)) * Z;
    const YD = (v: Pt) => D.y + D.h / 2 + (Y(v) - Y(M)) * Z;
    // the box in the overview
    ctx.strokeStyle = tokens.mark;
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 2]);
    ctx.strokeRect(X(M) - D.w / Z / 2, Y(M) - D.h / Z / 2, D.w / Z, D.h / Z);
    ctx.strokeRect(D.x + 0.5, D.y + 0.5, D.w - 1, D.h - 1);
    ctx.setLineDash([]);
    ctx.fillStyle = tokens.ink3;
    ctx.textAlign = "left";
    ctx.fillText(`TIPS × ${Z.toFixed(Z < 10 ? 1 : 0)}`, D.x + 8, D.y + D.h - 8);
    // the axis title last, on the panel's own paper, so the dashed box never runs through it
    ctx.font = `10px ${tokens.mono}`;
    ctx.textBaseline = "alphabetic";
    const tw = ctx.measureText(title).width;
    ctx.fillStyle = tokens.paper2;
    ctx.fillRect(O.x - 2, 3, tw + 4, 14);
    ctx.fillStyle = tokens.ink3;
    ctx.fillText(title, O.x, 14);

    ctx.save();
    ctx.beginPath();
    ctx.rect(D.x + 1, D.y + 1, D.w - 2, D.h - 2);
    ctx.clip();
    vec(zero, k1, tokens.ink, 1.75, XD, YD, 9);
    vec(zero, k2, tokens.ink2, 1.25, XD, YD, 9);
    if (gl > 0.01) vec(k2, k1, tokens.mark, 2, XD, YD, 8);
    ctx.restore();

    // labels in the detail, beside each tip and the difference
    ctx.font = `11px ${tokens.mono}`;
    ctx.textBaseline = "middle";
    const put = (text: string, x: number, y: number, col: string) => {
      ctx.fillStyle = col;
      ctx.textAlign = x > D.x + D.w - 50 ? "right" : "left";
      ctx.fillText(text, clamp(x, D.x + 6, D.x + D.w - 6), clamp(y, D.y + 12, D.y + D.h - 26));
    };
    const along = kind === "circles" || angle < 1;
    put("k\u2081", XD(k1) + (along ? -4 : 8), YD(k1) - (along ? 16 : 10), tokens.ink);
    put("k\u2082", XD(k2) + (along ? -4 : 8), YD(k2) + (along ? -16 : 12), tokens.ink2);
    if (gl > 0.01)
      put(
        `k\u2081 ${MINUS} k\u2082 = ${per100(b.m)}`,
        along ? XD(k2) : (XD(k1) + XD(k2)) / 2 + 10,
        (YD(k1) + YD(k2)) / 2 + (along ? 20 : 0),
        tokens.mark,
      );
    else put("k\u2081 = k\u2082: no beat, no fringes", D.x + 8, D.y + D.h - 14, tokens.mark);
  }, [psize, tokens, b, kind, angle]);

  // dragging slides B; its handle takes the arrow keys
  const drag = useRef<{ x: number; y: number; o: Pt } | null>(null);
  const shift = (x: number, y: number) => setO({ x: clamp(x, -w / 2, w / 2), y: clamp(y, -h / 2, h / 2) });
  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, o };
  };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    shift(d.o.x + e.clientX - d.x, d.o.y + e.clientY - d.y);
  };
  const onUp = () => {
    drag.current = null;
  };
  const onKey = (e: KeyboardEvent) => {
    const n = e.shiftKey ? 4 : 0.5;
    const dx = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    const dy = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
    if (e.key === "Home") {
      e.preventDefault();
      setO({ x: 0, y: 0 });
      return;
    }
    if (!dx && !dy) return;
    e.preventDefault();
    shift(o.x + dx * n, o.y + dy * n);
  };

  const fmtO = `${o.x.toFixed(1)}, ${o.y.toFixed(1)}`;
  const describe =
    kind === "lines"
      ? `Two line gratings, A with a period of ${p1} px, B with ${p2.toFixed(2)} px turned ${angle} degrees and shifted by ${fmtO} px. ${isFinite(b.P) ? `Fringes every ${b.P.toFixed(1)} px, at ${toLines.toFixed(1)} degrees to A's lines.` : "The gratings coincide: no fringes."}`
      : `Two ring gratings, A with a period of ${p1} px, B with ${p2.toFixed(2)} px, its centre shifted by ${fmtO} px. ${isFinite(b.P) ? `Fringe rings every ${b.P.toFixed(1)} px along the arrow.` : "Equal periods: the only fringes come from the shift."}`;

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="grid lg:grid-cols-[minmax(0,1fr)_17rem]">
          <div className="relative">
            <canvas
              ref={stage}
              className="block aspect-[4/3] w-full cursor-grab touch-none active:cursor-grabbing sm:aspect-[16/10]"
              role="img"
              aria-label={describe}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
            />
            {w ? (
              <button
                type="button"
                onKeyDown={onKey}
                aria-label={`Grating B, shifted by ${fmtO} px. Arrow keys move it half a pixel, Shift moves it 4 pixels, Home puts it back.`}
                className="pointer-events-none absolute size-8 -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${((w / 2 + o.x) / w) * 100}%`, top: `${((h / 2 + o.y) / h) * 100}%` }}
              />
            ) : null}
          </div>
          <div className="border-t border-rule lg:border-l lg:border-t-0">
            <p className="t-meta flex justify-between gap-3 border-b border-rule px-4 py-2 text-ink-3">
              <span className="text-mark">Frequencies</span>
              <span>{kind === "lines" ? "normals of the lines" : "along the arrow"}</span>
            </p>
            <canvas
              ref={plane}
              className="block h-64 w-full"
              role="img"
              aria-label={`Frequency vectors: k1 ${per100(Math.hypot(b.k1.x, b.k1.y))}, k2 ${per100(Math.hypot(b.k2.x, b.k2.y))}, their difference ${per100(b.m)} cycles per 100 px.`}
            />
            <dl className="t-mono grid gap-y-2 border-t border-rule px-4 py-4 text-[0.75rem] tabular-nums">
              {[
                ["k₁ = 1 / p₁", per100(Math.hypot(b.k1.x, b.k1.y)), "text-ink"],
                ["k₂ = 1 / p₂", per100(Math.hypot(b.k2.x, b.k2.y)), "text-ink-2"],
                [`|k₁ ${MINUS} k₂|`, per100(b.m), "text-mark"],
                [`P = 1 / |k₁ ${MINUS} k₂|`, fmtPx(b.P), "text-mark"],
              ].map(([k, v, c]) => (
                <div key={k} className="flex items-baseline justify-between gap-3">
                  <dt className="text-ink-3">{k}</dt>
                  <dd className={c}>{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        <figcaption className="t-meta flex flex-wrap gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-ink-3">
          <span>A fixed · B shifted by {fmtO} px: drag the stage or focus B and use the arrow keys</span>
          {predict ? (
            <span className="flex items-center gap-2">
              <span aria-hidden="true" className="inline-block w-5 border-t-[1.5px] border-mark" />
              Predicted fringe centres, where B fills A&apos;s gaps
            </span>
          ) : null}
        </figcaption>
      </figure>

      <Controls label="Gratings">
        <Select label="Gratings" value={kind} options={kinds} onChange={choose} />
        <Slider label="Period of A" value={p1} min={4} max={16} step={0.5} onChange={setP1} format={(v) => `${v.toFixed(1)} px`} />
        <Slider label="Scale of B" value={scale} min={0.8} max={1.25} step={0.005} onChange={setScale} format={(v) => `${v.toFixed(3)}×`} />
        {kind === "lines" ? <Slider label="Turn of B" value={angle} min={0} max={45} step={0.5} onChange={setAngle} format={(v) => `${v.toFixed(1)}°`} /> : null}
        <Button pressed={predict} onClick={() => setPredict((v) => !v)}>
          Show prediction
        </Button>
        {/* never disabled: pressing it must not drop keyboard focus */}
        <Button onClick={() => setO({ x: 0, y: 0 })}>
          Centre B
        </Button>
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Fringe period P" value={fmtPx(b.P)} />
        <Readout label="Beat, per 100 px" value={per100(b.m)} />
        {kind === "lines" ? (
          <Readout label="Fringes to A's lines" value={isFinite(b.P) ? `${toLines.toFixed(1)}°` : "none"} />
        ) : (
          <Readout label="Centre offset" value={`${Math.hypot(o.x, o.y).toFixed(1)} px`} />
        )}
        <Readout label="Fringes move, per px of B" value={isFinite(mag) ? `${mag.toFixed(1)} px` : "none"} />
      </div>

      <Hint>
        Slide B by one pixel across its lines and the fringes travel P ÷ p₂ pixels: the pattern is a magnifier for tiny shifts. Small turns and small differences in scale give the widest fringes.
      </Hint>
    </div>
  );
}
