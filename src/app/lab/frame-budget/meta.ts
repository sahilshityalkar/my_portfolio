import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "frame-budget",
  index: "024",
  title: "Frame budget",
  summary:
    "Add milliseconds of work to every animation frame and watch a square moved by JavaScript start to skip while one moved by a CSS transform animation keeps going, with every frame time in a histogram.",
  blurb: "Load every frame with work and see script motion skip while CSS keeps pace.",
  tech: "TypeScript · requestAnimationFrame · Web Animations API · Canvas 2D",
  category: "Motion",
  notes: [
    "A display refreshes on a fixed beat, every 16.7 ms at 60Hz and every 8.3 ms at 120Hz. The page measures yours first, from the median gap between thirty animation frames with no work in them, and draws that beat on the histogram as the budget and its multiples.",
    "Both squares follow the same clock, so whenever both are drawn they are in the same place. The top one is placed by a `requestAnimationFrame` callback, which then spins in a busy loop for the milliseconds you set. Once the work and the browser’s own rendering no longer fit in one refresh, the frame misses its slot and waits for the next. That is why the bars gather near whole multiples of the budget instead of spreading out: frame times come in steps. The square does not slow down, because its position comes from the clock; it jumps, and the ticks under it spread apart.",
    "The bottom square is a Web Animations API animation of `transform` alone. Browsers can hand an animation of `transform` or `opacity` to the compositor, which produces frames on its own thread, so it keeps a steady pace however long the main thread is busy. Animate `width` or `left` instead and it falls back to the main thread and stutters with the rest.",
    "The lesson cuts both ways. The compositor keeps motion smooth, but it cannot keep a page responsive: clicks, typing and every script still wait in line behind the busy loop. Try to drag the slider at 50 ms.",
  ],
  controls: ["Work a frame: arrow keys step, Page Up and Page Down jump", "Play, Pause: both squares and the busy loop"],
  added: "2026-12-03",
};
