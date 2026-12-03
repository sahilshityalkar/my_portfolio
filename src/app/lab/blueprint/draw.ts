import type { Tokens } from "@/lab/kit";
import type { Model, Rect } from "./measure";

export type Layers = { boxes: boolean; spacing: boolean; lines: boolean; baselines: boolean };

const hatches = new WeakMap<CanvasRenderingContext2D, { key: string; pattern: CanvasPattern | null }>();

/** Diagonal hairlines, the drafting sign for empty space. */
function hatch(ctx: CanvasRenderingContext2D, color: string, dpr: number) {
  const key = `${color}@${dpr}`;
  const hit = hatches.get(ctx);
  if (hit?.key === key) return hit.pattern;
  const c = document.createElement("canvas");
  const s = Math.round(6 * dpr);
  c.width = c.height = s;
  const x = c.getContext("2d");
  let pattern: CanvasPattern | null = null;
  if (x) {
    x.strokeStyle = color;
    x.globalAlpha = 0.35;
    x.lineWidth = dpr * 0.75;
    x.beginPath();
    x.moveTo(0, s);
    x.lineTo(s, 0);
    x.moveTo(-s, s);
    x.lineTo(0, 0);
    x.moveTo(s, 2 * s);
    x.lineTo(2 * s, s);
    x.stroke();
    pattern = ctx.createPattern(c, "repeat");
    pattern?.setTransform(new DOMMatrix().scale(1 / dpr));
  }
  hatches.set(ctx, { key, pattern });
  return pattern;
}

