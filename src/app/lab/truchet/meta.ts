import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "truchet",
  index: "032",
  title: "Truchet tiles",
  summary:
    "Click tiles to turn them a quarter and watch the curves they make join and split, in arcs or diagonals, from a seeded random fill.",
  blurb: "Click tiles to turn them a quarter and watch their curves join and split.",
  tech: "TypeScript · Canvas 2D · Union-find",
  category: "Graphics",
  notes: [
    "Every tile here has two states, one the other turned a quarter. In the arc set, after Cyril Smith’s 1987 variant of Sébastien Truchet’s 1704 tiles, each tile carries two quarter circles round opposite corners; both meet the tile’s edges at their midpoints, so whatever its neighbours do, every curve passes smoothly from tile to tile. In the diagonal set each tile carries one corner to corner line, and the lines meet at the corners instead.",
    "The drawing is a graph, and the counts under it are its connected components, found with union-find. For arcs the nodes are the edge midpoints. Inside the grid each midpoint is shared by two tiles and touched by exactly one arc from each, so every node has two neighbours and every curve is either a closed loop or a path from border to border. Turning one tile swaps which two of its four midpoints each arc joins. That can cut one curve into two or splice two into one; when both arcs lie on paths to the border it can instead trade the paths' far ends, and the counts stay the same.",
    "Fill shows a second consequence. Curves that never cross split the plane into regions that two colours can always fill, and for these tiles the colouring is local: shade a tile’s corner discs when its row plus column plus state is even and the band between them when it is odd, and every neighbour comes out opposite. No search is needed. For diagonals, whose corners can meet any number of lines from none to four, Fill instead shades the rooms that no gap connects to the border, found by joining the half tiles that share an edge.",
    "The seeded fill draws one number per tile from a `mulberry32` generator and sets state 0 when it falls below the bias, so the same seed always gives the same drawing, and moving the bias flips tiles one way only. Turn a tile and Undo turns puts the seeded fill back.",
  ],
  controls: [
    "Click a tile: turn it a quarter",
    "Arrow keys on the grid: move the cursor; Home and End jump along the row",
    "Enter or Space: turn the tile under the cursor",
  ],
  added: "2026-12-03",
};
