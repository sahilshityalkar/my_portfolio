import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "clock-drift",
  index: "048",
  title: "Clock drift",
  summary:
    "Start two metronomes on one beat grid, one clicked from setInterval and one scheduled on the AudioContext clock, load the main thread, and see how late each click lands.",
  blurb: "Two metronomes under load, one on a timer and one on the audio clock.",
  tech: "TypeScript · Web Audio API · setInterval · StereoPannerNode · Canvas 2D",
  category: "Sound",
  notes: [
    "A page has two clocks. JavaScript timers run on the main thread and fire when it is free. `AudioContext.currentTime` belongs to the audio thread and counts samples at the rate of the sound hardware. Both metronomes here are driven by `setInterval`; what differs is what the timer does when it wakes. The beat grid is on the audio clock, and every click is measured against its place on it.",
    "The `setInterval` metronome starts a click at `currentTime`, as soon as it can. Its error has two parts. One is the timer’s own lateness, which grows when the main thread is busy. The other is quieter: the main thread does not see the audio clock move smoothly, it sees it jump a block at a time, at least 128 samples (2.9 ms at 44.1 kHz). The sample run shows it as diagonal stripes: 240 BPM is 11025 samples a beat, which is 17 samples more than a whole number of blocks, so each beat lands 17 samples further into a block and the error slides down 0.39 ms a beat until it wraps. The stripes there sit 10 to 13 ms above zero: a steady offset between when the timer runs and where the audio clock says it is, and it moves the click just the same. And `setInterval` does not fire twice to catch up: a wake that comes a whole beat late plays the next beat, and the page counts the beat that was never played.",
    "The audio clock metronome wakes every 25 ms, looks 100 ms ahead, and gives every beat in that window to `start(time)` with its exact place on the grid. Its timer is late in the same way (its worst wake is shown), but lateness only eats into the 100 ms of lookahead, and the click still starts on its sample. Only a gap longer than the lookahead would make a click late, and it would show up here. The heaviest load on the page blocks for at most 60 ms, so it should stay at zero.",
    "Drift is the slope. The timer follows the system clock and the grid follows the audio hardware’s; they come from different oscillators and need not agree, so a run of a few minutes can show the `setInterval` dots tilting. The drift figure leaves out the first 5 seconds, then compares the median lateness of the first third of the run with that of the last third. Medians are not moved by a burst of late beats, and each third is long enough to average over the stripes, so a slope from the stripes alone does not read as drift.",
  ],
  controls: [
    "Start: plays both metronomes (silent until pressed)",
    "Listen to: setInterval in the left ear, the audio clock in the right",
    "Tempo restarts the measurement while running",
    "Sliders: arrow keys step, Page Up and Page Down jump",
  ],
  added: "2026-12-03",
};
