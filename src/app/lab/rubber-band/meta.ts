import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "rubber-band",
  index: "019",
  title: "Rubber band",
  summary:
    "Drag a sheet past the edge of its panel and see how far it follows: the resistance curve plotted against your pointer’s offset, with its constant on a slider.",
  blurb: "Pull a sheet past its panel’s edge and follow the resistance curve.",
  tech: "TypeScript · Pointer Events · Canvas 2D · requestAnimationFrame",
  category: "Motion",
  notes: [
    "Past the edge of a scrolling panel the content should still answer the hand, but less and less. The formula commonly used to imitate iOS scroll views does this with one constant: the sheet moves (1 − 1 / (x · c / d + 1)) · d, where x is how far the pointer has gone past the edge, d is the panel’s width along the drag and c is the constant, usually 0.55. Every number on this page comes from that one function.",
    "The constant is the slope at the start. For the first few pixels the sheet moves c pixels per pointer pixel, exactly like the dotted line x · c, which is how many hand-written versions resist: a fixed fraction. The fraction has no limit, so a long pull drags the sheet across the whole panel. The curve bends away from it: the sheet’s share of the next pointer pixel is c / (x · c / d + 1)², a quarter of c by the time x reaches d / c, where the sheet has gone exactly half of d. It never reaches d, however far you pull.",
    "The drag is stored as the pointer’s offset, not the sheet’s. The sheet’s position is always computed from it, and when you grab the sheet while it springs back, its current offset y is turned back into the pointer offset that would produce it, x = (d / c) · y / (d − y). The new drag starts from there, so the sheet does not jump under your hand.",
    "Because d is the panel’s width, the same pull moves a wide panel’s sheet further than a narrow one’s: resize the window and the curve keeps its shape in units of d. On release the site’s spring engine, critically damped, takes the sheet back to the edge; with reduced motion it is put back at once.",
  ],
  controls: [
    "Sheet: drag left or right past either edge and let go",
    "Pointer offset: holds the sheet at a pull, arrow keys step",
    "Let go: spring the held sheet back to the edge; Catch holds it where it is on the way; Pull again returns to the last pull",
  ],
  added: "2026-12-03",
};
