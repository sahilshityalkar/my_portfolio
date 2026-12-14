import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "bins",
  index: "049",
  title: "Bins",
  summary: "Slide the bin width and offset of a histogram over one fixed sample, with every value drawn as a rug beneath it, and compare your width with the Freedman and Diaconis suggestion.",
  blurb: "Slide a histogram’s bin width and offset over one fixed sample.",
  tech: "TypeScript · Canvas 2D · Float64Array",
  category: "Data",
  notes: [
    "The sample is 240 seeded values, the same on every visit until you ask for a new one. A histogram cuts the value axis into bins of one width, with edges at whole multiples of that width shifted by the offset, and counts the values that fall in each; a bin holds its left edge and not its right. The rug under the axis draws every value as a hairline, so you can always check what the bars are summarising.",
    "The width is the whole decision. Too narrow and each bar holds a handful of values, so its height is mostly chance; too wide and real structure, like the dip between two peaks, is averaged away. The offset is the decision nobody notices: at a fixed width, sliding every edge by part of a bin changes which values share a bar, and the drawn shape changes with it.",
    "Freedman and Diaconis suggest a width of 2 × IQR ÷ ∛n, where the IQR is the distance between the first and third quartiles. The IQR is used instead of the standard deviation so a few extreme values do not widen every bin, and the cube root means eight times the sample only halves the width. Both are drawn on the page: the IQR as a bracket under the rug, the suggested width as a dimension line beside yours.",
    "It is a rule of thumb derived for smooth, roughly bell-shaped data, and the samples show where it stops: on two peaks it is a sensible start, and on whole numbers it can land between integers and draw a regular pattern that is not in the data. Look at the rug before you trust any width.",
  ],
  controls: [
    "Sliders: arrow keys step, Page Up and Page Down jump",
    "Use Freedman and Diaconis: set the width to the suggestion",
    "New sample: draw 240 fresh values of the same shape",
  ],
  added: "2026-12-03",
};
