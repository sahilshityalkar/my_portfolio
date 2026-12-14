import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "sparklines",
  index: "057",
  title: "Sparklines",
  summary:
    "Read eight word-sized lines of sample data with their first, last, lowest and highest days marked, scrub any day across all of them, switch the vertical scale, and see the sentence each line gives a screen reader.",
  blurb: "Eight word-sized lines of sample data, scrubbed together, each one described.",
  tech: "TypeScript · React · Inline SVG · ARIA slider",
  category: "Data",
  notes: [
    "A sparkline is a line chart the size of a word, with no axes, set beside the numbers it summarises. Without axes the line only shows shape, so the marks carry the magnitude: an open dot for the first day, a filled one for the last, and vermilion dots for the low and the high, each repeated as a number in its column. Read the dot, read the number beside it.",
    "The vertical scale changes what a sparkline says. Each line on its own low to high fills its row, which is how sparklines are usually drawn and why they show shape so well, but it draws Login’s wobble of a few percent as tall as the blog post’s spike of more than ten times its average. From zero, each line shows change in proportion to its own size. One scale for all lets you compare sizes and flattens every small page into the floor. The readouts give the line’s real swing (high minus low over its mean) against how much of the row it is drawn to fill.",
    "A screen reader cannot see the shape, so each line is a `slider` whose value is the day under the cursor, and its description is a sentence built from the same numbers as the marks: where it started and ended, the last week against the first, the low and the high with their days, and two patterns found by arithmetic. A high more than three times the mean is called a spike. A weekly rhythm is found by removing a centred seven-day average and correlating what is left with itself seven days later; above 0.4 counts.",
    "The cursor is shared: hover one line, or move along it with the arrow keys, and every row shows the same day, which is what small multiples are for. The data is generated from fixed seeds, so the lines are the same on every visit.",
  ],
  controls: ["Tab to a line, then arrow keys move a day", "Page Up and Page Down move a week, Home and End jump to the ends", "Vertical scale: a select"],
  added: "2026-12-03",
};
