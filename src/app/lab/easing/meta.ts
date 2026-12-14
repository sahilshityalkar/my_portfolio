import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "easing",
  index: "015",
  title: "Easing",
  summary:
    "Drag the two handles of a cubic-bezier curve and watch the progress, the speed and a moving sample change, then copy the CSS.",
  blurb: "Drag two handles on a cubic-bezier curve and copy the CSS it makes.",
  tech: "TypeScript · Canvas 2D · Web Animations API",
  category: "Motion",
  notes: [
    "`cubic-bezier(x1, y1, x2, y2)` draws a curve from (0, 0) to (1, 1), pulled toward two handles. Across is time, up is progress, so the slope at any moment is the speed. The dots cut the duration into twenty equal slices of time and the same slices are ticked on the rails: where they bunch the motion is slow, where they spread it is fast. The CSS default, `ease`, is not symmetric: it is 80 percent of the way there at half time and peaks at 2.29 times linear speed a fifth of the way in.",
    "The curve is parametric. Both x and y are cubics of a hidden parameter that is not time, so to find the progress at a given moment you first solve `x(s) = t` for s, here with Newton’s method and bisection when Newton stalls, then read `y(s)`. That is why x1 and x2 must stay between 0 and 1: outside that range x could double back and one moment would have two answers. y has no such limit, which is how a curve overshoots or backs up.",
    "The filled square on the EASED rail is moved by the browser’s own `cubic-bezier`: a paused Web Animations API animation with that easing, whose `currentTime` the page sets each frame. The dot on the curve, the speed chart and the numbers come from the solver in this page. The dashed line carries the solver’s answer across to the rail, so if the two ever disagreed you would see the square leave it.",
  ],
  controls: [
    "P1, P2: drag, or arrow keys (Shift for 0.1)",
    "Time: scrub to any moment",
    "Play: run the sample on the rails",
  ],
  added: "2026-12-03",
};
