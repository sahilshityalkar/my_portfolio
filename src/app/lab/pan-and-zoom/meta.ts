import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "pan-and-zoom",
  index: "068",
  title: "Pan and zoom",
  summary:
    "Pan and zoom an endless drawing board by drag, wheel, pinch or keys, and read the transform and the arithmetic that keeps the point under your pointer still.",
  blurb: "Move about an endless board by drag, wheel or pinch, with the arithmetic shown.",
  tech: "TypeScript · Canvas 2D · Pointer Events · WheelEvent",
  category: "Interface",
  notes: [
    "The whole view is three numbers: a scale k and a translation t, with screen = world × k + t. Panning adds to t. Zooming changes k, and if that were all, the drawing would grow away from the top left corner. To zoom toward the pointer, first find the world point w under the pointer p, w = (p - t) / k, then choose the new translation that puts w back under p: t' = p - w × k'. The panel under the stage works this through with the numbers of your last zoom and checks the result.",
    "Wheel steps are turned into a factor with an exponential, `exp(-deltaY × 0.002)`, so two small steps zoom exactly as far as one step twice the size, and zooming in and back out by the same amount returns to the same k. A trackpad pinch reaches the page as a `wheel` event with `ctrlKey` set and much smaller deltas, so it gets a larger constant. A two finger pinch on a touch screen is read from Pointer Events: the midpoint of the two fingers pans and the ratio of their distances zooms about it.",
    "A canvas that takes the wheel can trap a reader who is only scrolling the page. Here the wheel is left to the page when the page scrolled within the last 400 milliseconds, so a scroll that slides the board under a resting pointer carries on, and zooming starts once the pointer is deliberately on the board. Pinch is always taken.",
    "Nothing is drawn with the canvas scaled. Each redraw maps every point through the transform by hand, so strokes and labels keep their size in pixels; grid lines are snapped to the half pixel, the grid picks the finest power of ten that is at least 8 pixels apart, and the scale bar picks a 1, 2 or 5 length near 100 pixels. That keeps the board readable from a scale of 0.01 to 200,000 pixels per unit.",
  ],
  controls: [
    "Drag: pan",
    "Wheel or trackpad pinch: zoom toward the pointer",
    "Two fingers: pinch to zoom, move to pan",
    "Arrow keys: pan (Shift for more)",
    "Plus and minus: zoom about the centre",
    "0: reset the view",
  ],
  added: "2026-12-03",
};
