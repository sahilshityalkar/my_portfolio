import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "toasts",
  index: "065",
  title: "Toasts",
  summary:
    "Raise toasts into a stack that holds only a few, hover or focus it to stop every timer, dismiss them from the keyboard, and read what a screen reader is told as each one appears.",
  blurb: "Raise a few toasts, pause them with hover or focus, and read what is announced.",
  tech: "React · aria-live · role=alert · requestAnimationFrame · Web Animations API · Canvas 2D",
  category: "Interface",
  notes: [
    "The stack shows at most a few toasts; the rest wait in a queue. A toast is announced when it appears, not when it is raised: announcing a burst of five at once would read out messages nobody can see yet, and by the time the last one shows up the reader has heard it long ago. The drawing below the stack is each toast’s life on one line: dashed while it waits, solid while it is on screen, and where it ended and why.",
    "A timed toast counts down only while it is on screen and nobody is reading it. Moving the pointer over the stack or focusing anything in it pauses every timer at once, and leaving lets them resume from where they were rather than restart, so nothing vanishes while you are halfway through it. The deadline tick on each lane moves right by exactly the length of each pause. The clock itself is the animation frame clock, so a hidden tab or a stage scrolled out of view gets no frames and no toast expires unseen. An error with a Retry button never times out: something you have to act on should not depend on how fast you read.",
    "There are two live regions, both in the page from the first render, because a region inserted at the same moment as its text is often not announced at all. Status messages go to a polite `role=status`, the failure to `role=alert`. Each message is added as its own node with `aria-atomic` false, so the same words twice are still read twice, and the toasts themselves are not live regions, so the countdown ticking inside them is never read out.",
    "From the keyboard, F8 moves focus to the newest toast and remembers where you were; Tab walks the stack, Escape dismisses the focused toast and hands focus to its neighbour, or back to where you came from when the stack is empty. Focus must be moved before the toast is removed: a focused element taken out of the page drops focus to the body, and the reader is lost.",
  ],
  controls: [
    "F8: jump to the newest toast, and back",
    "Tab: move through the stack",
    "Escape: dismiss the focused toast",
    "Pointer over or focus in the stack: pause every timer",
  ],
  added: "2026-12-03",
};
