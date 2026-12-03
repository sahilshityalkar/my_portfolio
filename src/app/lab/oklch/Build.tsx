"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { clamp, useCanvasSize, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Slider } from "@/lab/ui";
import { clipToSrgb, cusp, deltaE, encode, hex, hueShift, inside, linearSrgbToLinearP3, maxChroma, oklchToLinearSrgb, type Vec3 } from "./color";

const CMAX = 0.4; // the plane's chroma axis
const STEPS = 240; // samples along the lightness axis for each edge
const PAD = { l: 44, r: 14, t: 22, b: 34 };

type Space = "srgb" | "display-p3";

/** Always ask for the same context, so the first call's options stick. */
function context(el: HTMLCanvasElement) {
  return el.getContext("2d", { colorSpace: "display-p3" } as CanvasRenderingContext2DSettings);
}
function spaceOf(ctx: CanvasRenderingContext2D): Space {
  const attrs = ctx.getContextAttributes?.() as { colorSpace?: string } | undefined;
  return attrs?.colorSpace === "display-p3" ? "display-p3" : "srgb";
}

/**
 * Encoded 0 to 255 channels for one OKLCH colour in the canvas's colour
 * space, or null when it lies outside Display P3. `where` says which gamut
 * it fell in.
 */
function paint(L: number, C: number, H: number, space: Space): { rgb: Vec3; where: "srgb" | "p3" } | null {
  const s = oklchToLinearSrgb(L, C, H);
  const p = linearSrgbToLinearP3(s);
  if (!inside(p)) return null;
  const where = inside(s) ? "srgb" : "p3";
  // on an sRGB canvas a P3 colour can only be shown clipped
  const v = space === "display-p3" ? p : s;
  return { rgb: [encode(v[0]) * 255, encode(v[1]) * 255, encode(v[2]) * 255], where };
}

const pct = (L: number) => `${+(L * 100).toFixed(1)}%`;
const c3 = (C: number) => C.toFixed(3);
const oklch = (L: number, C: number, H: number) => `oklch(${pct(L)} ${+C.toFixed(3)} ${Math.round(H)})`;

function cssFor(L: number, C: number, H: number, srgbMax: number, p3Max: number) {
  const asked = oklch(L, C, H);
  const fit = oklch(L, Math.min(C, srgbMax), H);
  const fitHex = hex(clipToSrgb(L, Math.min(C, srgbMax), H).rgb);
  if (C <= srgbMax + 1e-9) {
    return `:root {\n  --colour: ${asked}; /* ${fitHex} */\n}`;
  }
  const wide = C <= p3Max + 1e-9 ? asked : oklch(L, p3Max, H);
  const lines = [
    `:root {`,
    `  /* fits sRGB: chroma ${c3(srgbMax)}, ${fitHex} */`,
    `  --colour: ${fit};`,
    `}`,
    `@media (color-gamut: p3) {`,
    `  :root {`,
    C <= p3Max + 1e-9 ? `    --colour: ${asked};` : `    /* fits P3: chroma ${c3(p3Max)} */\n    --colour: ${wide};`,
    `  }`,
    `}`,
  ];
  return lines.join("\n");
}

