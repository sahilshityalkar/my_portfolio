import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "stagger",
  index: "020",
  title: "Stagger",
  summary:
    "Pick a cell and watch a grid animate outward from it with delays in reading order, by distance or in a seeded random order, each delay plotted against the cell’s true distance.",
  blurb: "Pick a cell and a grid animates outward from it in one of three orders.",
  tech: "TypeScript · Web Animations API · Canvas 2D",
  category: "Motion",
  notes: [
    "A stagger is one animation per element, all with the same keyframes, where only the delay differs. Here each of the 77 cells gets its own `Animation` from `element.animate()`, and the delay is the spread shared out in proportion to a key: delay = spread × key / the largest key. The order is nothing more than the choice of key.",
    "Linear uses the gap in reading order, |i − origin|, which is what index × step code does to a list. On a grid that is not a distance: the cell just below the origin is 11 places away, so it starts after cells at the far end of the origin’s row. Radial uses the straight-line distance, so every ring of cells starts together. Random is a seeded shuffle with the origin first. The plot puts every cell’s delay against its true distance, and r, the correlation between the two, reads 1.00 for radial, less for linear and close to 0 for random.",
    "The spread is fixed, not the step per unit of distance. All three orders therefore end at the same moment, spread plus duration, and can be compared fairly; a fixed step would make a corner origin take longer than a central one.",
    "The time cursor on the plot is not a separate clock: it is the `currentTime` of the cell that starts last, which counts from the start of the run, through its delay, to the end, spread plus duration. The origin’s own animation would not do: it finishes after one duration and its clock stops while the far cells are still moving. Slow motion calls `updatePlaybackRate(0.25)` on every animation, so the plot slows with them. Only `transform` and `opacity` are animated, which the browser can run off the main thread. With reduced motion the grid never plays by itself and a run only fades the cells.",
  ],
  controls: [
    "Cells: click to pick the origin and play",
    "Arrow keys, Home, End: move between cells; Enter or Space picks",
    "Order, Spread, Duration: the delays change at once on the plot",
  ],
  added: "2026-12-03",
};
