import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "fling",
  index: "018",
  title: "Fling",
  summary:
    "Drag a strip and let go: see the velocity fitted to your last pointer samples, where friction alone would stop it, and how the glide is bent to land on an item.",
  blurb: "Let go of a dragged strip and see its fitted velocity and where it lands.",
  tech: "TypeScript · Pointer Events · getCoalescedEvents · Canvas 2D · requestAnimationFrame",
  category: "Motion",
  notes: [
    "The speed of a fling is not in the `pointerup` event: that event has a position and a time, nothing more. It has to be estimated from the moves before it. This page keeps every `pointermove` (with its coalesced events, where the browser offers them) and fits a straight line, by least squares, to the positions in the last 100 ms before the release. The slope is the velocity. One sample pair is too noisy, a long window lags behind a hand that is still speeding up, and if the hand stopped before letting go, the window holds no movement and v0 is zero.",
    "After the release the strip glides under exponential friction: the velocity is multiplied by the same factor every millisecond, so v(t) = v0 e^(-t/τ), and it travels exactly v0 τ before it stops. The decay slider is that factor per millisecond, the way iOS scroll views describe it, and the τ it gives, −1 ms over its natural log, is read out beside it.",
    "Snapping happens at the projected stop, not at the release. Because the stop is known the moment the finger lifts, the item nearest to it can be chosen then, and τ rescaled so the same exponential lands exactly on that item: v0 τ is the distance, so τ is simply the distance to the item over v0. The glide keeps the hand’s speed at the start and has no second phase where it settles. The dashed curve is free friction, the solid one the rescaled glide.",
    "When the release is too slow for that, or points away from the chosen item, τ would have to shrink below 0.4 or grow past 2.5 times its free value, so a critically damped spring starting at the release velocity brings the item home instead. Past either end the drag moves the strip a third as far, and the stop is held to the first or last item.",
  ],
  controls: [
    "Strip: drag and let go; focus it and press Left or Right to fling at the set speed",
    "Decay per ms, Snap to items: at rest, the same release is planned again",
    "Fling left, Fling right: the same, from buttons",
    "Replay sample flick: a generated flick, sampled at 60Hz",
  ],
  added: "2026-12-03",
};
