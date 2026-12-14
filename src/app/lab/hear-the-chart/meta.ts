import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "hear-the-chart",
  index: "046",
  title: "Hear the chart",
  summary:
    "Step through a line chart of sample data with the arrow keys and hear each value as a pitch, or play the whole series, with the value-to-pitch mapping drawn as a second axis.",
  blurb: "Step along a line chart with the arrow keys and hear each value as a pitch.",
  tech: "TypeScript · Web Audio API · ARIA slider pattern · Canvas 2D",
  category: "Sound",
  notes: [
    "The chart reaches you three ways at once. The line is drawn on a canvas, which a screen reader cannot read, so the canvas is hidden from it and the element around it does the talking: a single focusable element with the `slider` role, whose `aria-valuetext` names the current point in words. The arrow keys move one point at a time, a screen reader reads the new point, and with sound on, the tone says whether it went up or down. Under the chart sits a sentence with the range and the extremes, and the full data as a table, for anyone who would rather read than listen.",
    "Pitch is heard on a logarithmic scale: every doubling of frequency is one octave, whatever the starting point. So the page maps each value to the logarithm of frequency, from A3 at the minimum to A5 at the maximum, and equal steps in value sound like equal musical intervals. Switch to Hz and watch the pitch axis on the right: the bottom octave squeezes into the lower third of the chart, and the readout shows one semitone covering 3.78 times more value at the top than at the bottom. Snapping to semitones makes the series sound like notes, at the cost of hiding any change smaller than a semitone’s band.",
    "Play schedules the whole series at once: one triangle-wave oscillator, its frequency set with `setValueAtTime` at each point’s time on the audio clock. The cursor reads `AudioContext.currentTime` every frame and follows the sound, not the other way round, so a busy main thread can make the cursor late but cannot make the tone stumble.",
  ],
  controls: [
    "Chart: Left and Right step, Page Up and Page Down jump ten, Home and End",
    "Space or Enter on the chart: play from the cursor",
    "Click or drag on the chart: move the cursor",
  ],
  added: "2026-12-03",
};
