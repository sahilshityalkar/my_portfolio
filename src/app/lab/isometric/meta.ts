import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "isometric",
  index: "028",
  title: "Isometric",
  summary:
    "Stack cubes on an isometric grid by clicking their faces or with a keyboard cursor, scrub the order they are painted in, and export the drawing as SVG.",
  blurb: "Stack cubes on an isometric grid, scrub their paint order, and export SVG.",
  tech: "TypeScript · Canvas 2D · SVG · Blob",
  category: "Graphics",
  notes: [
    "An isometric drawing is a parallel projection: each step along x, y or z moves the pen by a fixed screen vector, so a cube at (x, y, z) lands at x·X + y·Y + z·Z and parallel edges stay parallel. For the projection to be a true view of a cube, not a sheared one, the two rows of that 2 by 3 matrix must be perpendicular and equally long. With the floor axes at an angle a below the horizontal, that leaves the vertical edge sqrt(2 cos 2a) times as long as a floor edge.",
    "At 30 degrees that factor is exactly 1, which is what makes isometric iso: all three axes are shortened alike, to sqrt(2/3), or 81.6 percent. Pixel art prefers floor lines two pixels across for each one up, 26.57 degrees, because they step cleanly; the same rule then makes vertical edges 1.095 times the floor edges. The two floor axes are shortened alike, to 79.1 percent, and the vertical less, to 86.6 percent: two scales instead of one, which is what dimetric means. Switch the projection and watch the readouts.",
    "There is no depth buffer. Each cube is painted whole, back to front, sorted by x + y + z. The painter’s algorithm fails in general, but not here: two unit cubes on a grid can only overlap on screen if one is ahead of the other along every axis where they differ, so the larger sum is always the nearer cube, and cubes with equal sums never overlap. Scrub Painted to see the order. A face pressed against a neighbour is never seen, so it is skipped rather than painted over.",
    "Clicking works the same way in reverse: the faces are tested front to back and the first one under the pointer decides where the new cube goes, on top, to the left or to the right of it. The SVG export writes the same faces, in the same order, as polygons in your current colours.",
  ],
  controls: [
    "Click a face: add a cube against it; Shift-click removes",
    "Arrow keys on the drawing: move the cursor along x and y",
    "Shift with Up or Down, or Page Up and Page Down: move it in z",
    "Enter or Space: fill or empty the cell; Delete empties it",
  ],
  added: "2026-12-03",
};
