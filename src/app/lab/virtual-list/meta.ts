import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "virtual-list",
  index: "063",
  title: "Virtual list",
  summary:
    "Scroll, page and jump through a hundred thousand log lines of varying height while only the rows in view, and a few either side, exist in the DOM, counted as you go.",
  blurb: "Scroll a hundred thousand log lines while only the rows in view exist.",
  tech: "TypeScript · DOM · Fenwick tree · ResizeObserver",
  category: "Interface",
  notes: [
    "The list is one tall empty box with the right scroll height and a couple of dozen rows placed inside it with `translateY`. On every `scroll` event the code asks two questions: which row is at the top of the viewport, and which is at the bottom. Rows between them, plus the overscan on either side, are made; every other row is removed. The element count above is read from the DOM after each update, not worked out.",
    "Varying heights are the hard part, because a row’s height is unknown until it has been laid out at the current width. Every row starts at an estimate of 52 pixels. When a row is made it is measured at once, before the frame is painted, and its real height replaces the estimate. The offsets live in a Fenwick tree, so correcting one row and finding the row at a given offset both take about seventeen steps for a hundred thousand rows, where a plain array of offsets would rewrite every row below the one that changed.",
    "Each correction moves everything below it, and rows measured above the viewport would push the visible ones down. So before each correction the first visible row and its distance from the top are noted, and `scrollTop` is set to keep them exactly where they were. The browser’s own scroll anchoring is switched off (`overflow-anchor: none`) so the two do not fight. Change the window width and the text wraps differently: every measurement is thrown away and the list starts again from the estimate, still holding the top row still.",
    "The list is a `listbox` with `aria-activedescendant`, so focus stays on the list while the active row moves. The active row is always kept in the DOM, even when you scroll it out of view, so the attribute never points at an element that does not exist. Every row carries `aria-setsize` and `aria-posinset`, so a screen reader still says row 4,210 of 100,000.",
  ],
  controls: [
    "Up and Down: move one row",
    "Page Up and Page Down: move a screen",
    "Home and End: first and last row",
    "Click a row to make it active",
  ],
  added: "2026-12-03",
  excerpt: {
    file: "fenwick.ts",
    from: "/** The row that contains offset y. */",
    lines: 13,
    caption: "fenwick.ts: the row under a scroll offset in O(log n), walking the tree's powers of two",
  },
};
