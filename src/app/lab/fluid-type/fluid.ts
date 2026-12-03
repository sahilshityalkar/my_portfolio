/**
 * The arithmetic of a fluid clamp(): a straight line through two points,
 * (smallest viewport, smallest size) and (largest viewport, largest size),
 * written as a rem intercept plus a vw slope, then held between the two sizes.
 */

export const REM = 16; // px in one rem, the browser default the CSS assumes

export type Spec = { minS: number; maxS: number; minV: number; maxV: number };

/** A number to at most four decimals, trailing zeros dropped. */
export const n4 = (v: number) => String(Number(v.toFixed(4)) || 0);

export type Fluid = {
  /** px of size per px of viewport */
  m: number;
  /** px of size at a 0 px viewport: the rem term */
  b: number;
  lo: number;
  hi: number;
  /** the middle argument of clamp(), as written in the CSS */
  preferred: string;
  css: string;
  /** the size in px at a viewport of x px */
  at: (x: number) => number;
  /** the same clamp() with 1vw replaced by a simulated viewport's 1vw in px */
  sim: (viewport: number) => string;
};

export function fluid(s: Spec): Fluid {
  const m = (s.maxS - s.minS) / (s.maxV - s.minV);
  const b = s.minS - m * s.minV;
  const lo = Math.min(s.minS, s.maxS);
  const hi = Math.max(s.minS, s.maxS);
  const rem = n4(Math.abs(b) / REM);
  const vw = n4(Math.abs(m * 100));
  const flat = m === 0;
  const preferred = flat
    ? `${n4(b / REM)}rem`
    : m > 0
      ? b >= 0
        ? `${rem}rem + ${vw}vw`
        : `${vw}vw - ${rem}rem`
      : `${rem}rem - ${vw}vw`;
  const loR = `${n4(lo / REM)}rem`;
  const hiR = `${n4(hi / REM)}rem`;
  const css = flat ? `font-size: ${loR};` : `font-size: clamp(${loR}, ${preferred}, ${hiR});`;
  const at = (x: number) => Math.min(hi, Math.max(lo, b + m * x));
  // the signed terms of the CSS, rounded as the CSS rounds them
  const bR = Number((b / REM).toFixed(4));
  const mV = Number((m * 100).toFixed(4));
  const sim = (viewport: number) =>
    flat ? loR : `clamp(${loR}, calc(${bR}rem + ${mV} * ${viewport / 100}px), ${hiR})`;
  return { m, b, lo, hi, preferred, css, at, sim };
}
