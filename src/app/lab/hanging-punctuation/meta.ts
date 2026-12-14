import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "hanging-punctuation",
  index: "014",
  title: "Hanging punctuation",
  summary:
    "The same sample text set twice, quotes and bullets inside the measure and hung outside it, with the optical edge traced through the first letter of every line and each notch measured.",
  blurb: "Quotes and bullets set inside the measure, then hung outside it.",
  tech: "CSS hanging-punctuation · text-indent · list-style-position · DOM Range · SVG",
  category: "Type and layout",
  notes: [
    "The pencil line runs down the left edge of the letters: for every line, the page finds the first word with a `Range`, then the first letter in that word, and reads its client rect. Where that letter starts to the right of the measure the line steps in, and the number in the margin is how far, in pixels. Inside the measure, an opening quote pushes its line in by its own width, and a bulleted list pushes every line of every item in by the bullet and its gap.",
    "Hanging moves the light marks into the margin so the letters keep one edge. Bullets are the easy half: `list-style-position: outside` with no padding puts the marker left of the content box, and wrapped lines come back to the edge on their own. For an opening quote, `hanging-punctuation: first` does it, but only Safari ships it, so elsewhere this page measures the mark as it is set in the left column, kerning included, and gives the paragraph a negative `text-indent` of exactly that width. The hint under the readouts says which method this browser got.",
    "Both `text-indent` and `hanging-punctuation: first` reach only the first line. The later quotes in the opening paragraph can wrap to the start of any line, so each gets a push and a pull: an empty span before its space with a right margin of the mark’s width, and the quoted word with the same margin taken off its left. Mid line they cancel. When the line breaks at that space, the push is left at the end of the line above and the pull hangs the mark. Change the measure and watch them move.",
    "The hang is measured, not guessed. A fixed indent like `-0.4em` is close for one face and one size, but the width of a quotation mark differs by typeface, by style (the italic pull quote’s mark is not the roman one scaled) and by the kerning pair it opens, and a hang that is off by a pixel leaves a notch of its own.",
  ],
  controls: ["Sliders: arrow keys step, Page Up and Page Down jump"],
  added: "2026-12-03",
};
