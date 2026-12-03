/**
 * The arithmetic of view(): for a subject in a vertical scroller, the scroll
 * offsets at which a named animation-range starts (0%) and ends (100%). This
 * is the JavaScript fallback, and the plot, in one place. Offsets are in
 * CSS px of scrollTop; `top` is the subject's border-box top measured from
 * the scrollport's top at scrollTop 0, `size` its height, `port` the
 * scrollport's height. Subjects here are always shorter than the scrollport.
 */

export type Range = "cover" | "contain" | "entry" | "exit";

export function span(range: Range, top: number, size: number, port: number): [number, number] {
  switch (range) {
    case "cover": // first edge enters at the bottom until the last edge leaves at the top
      return [top - port, top + size];
    case "contain": // fully inside: bottom edge reaches the scrollport's bottom until top edge reaches its top
      return [top + size - port, top];
    case "entry": // from cover 0% to contain 0%
      return [top - port, top + size - port];
    case "exit": // from contain 100% to cover 100%
      return [top, top + size];
  }
}

/** Progress, 0 to 1, at a scroll offset: linear between the span's ends, held outside them (fill: both). */
export function progress(at: number, [a, b]: [number, number]) {
  if (b <= a) return at >= b ? 1 : 0;
  return Math.min(1, Math.max(0, (at - a) / (b - a)));
}
