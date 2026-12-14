import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "pathfinding",
  index: "096",
  title: "Pathfinding",
  summary:
    "Draw walls and mud on a grid and watch breadth-first search, Dijkstra and A* expand across the same map side by side, with the cells each one explored and the path it found.",
  blurb: "Draw walls and mud, then race three searches across the same grid.",
  tech: "TypeScript · Canvas 2D · Pointer Events",
  category: "Algorithms",
  notes: [
    "The three searches differ only in the order they take cells off the frontier. Breadth-first search uses a queue, so it expands cells in order of how many steps they are from the start. Dijkstra uses a heap keyed on the cost paid so far. A* uses the same heap keyed on that cost plus the Manhattan distance still to go, so cells that point away from the goal wait.",
    "Mud is what tells breadth-first search and Dijkstra apart: an open cell costs 1 to enter and a mud cell costs 5. Breadth-first search counts steps, not cost, so on the sample map it wades straight through the bog in the gap of the wall. Dijkstra and A* walk around the end of the wall instead: more steps, lower cost. On a map with no mud the three return paths of the same length.",
    "A* finds the same cost as Dijkstra while expanding far fewer cells, and it is allowed to because the Manhattan distance never overestimates: every step costs at least 1, so the guess is a lower bound. Ties in the heap are broken toward the cell nearer the goal, which is why it runs along the straight line instead of filling a wedge.",
    "Each search runs to the end once whenever the map changes, and records the step at which every cell was first seen and expanded. The animation only replays those records, which is why drawing shows the finished paths at once and the step slider can go backwards.",
  ],
  controls: [
    "Drag on a grid: draw with the chosen tool; start a stroke on a filled cell to rub out",
    "Drag the disc or the ring: move the start or the goal",
    "Focused grid: arrows move the cursor, Space toggles, Shift and arrows paint",
    "S and G: put the start or the goal at the cursor",
  ],
  added: "2026-12-03",
};
