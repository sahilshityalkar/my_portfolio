import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "view-transitions",
  index: "021",
  title: "View transitions",
  summary:
    "Open an item from a list and watch it morph into its detail with document.startViewTransition, slow it down, switch it off, and read the pseudo-elements the browser built for it.",
  blurb: "Open an item and watch it morph into its detail, slowed down or switched off.",
  tech: "TypeScript · React · View Transitions API · view-transition-name · Web Animations API",
  category: "Motion",
  notes: [
    "`document.startViewTransition` takes a callback that changes the DOM. Before calling it the browser takes a snapshot of every element that has a `view-transition-name`; after it, it reads the same names again. Names found in both states become one group that moves and resizes from the old box to the new one while the old picture fades into the new; names found in only one state fade in or out. Nothing has to be measured by hand, which is the difference from FLIP.",
    "The callback has to finish the DOM change before it returns. React batches state updates, so the change is wrapped in `flushSync`: the new state is rendered and committed inside the callback, and focus moves to the detail (or back to the item it came from) in the same step. Where the API is missing, or the reader prefers reduced motion, the same change runs without it: the DOM simply changes. The transition is an enhancement on top of a state change that already works, so the fallback costs nothing.",
    "Every name must be unique on the page at each snapshot. The list carries four names per item (the box, the glyph, the code and the title) and the detail carries the same four for one item plus one for its body, so opening an item pairs four names, fades the other twenty out and fades the body in. The panel below predicts that from the names alone and checks it against `document.getAnimations()`, which lists each pseudo-element’s animation. Slow motion is nothing more than setting `playbackRate` on those animations.",
    "By default a group scales the old and new pictures of its box, so a 1px border swells into a blurred band. Here the box that morphs gets a `view-transition-class`; its own pictures are hidden and its group draws the frame and the fill at the true size, so the outline stays one pixel at every frame while the named glyph, code and title travel inside it.",
  ],
  controls: [
    "Instruments: click or press Enter to open; Back to the list, or Escape, returns focus to the item",
    "View transition: off runs the same change instantly",
    "Slow motion: one fifth speed; Show names: outline each named box",
  ],
  added: "2026-12-03",
};
