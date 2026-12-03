import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "springs",
  index: "002",
  title: "Springs",
  summary:
    "The motion engine behind this site, opened up: tune stiffness, damping and mass, and watch the same spring trace one curve at 30, 60 and 144 frames a second.",
  tech: "TypeScript · Canvas 2D · requestAnimationFrame",
  category: "Motion",
  notes: [
    "Every moving thing on this site, the glass that follows the pointer included, is driven by one damped spring in src/lib/spring.ts. A spring has no duration: it has a stiffness that pulls it toward the target, a damping that bleeds off speed, and a mass that resists both. The curve above is what those three numbers produce.",
    "The engine integrates on wall-clock time, not on frames. Each frame is cut into fixed steps of 1/240 of a second, so a phone at 60Hz and a monitor at 144Hz compute the same motion. The solid lines are the engine at three frame rates and they lie on top of each other.",
    "Switch on the comparison to see what happens without the fixed step: the same spring advanced once per frame drifts apart, settling sooner or later depending on the screen it runs on. That drift is why the site's motion feels the same on every device.",
    "The damping ratio tells you the character before you press play. Below 1 the spring overshoots and rings, at 1 it arrives as fast as it can without overshooting, above 1 it creeps in.",
  ],
  controls: ["Play: run the spring on the plate", "Sliders: arrow keys step, Page Up and Page Down jump"],
  added: "2026-12-03",
};