/** The colour plane for one hue, cached as a bitmap the size of the plot. */
function planeBitmap(H: number, pw: number, ph: number, space: Space) {
  const off = document.createElement("canvas");
  off.width = pw;
  off.height = ph;
  const octx = context(off);
  if (!octx) return null;
  const img = space === "display-p3" ? octx.createImageData(pw, ph, { colorSpace: "display-p3" }) : octx.createImageData(pw, ph);
  const d = img.data;
  for (let y = 0; y < ph; y++) {
    const L = 1 - (y + 0.5) / ph;
    for (let x = 0; x < pw; x++) {
      const C = ((x + 0.5) / pw) * CMAX;
      const p = paint(L, C, H, space);
      if (!p) break; // chroma only leaves the gamut once along a row
      const i = (y * pw + x) * 4;
      d[i] = p.rgb[0];
      d[i + 1] = p.rgb[1];
      d[i + 2] = p.rgb[2];
      d[i + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return off;
}

/**
 * Diagonal hairlines over the colours. The colours do not change with the
 * theme, so the hatch is dark in both: ink by day, the night paper by night.
 */
function hatch(ctx: CanvasRenderingContext2D, t: Tokens, from: number, to: number, h: number) {
  ctx.strokeStyle = t.night ? t.paper : t.ink;
  ctx.globalAlpha = t.night ? 0.6 : 0.45;
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  for (let k = from; k < to; k += 6) {
    ctx.moveTo(k, h);
    ctx.lineTo(k + h, 0);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function niceTicks(span: number, room: number, choices: number[]) {
  return choices.find((s) => (span / s) * 34 <= room) ?? choices[choices.length - 1]!;
}

function drawPlane(
  ctx: CanvasRenderingContext2D,
  size: { w: number; h: number; dpr: number },
  t: Tokens,
  bitmap: HTMLCanvasElement | null,
  H: number,
  L: number,
  C: number,
  edges: { srgb: number[]; p3: number[] },
  cusps: { srgb: { L: number; C: number }; p3: { L: number; C: number } },
) {
  const { w, h, dpr } = size;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const pw = w - PAD.l - PAD.r;
  const ph = h - PAD.t - PAD.b;
  const X = (c: number) => PAD.l + (c / CMAX) * pw;
  const Y = (l: number) => PAD.t + (1 - l) * ph;

  // grid and axes
  ctx.lineWidth = 1;
  ctx.font = `10px ${t.mono}`;
  const cStep = niceTicks(CMAX, pw, [0.05, 0.1]);
  const lStep = niceTicks(1, ph, [0.1, 0.2]);
  ctx.strokeStyle = t.rule;
  ctx.fillStyle = t.ink3;
  ctx.textAlign = "center";
  for (let c = 0; c <= CMAX + 1e-9; c += cStep) {
    const x = Math.round(X(c)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, PAD.t);
    ctx.lineTo(x, PAD.t + ph);
    ctx.stroke();
    if (Math.abs(x - X(C)) > 30) ctx.fillText(c === 0 ? "0" : c.toFixed(2).replace(/^0/, ""), x, PAD.t + ph + 14);
  }
  ctx.textAlign = "right";
  for (let l = 0; l <= 1 + 1e-9; l += lStep) {
    const y = Math.round(Y(l)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(PAD.l, y);
    ctx.lineTo(PAD.l + pw, y);
    ctx.stroke();
    if (Math.abs(y - Y(L)) > 12) ctx.fillText(`${Math.round(l * 100)}%`, PAD.l - 6, y + 3);
  }
  ctx.textAlign = "left";
  ctx.fillText("CHROMA →", PAD.l, h - 4);
  ctx.fillText("↑ LIGHTNESS", 4, 11);

  // the colours themselves
  if (bitmap) ctx.drawImage(bitmap, PAD.l, PAD.t, pw, ph);

  const edgePath = (cs: number[]) => {
    const p = new Path2D();
    p.moveTo(X(0), Y(0));
    cs.forEach((c, i) => p.lineTo(X(c), Y(i / STEPS)));
    p.lineTo(X(0), Y(1));
    return p;
  };
  const srgbPath = edgePath(edges.srgb);
  const p3Path = edgePath(edges.p3);

  // the band only P3 holds: hatched
  ctx.save();
  const band = new Path2D();
  band.addPath(p3Path);
  band.addPath(srgbPath);
  ctx.clip(band, "evenodd");
  hatch(ctx, t, -h, w, h);
  ctx.restore();

  // the edges
  const edgeLine = (cs: number[]) => {
    ctx.beginPath();
    cs.forEach((c, i) => (i ? ctx.lineTo(X(c), Y(i / STEPS)) : ctx.moveTo(X(c), Y(0))));
    ctx.stroke();
  };
  ctx.strokeStyle = t.ink;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 3]);
  edgeLine(edges.p3);
  ctx.setLineDash([]);
  edgeLine(edges.srgb);

  // cusps
  ctx.fillStyle = t.ink;
  for (const k of [cusps.srgb, cusps.p3]) {
    ctx.beginPath();
    ctx.arc(X(k.C), Y(k.L), 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // labels on leaders, in the empty paper to the right of both edges
  const at = (cs: number[], l: number) => cs[Math.round(l * STEPS)]!;
  const lA = 0.22;
  const lB = 0.34;
  const col = Math.max(X(at(edges.p3, lA)), X(at(edges.p3, lB))) + 14;
  const labels = [
    { text: `sRGB EDGE · CUSP ${c3(cusps.srgb.C)} AT ${pct(cusps.srgb.L)}`, short: "sRGB", from: X(at(edges.srgb, lA)), y: Y(lA), dash: [] as number[] },
    { text: `DISPLAY P3 EDGE · CUSP ${c3(cusps.p3.C)} AT ${pct(cusps.p3.L)}`, short: "P3", from: X(at(edges.p3, lB)), y: Y(lB), dash: [5, 3] },
  ];
  ctx.font = `10px ${t.mono}`;
  for (const lab of labels) {
    const room = PAD.l + pw - col - 4;
    const text = ctx.measureText(lab.text).width <= room ? lab.text : lab.short;
    const y = Math.round(lab.y) + 0.5;
    ctx.strokeStyle = t.ink2;
    ctx.lineWidth = 1;
    ctx.setLineDash(lab.dash);
    ctx.beginPath();
    ctx.moveTo(lab.from, y);
    ctx.lineTo(col - 4, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = t.ink;
    ctx.fillText(text, col, y + 3.5);
  }

  // the current colour
  const px = X(C);
  const py = Y(L);
  ctx.strokeStyle = t.mark;
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.moveTo(PAD.l, Math.round(py) + 0.5);
  ctx.lineTo(px, Math.round(py) + 0.5);
  ctx.moveTo(Math.round(px) + 0.5, py);
  ctx.lineTo(Math.round(px) + 0.5, PAD.t + ph);
  ctx.stroke();
  ctx.setLineDash([]);
  // the two limits at this lightness, ticked on the line
  for (const c of [maxChroma(L, H, "srgb"), maxChroma(L, H, "p3")]) {
    const x = Math.round(X(c)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, py - 5);
    ctx.lineTo(x, py + 5);
    ctx.stroke();
  }
  // a paper halo, the pencil ring, and the colour itself in the middle, so
  // the point reads on any colour in either theme
  ctx.beginPath();
  ctx.arc(px, py, 7, 0, Math.PI * 2);
  ctx.lineWidth = 4;
  ctx.strokeStyle = t.paper;
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = t.mark;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(px, py, 1.75, 0, Math.PI * 2);
  ctx.fillStyle = t.mark;
  ctx.fill();
  // the values on the axes
  ctx.fillStyle = t.paper2;
  ctx.font = `10px ${t.mono}`;
  const lt = pct(L);
  const ct = c3(C);
  const lw = ctx.measureText(lt).width + 6;
  ctx.fillRect(PAD.l - lw - 3, py - 7, lw, 14);
  const cw = ctx.measureText(ct).width + 8;
  const cx = clamp(px, PAD.l + cw / 2, PAD.l + pw - cw / 2);
  ctx.fillRect(cx - cw / 2, PAD.t + ph + 3, cw, 14);
  ctx.fillStyle = t.mark;
  ctx.textAlign = "right";
  ctx.fillText(lt, PAD.l - 6, py + 3.5);
  ctx.textAlign = "center";
  ctx.fillText(ct, cx, PAD.t + ph + 14);
}

function drawStrip(ctx: CanvasRenderingContext2D, size: { w: number; h: number; dpr: number }, t: Tokens, space: Space, L: number, C: number, H: number) {
  const { w, h, dpr } = size;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const x0 = PAD.l;
  const sw = w - PAD.l - PAD.r;
  const band = 18;
  const X = (hue: number) => x0 + (hue / 360) * sw;
  const cols = Math.max(1, Math.round(sw * dpr));
  const img = space === "display-p3" ? ctx.createImageData(cols, 1, { colorSpace: "display-p3" }) : ctx.createImageData(cols, 1);
  const kinds: ("srgb" | "p3" | null)[] = [];
  for (let i = 0; i < cols; i++) {
    const p = paint(L, C, ((i + 0.5) / cols) * 360, space);
    kinds.push(p?.where ?? null);
    if (!p) continue;
    img.data.set([p.rgb[0], p.rgb[1], p.rgb[2], 255], i * 4);
  }
  // one row of pixels, stretched down the band
  const row = document.createElement("canvas");
  row.width = cols;
  row.height = 1;
  const rctx = context(row);
  if (rctx) {
    rctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(row, x0, 0, sw, band);
    ctx.imageSmoothingEnabled = true;
  }
  // P3-only stretches hatched; out-of-gamut stretches crossed out
  ctx.save();
  ctx.beginPath();
  kinds.forEach((k, i) => k === "p3" && ctx.rect(x0 + i / dpr, 0, 1 / dpr + 0.01, band));
  ctx.clip();
  hatch(ctx, t, x0 - band, x0 + sw, band);
  ctx.restore();
  ctx.strokeStyle = t.ink3;
  ctx.lineWidth = 1;
  ctx.beginPath();
  kinds.forEach((k, i) => {
    if (k) return;
    const x = x0 + i / dpr;
    ctx.moveTo(x, band / 2 + 0.5);
    ctx.lineTo(x + 1 / dpr, band / 2 + 0.5);
  });
  ctx.stroke();
  ctx.strokeStyle = t.ruleStrong;
  ctx.strokeRect(x0 + 0.5, 0.5, sw - 1, band - 1);

  // ticks
  ctx.font = `10px ${t.mono}`;
  ctx.fillStyle = t.ink3;
  ctx.strokeStyle = t.ruleStrong;
  const step = sw < 300 ? 90 : 60;
  for (let hue = 0; hue <= 360; hue += step) {
    const x = Math.round(X(hue)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, band);
    ctx.lineTo(x, band + 4);
    ctx.stroke();
    ctx.textAlign = hue === 0 ? "left" : hue === 360 ? "right" : "center";
    ctx.fillText(`${hue}°`, x, band + 15);
  }
  ctx.textAlign = "right";
  ctx.fillText("HUE", x0 - 8, band / 2 + 3.5);
  // the current hue
  const x = Math.round(X(H)) + 0.5;
  ctx.strokeStyle = t.paper;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, -1);
  ctx.lineTo(x, band + 1);
  ctx.stroke();
  ctx.strokeStyle = t.mark;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = t.mark;
  ctx.beginPath();
  ctx.moveTo(x - 4, band + 7);
  ctx.lineTo(x + 4, band + 7);
  ctx.lineTo(x, band + 1);
  ctx.fill();
}

export default function Build() {
  const [L, setL] = useState(0.72);
  const [C, setC] = useState(0.25);
  const [H, setH] = useState(150);
  const [screenP3, setScreenP3] = useState<boolean | null>(null);
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef(0);
  useEffect(() => () => clearTimeout(copiedTimer.current), []);
  const tokens = useTokens();

  const plane = useRef<HTMLCanvasElement>(null);
  const strip = useRef<HTMLCanvasElement>(null);
  const planeSize = useCanvasSize(plane);
  const stripSize = useCanvasSize(strip);
  const cache = useRef<{ key: string; bmp: HTMLCanvasElement | null } | null>(null);

  useEffect(() => {
    const mq = matchMedia("(color-gamut: p3)");
    const update = () => setScreenP3(mq.matches);
    const id = requestAnimationFrame(update);
    mq.addEventListener("change", update);
    return () => {
      cancelAnimationFrame(id);
      mq.removeEventListener("change", update);
    };
  }, []);

  const edges = useMemo(() => {
    const srgb: number[] = [];
    const p3: number[] = [];
    for (let i = 0; i <= STEPS; i++) {
      srgb.push(maxChroma(i / STEPS, H, "srgb"));
      p3.push(maxChroma(i / STEPS, H, "p3"));
    }
    return { srgb, p3 };
  }, [H]);
  const cusps = useMemo(() => ({ srgb: cusp(H, "srgb"), p3: cusp(H, "p3") }), [H]);
  // floored to the three decimals the CSS is written with, so the copied value stays inside
  const srgbMax = Math.floor(maxChroma(L, H, "srgb") * 1000) / 1000;
  const p3Max = Math.floor(maxChroma(L, H, "p3") * 1000) / 1000;
  const where = C <= srgbMax + 1e-9 ? "srgb" : C <= p3Max + 1e-9 ? "p3" : "out";
  const clip = clipToSrgb(L, C, H);
  const dE = deltaE([L, C, H], clip.lch);
  const shift = hueShift(H, clip.lch[2]);
  const css = cssFor(L, C, H, srgbMax, p3Max);

  useEffect(() => {
    const el = plane.current;
    const ctx = el && context(el);
    if (!el || !ctx || !planeSize || !tokens) return;
    const space = spaceOf(ctx);
    const pw = Math.max(1, Math.round(planeSize.w - PAD.l - PAD.r));
    const ph = Math.max(1, Math.round(planeSize.h - PAD.t - PAD.b));
    const key = `${H}:${pw}:${ph}:${space}`;
    if (cache.current?.key !== key) cache.current = { key, bmp: planeBitmap(H, pw, ph, space) };
    drawPlane(ctx, planeSize, tokens, cache.current.bmp, H, L, C, edges, cusps);
  }, [planeSize, tokens, H, L, C, edges, cusps]);

  useEffect(() => {
    const el = strip.current;
    const ctx = el && context(el);
    if (!el || !ctx || !stripSize || !tokens) return;
    drawStrip(ctx, stripSize, tokens, spaceOf(ctx), L, C, H);
  }, [stripSize, tokens, L, C, H]);

  // dragging on the plane sets lightness and chroma; on the strip, hue
  const fromPlane = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const pw = r.width - PAD.l - PAD.r;
    const ph = r.height - PAD.t - PAD.b;
    setC(Math.round(clamp(((e.clientX - r.left - PAD.l) / pw) * CMAX, 0, CMAX) * 1000) / 1000);
    setL(Math.round(clamp(1 - (e.clientY - r.top - PAD.t) / ph, 0, 1) * 1000) / 1000);
  };
  const fromStrip = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setH(Math.round(clamp(((e.clientX - r.left - PAD.l) / (r.width - PAD.l - PAD.r)) * 360, 0, 360)));
  };
  const drag = (set: (e: PointerEvent<HTMLCanvasElement>) => void) => ({
    onPointerDown: (e: PointerEvent<HTMLCanvasElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      set(e);
    },
    onPointerMove: (e: PointerEvent<HTMLCanvasElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) set(e);
    },
  });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(css);
      setCopied(true);
      clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      const pre = document.getElementById("oklch-css");
      if (pre) getSelection()?.selectAllChildren(pre);
    }
  };

  const whereText = where === "srgb" ? "Inside sRGB" : where === "p3" ? "Display P3 only" : "Outside both";
  const fitted = oklch(L, Math.min(C, srgbMax), H);

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <canvas
          ref={plane}
          className="block h-[clamp(17rem,46vw,28rem)] w-full cursor-crosshair touch-none"
          role="img"
          aria-label={`Chroma and lightness plane at hue ${Math.round(H)} degrees. sRGB reaches chroma ${c3(cusps.srgb.C)} at lightness ${pct(cusps.srgb.L)}, Display P3 reaches ${c3(cusps.p3.C)} at ${pct(cusps.p3.L)}. The chosen colour, ${oklch(L, C, H)}, is ${where === "srgb" ? "inside sRGB" : where === "p3" ? "inside Display P3 only" : "outside both gamuts"}.`}
          {...drag(fromPlane)}
        />
        <canvas
          ref={strip}
          className="mb-2 block h-9 w-full cursor-crosshair touch-none"
          role="img"
          aria-label={`Every hue at lightness ${pct(L)} and chroma ${c3(C)}: hatched where only Display P3 holds it, struck through where neither gamut does.`}
          {...drag(fromStrip)}
        />
        <figcaption className="t-meta flex flex-wrap gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-ink-3">
          <span className="flex items-center gap-2">
            <svg width="22" height="8" aria-hidden="true">
              <line x1="0" y1="4" x2="22" y2="4" stroke="var(--ink)" strokeWidth="1.5" />
            </svg>
            sRGB edge
          </span>
          <span className="flex items-center gap-2">
            <svg width="22" height="8" aria-hidden="true">
              <line x1="0" y1="4" x2="22" y2="4" stroke="var(--ink)" strokeWidth="1.5" strokeDasharray="5 3" />
            </svg>
            Display P3 edge
          </span>
          <span className="flex items-center gap-2">
            <svg width="14" height="10" aria-hidden="true">
              <rect x="0.5" y="0.5" width="13" height="9" fill="none" stroke="var(--rule-strong)" />
              <path d="M0 10 L10 0 M4 10 L14 0 M-4 10 L6 0" stroke="var(--ink)" strokeWidth="0.75" />
            </svg>
            Hatched: P3 only
          </span>
          <span>Paper: neither</span>
        </figcaption>
      </figure>

      <Controls label="Colour">
        <Slider label="Lightness" value={L} min={0} max={1} step={0.005} onChange={setL} format={pct} />
        <Slider label="Chroma" value={C} min={0} max={CMAX} step={0.005} onChange={setC} format={c3} />
        <Slider label="Hue" value={H} min={0} max={360} step={1} onChange={setH} format={(v) => `${v}°`} />
      </Controls>
      <Hint>Drag on the plane for lightness and chroma, on the hue strip for hue.</Hint>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Gamut" value={whereText} live />
        <Readout label="sRGB holds up to" value={`C ${c3(srgbMax)}`} />
        <Readout label="P3 holds up to" value={`C ${c3(p3Max)}`} />
        <Readout label="Your screen" value={screenP3 === null ? "Reading" : screenP3 ? "Display P3 or wider" : "sRGB"} />
      </div>

      <div className="grid gap-px border border-rule bg-(--rule) sm:grid-cols-3">
        {[
          {
            title: "As written",
            bg: oklch(L, C, H),
            lines: [oklch(L, C, H), where === "srgb" ? "fits every screen" : screenP3 ? "your screen shows more of it" : "your screen cannot show all of it"],
          },
          {
            title: "Chroma reduced to sRGB",
            bg: fitted,
            lines: [fitted, where === "srgb" ? "nothing to reduce" : `same hue and lightness, C ${c3(srgbMax)}`],
          },
          {
            title: "Clipped per channel",
            bg: hex(clip.rgb),
            lines: [
              hex(clip.rgb),
              where === "srgb" ? "nothing to clip" : `hue ${shift >= 0 ? "+" : ""}${shift.toFixed(1)}° · L ${clip.lch[0] >= L ? "+" : ""}${((clip.lch[0] - L) * 100).toFixed(1)} · ΔE ${dE.toFixed(3)}`,
            ],
          },
        ].map((s) => (
          <div key={s.title} className="flex bg-paper-2 sm:block">
            <div className="w-16 shrink-0 border-r border-rule sm:h-16 sm:w-auto sm:border-b sm:border-r-0" style={{ background: s.bg }} />
            <div className="min-w-0 space-y-1 px-3 py-3">
              <p className="t-meta text-ink-3">{s.title}</p>
              {s.lines.map((l) => (
                <p key={l} className="t-mono break-words text-ink">
                  {l}
                </p>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-3">
        <div className="flex items-end justify-between gap-4">
          <p className="t-meta text-ink-3">The CSS</p>
          <Button onClick={copy}>{copied ? "Copied" : "Copy CSS"}</Button>
        </div>
        <pre id="oklch-css" className="t-mono overflow-x-auto border border-rule bg-paper-2 p-4 leading-relaxed text-ink">
          {css}
        </pre>
      </div>
    </div>
  );
}
