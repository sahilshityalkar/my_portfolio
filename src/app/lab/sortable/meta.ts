import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "sortable",
  index: "064",
  title: "Sortable",
  summary:
    "Put a shuffled drawing set back in order by dragging its sheets or with the keyboard alone, and read every announcement a screen reader would hear.",
  blurb: "Reorder a shuffled set by drag or keyboard and read each announcement.",
  tech: "React · Pointer Events · setPointerCapture · roving tabindex · aria-live · SVG",
  category: "Interface",
  notes: [
    "Dragging is only one way in. The list is a single tab stop: Up and Down move focus between sheets, Space lifts one, the arrows then carry it, Space drops it and Escape puts it back where it started. Every step is written into a polite live region, so someone who cannot see the list hears where the sheet is, and the panel beside the list shows exactly what was sent.",
    "The drawing on the left joins each sheet’s place in the set, A0 to A6, to its place in your list. Every crossing is a pair of sheets in the wrong order relative to each other, so the crossings count the inversions of the list. That number is also the fewest moves of one step that can sort it, because a one-step move swaps two neighbours and changes the count by exactly one. The readout keeps the count you started from beside the swaps you have made, and putting the last sheet in place announces both.",
    "A pointer drag works on the grip alone, with `touch-action: none` and pointer capture, so on a phone the rest of the row still scrolls the page. While you drag, the sheets in between slide by one row with a `transform` and the DOM order does not change until you let go; the drawing already shows where the sheet would land.",
    "The one detail worth copying: when React reorders keyed rows, the focused row can be removed and reinserted, and the browser drops focus to the page. An effect puts focus back on the lifted sheet after every move, and leaving the list is detected with `focusin` on the document rather than `blur`, which also fires during that reinsertion.",
  ],
  controls: [
    "Tab: reach the list (one tab stop)",
    "Up and Down: move focus, or the lifted sheet",
    "Space or Enter: lift and drop",
    "Home and End: send a lifted sheet to the top or bottom",
    "Escape: cancel the move",
    "Drag a grip: move with a pointer",
  ],
  added: "2026-12-03",
};
