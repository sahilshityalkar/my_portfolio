import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "least-squares",
  index: "052",
  title: "Least squares",
  summary:
    "Add and drag points, and see the regression line as what it is: the one straight line whose residual squares, drawn here as real squares, have the smallest total area.",
  blurb: "Drag points and see the regression line as the least total area of squares.",
  tech: "TypeScript · Canvas 2D · Pointer Events",
  category: "Data",
  notes: [
    "Each point’s residual is its vertical distance to the line, and the square on that distance is drawn literally: the plane uses one scale for both axes, so a residual of 1.5 becomes a 1.5 by 1.5 square with area 2.25. The strip under the plane lays those areas end to end; its length is the sum of squares the method is named for.",
    "The line is the closed form for ordinary least squares, y on x: the slope is the covariance of x and y divided by the variance of x, and the line passes through the mean point, marked with a cross. Nothing is searched for; every drag recomputes it exactly.",
    "Turn or lift the line with the sliders and the total only grows: the strip runs past the upright rule that marks the least squares total. That is the whole definition, written in area rather than algebra.",
    "Notice how much one point far from the trend owns. Squaring makes a residual of 3 count nine times as much as a residual of 1, so the point at x 10 holds most of the area and pulls the line toward itself. That is the price of the closed form, and the reason robust fits square less.",
  ],
  controls: [
    "Click the plane: add a point there",
    "Drag a point: move it",
    "Tab to a point: arrow keys move it, Shift for bigger steps, Delete removes it",
    "Turn and lift: move the line off the fit and watch the total grow",
  ],
  added: "2026-12-03",
};
