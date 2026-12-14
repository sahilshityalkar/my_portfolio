import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "fluid-type",
  index: "006",
  title: "Fluid type",
  summary:
    "Set a smallest and a largest font size and the viewports they belong to, drag a simulated viewport along the graph, and copy the clamp() that draws the line.",
  blurb: "Set two font sizes and two viewports, then copy the clamp() between them.",
  tech: "TypeScript · CSS clamp() · rem and vw · getComputedStyle · Canvas 2D",
  category: "Type and layout",
  notes: [
    "Fluid type is a straight line between two points: the smallest size at the narrowest viewport and the largest size at the widest. Its slope is the change in size over the change in width, and that slope times 100 is the vw term, because `1vw` is a hundredth of the viewport. Where the line meets a viewport of zero is the intercept, written in rem. `clamp()` then holds the result flat outside the two viewports. The dashed line on the graph is the preferred value on its own, before `clamp()` stops it.",
    "The sample heading is set with the same `clamp()`, with `1vw` swapped for a hundredth of the simulated width in px, and the Browser computes readout is its `font-size` read back with `getComputedStyle`, so the graph, the CSS and the browser can be checked against each other.",
    "Zoom is where fluid type can fail. Zooming to 200% halves the viewport the page sees, in CSS pixels, and then draws everything twice as large. The rem part doubles; the vw part is computed from half the width and so only stays the same size on screen. The hollow point on the graph is the size the page picks at 200% zoom, before it is doubled. The steeper the line, the less of the zoom survives, and WCAG 1.4.4 asks that text can be resized to 200%.",
    "The intercept is written in rem rather than px for the same reason: a reader who raises the browser’s default font size raises the rem terms with it. The CSS assumes the default of 16 px to the rem.",
  ],
  controls: [
    "Graph points: drag, or focus and use the arrow keys (Shift for bigger steps)",
    "Viewport line and sample edge: drag, or focus and use the arrow keys, Home and End",
    "Sliders: arrow keys step, Page Up and Page Down jump",
  ],
  added: "2026-12-03",
};
