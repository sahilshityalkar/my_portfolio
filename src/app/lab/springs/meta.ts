import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "springs",
  index: "002",
  title: "Springs",
  summary:
    "The motion engine behind this site, opened up: tune stiffness, damping and mass, and watch the same spring trace one curve at 30, 60 and 144 frames a second.",
  blurb: "Tune stiffness, damping and mass and trace one spring at three frame rates.",
  tech: "TypeScript · Canvas 2D · requestAnimationFrame",
  category: "Motion",
  notes: [
    "Every moving thing on this site, the glass that follows the pointer included, is driven by one damped spring in `src/lib/spring.ts`. A spring has no duration: it has a stiffness that pulls it toward the target, a damping that bleeds off speed, and a mass that resists both. The curve above is what those three numbers produce.",
    "The engine integrates on wall-clock time, not on frames. Each frame is cut into fixed steps of 1/240 of a second, so a phone at 60Hz and a monitor at 144Hz compute the same motion. The solid lines are the engine at three frame rates and they lie on top of each other.",
    "The dashed lines show what happens without the fixed step: the same spring advanced once per frame drifts apart, overshooting more or less depending on the screen it runs on. The page opens on a stiff spring the site does not use, where the drift is easy to see; the last readout gives each rate’s overshoot. The site’s own presets are softer: Aperture’s overshoot still moves by a few points between 30 and 144Hz, and Glass and Flood are damped enough not to overshoot at all.",
    "The damping ratio tells you the character before you press play. Below 1 the spring overshoots and rings, at 1 it arrives as fast as it can without overshooting, above 1 it creeps in.",
  ],
  controls: ["Play: run the spring on the plate", "Sliders: arrow keys step, Page Up and Page Down jump"],
  added: "2026-12-03",
};
