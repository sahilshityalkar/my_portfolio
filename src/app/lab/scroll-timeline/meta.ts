import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "scroll-timeline",
  index: "022",
  title: "Scroll timeline",
  summary:
    "Scroll a list animated by CSS animation-timeline: view() and scroll(), see each card’s progress plotted against the scroll offset, and switch to the JavaScript fallback.",
  blurb: "Scroll cards driven by CSS scroll timelines and plot each one’s progress.",
  tech: "CSS scroll-driven animations · @property · CSS counters · Canvas 2D · TypeScript",
  category: "Motion",
  notes: [
    "A scroll-driven animation is an ordinary CSS animation whose clock is a scroll position instead of time. With `animation-timeline: scroll(nearest block)` the clock is the nearest scroller’s offset, 0% at the top and 100% at the bottom: the bar beside the cards. With `view()` it is the element’s own passage through the scrollport, and `animation-range` picks which part of that passage counts. No script runs for either; the browser advances them as it scrolls.",
    "Each named range is two scroll offsets. For a card whose top sits at T, of height H, in a scrollport of height S: `cover` runs from T − S (its top edge enters at the bottom) to T + H (its bottom edge leaves at the top), `contain` from T + H − S to T, `entry` from T − S to T + H − S, and `exit` from T to T + H. Between them progress is linear, and outside them it holds, because the animation fills both ways. The plot draws exactly those ramps, and the readout puts the browser’s own value, read from the card’s `CSSAnimation` with `getComputedTiming()`, beside ours.",
    "The animation moves one registered custom property, a number from 0 to 1 and an integer from 0 to 100, and everything else reads it: the bar’s `scaleX` and the percentage, which is a CSS counter. That makes the fallback trivial and exact. Where `animation-timeline` is not supported, or when you switch it on, a passive `scroll` listener computes the same ranges once per frame and writes the same two properties, so the cards cannot look different; the readout counts the style writes that the CSS engine never needs.",
    "The support check is `CSS.supports(\"animation-timeline: view()\")` and the same for `scroll()`. Animating a custom property runs on the main thread; to let the browser run a scroll-driven animation off it, animate `transform` or `opacity` directly.",
  ],
  controls: [
    "List: scroll it, or focus it and use the arrow keys, Page Up and Page Down",
    "animation-range: which part of each card’s passage counts",
    "Watch: the card drawn in pencil",
    "JavaScript fallback: the same result from a scroll listener",
  ],
  added: "2026-12-03",
};