export function draw(
  ctx: CanvasRenderingContext2D,
  m: Model,
  t: Tokens,
  size: { w: number; h: number; dpr: number },
  layers: Layers,
  active: string | null,
) {
  const { dpr } = size;
  const s = size.w / m.w;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size.w, size.h);
  // crisp hairlines: snap to the device pixel grid
  const X = (v: number) => (Math.round(v * s * dpr) + 0.5) / dpr;
  const S = (v: number) => v * s;
  const rect = (r: Rect) => {
    const x = X(r.x);
    const y = X(r.y);
    ctx.rect(x, y, X(r.x + r.w) - x - 1 / dpr, X(r.y + r.h) - y - 1 / dpr);
  };
  const font = `10px ${t.mono}`;

  const label = (text: string, x: number, y: number, color: string, align: CanvasTextAlign = "left") => {
    ctx.font = font;
    const w = ctx.measureText(text).width;
    // a label is moved to stay on the sheet, never cut by its edge
    const left = Math.max(3, Math.min(size.w - w - 3, align === "left" ? x : align === "right" ? x - w : x - w / 2));
    ctx.fillStyle = t.paper2;
    ctx.fillRect(left - 2, y - 9, w + 4, 12);
    ctx.fillStyle = color;
    ctx.textAlign = "left";
    ctx.fillText(text, left, y);
  };

  const hdim = (x1: number, x2: number, y: number, text: string) => {
    const a = S(x1);
    const b = S(x2);
    const yy = X(y);
    ctx.strokeStyle = t.mark;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(a + 1, yy);
    ctx.lineTo(b - 1, yy);
    ctx.moveTo(X(x1), yy - 4);
    ctx.lineTo(X(x1), yy + 4);
    ctx.moveTo(X(x2) - 1, yy - 4);
    ctx.lineTo(X(x2) - 1, yy + 4);
    ctx.stroke();
    label(text, (a + b) / 2, yy + 3.5, t.mark, "center");
  };

  const vdim = (x: number, y1: number, y2: number, text: string, side: "left" | "right" = "left") => {
    const a = S(y1);
    const b = S(y2);
    const xx = X(x);
    ctx.strokeStyle = t.mark;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(xx, a + 1);
    ctx.lineTo(xx, b - 1);
    ctx.moveTo(xx - 4, X(y1));
    ctx.lineTo(xx + 4, X(y1));
    ctx.moveTo(xx - 4, X(y2) - 1);
    ctx.lineTo(xx + 4, X(y2) - 1);
    ctx.stroke();
    if (side === "left") label(text, xx - 7, (a + b) / 2 + 3.5, t.mark, "right");
    else label(text, xx + 7, (a + b) / 2 + 3.5, t.mark, "left");
  };

  const n = (v: number) => String(Math.round(v));

  // the sheet and its content box
  const content: Rect = { x: m.pad.l, y: m.pad.t, w: m.w - m.pad.l - m.pad.r, h: m.h - m.pad.t - m.pad.b };
  ctx.lineWidth = 1;

  if (layers.spacing) {
    const pat = hatch(ctx, t.ink3, dpr);
    if (pat) {
      ctx.fillStyle = pat;
      // the sheet's padding
      ctx.beginPath();
      ctx.rect(0, 0, S(m.w), S(m.h));
      ctx.rect(S(content.x), S(content.y), S(content.w), S(content.h));
      ctx.fill("evenodd");
      // margins and the column gap
      for (const sp of m.spaces) ctx.fillRect(S(sp.rect.x), S(sp.rect.y), S(sp.rect.w), S(sp.rect.h));
      // padding inside bordered boxes (the card)
      for (const b of m.boxes) {
        if (!b.border || !(b.pad.t + b.pad.l)) continue;
        const i = b.border;
        ctx.beginPath();
        ctx.rect(S(b.rect.x + i), S(b.rect.y + i), S(b.rect.w - 2 * i), S(b.rect.h - 2 * i));
        ctx.rect(S(b.rect.x + i + b.pad.l), S(b.rect.y + i + b.pad.t), S(b.rect.w - 2 * i - b.pad.l - b.pad.r), S(b.rect.h - 2 * i - b.pad.t - b.pad.b));
        ctx.fill("evenodd");
      }
    }
  }

  ctx.strokeStyle = t.ruleStrong;
  ctx.beginPath();
  rect({ x: 0, y: 0, w: m.w, h: m.h });
  ctx.stroke();
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  rect(content);
  ctx.stroke();
  ctx.setLineDash([]);

  // line boxes and baselines
  for (const b of m.blocks) {
    const on = b.id === active;
    for (const l of b.lines) {
      if (layers.lines) {
        ctx.fillStyle = on ? t.markSoft : t.rule;
        ctx.fillRect(S(l.ink.x), S(l.ink.y), S(l.ink.w), S(l.ink.h));
        ctx.strokeStyle = on ? t.mark : t.ruleStrong;
        ctx.globalAlpha = on ? 0.6 : 1;
        ctx.beginPath();
        rect(l.box);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (layers.baselines) {
        ctx.strokeStyle = on ? t.mark : t.ink2;
        ctx.beginPath();
        ctx.moveTo(S(l.ink.x), X(l.baseline));
        ctx.lineTo(S(l.ink.x + l.ink.w), X(l.baseline));
        ctx.stroke();
      }
    }
  }

  // element boxes and their names
  if (layers.boxes) {
    for (const b of m.boxes) {
      if (!b.label) continue;
      ctx.strokeStyle = t.ink2;
      ctx.beginPath();
      rect(b.rect);
      ctx.stroke();
    }
    for (const b of m.boxes) {
      if (!b.label) continue;
      label(`${b.label.toUpperCase()} ${n(b.rect.w)}×${n(b.rect.h)}`, S(b.rect.x) + 2, S(b.rect.y) - 3, t.ink2);
    }
  }

  // dimensions, in the pencil
  if (layers.spacing) {
    hdim(0, m.pad.l, m.h / 2, n(m.pad.l));
    vdim(m.w - m.pad.r / 2, 0, m.pad.t, n(m.pad.t));
    for (const sp of m.spaces) {
      const r = sp.rect;
      if (sp.axis === "y" && r.h >= 6) vdim(r.x + r.w - 10, r.y, r.y + r.h, n(r.h));
    }
    // the columns and the gap, chained along the bottom padding
    const gap = m.spaces.find((sp) => sp.axis === "x");
    const cols = m.boxes.filter((b) => b.id.startsWith("col")).sort((a, b) => a.rect.x - b.rect.x);
    if (gap && cols.length === 2) {
      const y = m.h - m.pad.b / 2;
      hdim(cols[0]!.rect.x, cols[0]!.rect.x + cols[0]!.rect.w, y, n(cols[0]!.rect.w));
      hdim(gap.rect.x, gap.rect.x + gap.rect.w, y, n(gap.rect.w));
      hdim(cols[1]!.rect.x, cols[1]!.rect.x + cols[1]!.rect.w, y, n(cols[1]!.rect.w));
    }
  }

  // the block being edited: its line height
  const a = m.blocks.find((b) => b.id === active);
  const first = a?.lines[0];
  if (a && first) vdim(a.rect.x + a.rect.w - 4, first.box.y, first.box.y + first.box.h, `LH ${n(a.lh)}`);
}
