import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "moire",
  index: "038",
  title: "Moiré",
  summary:
    "Lay one grating of lines or rings over another, turn or scale the second and slide it by hand, and see the fringes appear exactly where the difference of their two frequencies predicts.",
  blurb: "Overlay two gratings and find the fringes where their frequencies predict.",
  tech: "TypeScript · Canvas 2D · Path2D",
  category: "Graphics",
  notes: [
    "Each grating is a phase that counts periods across the stage: its dark lines sit where the phase is a whole number, each half a period wide. Where the phases of A and B differ by a whole number, their lines lie on top of each other and half the sheet stays clear. Where they differ by a half, the lines of B fill the gaps of A and the sheet goes dark. The fringes are therefore the level lines of the phase difference, and the pencilled prediction is drawn where that difference is n + 1/2, straight for lines and traced with marching squares for rings.",
    "The phase difference changes at a rate set by the difference of the two frequency vectors, k1 minus k2, which the panel draws tip to tip. The fringe period is one over its length. That is the beat: the same subtraction that makes two tuning forks a few hertz apart swell and fade a few times a second. Two equal gratings turned by a small angle have nearly equal vectors, so the difference is short and the fringes are wide; it is also nearly at right angles to both, which is why the fringes run almost across the lines that make them.",
    "Try the drag. Sliding B by one pixel across its lines moves every fringe by P divided by B’s period, often ten or twenty times as far. Moiré is a magnifier, which is why it is used to measure tiny strains and alignments, and why a half-pixel step on the keyboard is enough to move the pattern visibly.",
    "Rings behave the same way along the arrow, where both radii grow together and the local frequencies are exactly one over each period. Shift the centres apart with equal periods and the fringes bend into hyperbolas, the curves along which the difference of the two distances stays constant; with unequal periods they become ovals and arcs, still level lines of the same difference. At small periods your screen’s own pixel grid is a third grating, so a little extra moiré can appear that is not in the drawing.",
  ],
  controls: [
    "Drag the stage: slide grating B",
    "B focused: arrow keys move half a pixel, Shift moves 4, Home centres it",
    "Sliders: arrow keys step, Page Up and Page Down jump",
  ],
  added: "2026-12-03",
};
