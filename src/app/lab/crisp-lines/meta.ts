import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "crisp-lines",
  index: "040",
  title: "Crisp lines",
  summary:
    "See why a 1px line blurs: the same line at a whole and a half pixel offset, stroked at several device pixel ratios including yours, with every device pixel magnified.",
  blurb: "Why a 1px line blurs, shown at several pixel ratios with every pixel magnified.",
  tech: "Canvas 2D · getImageData · devicePixelRatio",
  category: "Graphics",
  notes: [
    "A line in Canvas 2D or SVG is centred on its coordinate. A 1px line at `x = 10` covers 9.5 to 10.5: on a 1× screen that is half of two pixels, so both are painted at about 50% and the eye sees a grey line two pixels wide. At `x = 10.5` it covers exactly 10 to 11, one whole pixel at full ink. That is the old half-pixel trick.",
    "The trick is about device pixels, not CSS pixels. At 2× a CSS pixel is two device pixels, so the line at `x = 10` runs from device pixel edge 19 to edge 21 and is crisp, and so is the one at 10.5. At 1.5× (and at 1.25×, common on laptops and with browser zoom) neither is: the line is 1.5 (or 1.25) device pixels wide, and no position makes that a whole number of pixels.",
    "The third column snaps instead of guessing: round the width to whole device pixels, then put the centre on a device pixel edge for an even width or in the middle of a pixel for an odd one, `x = (floor(x · ratio) + 0.5) / ratio`. The line then lands on the grid at every ratio. The price is that its width in CSS pixels changes from one screen to the next.",
    "Nothing in the loupes comes from a formula. Each line is stroked into a small canvas at that ratio and read back with `getImageData`; the numbers are the alpha your browser’s rasteriser wrote into each column. The actual-size strip needs one more step: a canvas whose left edge falls between device pixels is resampled as a whole, which blurs even snapped lines, so it is nudged onto the device grid with a sub-pixel translate.",
  ],
  controls: ["Line width slider: arrow keys step, Page Up and Page Down jump"],
  added: "2026-12-03",
};
