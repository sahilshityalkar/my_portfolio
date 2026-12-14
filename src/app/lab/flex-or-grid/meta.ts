import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "flex-or-grid",
  index: "011",
  title: "Flex or grid",
  summary:
    "Lay out the same items with flex-wrap, grid auto-fill and grid auto-fit at a container width you drag, and see why flex leaves an orphan row that grid does not.",
  blurb: "Drag the width and see why flex leaves an orphan row that grid does not.",
  tech: "TypeScript · CSS flexbox · CSS grid repeat() · getComputedStyle · ResizeObserver",
  category: "Type and layout",
  notes: [
    "All three containers hold the same items with the same minimum width and the same 8 px gap, and every width printed on an item is read from the page after layout. The only difference is one declaration: `flex: 1 1 <min>` on flex items, or `repeat(auto-fill, minmax(<min>, 1fr))` and `repeat(auto-fit, ...)` on the grid.",
    "Flexbox sizes each line on its own. It puts as many items on a line as their basis allows, then shares that line’s leftover space between them with `flex-grow`. A last line with fewer items has more space left over, so its items grow wider than the ones above and stop lining up with them: the orphan row, drawn in pencil, with the column edges of the first line carried down through it as dashed guides. No flex property fixes that, because flex has no columns, only lines.",
    "Grid decides the columns first, for the whole container, and then places items into them. `auto-fill` makes as many tracks as fit, and the last row keeps the same column width with empty cells after it. `auto-fit` makes the same tracks and then collapses the ones that are empty in every row to 0 px, which is visible in the computed `grid-template-columns` string under it. The collapse rule explains a common confusion: with more items than fit in a row, every track has an item in row 1, so `auto-fit` lays out exactly like `auto-fill`. They only part when there are fewer items than tracks: drop the count to three on a wide container to see it.",
  ],
  controls: [
    "Container edge: drag any of the dashed edges, or focus the first and use the arrow keys (Shift for steps of 20 px), Home and End",
    "Sliders: arrow keys step, Page Up and Page Down jump",
  ],
  added: "2026-12-03",
};
