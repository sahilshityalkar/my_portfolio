import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "command-palette",
  index: "062",
  title: "Command palette",
  summary:
    "Open a command palette over this site (Ctrl K or Cmd K, or the button), type a few letters in any order they appear, and see each result’s fuzzy score taken apart letter by letter.",
  blurb: "Type a few letters and see each fuzzy match scored letter by letter.",
  tech: "React · dynamic programming · ARIA combobox and listbox · aria-activedescendant · KeyboardEvent",
  category: "Interface",
  notes: [
    "The commands are real: five actions (copy this page’s link, scroll to these notes, open three pages of the site) and every experiment in the lab, read from the lab’s registry, so pressing Enter goes where it says. A query matches a command when its letters appear in the label in the same order, with anything in between.",
    "The score follows four rules, a reduced form of the ones fzf uses. Every matched letter earns 16. A letter that starts a word earns 8 more, and a letter right after the previous match earns 6 more. Skipped letters between two matches cost 3 for the first and 1 for each after it. Letters before the first match and after the last cost nothing. Under each character of the label above is exactly what it added or took away, and the column sums to the score.",
    "A label can match the same query in many ways, and the first one found is often not the best. With hp, taking the first h in Go to the home page lands on the h of the, mid-word and far from the p. The scorer instead tries every alignment with dynamic programming, one row per query letter, and keeps the highest, which uses the h of home. The panel says what the greedy first-occurrence match would have scored.",
    "The palette is the combobox pattern: focus stays in the field and the arrow keys move `aria-activedescendant`. Ctrl K or Cmd K is caught on the window, so it works from anywhere on the page, and Escape gives focus back to whatever had it before.",
  ],
  controls: [
    "Ctrl K or Cmd K: open the palette and focus it",
    "Up and Down: move through the results",
    "Enter: run the active command",
    "Escape: close and return focus",
  ],
  added: "2026-12-03",
};
