import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "voronoi",
  index: "029",
  title: "Voronoi",
  summary:
    "Drag seed points and watch each one’s cell, the region nearer to it than to any other seed, cut out by half-plane clipping, with the Delaunay triangulation on a switch.",
  blurb: "Each seed’s cell, cut out one half-plane at a time as you drag the seeds.",
  tech: "TypeScript · Canvas 2D · Pointer events",
  category: "Graphics",
  notes: [
    "A seed’s cell is every point closer to it than to any other seed. For one other seed, the points closer to ours form a half-plane, bounded by the perpendicular bisector of the two. The cell is what is left after intersecting all of those half-planes, so it can be built directly: start with a big rectangle and clip it by one bisector after another, the same Sutherland and Hodgman polygon clipping used to cut triangles to a screen. Slide the clips back to watch it happen.",
    "The order of the seeds is what makes it fast. Other seeds are tried nearest first, and after each clip the cell’s farthest corner, at distance R, bounds everything still to come: a seed more than 2R away has its bisector beyond R and cannot touch the cell. So the search stops early, and the readout counts how many bisectors were actually tested. A seed on the convex hull has a cell that runs off to infinity, so R stays as large as the bounding box and every seed has to be tried.",
    "Each clip edge remembers which seed made it, and that is all the Delaunay triangulation needs: two seeds are joined when their cells share an edge. Every corner of a cell is where three cells meet, the centre of a circle through three seeds with no seed inside it; switch the dual on to see those circles around the selected cell. The counts are checked against Euler’s formula for a triangulation: 2n-2-h triangles and 3n-3-h edges for n seeds with h on the hull.",
    "Cells are computed in a box ten thousand stages wide so the hull cells keep their true neighbours, then clipped once more to the stage for drawing. Add seed puts the new one at the Voronoi vertex farthest from its three seeds, among those inside the stage: the centre of the largest circle there that passes through three seeds and holds none.",
  ],
  controls: [
    "Drag a seed to move it; click empty paper to add one",
    "Tab to the selected seed: arrow keys move it, Shift for bigger steps",
    "Page Up and Page Down: select another seed; Delete removes it",
    "Clips applied: step the selected cell’s construction",
  ],
  added: "2026-12-03",
};
