import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "calendar",
  index: "054",
  title: "Calendar",
  summary:
    "A year of sample data as a heat map of days that you can walk with the keyboard: one Tab stop, arrows by day and week, and a spoken summary each time you cross into a new month.",
  blurb: "Walk a year of sample data by day and week with the arrow keys.",
  tech: "TypeScript · CSS Grid · ARIA grid · aria-live",
  category: "Data",
  notes: [
    "Each square is a day of 2026 and its shade is one of four steps, cut at the quartiles of the days that have any value, so the steps follow the data rather than fixed numbers. The legend prints the ranges those cuts produce. The sample data is generated from a seed: a support desk that is busy on working days and closed for two weeks in August, or a reading habit that is heavier at weekends.",
    "The year is a single ARIA grid of seven rows, one per weekday, and 53 week columns. It is one Tab stop: only the current day has `tabindex` 0 and every other day has -1, so the arrows move focus inside the grid and Tab leaves it. This is the roving tabindex pattern, and it keeps 365 days from becoming 365 stops on the way to the controls.",
    "Focus on a day and a screen reader reads its label, the full date and the value. Crossing into another month also updates a polite live region with that month’s total, its active days and its busiest day, so someone moving by ear gets the summary a sighted reader takes from the shading. Changing the sample or the week start is announced the same way.",
    "On narrow screens the 53 weeks wrap into two or four bands. Only CSS grid placement changes between widths; the rows, the columns and the keys stay the same, so up and down is always a day and left and right is always a week.",
  ],
  controls: [
    "Tab: into the year and out again",
    "Up and Down: previous and next day",
    "Left and Right: previous and next week",
    "Home and End: start and end of the week",
    "Page Up and Page Down: same date, previous and next month",
    "Ctrl with Home or End: first and last day of the year",
  ],
  added: "2026-12-03",
};
