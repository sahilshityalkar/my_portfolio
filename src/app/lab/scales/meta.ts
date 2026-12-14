import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "scales",
  index: "050",
  title: "Scales",
  summary: "Read one series of sample data on linear, log and square root axes at once, move a cursor along it, and see how much height each axis gives every tenfold rise.",
  blurb: "One sample series on linear, log and square root axes at once.",
  tech: "TypeScript · Canvas 2D · Pointer Events",
  category: "Data",
  notes: [
    "The three panels plot the same sixty days of sample data, a little seeded noise on top of a known shape. Only the mapping from value to height differs: linear puts value v at a height proportional to v, log at log v, square root at √v. The brackets in each right margin, and the table, measure what that does to every decade, the run of values from 10 to 100, 100 to 1k and so on.",
    "On a linear axis every decade gets ten times the height of the one below it, so in these samples the top decade takes 75% to 90% of the drawing and anything that happened while the numbers were small is squeezed onto the baseline. On a log axis every decade gets the same height. That is why steady percentage growth, which multiplies by the same factor each day, is a straight line there and only there: a constant ratio becomes a constant step.",
    "The dashed line takes the average daily growth over the seven days before the cursor and carries it across the whole range. On the log panel it is straight, so the default series, which grows 16% a day for thirty days and 5% after, shows its change of rate as a visible bend; on the linear panel the same series simply looks like it keeps accelerating. Try the series that adds 60 a day: straight on linear, and on log a curve that flattens, because a fixed amount is a shrinking percentage.",
    "Square root sits between the two. It is the honest axis for areas, since a circle’s radius grows with the square root of its area, and it keeps zero, which a log axis cannot show. It still gives the top decade between half and 70% of the height in these samples, so it does not rescue the early days the way log does.",
  ],
  controls: [
    "Drag across any panel: move the cursor to a day",
    "Day slider: arrow keys step, Page Up and Page Down jump",
    "Project the rate: show or hide the dashed projection",
  ],
  added: "2026-12-03",
};
