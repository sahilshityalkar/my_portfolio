/**
 * The placement rules, as pure arithmetic on rectangles: put the tooltip on
 * the preferred side, flip to the opposite side when the preferred one runs
 * out of room, then shift along the edge to stay inside, but never so far
 * that the arrow loses the anchor.
 */

export type Side = "top" | "right" | "bottom" | "left";
export type Rect = { x: number; y: number; w: number; h: number };
export type Overflow = Record<Side, number>;

export const opposite: Record<Side, Side> = { top: "bottom", bottom: "top", left: "right", right: "left" };
export const vertical = (s: Side) => s === "top" || s === "bottom";

export type Input = {
  /** The bounding box's size; its origin is 0, 0. */
  box: { w: number; h: number };
  /** Inset from the box's edges that the tooltip should keep clear of. */
  padding: number;
  anchor: Rect;
  tip: { w: number; h: number };
  side: Side;
  /** Gap between anchor and tooltip. */
  offset: number;
  flip: boolean;
  shift: boolean;
  /** The arrow keeps at least this far from the tooltip's corners. */
  arrowPad: number;
};

export type Placement = {
  preferred: Rect;
  preferredOverflow: Overflow;
  /** The opposite side, when flip tried it. */
  tried: { side: Side; rect: Rect; overflow: Overflow } | null;
  side: Side;
  flipped: boolean;
  /** Placed on the chosen side, before shifting. */
  unshifted: Rect;
  final: Rect;
  /** How far shift moved it along the edge (x for top and bottom, y for left and right). */
  shiftBy: number;
  /** True when keeping the arrow on the anchor stopped the shift short. */
  limited: boolean;
  /** The arrow's centre, measured along the tooltip's edge from its start. */
  arrow: number;
  finalOverflow: Overflow;
};

/** The tooltip's rectangle on one side of the anchor, centred on it. */
export function coords(side: Side, a: Rect, tip: { w: number; h: number }, offset: number): Rect {
  const cx = a.x + a.w / 2 - tip.w / 2;
  const cy = a.y + a.h / 2 - tip.h / 2;
  if (side === "top") return { x: cx, y: a.y - offset - tip.h, ...tip };
  if (side === "bottom") return { x: cx, y: a.y + a.h + offset, ...tip };
  if (side === "left") return { x: a.x - offset - tip.w, y: cy, ...tip };
  return { x: a.x + a.w + offset, y: cy, ...tip };
}

/** How far each edge of `r` pokes past the padded box; positive means outside. */
export function overflow(r: Rect, box: { w: number; h: number }, p: number): Overflow {
  return { top: p - r.y, left: p - r.x, bottom: r.y + r.h - (box.h - p), right: r.x + r.w - (box.w - p) };
}

export function place(i: Input): Placement {
  const { box, padding: p, anchor: a, tip, offset } = i;
  const preferred = coords(i.side, a, tip, offset);
  const preferredOverflow = overflow(preferred, box, p);

  // flip: only the main axis decides; the cross axis is shift's job
  let side = i.side;
  let tried: Placement["tried"] = null;
  if (i.flip && preferredOverflow[i.side] > 0) {
    const o = opposite[i.side];
    const rect = coords(o, a, tip, offset);
    const ov = overflow(rect, box, p);
    tried = { side: o, rect, overflow: ov };
    // the opposite side fits, or at least overflows less: take it
    if (ov[o] < preferredOverflow[i.side]) side = o;
  }
  const unshifted = side === i.side ? preferred : tried!.rect;

  // shift: slide along the edge into the padded box, then limit so the arrow still meets the anchor
  let final = unshifted;
  let shiftBy = 0;
  let limited = false;
  if (i.shift) {
    const v = vertical(side);
    const pos = v ? unshifted.x : unshifted.y;
    const len = v ? tip.w : tip.h;
    const room = v ? box.w : box.h;
    const lo = p;
    const hi = Math.max(lo, room - p - len);
    const inside = Math.min(hi, Math.max(lo, pos));
    const centre = v ? a.x + a.w / 2 : a.y + a.h / 2;
    const limitLo = centre - len + i.arrowPad;
    const limitHi = centre - i.arrowPad;
    const kept = Math.min(limitHi, Math.max(limitLo, inside));
    limited = Math.abs(kept - inside) > 0.01;
    shiftBy = kept - pos;
    final = v ? { ...unshifted, x: kept } : { ...unshifted, y: kept };
  }

  const v = vertical(side);
  const centre = v ? a.x + a.w / 2 - final.x : a.y + a.h / 2 - final.y;
  const len = v ? tip.w : tip.h;
  const arrow = Math.min(len - i.arrowPad, Math.max(i.arrowPad, centre));

  return {
    preferred,
    preferredOverflow,
    tried,
    side,
    flipped: side !== i.side,
    unshifted,
    final,
    shiftBy,
    limited,
    arrow,
    finalOverflow: overflow(final, box, p),
  };
}

/** The parts of `r` outside the padded box, as up to four strips. */
export function outsideStrips(r: Rect, box: { w: number; h: number }, p: number): Rect[] {
  const out: Rect[] = [];
  const L = p;
  const T = p;
  const R = box.w - p;
  const B = box.h - p;
  if (r.y < T) out.push({ x: r.x, y: r.y, w: r.w, h: Math.min(r.h, T - r.y) });
  if (r.y + r.h > B) {
    const y = Math.max(r.y, B);
    out.push({ x: r.x, y, w: r.w, h: r.y + r.h - y });
  }
  const y0 = Math.max(r.y, T);
  const y1 = Math.min(r.y + r.h, B);
  if (y1 > y0) {
    if (r.x < L) out.push({ x: r.x, y: y0, w: Math.min(r.w, L - r.x), h: y1 - y0 });
    if (r.x + r.w > R) {
      const x = Math.max(r.x, R);
      out.push({ x, y: y0, w: r.x + r.w - x, h: y1 - y0 });
    }
  }
  return out.filter((s) => s.w > 0.5 && s.h > 0.5);
}
