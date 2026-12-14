import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "pointer-events",
  index: "089",
  title: "Pointer events",
  summary:
    "Draw with a pen, a finger or the mouse and see what each pointermove carried: the samples the browser coalesced into it, its predictions of where you were heading, and your pressure and tilt.",
  blurb: "Draw and see what each pointer event carried, from coalesced samples to tilt.",
  tech: "Pointer Events · getCoalescedEvents · getPredictedEvents · setPointerCapture · Canvas 2D",
  category: "Browser",
  notes: [
    "A pen or a fast mouse can report its position far more often than the screen refreshes, so the browser does not dispatch a `pointermove` for every report. It folds the reports that arrive between two frames into one event, and `getCoalescedEvents()` hands them back, each with its own position, pressure, tilt and timestamp. The stroke on the pad is drawn through every coalesced sample; switch on the events-only line to see the polygon a listener gets from the event positions alone, which cuts the corners off every fast curve.",
    "`getPredictedEvents()` goes the other way: the browser’s guess of where the pointer will be a few milliseconds from now, with timestamps in the future. A drawing app inks the predicted points for one frame and throws them away when the real event arrives, so the line seems to keep up with the pen. Each cross on the pad is a prediction, dotted to where the pen actually was at that time, and the mean miss is the average length of those dotted lines. On the tight part of a loop a straight-line guess overshoots outward.",
    "Pressure runs from 0 to 1; a mouse reports 0.5 while a button is down. `tiltX` and `tiltY` are the angles, in degrees, between the pen and the vertical in each axis; `altitudeAngle` and `azimuthAngle` say the same thing as an angle from the surface and a direction around it. When the browser lacks the last two the page converts from tilt with the formula in the spec, and the grey needles are the pen’s shadow on the surface, longer as it leans further.",
    "The pad sets `touch-action: none` and calls `setPointerCapture` on `pointerdown`, so a finger draws instead of scrolling and a stroke continues when the pen slides off the edge. The first stroke you see is sample data: generated at 240 Hz, dispatched as 60 Hz events of four samples each, with predictions made by extrapolating the last two samples in a straight line. Your own strokes are recorded exactly as your browser delivers them.",
  ],
  controls: [
    "Pad: draw with a pen, a finger or the mouse",
    "Event slider: arrow keys step through the events",
    "Replay sample: the sample stroke at quarter speed",
    "Back to sample, Clear: leave your drawing or start a new one",
    "Predictions, Tilt, Events only line: switch each layer",
  ],
  added: "2026-12-03",
};
