import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "focal-point",
  index: "012",
  title: "Focal point",
  summary:
    "Drag a focal point on a picture and see object-fit and object-position crop it into a square, a wide and a tall frame, with what each frame keeps drawn on the original.",
  blurb: "Drag a focal point and see three frames crop one picture around it.",
  tech: "CSS object-fit · object-position · Canvas 2D · SVG",
  category: "Type and layout",
  notes: [
    "The picture is drawn on a canvas and handed to four ordinary `img` elements as a file. The three frames are real CSS: `object-fit` scales the picture to the box, `object-position` places it, and the browser does the cropping. The outlines on the original are the same arithmetic done in script, and the rings in the frames land on the lamp because the two agree.",
    "`object-fit: cover` scales the picture by the larger of the two ratios, box width over picture width and box height over picture height, so it fills the box and overflows on one axis. `object-position` then shares out that overflow: a value of p moves the picture left by p times the overflow. Equivalently, the point p of the way across the picture is pinned to the point p of the way across the box.",
    "So the simplest rule works. Writing the focal point’s own coordinates into `object-position`, `72.3% 21%` for the lamp, guarantees the focal point is always in frame, at any box size, with one rule and no script. It does not centre it: in the tall frame the lamp sits 72.3% of the way across, not in the middle. Centring needs a different value for every box, (f times the scaled width minus half the box) over the overflow, clamped to 0 to 100%, which is what the second mode computes from each frame’s measured size.",
    "With `contain` the picture is letterboxed instead, and `object-position` slides it inside the spare room. With `none` it keeps its natural 1200 by 800 pixels, and the frames become small windows onto it.",
  ],
  controls: [
    "Drag on the picture: move the focal point",
    "Arrow keys on the ring: 1% steps, Shift for 10%",
    "Sliders: arrow keys step, Page Up and Page Down jump",
  ],
  added: "2026-12-03",
};
