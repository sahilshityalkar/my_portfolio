import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "text-wrap",
  index: "008",
  title: "Text wrap",
  summary:
    "Set the same text with text-wrap: wrap, balance and pretty side by side, drag the shared column width, and read each line’s width charted underneath.",
  blurb: "Three columns, one per text-wrap value, with every line’s width charted.",
  tech: "TypeScript · CSS text-wrap · Range.getClientRects · ResizeObserver",
  category: "Type and layout",
  notes: [
    "All three columns are the browser’s own line breaking; nothing here breaks lines in script. After every change each word gets a `Range`, its client rects say which line it landed on and where it ends, and a line’s width runs from the left of its first word to the right of its last. The bars under each column are those widths, drawn at the same scale as the text, so the white space between a bar and the dashed edge is the rag.",
    "`wrap` is greedy: each line takes as many words as fit and never looks back, so the last line ends wherever the text runs out, sometimes with a single word on it. `balance` chooses the narrowest width at which the block still takes the same number of lines, so every line comes out about as long as the others. `pretty` keeps greedy breaking for most of the block but looks again at the last few lines to avoid a short final line.",
    "Each value has its place. `balance` is for headings and captions: browsers apply it only to blocks of a few lines (Chromium stops at six) because evening out a block means trying many widths, and the long sample shows a paragraph it leaves alone. `pretty` is for body text, and the cost is a little time on the last lines. A pencil bar marks every line whose breaks differ from `wrap`.",
    "Where a browser does not support a value, the property is ignored and the column falls back to `wrap`, which is why both are safe to ship today: a reader on an older browser gets ordinary line breaks.",
  ],
  controls: [
    "Column edge: drag, or focus it and use the arrow keys (Shift for steps of 20 px), Home and End",
    "Sliders: arrow keys step, Page Up and Page Down jump",
  ],
  added: "2026-12-03",
};
