import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "intersection",
  index: "090",
  title: "Intersection observer",
  summary:
    "Scroll a list of targets past an IntersectionObserver and watch its root rectangle, thresholds and reported ratios drawn to scale beside the ratio the layout gives at every moment.",
  blurb: "Scroll targets past an observer and see its reports drawn to scale.",
  tech: "IntersectionObserver · ResizeObserver · Canvas 2D",
  category: "Browser",
  notes: [
    "An `IntersectionObserver` does not tell you how visible a target is; it tells you when the visible fraction crosses one of the numbers you gave it as `threshold`. The browser checks after layout on each frame, and a target whose ratio is on the other side of a threshold since the last check gets an entry. Between thresholds it stays silent, so the bar in each row (the ratio the page computes from the layout every frame) runs ahead of the triangle (the ratio in the last entry), and they agree again only when the next threshold is crossed.",
    "An entry reports the ratio when the browser looked, not the threshold. Scroll slowly and a report for 0.5 lands a little past 0.5 in the direction you scrolled; press Page Down and it can land far past it, because several thresholds went by in one frame and only one entry arrives. The mean distance past the threshold under the drawing measures exactly that. Code that needs the threshold should compare against it, not expect the ratio to equal it.",
    "The root here is the scroller, so the root rectangle is its padding box, grown or shrunk by `rootMargin`. A negative margin counts a target as seen only once it is that far inside, and the dashed lines on the list show where; a positive margin reaches past the visible edge, which is how lazy loading starts work before a target scrolls into view, and only the drawing can show it. Target 06 is taller than the scroller, so unless a positive margin makes the root taller than it, its ratio cannot reach 1 and a threshold of 1 never fires for it: the dashed tick on its row marks the most it can reach.",
    "Observer options are fixed when it is constructed, so changing a threshold or the margin disconnects the old observer and builds a new one, and a new observer always reports every target once, crossing or not. Those are the rows marked first report, and the counts start again from them.",
  ],
  controls: [
    "List: scroll it, or focus it and use the arrow keys, Page Up and Page Down",
    "threshold and rootMargin: rebuild the observer",
    "Sweep: scroll the list end to end at a steady speed",
  ],
  added: "2026-12-03",
};
