import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "double-pendulum",
  index: "025",
  title: "Double pendulum",
  summary:
    "Two double pendulums leave the same position with the same time step, one integrated with RK4 and one with forward Euler; watch their energy errors grow apart on a log scale while the lower bobs draw their paths.",
  blurb: "RK4 against forward Euler on twin pendulums, their energy errors on a log scale.",
  tech: "TypeScript · Canvas 2D · requestAnimationFrame",
  category: "Motion",
  notes: [
    "A double pendulum has no friction here, so its energy should stay exactly where it started. Any change in the readout is error made by the integrator, which makes energy the honest test of a numerical method: you do not need the true answer to know a run has gone wrong.",
    "Forward Euler takes the slope at the start of each step and walks along it. On a swinging pendulum that slope points a little outward of the true orbit, so the steps add energy on the whole: the drift is positive and builds up, and the bob swings higher and faster than it should. RK4 samples four slopes across the step and blends them, so its accumulated error shrinks with the fourth power of the step. At the default 10 ms it loses a few thousandths of a percent while Euler gains tens of percent: about four orders of magnitude less error for four times the work, which the slope count in the readouts shows.",
    "Both run on fixed steps from an accumulator, not once per frame, so the step slider is the only thing that sets the accuracy and the result does not depend on your screen’s refresh rate. Shrink the step tenfold, from 10 ms to 1 ms, and Euler’s drift at 6 s only falls about tenfold, from about +33% to about +3%, as a first-order method should, while RK4's falls from a few thousandths of a percent to a few hundred-millionths.",
    "The two traces part after a few seconds even when both integrators are good. The double pendulum is chaotic: a tiny difference in state grows exponentially, so after enough time no integrator follows the exact path, and conserving energy is the best you can ask of one. A symplectic method such as semi-implicit Euler is the usual next step for long runs, because its energy error stays bounded instead of building up.",
  ],
  controls: ["Play and Pause; Restart runs both again from the start", "Sliders: arrow keys step, Page Up and Page Down jump"],
  added: "2026-12-03",
};
