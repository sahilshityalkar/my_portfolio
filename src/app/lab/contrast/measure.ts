/**
 * The two contrast measures, written out. WCAG 2 is a ratio of relative
 * luminances and ignores which colour is the text. APCA (0.0.98G-4g, the
 * constants of the W3C silver draft era) estimates perceived lightness
 * contrast, Lc, and its sign says which way round the colours are.
 */

export type RGB = [number, number, number]; // 0 to 255, opaque sRGB

/** WCAG 2 relative luminance. */
export function luminance([r, g, b]: RGB) {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG 2 contrast ratio, 1 to 21. The same either way round. */
export function wcagRatio(a: RGB, b: RGB) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** APCA's screen luminance: a plain 2.4 power curve, then a soft clamp near black. */
export function apcaY([r, g, b]: RGB) {
  const y = 0.2126729 * Math.pow(r / 255, 2.4) + 0.7151522 * Math.pow(g / 255, 2.4) + 0.072175 * Math.pow(b / 255, 2.4);
  return y > 0.022 ? y : y + Math.pow(0.022 - y, 1.414);
}

/**
 * APCA lightness contrast Lc, about -108 to 106. Positive: dark text on a
 * light background. Negative: light text on a dark one.
 */
export function apcaLc(text: RGB, bg: RGB) {
  const yt = apcaY(text);
  const yb = apcaY(bg);
  if (Math.abs(yb - yt) < 0.0005) return 0;
  if (yb > yt) {
    const s = (Math.pow(yb, 0.56) - Math.pow(yt, 0.57)) * 1.14;
    return s < 0.1 ? 0 : (s - 0.027) * 100;
  }
  const s = (Math.pow(yb, 0.65) - Math.pow(yt, 0.62)) * 1.14;
  return s > -0.1 ? 0 : (s + 0.027) * 100;
}

/** WCAG 2's large text: at least 18pt (24px), or 14pt (about 18.67px) bold. */
export const wcagLarge = (px: number, weight: number) => px >= 24 || (weight >= 700 && px >= 18.66);

/** WCAG 2 AA and AAA minimum ratios for this size. */
export const wcagNeeds = (px: number, weight: number) => (wcagLarge(px, weight) ? { aa: 3, aaa: 4.5 } : { aa: 4.5, aaa: 7 });

/**
 * The smallest |Lc| APCA's simple (Bronze) level asks for at this size and
 * weight: 90 below 18px, 75 from 18px (14px bold), 60 from 24px (16px bold),
 * 45 from 36px (24px bold).
 */
export function apcaNeeds(px: number, weight: number) {
  const bold = weight >= 700;
  if (px >= 36 || (bold && px >= 24)) return 45;
  if (px >= 24 || (bold && px >= 16)) return 60;
  if (px >= 18 || (bold && px >= 14)) return 75;
  return 90;
}

export function parseHex(s: string): [number, number, number, number] | null {
  const m = s.trim().match(/^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  if (!m) return null;
  let h = m[1]!;
  if (h.length <= 4) h = [...h].map((c) => c + c).join("");
  const n = (i: number) => parseInt(h.slice(i, i + 2), 16);
  return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
}

export const toHex = (c: RGB) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

/** Source over, in gamma-encoded sRGB, the way browsers blend. */
export function over([r, g, b, a]: [number, number, number, number], [br, bg, bb]: RGB): RGB {
  return [Math.round(r * a + br * (1 - a)), Math.round(g * a + bg * (1 - a)), Math.round(b * a + bb * (1 - a))];
}
