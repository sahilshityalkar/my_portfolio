import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "measure",
  index: "004",
  title: "Measure",
  summary:
    "Drag the edge of a column of sample text and read the characters on every line, counted from the browser’s own line breaks, against the comfortable band of 45 to 75.",
  blurb: "Count the characters on every line as you drag a column’s edge.",
  tech: "TypeScript · Range.getClientRects · ResizeObserver · CSS ch unit · Canvas 2D",
  category: "Type and layout",
  notes: [
    "Measure is the length of a line, and it is counted in characters, spaces included, because that is what the eye travels along. The counts in the margin are not estimated from the width. Every word of the text gets a `Range`, its first client rect says which line the browser put it on, and a line’s count runs from the first character of its first word to the last character of its last word.",
    "The last line of each paragraph is drawn hollow and left out of the shortest, longest and average: it ends wherever the sentence ends, so counting it would drag the shortest line and the average down at any width.",
    "Look at the starting width: 66ch, the number most often quoted as ideal, set in CSS as `width: 66ch`. One ch is the advance of the digit zero, and in a text face the average character, spaces included, is narrower than a zero. So a 66ch column in the serif holds more than 66 characters a line, and the readout shows by how much. Switch to the monospaced face and the ratio drops to just under 1: every character there is exactly one ch wide, and what is missing is the rag, the space left at the end of a line when the next word does not fit.",
    "Font size changes the count at a fixed width; width changes it at a fixed size. The comfortable band of 45 to 75 is a rule of thumb from print, a starting point for a single column of body text, not a law.",
  ],
  controls: [
    "Column edge: drag, or focus it and use the arrow keys (Shift for steps of 20 px)",
    "Sliders: arrow keys step, Page Up and Page Down jump",
  ],
  added: "2026-12-03",
};
