import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "step-sequencer",
  index: "042",
  title: "Step sequencer",
  summary:
    "Program sixteen steps of synthesised kick, snare and hat, set the tempo and swing, and watch a lookahead scheduler hand each note to the audio clock before it is due.",
  blurb: "Program sixteen drum steps while a lookahead scheduler queues each note.",
  tech: "TypeScript · Web Audio API · setTimeout · Canvas 2D",
  category: "Sound",
  notes: [
    "A browser has two clocks. The JavaScript timer is the one you can program, but it fires when the main thread gets round to it: a few milliseconds late on a quiet page, much later during a long task. The Web Audio clock, `AudioContext.currentTime`, runs on the audio thread and starts a sound at the exact sample you ask for. A sequencer that plays notes from `setTimeout` inherits all of the timer’s jitter.",
    "So the timer never plays anything. Every 25 ms it wakes, looks a short window ahead on the audio clock, and schedules each step that starts inside that window with its exact start time. The timer can be late by anything up to the window and the notes still land on the grid. The drawing shows it: the shaded window ahead of the playhead, the notes inside it already handed over, the timer’s irregular wakes underneath.",
    "The number worth watching is the least headroom: the shortest time between scheduling a note and hearing it. It starts near the lookahead, and every millisecond the timer runs late comes off it. Stall blocks the main thread for 60 ms at the worst moment, the timer’s last wake before the next note enters the window. With 100 ms of lookahead that note is still scheduled in time; set the lookahead to 30 ms and it sounds late, drawn with a tail to where it really started. A longer window is safer, but every change to the pattern then takes that much longer to be heard.",
    "Swing delays every odd sixteenth by a share of the step: at 50% the pairs are even, at 67% they are a triplet shuffle. The drums are synthesised from scratch: the kick is a sine falling from 150 to 45 Hz, the snare is high-passed noise over a short triangle tone, the hat is noise above 7.5 kHz that dies in 50 ms.",
  ],
  controls: [
    "Grid: Tab in, arrow keys move, Space or Enter toggles a step",
    "Home and End: first or last step of the row",
    "Play: starts sound (silent until pressed)",
    "Sliders: arrow keys step, Page Up and Page Down jump",
  ],
  added: "2026-12-03",
};
