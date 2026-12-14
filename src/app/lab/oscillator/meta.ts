import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "oscillator",
  index: "041",
  title: "Oscillator",
  summary:
    "Pick a waveform, a frequency and a gain, then press Play to hear it while an AnalyserNode draws the wave on a triggered oscilloscope and its harmonics on a spectrum.",
  blurb: "Hear a waveform while a scope and a spectrum draw it.",
  tech: "TypeScript · Web Audio API · AnalyserNode · OfflineAudioContext · Canvas 2D",
  category: "Sound",
  notes: [
    "Every periodic sound is a sum of sines at whole multiples of its frequency, and the waveform only decides how loud each multiple is. A square wave is the odd harmonics at 1 over k, so the third sits 9.5 dB under the fundamental and the second is missing. A sawtooth has every harmonic at 1 over k. A triangle keeps the odd ones but at 1 over k squared, so the third is already 19.1 dB down, which is why it sounds almost as pure as a sine. The vermilion marks on the spectrum are those series; the line is what the analyser measures.",
    "An `OscillatorNode` does not draw a mathematically sharp square. A sharp corner would need harmonics above the Nyquist frequency, half the sample rate, and those would fold back as aliased tones. So the browser builds each waveform from a limited set of harmonics, all below Nyquist. The marks show every term of the series that would fit. Chrome stops short of Nyquist: measured here, its highest harmonic sits somewhere between about 16 and 22 kHz depending on the note, so the marks above that have no peak under them. You can see the cost on the scope: a ripple along every edge where the missing harmonics would have been, easiest to see on a high note. Raise the frequency and fewer partials fit, until a high square is down to three.",
    "The oscilloscope waits for a trigger. The analyser hands over its latest 8192 samples at whatever phase they happen to start, so drawing them as they come would make the wave slide across the screen. The page finds the first sample where the signal rises through zero, interpolates between the two samples either side, and starts the trace there: the same trick a hardware scope uses to make a periodic signal stand still.",
    "Before you press Play nothing makes a sound. The page renders the same oscillator and gain into an `OfflineAudioContext`, which computes samples without an output device, and runs the analyser’s own recipe on them: a Blackman window, an FFT, each bin’s magnitude over N in decibels. The live view swaps in the real `AnalyserNode`, which adds smoothing between frames.",
  ],
  controls: ["Play: starts the tone (silent until pressed)", "Waveform: four toggle buttons", "Sliders: arrow keys step, Page Up and Page Down jump"],
  added: "2026-12-03",
};
