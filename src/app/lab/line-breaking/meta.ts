import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "line-breaking",
  index: "005",
  title: "Line breaking",
  summary:
    "Set one sample paragraph justified at a width you choose, broken greedily and with Knuth and Plass total fit, and compare the badness of every line.",
  blurb: "One paragraph justified twice, greedily and by Knuth and Plass, line by line.",
  tech: "TypeScript · Canvas 2D measureText · dynamic programming",
  category: "Type and layout",
  notes: [
    "Both stages set the same words at the same width, measured with canvas `measureText` in the page’s serif. A space has a natural width and may stretch by half of it or shrink by a third. A line’s adjustment ratio r is how far its spaces had to move, as a share of how far they could, and its badness is 100 times the cube of r, capped at 10 000. A perfectly set line scores 0; a line whose spaces stretched by all they were allowed scores 100.",
    "The greedy breaker, the first stage, is what a browser does with `text-align: justify`. It puts words on a line at natural spacing until the next one does not fit, then breaks and never looks back. Its spaces can only stretch, so one line that ran a little short becomes a loose one, and the pencil marks it.",
    "Knuth and Plass, the second stage, score every feasible line in the paragraph, from every possible start to every possible end, and keep the set of breaks whose total demerits, the sum of (10 + badness) squared, is lowest. That is a shortest path over word positions, and it is cheap: each possible line end only looks back as far as one line can reach, so the work grows with the number of words, not its square. Squaring the cost is what makes the difference: it makes two middling lines cheaper than one good line next to one bad one, which is why total fit spreads its looseness evenly.",
    "This is a cut-down version of what TeX does: no hyphenation, no fitness classes that stop a tight line from sitting next to a loose one, no penalties for widows. Without hyphenation, very narrow widths stay loose whatever the breaker, because there is nowhere else to break. The last line of a paragraph ends in fill glue, so its badness is always 0.",
  ],
  controls: ["Width: drag the slider, or arrow keys step and Page Up and Page Down jump"],
  added: "2026-12-03",
};
