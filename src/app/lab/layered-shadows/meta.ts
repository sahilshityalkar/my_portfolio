import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "layered-shadows",
  index: "078",
  title: "Layered shadows",
  summary:
    "Build a soft shadow from several box-shadow layers spaced on a curve, compare it with one box-shadow of the same reach and darkness, see how each falls off below the card, and copy the CSS.",
  blurb: "Stack box-shadow layers on a curve and compare them with a single shadow.",
  tech: "TypeScript · CSS box-shadow · Canvas 2D",
  category: "Tools",
  notes: [
    "The blur radius of a `box-shadow` is not a size you see. The CSS specification defines the shadow as the box’s shape blurred by a Gaussian whose standard deviation is half the blur radius, so one shadow has exactly one falloff: an S-shaped fade centred on the shadow’s own edge, running from about the blur radius inside it to the blur radius outside. With a blur twice the offset, the card’s edge already sits inside that fade, so the single shadow is one long, even slope. The plot is that definition worked out for the card on the stage, along its centre line.",
    "A layered shadow lists several shadows, small and sharp near the card, large and soft far from it, with offset and blur growing along a curve (the table lists where each layer sits on it). The browser paints the later layers under the earlier ones and composites them over the page, so the light that gets through is the product of what each layer lets through. The faint lines are the layers alone; the ink line is their product, which drops fast right at the edge and then thins out slowly: a dark contact and a soft fringe, closer to how a real shadow falls off.",
    "The comparison is only fair if both shadows are equally dark, so the opacity is split rather than repeated. Each layer gets a = 1 minus (1 minus opacity) to the power 1/n, rounded to three places, which makes the stack as dark as the single shadow, to that rounding, where every layer overlaps fully. Repeat the full opacity on each layer instead and five layers at 0.3 come out at 83% there.",
    "Each layer is one more blurred rectangle for the browser to paint, so a long stack on an element that repaints every frame costs more than one shadow. On the doubling curve, ten layers at the default sizes put the first five under a pixel of offset: the table shows them, and the plot shows how little they change.",
  ],
  controls: [
    "Layers, offset, blur and opacity: arrow keys step, Page Up and Page Down jump",
    "Curve: how offset and blur grow from layer to layer",
    "Copy CSS: the layered box-shadow",
  ],
  added: "2026-12-03",
};
