import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "grid-areas",
  index: "084",
  title: "Grid areas",
  summary:
    "Paint named areas onto a grid of cells, watch a real CSS grid lay itself out from them, and copy the grid-template-areas that describes it.",
  blurb: "Paint named areas onto cells and copy the grid-template-areas they make.",
  tech: "TypeScript · CSS Grid · grid-template-areas · CSS.supports() · Canvas 2D",
  category: "Tools",
  notes: [
    "`grid-template-areas` draws a layout as text: one quoted string per row, one name per cell, and a dot for a cell that belongs to nobody. Each name becomes an area, and an item with `grid-area` set to that name fills it. The painter is that text as a table; the preview beside it is a real grid given the same value, with every item’s box measured back with `getBoundingClientRect`.",
    "The browser enforces one rule: every name must fill exactly one rectangle. The check here is simple: count a name’s cells and compare the count with its bounding box. Paint an L or split a name in two and the counts differ. The browser makes the same check, and `CSS.supports()` reports its verdict beside this one, so the two can be compared.",
    "When the check fails, nothing partial survives. The browser drops the whole declaration, not just the bad area, as it does with any invalid value in a stylesheet. The preview does the same by falling back to `none`, and the items, now pointing at names that no longer exist, are placed in implicit tracks outside the grid you drew. That is why one stray cell can wreck an entire page layout.",
    "Each area also creates named lines: `main-start` and `main-end`, in both directions. `grid-area: main` is shorthand for `grid-row: main-start / main-end` and `grid-column: main-start / main-end`, and the table gives those lines as the numbers the template’s edges fall on. The CSS pads every column of names to the same width, which the browser ignores and the next reader does not.",
  ],
  controls: [
    "Template: drag to paint; arrows move the cursor, Space paints, Shift and an arrow paints as it moves",
    "1 to 6: pick a brush while the template has focus",
    "Sliders: arrow keys step",
  ],
  added: "2026-12-03",
};
