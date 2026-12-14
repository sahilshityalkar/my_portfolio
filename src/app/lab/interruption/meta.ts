import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "interruption",
  index: "016",
  title: "Interruption",
  summary:
    "Send a tween and a spring to a point on a track, click somewhere else while they are still moving, and watch the velocity of each: the tween jolts, the spring bends.",
  blurb: "Retarget a tween and a spring mid-flight and compare their velocities.",
  tech: "TypeScript · Canvas 2D · requestAnimationFrame",
  category: "Motion",
  notes: [
    "A tween is a function of time: a start, an end, a duration and an easing curve. Retarget it mid-flight and the usual thing to do is start a new tween from wherever it is now. The new tween’s opening velocity is the easing’s slope at zero times distance over duration, and it has no idea how fast the old one was going. With `ease-in-out` that slope is zero, so the object stops dead and starts again: the vertical drop on the plot. With `ease-out` the slope at zero is about 1.7, so the velocity leaps instead. Only by luck does it match.",
    "A spring is a state, not a schedule: a position, a velocity and a force pulling toward the target. Retargeting changes the target and nothing else, so the velocity carries straight through and the curve bends without breaking. The Δv readout is measured, not assumed: the velocity just after the click minus the velocity just before.",
    "Both run on one clock. The spring is the site’s own engine in `src/lib/spring.ts`, stepped at fixed 1/240 s steps. The tween’s velocity is the derivative of its `cubic-bezier`, solved for progress by bisection. A retarget lands at its exact instant rather than at the next frame, which is why the jump is drawn as a true vertical.",
    "This is why motion that follows input (a drag, a hover, a pointer) is better served by springs: input retargets constantly. A tween can be patched by feeding the current velocity into the next curve, but once it carries velocity from one segment to the next it has become half a spring.",
  ],
  controls: [
    "Track: click a point to retarget, or focus it and use the arrow keys (Page Up and Page Down jump, Home and End go to the ends)",
    "Replay the example: off to 50, sent on to 100 halfway",
    "Slow motion: one fifth speed, same plot",
    "Easing, duration, spring: at rest, the same retargets run again with the new setting",
  ],
  added: "2026-12-03",
};
