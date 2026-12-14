import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "path-following",
  index: "023",
  title: "Path following",
  summary:
    "Two markers run along the same SVG path in the same time, one by the curve’s parameter and one by arc length; drag the control points and watch the first speed up and slow down while the second keeps a steady pace.",
  blurb: "Two markers on one path, one by parameter and one by arc length.",
  tech: "TypeScript · SVG · SVGPathElement.getPointAtLength · Pointer events",
  category: "Motion",
  notes: [
    "A path made of cubic Bézier segments has a natural parameter: each segment runs from t = 0 to t = 1, and the obvious way to animate along it is to give each segment an equal share of the time and evaluate the cubic at t. The round marker does exactly that. It is quick on long segments and slow on short ones, because every segment gets the same time whatever its length, and inside a segment its speed is the length of the derivative, which depends on how far apart the handles sit, not on the shape you see.",
    "The square marker is placed by the browser: the path element’s `getPointAtLength`, at the same fraction of `getTotalLength`. Equal time is equal distance, so its speed is the path’s length over the loop time and its line in the plot is flat. The ticks show the difference without any motion: the coloured ones every 1/24 of t bunch on the short hook and spread on the long arch, the dark ones every 1/24 of the length are evenly spaced.",
    "Try the two straight lines. They are the same line on screen, but with the handles parked on the anchors each segment eases in and out, so the marker by t stops at every anchor. The shape of a path does not decide its parameter speed; its control points do.",
    "The readouts come from a table of arc length against t, built by summing 400 chords per segment, and inverted by bisection to place the dark ticks. That table is what `getPointAtLength` saves you from writing, and it is what you need when you animate along a path in canvas or WebGL, where there is no path element to ask.",
  ],
  controls: [
    "Drag an anchor (square) or a handle (round)",
    "Tab to a point: arrow keys move it, Shift for bigger steps",
    "Time slider scrubs the loop and pauses it",
  ],
  added: "2026-12-03",
};
