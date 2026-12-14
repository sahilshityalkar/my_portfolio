import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "flip",
  index: "017",
  title: "FLIP",
  summary:
    "Shuffle, sort and reverse a grid of tiles animated with First, Last, Invert, Play, step through the four steps one at a time, and see where every tile started.",
  blurb: "Shuffle, sort and reverse a grid of tiles, one FLIP step at a time.",
  tech: "TypeScript · React · getBoundingClientRect · Web Animations API · SVG",
  category: "Motion",
  notes: [
    "Layout cannot be animated cheaply: changing a grid’s order moves every tile at once, and transitioning `top` and `left` would lay the page out again on every frame. FLIP turns the jump into a transform. Read every box (First), make the change (Last), read every box again, set a transform that puts each tile back where it was (Invert), then animate that transform to `none` (Play).",
    "The trick is that Invert and Play happen before the browser paints. Here the new order is committed with React’s `flushSync` inside the click handler, so the DOM is final and measurable on the next line, and the inverted transforms are on before the frame is drawn. The visitor never sees the tiles in their new places until they slide there. Step through stops between each step so you can see the states the eye normally never gets: in Invert the page looks exactly as before, though the DOM is already in its final order.",
    "Every tile keeps its size here (the two-column tiles stay two columns wide), so the inversion is a pure translate. When boxes change size too, FLIP adds a scale, and anything inside the box has to be counter-scaled or it stretches.",
    "Shuffle again while tiles are still sliding: `getBoundingClientRect` includes running transforms, so the new First is read from where each tile is drawn at that instant, the old animations are cancelled, and the new ones start from there. Nothing jumps.",
  ],
  controls: [
    "Shuffle, Sort, Reverse: rearrange the grid",
    "Step through, then Next step: one step at a time",
    "Tiles: click or press Enter to follow one",
  ],
  added: "2026-12-03",
};
