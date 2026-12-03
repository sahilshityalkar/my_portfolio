/**
 * Rubber banding: how far a sheet moves when the pointer has pulled it x
 * pixels past its edge. d is the panel's size along the drag, c the
 * constant. The curve starts with slope c and never reaches d.
 */

/** Sheet offset for a pointer offset x (signed, px). */
export function band(x: number, d: number, c: number) {
  const a = Math.abs(x);
  return Math.sign(x) * (1 - 1 / ((a * c) / d + 1)) * d;
}

/** The pointer offset that produces sheet offset y: the inverse of band, so a moving sheet can be picked up without a jump. */
export function unband(y: number, d: number, c: number) {
  const a = Math.min(Math.abs(y), d * 0.999999);
  return Math.sign(y) * (d / c) * (a / (d - a));
}

/** How far the sheet moves for the next pointer pixel at x: the curve's slope. */
export function slope(x: number, d: number, c: number) {
  const k = (Math.abs(x) * c) / d + 1;
  return c / (k * k);
}
