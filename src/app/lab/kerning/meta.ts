import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "kerning",
  index: "013",
  title: "Kerning",
  summary:
    "A word set large with font-kerning on and off, every glyph’s box drawn from the browser’s own measurements, and the space in any pair tracked tighter or looser from the keyboard.",
  blurb: "Turn kerning on and off on a large word and track any pair by hand.",
  tech: "CSS font-kerning · DOM Range · getBoundingClientRect · SVG",
  category: "Type and layout",
  notes: [
    "Each letter’s box is read back from the page with a `Range` over that one character, so the boxes are what the browser laid out, not an estimate. The number above a box is its width in thousandths of an em. With kerning on, the font’s pair table shortens the advance of the left letter of a pair like A V, and the right letter’s ink reaches into the left letter’s box: the shaded strip is the width the kern took away.",
    "The pair values under the word come from two unseen copies of it at the same size, one with `font-kerning: normal` and one with `none`. The kern for a pair is how much closer the second letter starts in the first copy. Newsreader has optical sizes, so the values are measured at the size on screen rather than read from a table.",
    "How the tracking is applied matters. In Chromium, putting `letter-spacing` or a margin on the span around one letter ends the shaping run at its edge, and the font’s kern across that edge is lost: tracking A V by 10 pixels that way adds 10 to the unkerned gap, not to the kerned one. So each letter here is moved with `position: relative` and a `left` offset in em. Relative positioning happens after layout and shaping, so the font’s kerning stays and the tracking is added on top.",
    "Kerning is about pairs and tracking is about the whole run: CSS `letter-spacing` tracks every gap the same, while kerning, by the font or by hand, fixes the few pairs whose shapes leave too much or too little room, like A V, T o and L Y.",
  ],
  controls: [
    "Click a gap, or Left and Right on the word: choose a pair",
    "Up and Down, or Alt with Left and Right: track by 10, Shift for 50",
    "0, Delete or Backspace: clear the pair’s tracking",
  ],
  added: "2026-12-03",
};
