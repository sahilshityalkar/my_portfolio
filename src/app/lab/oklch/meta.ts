import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "oklch",
  index: "075",
  title: "OKLCH",
  summary:
    "Pick a colour by lightness, chroma and hue, see where the sRGB and Display P3 gamuts end at that hue, and copy CSS that falls back without shifting the hue.",
  blurb: "Choose a colour in OKLCH and find where each gamut ends at its hue.",
  tech: "TypeScript · Canvas 2D (display-p3) · CSS Color 4 · matchMedia",
  category: "Tools",
  notes: [
    "OKLCH is OKLab, Björn Ottosson’s perceptual colour space, in polar form: L is perceived lightness, C is chroma (distance from grey) and H is the hue angle. Equal steps in L look like equal steps of lightness whatever the hue, which is what HSL promises and does not deliver. The catch is that the space is bigger than any screen: many L, C, H triples have no sRGB colour at all.",
    "The plane above is one hue cut through the space, lightness up and chroma across, and every pixel in it is computed: OKLab to linear sRGB with Ottosson’s matrices, then on to linear Display P3 through CIE XYZ with the matrices from CSS Color 4. A colour is inside a gamut when all three linear channels lie between 0 and 1. The edges are found by bisecting chroma at 241 lightnesses; the cusp is where an edge reaches furthest. On a P3 canvas in a browser that supports one, the hatched band is painted in its real P3 colours.",
    "The open question is what to do outside the gamut. Clipping each channel to 0 to 1 is cheap but moves the colour in all three directions at once, hue and lightness included; the third swatch measures how far. Reducing chroma at the same lightness and hue keeps the colour’s identity and only gives up saturation, which is the idea behind the gamut mapping CSS Color 4 describes. The CSS here does that: an sRGB-safe value by default and the full one inside `@media (color-gamut: p3)`.",
  ],
  controls: [
    "Drag the plane: lightness and chroma",
    "Drag the hue strip: hue",
    "Sliders: arrow keys step, Page Up and Page Down jump",
  ],
  added: "2026-12-03",
};
