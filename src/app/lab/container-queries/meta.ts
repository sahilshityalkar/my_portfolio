import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "container-queries",
  index: "010",
  title: "Container queries",
  summary:
    "Resize the container around a sample card, by dragging its edge or with the keys, and watch each @container rule in its stylesheet light up as the browser starts and stops applying it.",
  blurb: "Narrow a container and watch its @container rules switch on and off.",
  tech: "TypeScript · CSS @container · container-type: inline-size · ResizeObserver · getComputedStyle",
  category: "Type and layout",
  notes: [
    "The card never asks how wide the window is. Its box is a size container, declared with `container: card / inline-size`, and the card’s layout lives in three `@container` rules that ask how wide that box is. Drag the box narrower and the card steps down from three columns to a picture beside text, to a picture above a title, while the window stays the same width. That is what makes a component portable: the same card works in a sidebar and in a full-width row without knowing which it is in.",
    "The highlight is not worked out in script. Each `@container` rule also sets a custom property of its own on the card, and after every resize the page reads those properties back with `getComputedStyle`. A rule is lit because the browser applied it, so what you see is the browser’s answer, at the exact pixel it changes.",
    "Note which width a query tests: the container’s content box, not the box you drag. This container has 12 px of padding and a 1 px border on each side, so the rule for 340 px begins when the dragged box is 366 px wide. The ruler is drawn at full size and its ticks sit at the content edge, 13 px in from the outer one.",
    "`inline-size` containment is also why the query cannot loop: the container’s width may not depend on its contents, so a rule that changes the card can never change the width the rule was tested against. A block can query its container, never itself, which is why the queries live on the card and the container type on the box around it.",
  ],
  controls: [
    "Container edge: drag, or focus it and use the arrow keys (Shift for steps of 20 px), Page Up and Page Down, Home and End",
    "Slider: arrow keys step, Page Up and Page Down jump",
  ],
  added: "2026-12-03",
};
