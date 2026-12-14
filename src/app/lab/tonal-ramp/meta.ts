import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "tonal-ramp",
  index: "077",
  title: "Tonal ramp",
  summary:
    "Pick one colour and get a ten-step OKLCH ramp of its hue, with the WCAG contrast of every pair of steps and the custom properties to copy.",
  blurb: "From one colour, a ten-step OKLCH ramp with the contrast of every pair.",
  tech: "TypeScript · OKLCH · Canvas 2D · CSS custom properties",
  category: "Tools",
  notes: [
    "The base colour is converted to OKLCH and its hue is held fixed for all ten steps. The lightness of the steps is spread between the lightest and the darkest value, either evenly in L or, with Even contrast, so that every pair of neighbours has the same WCAG ratio (the luminances are spaced evenly on a log scale, and each L is found by bisection).",
    "Chroma is the hard part. A light or a dark step cannot hold as much chroma as a middle one, and the limit depends on the hue: yellow peaks near L 0.97, blue near 0.45. With Same share of the gamut, every step takes the fraction of the available sRGB chroma that the base takes at its own lightness, so the ramp follows the gamut’s outline (the dotted line in the drawing). With Hold the base chroma, steps ask for the base’s chroma and are cut back to the gamut’s edge where it cannot be had. Either way chroma is reduced, never channels clipped, so no step drifts in hue.",
    "OKLCH lightness is close to the cube root of luminance, and WCAG adds 0.05 to each luminance before dividing, so steps evenly spaced in L already give neighbours similar ratios, a little higher in the middle than at the ends. The useful number is how many steps apart any two colours must be to reach a threshold: with the default ramp, every pair six steps apart reaches 4.5:1 and every pair four apart reaches 3:1, a rule a team can apply without a checker.",
    "Every value is rounded the way the CSS writes it (L to 0.1%, C down to three decimals, hue to 0.1 degree) and checked to still lie inside sRGB; contrast is then measured on the 8-bit colour that results and cut, never rounded up: to one decimal below 10, to a whole number above.",
  ],
  controls: [
    "Sample colour: preset bases",
    "Base colour: a picker or any CSS colour",
    "Lightest L, Darkest L: the ends of the ramp",
    "Spacing, Chroma: how steps are placed",
    "Fill cells from: the contrast threshold",
  ],
  added: "2026-12-03",
};
