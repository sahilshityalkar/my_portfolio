import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "swipe-actions",
  index: "073",
  title: "Swipe actions",
  summary:
    "Swipe the rows of a sample inbox to reveal their actions, tune the distance and speed thresholds that decide what a release does, and reach every action from the keyboard.",
  blurb: "Swipe the rows of a sample inbox and tune what decides each release.",
  tech: "TypeScript · Pointer Events · Canvas 2D · requestAnimationFrame",
  category: "Interface",
  notes: [
    "A swipe is judged once, at the moment the pointer lets go, from two numbers: how far the row has moved and how fast it was moving. The speed is the slope of a least-squares line through the pointer samples of the last 100 ms, the shaded band on the plot. A line through many samples is steadier than the gap between the last two, and a pointer that stops before letting go has a flat window, so it counts as a stop however fast it moved earlier.",
    "The rules run in order. Past the full-swipe distance the release commits, unless it was flung back. Otherwise a release faster than the fling speed opens or closes in the direction of the throw, wherever the row is. Otherwise distance decides: past the open distance it opens, short of it the row closes. That is why the sample flick opens the actions from 54 px, short of the 56 px distance: speed wins over distance.",
    "When the row is let go it does not start a fixed tween. The release velocity is handed to the site’s spring as its starting speed, so the row keeps the momentum of the finger and settles without a jolt. The lighter line on the plot is that settle.",
    "The actions are real buttons behind the row, in the tab order. Focusing one slides its row open so the focus ring is visible, and Enter runs it; archiving from the keyboard moves focus to the next row’s Archive. The rows use `touch-action: pan-y` and only claim the pointer once the movement is more sideways than vertical, so the list still scrolls on a phone.",
  ],
  controls: [
    "Drag or swipe a row sideways",
    "Tab: a row’s actions, which open the row",
    "Enter or Space: run the focused action",
    "Play: a recorded gesture on the first row",
  ],
  added: "2026-12-03",
};
