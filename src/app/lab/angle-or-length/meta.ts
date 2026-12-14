import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "angle-or-length",
  index: "060",
  title: "Angle or length",
  summary:
    "Guess five sample values from a pie, then the same values from bars, and see how far off you were with each.",
  blurb: "Guess five values from a pie, then from bars, and compare your errors.",
  tech: "TypeScript · Canvas 2D",
  category: "Data",
  notes: [
    "Both charts draw the same five numbers. In the pie each value is an angle (and the area that goes with it); in the bars it is a length measured from one shared baseline. The task is the one Cleveland and McGill set in their 1984 experiments on graphical perception: say what percent of the largest each item is.",
    "Their result, repeated many times since, is that judging position along a common scale is more accurate than judging angle. The table puts your own numbers beside it: the signed error of every guess, the mean absolute error for each chart, and their log error, `log2(|error| + 1/8)`, which keeps one wild guess from swamping the average.",
    "Two decisions keep the comparison fair. The bars have no value axis, because with tick marks you would read the numbers instead of judging them. And the pie comes first with the bars covered: once you have seen the bars, the pie has nothing left to tell you, so guessing it second would only measure your memory.",
    "The values are seeded sample data: the largest is set to 100 and the other four fall between 14 and 94, at least 5 apart. Each round draws a new set, and the running mean over all your rounds is kept until you leave the page.",
  ],
  controls: ["Sliders: arrow keys step by 1, Page Up and Page Down jump", "Lock in, then check: buttons under the stage"],
  added: "2026-12-03",
};
