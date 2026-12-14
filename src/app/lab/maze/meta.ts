import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "maze",
  index: "097",
  title: "Maze",
  summary:
    "Watch a seeded maze carved by the recursive backtracker, Prim or Kruskal, then solved by breadth-first search, and compare the texture each generator leaves behind.",
  blurb: "Three generators carve a seeded maze, each leaving its own texture.",
  tech: "TypeScript · Canvas 2D · requestAnimationFrame",
  category: "Algorithms",
  notes: [
    "All three generators start from a grid where every wall stands and knock walls down until every cell is reachable, without ever opening a loop. What they build is a spanning tree of the grid, so there is exactly one route between any two cells, and any search that reaches the exit has found the solution.",
    "The recursive backtracker is a random walk that refuses to revisit a cell and backs up along its own trail when it is stuck. Prim grows one tree outward: it takes a random cell from the frontier around the tree and joins it to a random neighbour already inside. Kruskal shuffles every interior wall and takes them in turn, knocking one down only when the cells on either side belong to different trees, which a union-find (union by size, with path halving) answers in near constant time. The cross marks a wall it kept because both sides were already joined.",
    "The order of carving sets each maze’s character. The backtracker runs as far as it can before turning back, so it leaves long corridors, about one cell in ten a dead end, and a winding route. Prim and Kruskal choose locally at random all over the grid, so they leave many short spurs, about one cell in three a dead end, and a far more direct route. On 24 by 15, where no route can be shorter than 38 cells, the mean route over seeds 1 to 100 is 109 cells for the backtracker, 58 for Kruskal and 43 for Prim. The table counts this on the current seed and over those hundred seeds.",
    "Every maze comes from a seeded generator, so a seed number always draws the same maze. The page builds the whole maze and its solution up front and only replays the record, which is why the step slider can go backwards.",
  ],
  controls: ["Generator, Size and Seed: carve a new maze", "Play and the Step slider: replay the carving and the search", "Sliders: arrow keys step, Page Up and Page Down jump"],
  added: "2026-12-03",
};
