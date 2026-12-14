import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "split-pane",
  index: "067",
  title: "Split pane",
  summary:
    "Resize a sheet list against its viewer by dragging the separator or with the keyboard, collapse it with Enter and bring it back, and read the separator’s ARIA attributes as they change.",
  blurb: "Move a separator between two panes and read its ARIA attributes change.",
  tech: "React · WAI-ARIA window splitter · Pointer Events · setPointerCapture · MutationObserver",
  category: "Interface",
  notes: [
    "The line between the panes is a focusable element with role `separator`. Because it can be moved, it is a widget with a value: `aria-valuenow` is the sheet list’s share of the width in percent, `aria-valuemin` and `aria-valuemax` bound it, and `aria-valuetext` gives the same thing in words, so a screen reader hears the pane and its width in pixels rather than a bare number. `aria-controls` names the pane it resizes. The panel under the stage reads those attributes back from the DOM with a `MutationObserver` every time they change.",
    "The arrow keys move it 2 percent, Shift or Page Up and Page Down move it 10, End sends it to the maximum and Home collapses the list. Enter is the key the pattern adds: it collapses the list and, pressed again, restores the size it had. That earlier size is remembered separately from the value, which is the one piece of state a resizable pane needs beyond its width.",
    "Dragging uses pointer capture on a 20 pixel strip around the 1 pixel line, so the target is easy to hit while the drawing stays fine, and `touch-action: none` stops a phone from scrolling instead. Released below 10 percent the list collapses, and short of the open minimum it holds at the minimum; the ruler marks the two zones as hatched and dotted. A drag that ends collapsed remembers where it began, so Enter brings it back.",
    "The size is kept in percent, so the split keeps its proportion when the window is resized, and the pixel widths in the pane headers are computed from it. The open minimum is 20 percent or 120 pixels, whichever is wider, so on a phone it rises (to 48 percent on a 320 pixel screen) and the dotted zone on the ruler grows with it. The size you asked for is kept as asked and held to that range only when drawn, so widening the window again gives it back.",
  ],
  controls: [
    "Tab: reach the separator",
    "Left and Right: 2% steps",
    "Shift with arrows, Page Up, Page Down: 10% steps",
    "Home: collapse · End: maximum",
    "Enter: collapse, then restore",
    "Drag or double click the separator",
    "Escape: cancel a drag",
  ],
  added: "2026-12-03",
};
