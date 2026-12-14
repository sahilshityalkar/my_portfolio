import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "smoothing",
  index: "051",
  title: "Smoothing",
  summary: "Smooth a noisy sample series with a simple and an exponential moving average of the window you choose, and read the lag each one adds in samples.",
  blurb: "Smooth a noisy series with two moving averages and read the lag of each.",
  tech: "TypeScript · Canvas 2D · Float64Array",
  category: "Data",
  notes: [
    "The series is sample data made to be checked: a known signal (a level, a step up at sample 90, a slow wave) plus seeded normal noise. Because the signal is known, the page can separate what each average gets wrong into lag and leftover noise. The simple moving average is the mean of the last n samples, kept as a running sum; the exponential one is e = α × x + (1 − α) × e, started on the first sample.",
    "Both look only backwards, so both trail the signal. The usual pairing α = 2 ÷ (n + 1) is chosen so the two have the same mean delay, (n − 1) ÷ 2 samples, and it also leaves them the same share of the noise: both shrink its standard deviation by about √n. The table measures all of it rather than quoting the formulas: the mean delay as the centre of each filter’s response to a single impulse, the lag on a clean step, the noise on this sample.",
    "What differs is the shape of the lag, which the close-up shows on a clean step. The simple average climbs in a straight line and reaches the full step once its whole window lies after it, at +(n − 1); the exponential one moves sooner, so it is past half way first, then creeps, and reaches 90% later. Pick the simple one when a change must be fully reflected after a known time, the exponential one when an early hint matters more and you cannot keep n samples around.",
    "A centred moving average, which looks n ÷ 2 samples ahead as well as back, has no lag at all. It is not drawn because it cannot be computed for the newest samples, which is the only place a live chart needs it.",
  ],
  controls: [
    "Window: arrow keys step, Page Up and Page Down jump",
    "Noise: the standard deviation of the noise, on the same draws",
    "New noise: draw fresh noise over the same signal",
  ],
  added: "2026-12-03",
};
