import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "spirograph",
  index: "037",
  title: "Spirograph",
  summary:
    "Set the teeth of a ring and a wheel and where the pen sits, watch the wheel roll and draw, and see the greatest common divisor predict how many laps the curve needs to close.",
  blurb: "Roll a wheel inside a ring and let the gcd predict when the curve closes.",
  tech: "TypeScript · Canvas 2D · requestAnimationFrame",
  category: "Graphics",
  notes: [
    "A spirograph wheel rolls inside a toothed ring without slipping, so both gears have teeth of the same size and their radii are in the ratio of their tooth counts. When the wheel’s centre goes round the ring by an angle t, the wheel turns the other way by (R - r) / r times t. The pen, fixed in a hole at some distance from the wheel’s centre, adds that spin to the circle the centre travels, and the sum is a hypotrochoid.",
    "The curve closes when the wheel’s centre is back at the top of the ring and the wheel itself has made a whole number of turns at the same moment. One lap rolls R teeth of the wheel; the wheel is back at its own tooth 0 after a multiple of r teeth. Both happen first after lcm(R, r) teeth, which is r / gcd(R, r) laps of the ring. The panel works out the gcd with Euclid’s algorithm, one division per line.",
    "The same divisor gives the shape. The curve has R / gcd points. At the end of every lap the wheel is back at the top of the ring but has turned (R - r) / r times, usually not a whole number, so the numbered dots, where the pen is at each lap’s end, step round the small circle of the pen hole before they meet the start. A ring of 96 and a wheel of 60 share 12: five laps, eight points. Give the wheel 49 teeth instead and nothing is shared, so it takes 49 laps.",
    "The drawing is not traced from the animation. The whole curve is sampled once, with more samples per lap when the wheel spins fast against the ring, and the animation only decides how much of it to ink. That is why scrubbing the laps slider or switching to reduced motion shows exactly the same line.",
  ],
  controls: [
    "Ring teeth, wheel teeth and pen hole: the curve starts again",
    "Laps drawn: scrub the pen along the curve with the arrow keys",
    "Draw, Pause and Finish: run or complete the drawing",
  ],
  added: "2026-12-03",
};
