import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "sorting",
  index: "095",
  title: "Sorting",
  summary:
    "Race insertion, merge, quick and heap sort through the same seeded sample data, one operation per step, and count every comparison and swap each one makes.",
  blurb: "Race four sorts through the same data, counting every comparison and swap.",
  tech: "TypeScript · Canvas 2D · requestAnimationFrame",
  category: "Algorithms",
  notes: [
    "Each sort runs once, to the end, on its own copy of the data, and writes down every comparison, swap and write as it goes. The page never sorts while you watch: it replays those records. Step t shows each sort after its first t operations, so the four share one clock, the step slider can go backwards, and the counts are exact rather than estimated from the animation.",
    "The dashed lines are the two numbers worth knowing for n values: about n log2 n comparisons, which merge sort stays under and heap sort stays within twice of, whatever the input; and n(n−1)/2, the cost of comparing every pair. On random data insertion sort averages about half of that second line, since each value travels on average half way back.",
    "Change the sample data to see the trade. On Nearly sorted, insertion sort finishes first by far: every value is already close to home, while quick sort is almost at its worst. On Reversed, this quick sort, which takes the last element as its pivot, picks the largest or smallest value every time and its comparisons climb to n(n−1)/2 exactly. Real libraries choose the pivot from the middle or at random to avoid that case.",
    "Merge sort is the only one that needs room to work: the strip under its bars is the auxiliary copy of the two halves being merged, and it counts writes back into the array rather than swaps. The other three sort in place.",
  ],
  controls: ["Play and Pause: run the race", "Step buttons and the Step slider: move one operation at a time", "Sample data, Values and New sample: change the input"],
  added: "2026-12-03",
};
