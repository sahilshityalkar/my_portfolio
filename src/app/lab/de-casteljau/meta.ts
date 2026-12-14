import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "de-casteljau",
  index: "033",
  title: "Bézier construction",
  summary:
    "Slide t and watch De Casteljau’s construction find the point on a cubic Bézier curve by nothing but repeated interpolation; drag the control points and see the arc length measured with the same construction.",
  blurb: "Slide t to find a point on a cubic Bézier by repeated interpolation.",
  tech: "TypeScript · Canvas 2D · Pointer events",
  category: "Graphics",
  notes: [
    "A cubic Bézier curve is four points and one rule. Take each side of the control polygon and mark the point a fraction t along it: three points, Q0 to Q2. Join them and do it again: two points, R0 and R1. Once more and one point is left, B(t), which is on the curve. Every step is a straight interpolation, which is why the method is exact and numerically steady, and why the canvas can draw the same curve with `bezierCurveTo`.",
    "The construction gives more than the point. The last segment, R0 to R1, is the tangent at B, and three times its length is the speed, how many pixels the point moves per unit of t. And the points along the way are the control points of the two halves: P0, Q0, R0, B for the part before t and B, R1, Q2, P3 for the part after. Show the two halves to see them picked out.",
    "t is not distance along the curve, and the ticks show it: at every 0.1 of t they bunch where the speed is low and spread where it is high. Arc length has no closed form for a cubic, so it is measured here with the construction itself. A curve is never shorter than its chord nor longer than its control polygon, and Gravesen’s estimate, the average of the two, is very close once they nearly agree. The curve is halved with De Casteljau until each piece’s polygon and chord are within 0.005 pixels, and the pieces are added up; the readout counts them.",
    "The length to t is the length of the first half of the split at t, and the ticks every tenth of the length are found by bisection on that. This is the step that animation along a path needs: move by equal lengths, not equal t, or the motion speeds up and slows down with the shape of the curve.",
  ],
  controls: [
    "Drag a control point; drag along the curve to move t",
    "Tab to a control point: arrow keys move it, Shift for bigger steps",
    "t slider: arrow keys step by 0.01",
  ],
  added: "2026-12-03",
};
