import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "link-graph",
  index: "055",
  title: "Link graph",
  summary: "See every page of this site and the links between them as a force-directed graph, drag pages to pin them, and read how many clicks each one is from the home page.",
  blurb: "Every page of this site and its links, as a graph you can drag and pin.",
  tech: "TypeScript · Canvas 2D · Pointer Events",
  category: "Data",
  notes: [
    "The graph is built from the same content modules the pages render from, the lab’s registry, the case studies and the notes, following the links each template draws: the home page’s sections, the breadcrumbs back to an index, the next case and the next note, and the previous and next experiment at the foot of every lab page. Anchors are dropped, so `/#work` counts as a link to the home page. A new experiment appears here as soon as it is registered.",
    "The layout is a small force simulation in the manner of d3-force. Every link is a spring with a rest length, every pair of pages pushes apart with a force that falls off as one over the distance between them, and the whole cools: a number called `alpha` scales every force and decays toward zero over about 300 ticks, so the drawing settles instead of jiggling forever. The first layout is run to rest before it is drawn, which is why the page opens still.",
    "Each spring’s correction is split between its two ends by how many links each has, so the busier end moves less, and a spring’s strength is one over the link count of its quieter end. Without the split, the lab index, tied to every experiment, would take a full share of every one of those pulls at once and be yanked about. d3-force makes the same choice by default, for the same reason.",
    "The header links are off at first because every page has them: switched on, every page gains a link to the home page and the drawing becomes a star. The readouts change with them: the mean distance from home stays put, since the header only links back, but every page becomes one click from home on the way back.",
  ],
  controls: [
    "Click a page: select it; drag it: move it and pin it where you drop it",
    "Arrow keys, with the drawing focused: move the selected page; Shift moves further",
    "Escape: release the selected page",
    "Page: select any page by its path",
  ],
  added: "2026-12-03",
};
