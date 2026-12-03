/**
 * A tonal ramp in OKLCH, written out. The hue stays fixed, the lightness of
 * the ten steps is spread between a lightest and a darkest value, and the
 * chroma of each step follows a rule bounded by the sRGB gamut at that
 * lightness, so no step is clipped channel by channel (which would shift its
 * hue). Contrast is WCAG 2's, measured on the 8-bit sRGB value each step is
 * finally written as.
 */

export type Vec3 = [number, number, number];
export type Gamut = "srgb" | "p3";
export type ChromaRule = "share" | "hold";
export type Spacing = "lightness" | "contrast";

export const NAMES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900] as const;

/** OKLCH (L 0 to 1, C, H in degrees) to linear sRGB, unclamped (Ottosson's matrices). */
export function oklchToLinearSrgb(L: number, C: number, H: number): Vec3 {
  const h = (H * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** Linear sRGB to OKLCH. */
export function linearSrgbToOklch([r, g, b]: Vec3): Vec3 {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const C = Math.hypot(A, B);
  const H = ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360;
  return [L, C, H];
}

// linear sRGB to linear Display P3, through CIE XYZ (D65), matrices from CSS Color 4
const SRGB_TO_P3 = [
  [0.8224621209, 0.1775378791, 0],
  [0.0331941989, 0.9668058011, 0],
  [0.0170826307, 0.0723974407, 0.9105199286],
];
const toP3 = (v: Vec3): Vec3 => SRGB_TO_P3.map((r) => r[0]! * v[0] + r[1]! * v[1] + r[2]! * v[2]) as Vec3;

const inside = (v: Vec3) => v.every((c) => c >= -1e-9 && c <= 1 + 1e-6);

export function inGamut(L: number, C: number, H: number, gamut: Gamut = "srgb") {
  const s = oklchToLinearSrgb(L, C, H);
  return inside(gamut === "srgb" ? s : toP3(s));
}

/** The largest chroma the gamut holds at this lightness and hue, by bisection. */
export function maxChroma(L: number, H: number, gamut: Gamut = "srgb") {
  if (L <= 0 || L >= 1) return 0;
  let lo = 0;
  let hi = 0.5;
  for (let i = 0; i < 26; i++) {
    const mid = (lo + hi) / 2;
    if (inGamut(L, mid, H, gamut)) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** The sRGB transfer curve and its inverse. */
export const encode = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
export const decode = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

/** 8-bit sRGB channels, 0 to 255. */
export function toRgb8(L: number, C: number, H: number): Vec3 {
  return oklchToLinearSrgb(L, C, H).map((c) => Math.round(Math.min(1, Math.max(0, encode(c))) * 255)) as Vec3;
}

export const hex = (rgb: Vec3) => "#" + rgb.map((c) => c.toString(16).padStart(2, "0")).join("");

export function rgb8ToOklch(rgb: Vec3): Vec3 {
  return linearSrgbToOklch(rgb.map((c) => decode(c / 255)) as Vec3);
}

/** WCAG 2 relative luminance of an 8-bit sRGB colour. */
export function luminance([r, g, b]: Vec3) {
  return 0.2126 * decode(r / 255) + 0.7152 * decode(g / 255) + 0.0722 * decode(b / 255);
}

/** WCAG 2 contrast ratio of two luminances, 1 to 21. */
export const ratio = (ya: number, yb: number) => (Math.max(ya, yb) + 0.05) / (Math.min(ya, yb) + 0.05);

/** Below this chroma the base is treated as a grey: its hue means nothing. */
export const GREY = 0.004;

export type RampInput = {
  base: Vec3; // OKLCH
  lightest: number; // L of step 50
  darkest: number; // L of step 900
  rule: ChromaRule;
  spacing: Spacing;
};

export type Step = {
  name: number;
  L: number; // rounded to 0.1%, as written
  C: number; // floored to 3 decimals, as written
  H: number; // rounded to 0.1 degree, as written
  rgb: Vec3;
  hex: string;
  Y: number; // WCAG relative luminance
  limited: boolean; // the gamut, not the rule, set its chroma
};

/** The share of the gamut's chroma the base uses at its own lightness (1 when it sits on the edge or beyond). */
export function baseShare(base: Vec3) {
  const [L, C, H] = base;
  if (C < GREY) return 0;
  const m = maxChroma(L, H);
  return m <= 0 ? 0 : Math.min(1, C / m);
}

/** The chroma the rule asks for at lightness L, before the gamut has its say. */
export function ruleChroma(L: number, input: RampInput, share = baseShare(input.base)) {
  const [, C, H] = input.base;
  if (C < GREY) return 0;
  return input.rule === "hold" ? C : share * maxChroma(L, H);
}

function chromaAt(L: number, input: RampInput, share: number) {
  const H = input.base[2];
  const want = ruleChroma(L, input, share);
  const max = maxChroma(L, H);
  return { C: Math.min(want, max), limited: want > max + 5e-4 };
}

/** Luminance of the unrounded step at L, for solving the even contrast spacing. */
function lumAt(L: number, input: RampInput, share: number) {
  const { C } = chromaAt(L, input, share);
  const [r, g, b] = oklchToLinearSrgb(L, C, input.base[2]).map((c) => Math.min(1, Math.max(0, c)));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** The ten lightness values: even in L, or chosen so neighbours have equal contrast ratios. */
export function lightnesses(input: RampInput, share = baseShare(input.base)) {
  const n = NAMES.length - 1;
  const { lightest: top, darkest: bottom } = input;
  if (input.spacing === "lightness") return NAMES.map((_, i) => top + ((bottom - top) * i) / n);
  // log(Y + 0.05) evenly spaced, so (Y_i + 0.05) / (Y_i+1 + 0.05) is the same for every neighbour
  const a = Math.log(lumAt(top, input, share) + 0.05);
  const b = Math.log(lumAt(bottom, input, share) + 0.05);
  return NAMES.map((_, i) => {
    if (i === 0) return top;
    if (i === n) return bottom;
    const target = Math.exp(a + ((b - a) * i) / n) - 0.05;
    let lo = bottom;
    let hi = top;
    for (let k = 0; k < 40; k++) {
      const mid = (lo + hi) / 2;
      if (lumAt(mid, input, share) > target) hi = mid;
      else lo = mid;
    }
    return (lo + hi) / 2;
  });
}

/** The ramp, every value rounded the way the CSS writes it and kept inside sRGB after rounding. */
export function buildRamp(input: RampInput): Step[] {
  const share = baseShare(input.base);
  const grey = input.base[1] < GREY;
  const H = grey ? 0 : Math.round(input.base[2] * 10) / 10;
  return lightnesses(input, share).map((rawL, i) => {
    const L = Math.round(rawL * 1000) / 1000;
    const { C: rawC, limited } = chromaAt(L, input, share);
    let C = grey ? 0 : Math.floor(rawC * 1000) / 1000;
    while (C > 0 && !inGamut(L, C, H)) C = Math.round((C - 0.001) * 1000) / 1000;
    const rgb = toRgb8(L, C, H);
    return { name: NAMES[i]!, L, C, H, rgb, hex: hex(rgb), Y: luminance(rgb), limited };
  });
}

/** Contrast of every pair, [i][j]. */
export const matrix = (steps: Step[]) => steps.map((a) => steps.map((b) => ratio(a.Y, b.Y)));

/**
 * The smallest distance in steps k such that every pair k or more steps apart
 * reaches the threshold; null when even the two ends fall short.
 */
export function stepsApart(m: number[][], threshold: number) {
  const n = m.length;
  for (let k = 1; k < n; k++) {
    let ok = true;
    for (let i = 0; i < n && ok; i++) for (let j = i + k; j < n && ok; j++) if (m[i]![j]! < threshold) ok = false;
    if (ok) return k;
  }
  return null;
}

/** Write a step as CSS: oklch() with L as a percentage. */
export const oklchCss = (s: Step) => `oklch(${(s.L * 100).toFixed(1)}% ${s.C.toFixed(3)} ${s.H.toFixed(1)})`;

/** A ratio cut, never rounded up: 4.49 is shown as 4.4, since it does not reach 4.5. */
export const cut = (r: number) => (r >= 10 ? String(Math.floor(r)) : (Math.floor(r * 10) / 10).toFixed(1));

/** Parse #rgb, #rrggbb or oklch(L C H) directly; null for anything else. */
export function parseDirect(s: string): Vec3 | null {
  const v = s.trim().toLowerCase();
  const h = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/.exec(v);
  if (h) {
    const d = h[1]!.length === 3 ? h[1]!.replace(/./g, "$&$&") : h[1]!;
    return rgb8ToOklch([0, 2, 4].map((k) => parseInt(d.slice(k, k + 2), 16)) as Vec3);
  }
  const o = /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)(?:deg)?\s*\)$/.exec(v);
  if (o) {
    const L = Number(o[1]) / (o[2] ? 100 : 1);
    const C = Number(o[3]);
    const H = Number(o[4]) % 360;
    if ([L, C, H].every(Number.isFinite) && L >= 0 && L <= 1 && C <= 0.5) return [L, C, H];
  }
  return null;
}
