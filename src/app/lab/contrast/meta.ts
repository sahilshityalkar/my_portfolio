import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "contrast",
  index: "076",
  title: "Contrast",
  summary:
    "Choose a text and a background colour and compare the WCAG 2 contrast ratio with APCA lightness contrast, size by size, on sample text.",
  blurb: "Pick two colours and compare the WCAG 2 ratio with APCA, size by size.",
  tech: "TypeScript · CSS.supports · Canvas 2D getImageData",
  category: "Tools",
  notes: [
    "WCAG 2 measures contrast as a ratio of relative luminances, `(lighter + 0.05) / (darker + 0.05)`, from 1 to 21. It has one threshold for body text (4.5) and one for large text (3), and it gives the same answer whichever colour is the text. APCA, the Accessible Perceptual Contrast Algorithm proposed during work on WCAG 3, models perceived lightness instead: it raises text and background luminance to different powers, depending on which is darker, and reports Lc, roughly 0 to 106 for dark text on light and 0 to -108 for light text on dark.",
    "The two disagree most at the ends of the range. Mid grey on black scores 4.62:1, a WCAG pass for body text, but only Lc -30 in APCA, too faint to read comfortably, because the 0.05 in the WCAG formula overrates contrast near black. White on a saturated orange is the other way round: 3.03:1 fails WCAG for body text, while APCA puts it at Lc -62, readable from 24px; black on the same orange passes WCAG and gets only Lc 48. Swap the colours and the ratio stays put while Lc changes, because light text on dark is perceived differently from dark text on light.",
    "Each row applies the simple size rules of APCA’s Bronze level as this page implements them: Lc 90 under 18px, 75 from 18px (14px bold), 60 from 24px (16px bold), 45 from 36px (24px bold). APCA’s full guidance uses a lookup table by font size and weight, so treat a near miss as a near miss. WCAG ratios are cut to two decimals, never rounded up, since 4.499 does not meet 4.5.",
    "Any CSS colour works in the fields: a hex value is parsed directly, anything else is checked with `CSS.supports` and painted into a one-pixel canvas to read back its sRGB value (a colour outside sRGB comes back as the browser fits it into sRGB). A translucent colour is measured as it is seen, blended over what lies under it.",
  ],
  controls: ["Pair: sample colour pairs", "Text and Background: a picker or any CSS colour", "Swap: exchange text and background"],
  added: "2026-12-03",
};
