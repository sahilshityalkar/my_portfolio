import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "units",
  index: "086",
  title: "Units",
  summary:
    "Set one length in px, rem, em, ch or vw and read it on all five scales at once, while you change the root font size, the parent font size, the font and the viewport.",
  blurb: "Set one length in five units and read it on every scale as the context shifts.",
  tech: "TypeScript · Canvas 2D · iframe srcdoc · getBoundingClientRect",
  category: "Tools",
  notes: [
    "Every CSS length ends up in `px`, and each relative unit is a different thing to multiply by. `rem` is the root element’s font size, `em` the font size the element inherits from its parent, `vw` one hundredth of the viewport’s width, and `ch` the advance width of the 0 glyph in the element’s font. The scales above draw those factors as rulers against the same `px` length, so a heavy segment is literally one unit.",
    "`ch` is the one unit that cannot be computed from the sliders: it depends on the font’s design. So it is measured. A hidden iframe with its own document holds the context, root size, parent size, font and a viewport exactly as wide as the slider says, and a box `100ch` wide inside it is laid out, measured and divided by 100: layout rounds every box to a small fraction of a pixel, and a wide box keeps that rounding out of the unit. The same document then lays out the length written five ways, and the table shows what the browser made of each declaration.",
    "The context is an iframe. Changing the root font size of this page would reflow the whole site, and `vw` here always means this window. A document of its own has its own root and its own viewport, so its `vw` follows the slider and not the window you are reading in.",
    "`rem` follows the root, so it follows the reader’s default font size setting; `px` does not. `em` compounds: nested elements sized in `em` multiply their parents' sizes. In `font-size` itself, `em` refers to the parent’s size; in other properties, to the element’s own font size, which here is inherited from the parent and so is the same.",
  ],
  controls: ["Scales: drag to set the length", "Sliders: arrow keys step, Page Up and Page Down jump"],
  added: "2026-12-03",
};
