import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "life",
  index: "098",
  title: "Life",
  summary:
    "Run Conway’s Game of Life from classic patterns or your own drawing, step one generation at a time to see which cells the rule will birth and kill, and switch the edges between dead and wraparound.",
  blurb: "Draw or load a pattern, then step the Game of Life one generation at a time.",
  tech: "TypeScript · Canvas 2D · Pointer Events · requestAnimationFrame",
  category: "Algorithms",
  notes: [
    "The whole rule fits in the table beside the grid: count a cell’s eight neighbours; a dead cell with exactly three comes alive, a live cell with two or three stays alive, and every other cell is dead in the next generation. Every cell is updated from the same old generation at once, so the step writes into a fresh grid instead of changing the one it reads. The outlined squares (born next) and dots (dies next) mark what that step will do before you take it.",
    "A real Life plane is infinite; this one is 64 by 40 cells, and what happens at the border is a choice. With the edges dead, cells past the border count as empty, and anything that flies off is cut down into debris against the wall. With wraparound the grid becomes a torus: the right edge borders the left and the bottom borders the top, so whatever leaves comes back.",
    "That choice decides the fate of the opening pattern. With dead edges, the Gosper gun keeps firing and its gliders break up at the bottom of the grid; from generation 99 the whole grid repeats every 60 generations. With wraparound switched on before Reset, the gliders come round the torus and hit the gun from behind, and the wreck it leaves settles by generation 598 into still lifes and blinkers that repeat every 2 generations.",
    "The state line is computed, not looked up. Every generation is hashed and remembered, and the first time a generation matches one seen before, the page knows the grid has entered a cycle and reports its period and where it began. A lone glider on the torus repeats every 1,280 generations: the time it takes to travel diagonally back to its own cell on a 64 by 40 grid.",
  ],
  controls: [
    "Click or drag on the grid: draw or erase cells",
    "Focused grid: arrows move the cursor, Space toggles a cell, N steps one generation",
    "Play, Step, Reset and Wraparound: run the simulation",
  ],
  added: "2026-12-03",
};
