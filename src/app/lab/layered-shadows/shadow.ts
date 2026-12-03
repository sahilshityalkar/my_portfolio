/**
 * Layered shadows, computed: the layers themselves, the CSS that draws them,
 * and how dark each shadow is below the card's edge, from the definition of
 * box-shadow blur (a Gaussian whose standard deviation is half the blur
 * radius) and source-over compositing of the layers.
 */

export type Ease = "linear" | "quad" | "cubic" | "doubling";

export const easeOptions = [
  { value: "doubling", label: "Doubling (each layer twice the last)" },
  { value: "cubic", label: "Ease in, cubic" },
  { value: "quad", label: "Ease in, quadratic" },
  { value: "linear", label: "Linear" },
] as const satisfies readonly { value: Ease; label: string }[];

/** Where layer i of n sits on the curve, 0 to 1 (the last layer is always 1). */
export function ease(kind: Ease, i: number, n: number): number {
  const t = i / n;
  if (kind === "linear") return t;
  if (kind === "quad") return t * t;
  if (kind === "cubic") return t * t * t;
  return 2 ** (i - n);
}

export type Layer = { y: number; blur: number; alpha: number };

/** Round to what the CSS will say, so every number below is the one the browser draws. */
const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;

/**
 * The layers. Offset and blur follow the curve up to the largest; each layer
 * gets the same opacity, chosen so that where all of them overlap fully the
 * stack is as dark as one shadow of the given opacity: 1 - (1 - a)^n = opacity.
 */
export function layers(kind: Ease, n: number, y: number, blur: number, opacity: number): Layer[] {
  const a = r3(1 - (1 - opacity) ** (1 / n));
  return Array.from({ length: n }, (_, k) => {
    const e = ease(kind, k + 1, n);
    return { y: r2(y * e), blur: r2(blur * e), alpha: a };
  });
}

export const SHADOW_RGB = "28 27 25";
const px = (v: number) => (v === 0 ? "0" : `${v}px`);
export const shadowOf = (l: Layer) => `0 ${px(l.y)} ${px(l.blur)} rgb(${SHADOW_RGB} / ${l.alpha})`;

export function css(ls: Layer[]) {
  if (ls.length === 1) return `box-shadow: ${shadowOf(ls[0]!)};`;
  return `box-shadow:\n${ls.map((l) => `  ${shadowOf(l)}`).join(",\n")};`;
}

/** The error function, Abramowitz and Stegun 7.1.26 (error under 1.5e-7). */
function erf(x: number) {
  const s = Math.sign(x);
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const p = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  return s * (1 - p * Math.exp(-a * a));
}
/** The standard normal cumulative distribution. */
const Phi = (x: number) => 0.5 * (1 + erf(x / Math.SQRT2));

/**
 * How opaque one layer is at distance d below the card's bottom edge, on the
 * card's vertical centre line. The shadow is the card's own rectangle (w by h)
 * moved down by y and blurred; Gaussian blur of a rectangle is the product of
 * two blurred steps, one across and one down.
 */
export function layerAt(l: Layer, d: number, w: number, h: number) {
  if (l.blur <= 0) return d < l.y && d > l.y - h ? l.alpha : 0;
  const s = l.blur / 2;
  const across = Phi(w / 2 / s) - Phi(-w / 2 / s);
  // the shadow box spans from y - h to y, measured from the card's bottom edge
  const down = Phi((l.y - d) / s) - Phi((l.y - h - d) / s);
  return l.alpha * across * down;
}

/** Layers composited source-over: what shows through is the product of what each lets through. */
export function stackAt(ls: Layer[], d: number, w: number, h: number) {
  let through = 1;
  for (const l of ls) through *= 1 - layerAt(l, d, w, h);
  return 1 - through;
}

/** The first distance below the edge at which the shadow falls under `level`. */
export function reach(f: (d: number) => number, level: number, max = 2000) {
  if (f(0) < level) return 0;
  let lo = 0;
  let hi = 1;
  while (f(hi) >= level && hi < max) hi *= 2;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) >= level) lo = mid;
    else hi = mid;
  }
  return hi;
}
