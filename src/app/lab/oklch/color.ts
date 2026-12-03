/**
 * OKLCH to sRGB and Display P3, written out: OKLab to linear sRGB with
 * Björn Ottosson's matrices, linear sRGB to linear P3 through CIE XYZ (D65)
 * with the matrices from CSS Color 4, and the sRGB transfer curve, which P3
 * shares. A colour is inside a gamut when all three linear channels lie in
 * 0 to 1.
 */

export type Vec3 = [number, number, number];
export type Gamut = "srgb" | "p3";

// Below zero the tolerance must be tiny: near black every channel is about
// L cubed, so a loose one would let large chromas pass as "in gamut".
const LOW = 1e-9;
const HIGH = 1e-6;

/** OKLCH (L 0 to 1, C, H in degrees) to linear sRGB, unclamped. */
export function oklchToLinearSrgb(L: number, C: number, H: number): Vec3 {
  const h = (H * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** Linear sRGB to OKLCH: the inverse, for reading back a clipped colour. */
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

const mul = (m: number[][], v: Vec3): Vec3 => [
  m[0]![0]! * v[0] + m[0]![1]! * v[1] + m[0]![2]! * v[2],
  m[1]![0]! * v[0] + m[1]![1]! * v[1] + m[1]![2]! * v[2],
  m[2]![0]! * v[0] + m[2]![1]! * v[1] + m[2]![2]! * v[2],
];

const SRGB_TO_XYZ = [
  [0.41239079926595934, 0.357584339383878, 0.1804807884018343],
  [0.21263900587151027, 0.715168678767756, 0.07219231536073371],
  [0.01933081871559182, 0.11919477979462598, 0.9505321522496607],
];
const XYZ_TO_P3 = [
  [2.493496911941425, -0.9313836179191239, -0.40271078445071684],
  [-0.8294889695615747, 1.7626640603183463, 0.023624685841943577],
  [0.03584583024378447, -0.07617238926804182, 0.9568845240076872],
];
// linear sRGB straight to linear P3, composed once
const SRGB_TO_P3 = XYZ_TO_P3.map((row) => [0, 1, 2].map((j) => row.reduce((s, v, k) => s + v * SRGB_TO_XYZ[k]![j]!, 0)));

export const linearSrgbToLinearP3 = (v: Vec3) => mul(SRGB_TO_P3, v);

export function linear(L: number, C: number, H: number, gamut: Gamut): Vec3 {
  const s = oklchToLinearSrgb(L, C, H);
  return gamut === "srgb" ? s : linearSrgbToLinearP3(s);
}

export const inside = (v: Vec3) => v.every((c) => c >= -LOW && c <= 1 + HIGH);

export function inGamut(L: number, C: number, H: number, gamut: Gamut) {
  return inside(linear(L, C, H, gamut));
}

/** The largest chroma at this lightness and hue that the gamut holds, by bisection. */
export function maxChroma(L: number, H: number, gamut: Gamut, hi = 0.5) {
  if (L <= 0 || L >= 1) return 0;
  let lo = 0;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (inGamut(L, mid, H, gamut)) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** The cusp: the lightness where the gamut reaches furthest in chroma at this hue. */
export function cusp(H: number, gamut: Gamut) {
  let best = { L: 0, C: 0 };
  for (let i = 1; i < 200; i++) {
    const L = i / 200;
    const C = maxChroma(L, H, gamut);
    if (C > best.C) best = { L, C };
  }
  // refine around the coarse peak
  for (let i = -10; i <= 10; i++) {
    const L = best.L + i / 2000;
    const C = maxChroma(L, H, gamut);
    if (C > best.C) best = { L, C };
  }
  return best;
}

/** The sRGB and P3 transfer curve: linear light to the encoded 0 to 1 value. */
export function encode(c: number) {
  const a = Math.abs(c);
  const e = a <= 0.0031308 ? 12.92 * a : 1.055 * Math.pow(a, 1 / 2.4) - 0.055;
  return Math.sign(c) * e;
}

export const clip01 = (c: number) => Math.min(1, Math.max(0, c));

/** Encoded channels, each clipped to 0 to 1: what a per-channel clip produces. */
export function clipped(v: Vec3): Vec3 {
  return [clip01(encode(v[0])), clip01(encode(v[1])), clip01(encode(v[2]))];
}

export function hex(rgb: Vec3) {
  return "#" + rgb.map((c) => Math.round(clip01(c) * 255).toString(16).padStart(2, "0")).join("");
}

/** The colour clipped channel by channel into sRGB, read back as OKLCH. */
export function clipToSrgb(L: number, C: number, H: number) {
  const enc = clipped(oklchToLinearSrgb(L, C, H));
  const lin = enc.map((c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))) as Vec3;
  return { rgb: enc, lch: linearSrgbToOklch(lin) };
}

/** Distance in OKLab between two OKLCH colours (deltaE OK). */
export function deltaE(a: Vec3, b: Vec3) {
  const ab = (c: Vec3) => [c[0], c[1] * Math.cos((c[2] * Math.PI) / 180), c[1] * Math.sin((c[2] * Math.PI) / 180)];
  const [l1, a1, b1] = ab(a);
  const [l2, a2, b2] = ab(b);
  return Math.hypot(l1! - l2!, a1! - a2!, b1! - b2!);
}

/** Signed hue difference b minus a in degrees, in -180 to 180. */
export function hueShift(a: number, b: number) {
  return ((((b - a) % 360) + 540) % 360) - 180;
}
