import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "monte-carlo",
  index: "059",
  title: "Monte Carlo",
  summary: "Estimate pi by dropping random points on a square, and watch the estimate converge toward it inside the band that sampling error allows.",
  blurb: "Drop random points on a square to estimate pi inside a band of error.",
  tech: "TypeScript · Canvas 2D · Path2D · requestAnimationFrame",
  category: "Data",
  notes: [
    "Each point is two uniform random numbers, x and y, in the unit square. It lands inside the quarter circle when x² + y² ≤ 1, which happens with probability π ÷ 4, the quarter circle’s area. So four times the share of points inside is an estimate of π. The generator is a seeded `mulberry32`, so a seed gives the same run on every visit, and the square redraws the very points that were counted.",
    "Every point is a coin toss that comes up inside with p = π ÷ 4, so the count inside is binomial and the estimate has a standard error of 4 × √(p(1 − p) ÷ n), about 1.642 ÷ √n. The shaded band is π plus or minus 1.96 of those: before you run anything it says where 95% of runs will be at every n. The run is one walk through it. The 95% holds at each n separately, so a long run will still step outside now and then, and step back in.",
    "The one thing to notice is the square root. Ten times the points narrows the band by only √10, so each extra correct digit of π costs a hundred times the samples: a million points still leaves a 95% band of about ±0.003. Switch the plot to error on a log scale and the band becomes a straight line of slope one half down, the signature of every plain Monte Carlo estimate, whatever it is measuring.",
    "The run adds 2.5% more points each frame, so every decade of the log scale takes the same time. The plot keeps a checkpoint about every 2% of n instead of every point, and past 20,000 points the square stops adding dots while the count goes on.",
  ],
  controls: [
    "Run: sample up to a million points, Pause to stop, Run again to start over",
    "Ten times the points: jump at once",
    "Plot: the estimate, or its error on a log scale",
  ],
  added: "2026-12-03",
};
