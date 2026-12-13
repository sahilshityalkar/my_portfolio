/**
 * The view arithmetic, with nothing from React or the DOM in it: screen =
 * world × k + t, zooming about a point, and finding the drawing again when
 * it is off screen. Tested in tests/lab-logic.test.ts.
 */
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** screen = world × k + t, the same k on both axes. */
export type View = { k: number; tx: number; ty: number };
export type Pt = { x: number; y: number };
/** One zoom step, kept so its arithmetic can be shown. */
export type Step = { p: Pt; k: number; k2: number; t: Pt; t2: Pt; how: string };

export const KMIN = 0.01;
export const KMAX = 200000;
export const KEY_ZOOM = 1.25;
export const PAN = 40;

/**
 * Sample drawing: squares of side 1000, 100, 10, 1, 0.1 and 0.01 world
 * units, each set inside the one before, so there is always something
 * smaller to zoom into.
 */
export const SQUARES = (() => {
  const out: { x: number; y: number; s: number }[] = [];
  let x = 0;
  let y = 0;
  let s = 1000;
  for (let n = 0; n < 6; n++) {
    out.push({ x, y, s });
    x += s * 0.62;
    y += s * 0.56;
    s /= 10;
  }
  return out;
})();

export const fit = (size: { w: number; h: number }): View => {
  const k = (Math.min(size.w, size.h) * 0.78) / 1000;
  return { k, tx: size.w / 2 - 500 * k, ty: size.h / 2 - 500 * k };
};

/** Zoom by f about the screen point p: the world point under p stays under p. */
export function zoomAt(v: View, p: Pt, f: number): View {
  const k2 = clamp(v.k * f, KMIN, KMAX);
  const r = k2 / v.k;
  return { k: k2, tx: p.x - (p.x - v.tx) * r, ty: p.y - (p.y - v.ty) * r };
}

/**
 * The first square the view is not inside, when none of it is on screen: the
 * way back after a pan or a zoom into empty board. Null while it is in view.
 */
export function lostSquare(v: View, w: number, h: number) {
  const x0 = -v.tx / v.k;
  const y0 = -v.ty / v.k;
  const x1 = (w - v.tx) / v.k;
  const y1 = (h - v.ty) / v.k;
  const q = SQUARES.find(
    (q) => !(q.x <= x0 && q.y <= y0 && q.x + q.s >= x1 && q.y + q.s >= y1),
  );
  if (!q) return null;
  const meets = q.x < x1 && q.y < y1 && q.x + q.s > x0 && q.y + q.s > y0;
  if (meets) return null;
  const cx = (q.x + q.s / 2) * v.k + v.tx;
  const cy = (q.y + q.s / 2) * v.k + v.ty;
  const dir = [
    cy < 0 ? "up" : cy > h ? "down" : "",
    cx < 0 ? "left" : cx > w ? "right" : "",
  ]
    .filter(Boolean)
    .join(" and ");
  return { q, cx, cy, dir };
}

export const toWorld = (v: View, p: Pt): Pt => ({
  x: (p.x - v.tx) / v.k,
  y: (p.y - v.ty) / v.k,
});
