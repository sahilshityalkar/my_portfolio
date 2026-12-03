/**
 * Reads the sample layout back from the DOM: the sheet's padding, every
 * marked box (data-box), the spaces between stacked boxes, and for every
 * text block (data-block) its lines, from Range client rects. All numbers
 * are in CSS pixels relative to the sheet's border box.
 */

export type Rect = { x: number; y: number; w: number; h: number };
export type Edges = { t: number; r: number; b: number; l: number };

export type Line = {
  /** The line box: the block's full width, one line height tall. */
  box: Rect;
  /** The text's content area on this line (what Range.getClientRects returns, merged). */
  ink: Rect;
  baseline: number;
};

export type Block = { id: string; label: string; rect: Rect; lh: number; fs: number; lines: Line[] };
export type Box = { id: string; label: string; rect: Rect; pad: Edges; border: number };
/** An empty space between two stacked boxes, or between the columns. */
export type Space = { rect: Rect; axis: "x" | "y" };

export type Model = {
  w: number;
  h: number;
  pad: Edges;
  boxes: Box[];
  blocks: Block[];
  spaces: Space[];
  ms: number;
};

const descentShare = new Map<string, number>();
let probe: CanvasRenderingContext2D | null = null;

/** The descent as a share of ascent plus descent, for a font, from canvas text metrics. */
function descentOf(font: string) {
  const hit = descentShare.get(font);
  if (hit !== undefined) return hit;
  probe ??= document.createElement("canvas").getContext("2d");
  let share = 0.22;
  if (probe) {
    probe.font = font;
    const m = probe.measureText("Hxg");
    const a = m.fontBoundingBoxAscent;
    const d = m.fontBoundingBoxDescent;
    if (a > 0 && d >= 0) share = d / (a + d);
  }
  descentShare.set(font, share);
  return share;
}

const px = (v: string) => parseFloat(v) || 0;

function rel(r: DOMRect, o: DOMRect): Rect {
  return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height };
}

/** Merge text rects that share a line (their vertical extents overlap by more than half). */
function groupLines(rects: Rect[]): Rect[] {
  const lines: Rect[] = [];
  for (const r of [...rects].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const hit = lines.find((l) => {
      const overlap = Math.min(l.y + l.h, r.y + r.h) - Math.max(l.y, r.y);
      return overlap > Math.min(l.h, r.h) / 2;
    });
    if (!hit) {
      lines.push({ ...r });
      continue;
    }
    const x1 = Math.min(hit.x, r.x);
    const y1 = Math.min(hit.y, r.y);
    const x2 = Math.max(hit.x + hit.w, r.x + r.w);
    const y2 = Math.max(hit.y + hit.h, r.y + r.h);
    Object.assign(hit, { x: x1, y: y1, w: x2 - x1, h: y2 - y1 });
  }
  return lines;
}

export function measure(sheet: HTMLElement, range: Range): Model {
  const t0 = performance.now();
  const o = sheet.getBoundingClientRect();
  const cs = getComputedStyle(sheet);
  const bw = px(cs.borderLeftWidth);
  const pad: Edges = {
    t: px(cs.paddingTop) + bw,
    r: px(cs.paddingRight) + bw,
    b: px(cs.paddingBottom) + bw,
    l: px(cs.paddingLeft) + bw,
  };

  const boxes: Box[] = [...sheet.querySelectorAll<HTMLElement>("[data-box]")].map((el) => {
    const s = getComputedStyle(el);
    return {
      id: el.dataset.box ?? "",
      label: el.dataset.label ?? "",
      rect: rel(el.getBoundingClientRect(), o),
      pad: { t: px(s.paddingTop), r: px(s.paddingRight), b: px(s.paddingBottom), l: px(s.paddingLeft) },
      border: px(s.borderTopWidth),
    };
  });

  const blocks: Block[] = [...sheet.querySelectorAll<HTMLElement>("[data-block]")].map((el) => {
    const s = getComputedStyle(el);
    const rect = rel(el.getBoundingClientRect(), o);
    const fs = px(s.fontSize);
    const lh = s.lineHeight === "normal" ? fs * 1.2 : px(s.lineHeight);
    const share = descentOf(`${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`);
    const rects: Rect[] = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.textContent) continue;
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) if (r.width > 0.5 && r.height > 0.5) rects.push(rel(r, o));
    }
    const lines: Line[] = groupLines(rects).map((raw) => {
      // a line's fragment includes the space it broke at, which hangs past the block's edge; trim it there
      const right = Math.min(raw.x + raw.w, rect.x + rect.w);
      const ink = { ...raw, w: Math.max(0, right - raw.x) };
      const half = (lh - ink.h) / 2;
      return {
        ink,
        box: { x: rect.x, y: ink.y - half, w: rect.w, h: lh },
        baseline: ink.y + ink.h - ink.h * share,
      };
    });
    return { id: el.dataset.block ?? "", label: el.dataset.label ?? "", rect, lh, fs, lines };
  });

  // the spaces between children stacked in the same parent, and between grid columns
  const spaces: Space[] = [];
  for (const parent of [sheet, ...sheet.querySelectorAll<HTMLElement>("[data-box]")]) {
    const kids = [...parent.children].filter((k): k is HTMLElement => k instanceof HTMLElement && k.matches("[data-box], [data-block]"));
    if (kids.length < 2) continue;
    const pr = rel(parent.getBoundingClientRect(), o);
    const rs = kids.map((k) => rel(k.getBoundingClientRect(), o));
    const row = getComputedStyle(parent).display === "grid" && rs.every((r) => Math.abs(r.y - rs[0]!.y) < 1);
    for (let i = 1; i < rs.length; i++) {
      const a = rs[i - 1]!;
      const b = rs[i]!;
      if (row) {
        const g = b.x - (a.x + a.w);
        if (g > 0.5) spaces.push({ axis: "x", rect: { x: a.x + a.w, y: pr.y, w: g, h: pr.h } });
      } else {
        const g = b.y - (a.y + a.h);
        const x = Math.min(a.x, b.x);
        if (g > 0.5) spaces.push({ axis: "y", rect: { x, y: a.y + a.h, w: Math.max(a.x + a.w, b.x + b.w) - x, h: g } });
      }
    }
  }

  return { w: o.width, h: o.height, pad, boxes, blocks, spaces, ms: performance.now() - t0 };
}
