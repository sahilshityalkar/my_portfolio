import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "baseline-grid",
  index: "009",
  title: "Baseline grid",
  summary:
    "Set a short article on a baseline grid, change the line height and the grid unit, and see every baseline that headings and the image push off the grid, with the distance in pixels.",
  blurb: "A short article on a baseline grid, with every block that knocks it off.",
  tech: "TypeScript · Range.getClientRects · CSS line-height · position: relative · Canvas 2D",
  category: "Type and layout",
  notes: [
    "Nothing on the sheet is drawn where it should be: it is drawn where the browser put it. Each block of the sample article starts with an empty `inline-block` of zero height, whose box sits exactly on the first baseline. Its offset from the top of the first line’s text gives the baseline of every line in that block, and every word’s `Range` says which line it is on. The grid starts at the first baseline a paragraph would have at the top of the article, and every unit after it is a hairline.",
    "Body text stays on the grid on its own when its line height is a whole number of units. What knocks it off is any block whose height is not: a heading with `line-height: 1.2` at 28 px is 33.6 px tall, its margin of 0.4em adds 11.2 px, and the image’s height is a ratio of the column width. Each such block moves everything after it by the remainder, and the bracket in the left margin shows which block did it.",
    "Rounding blocks to the unit is the fix most baseline grids use. Each heading and the caption gets a line height that is a whole number of units, the image gets a height that is one too, and the text inside each heading is moved onto the nearest grid line with `position: relative`. That last step matters most: a relative offset moves the glyphs but not the box, so nothing below it moves, and the rounding stays exact.",
    "The price is visible air. A 28 px heading on a 24 px grid takes 48 px, and an image is cropped or padded to the next unit. A smaller unit, 8 or 6 px, keeps the rounding small, as long as the body line height is still a multiple of it.",
  ],
  controls: ["Sliders: arrow keys step, Page Up and Page Down jump", "Round blocks: a toggle, Space or Enter"],
  added: "2026-12-03",
};
