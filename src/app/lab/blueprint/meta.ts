import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "blueprint",
  index: "003",
  title: "Blueprint",
  summary:
    "Edit a small sample layout or drag its column split, and watch its construction drawing redraw: every box, margin, gap, line box and baseline read back from the page.",
  blurb: "Edit a sample layout and watch its construction drawing redraw from the page.",
  tech: "TypeScript · getBoundingClientRect · Range.getClientRects · ResizeObserver · MutationObserver · Canvas 2D",
  category: "Type and layout",
  notes: [
    "The sample on the left is ordinary HTML and CSS: a padded sheet, a header, a two column grid and a bordered card. The drawing on the right is not a second copy of that CSS. After every edit, resize or drag, the page asks the browser where things actually landed: `getBoundingClientRect` for each box, and a `Range` over each text node for its lines. `Range.getClientRects` returns one rectangle per line fragment, which is the only way to see where the browser broke a line.",
    "A text rectangle covers the font’s content area, its ascent plus its descent, not the line box. The line box is as tall as the line height, with the leftover space (the leading) split in half above and below the content area. The drawing adds that half-leading back to get each line box, and puts the baseline at the bottom of the content area minus the descent, using the descent’s share of ascent plus descent that canvas `measureText` reports for the same font.",
    "Nothing is measured on a timer. A `ResizeObserver` on the sheet and its boxes, a `MutationObserver` on the text and the font loading events each ask for a measurement on the next animation frame, and requests within one frame share a single pass. The readout shows how long that pass took: reading layout is cheap when nothing has invalidated it in between.",
    "Click into a block of text and it is drawn in the pencil colour, with its line height dimensioned. Type until a word no longer fits and a new line box appears at once; drag the split and watch the narrower column gain lines while the other loses them.",
  ],
  controls: [
    "Click any text in the sample to edit it",
    "Split handle: drag, or focus it and use the arrow keys (Shift for steps of 5)",
    "Sliders: arrow keys step, Page Up and Page Down jump",
  ],
  added: "2026-12-03",
};
