/**
 * The same arithmetic the observer does, done by hand from the layout, so the
 * page can draw the ratio for every scroll offset and set the observer's
 * reports beside it. Coordinates are CSS pixels in the scroller's content,
 * measured from its top edge.
 */

export type Target = { top: number; h: number };
export type Geo = { port: number; content: number; targets: Target[] };

/** The root intersection rectangle, top and bottom, for a scroll offset and a vertical rootMargin. */
export function rootSpan(scrollTop: number, port: number, margin: number): [number, number] {
  const a = scrollTop - margin;
  const b = scrollTop + port + margin;
  return b > a ? [a, b] : [(a + b) / 2, (a + b) / 2];
}

/** The visible part of a target over its whole area: its intersection ratio. Targets span the root's full width. */
export function ratioOf(t: Target, span: [number, number]): number {
  const overlap = Math.min(t.top + t.h, span[1]) - Math.max(t.top, span[0]);
  return t.h > 0 ? Math.max(0, overlap) / t.h : 0;
}

/** The largest ratio a target can reach: a target taller than the root never reaches 1. */
export const capOf = (t: Target, port: number, margin: number) => Math.min(1, Math.max(0, port + 2 * margin) / t.h);

/**
 * Which threshold a report answers: of the thresholds between the previous
 * ratio and this one, the one nearest this one. Threshold 0 is crossed when
 * isIntersecting flips. Null when none was crossed.
 */
export function crossedAt(prev: number, next: number, wasIn: boolean, isIn: boolean, thresholds: number[]): number | null {
  const hit = thresholds.filter((t) => (t === 0 ? wasIn !== isIn : prev < t !== next < t));
  if (!hit.length) return null;
  return hit.reduce((best, t) => (Math.abs(t - next) < Math.abs(best - next) ? t : best));
}
