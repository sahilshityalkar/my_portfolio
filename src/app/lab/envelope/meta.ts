import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "envelope",
  index: "044",
  title: "Envelope",
  summary:
    "Drag the attack, decay, sustain and release of a note, read the AudioParam calls that make it, and press Play to hear it while the gain is measured from the live audio graph.",
  blurb: "Shape a note’s attack, decay, sustain and release, then play it.",
  tech: "TypeScript · Web Audio API · AudioParam automation · OfflineAudioContext · Canvas 2D",
  category: "Sound",
  notes: [
    "An envelope in Web Audio is not a loop that sets the volume every frame. It is a short list of `AudioParam` events handed to a `GainNode` at note on, with times on the audio clock, and the audio thread computes every sample from them. The panel on the right prints that list from the same function that schedules it, and the ink curve is the browser rendering it: a constant 1 through the `GainNode` in an `OfflineAudioContext`, so each output sample is the gain itself. When you press Play, a second constant source runs through a copy of the envelope into an `AnalyserNode`, and what it measures is drawn in colour over the ink.",
    "The decibel panel is the one to watch. A linear ramp is straight in gain but bends into a cliff in decibels, which is how the ear hears it: halfway through a linear release the note is only 6 dB down, and it does not pass 14 dB down until the last fifth of the time. `setTargetAtTime` approaches its target exponentially, a straight line in decibels. It never arrives, so its time constant is set from the release time: tau is the release over ln 1000, which puts the note 60 dB down when the release is over, the same RT60 used for rooms. Halfway, it is already 30 dB down.",
    "Note off can come at any moment, even during the attack (try the last preset). Calling `cancelScheduledValues` there would drop the ramp in flight and the gain would jump to wherever the previous event left it. `cancelAndHoldAtTime` cancels what comes later but holds the value already reached, so the release starts from there. It has one trap, which the rendered curve showed while this page was being built: a ramp always starts at the previous event, and when note off comes after the decay has ended there is nothing in flight to hold, so the release ramp would begin back at the end of the decay and the sustain would slide down. The plan pins the value with `setValueAtTime` first. Firefox did not have it when this was written; where it is missing, the page cuts the plan at note off by hand, ending the ramp at the value the model predicts, and the printed calls change to show it.",
  ],
  controls: [
    "Handles: drag, or arrow keys (Shift for 100 ms); up and down set the sustain",
    "Play note: one note, silent until pressed",
    "Sliders: arrow keys step, Page Up and Page Down jump",
  ],
  added: "2026-12-03",
};
