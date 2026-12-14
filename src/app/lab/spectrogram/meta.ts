import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "spectrogram",
  index: "047",
  title: "Spectrogram",
  summary:
    "See a sample clip of a sweep, two close tones and three clicks as a spectrogram, change the FFT size to trade sharp time for sharp frequency, then play it or turn on your microphone to watch it scroll live.",
  blurb: "Trade sharp time for sharp frequency by changing the FFT size of a spectrogram.",
  tech: "TypeScript · Web Audio API · AnalyserNode · getUserMedia · FFT · Canvas 2D",
  category: "Sound",
  notes: [
    "A spectrogram is a row of spectra laid side by side: cut the sound into short windows, run each through a Fourier transform, and paint every frequency bin as a cell whose darkness is its level in decibels. The still picture is computed on the page from the sample clip with the same recipe an `AnalyserNode` uses: a Blackman window, an FFT of N samples, each magnitude over N in dB. When a column of the picture spans more than a quarter of a window, several FFTs fall inside it and each bin keeps its loudest value, so a click between two columns is never lost. Play it and the live `AnalyserNode` paints the same picture as it scrolls, except that it is read once per screen frame (about 17 ms on a 60 Hz screen), so at the smallest sizes a click can fall between two reads.",
    "The FFT size is the one decision, and it cannot be won. N samples at 48 kHz give bins 48000 over N hertz apart and a window N over 48000 seconds long. A small window catches the clicks as hairlines but smears every tone over hundreds of hertz, so the pair 300 Hz apart melts into one band at 256 samples. A large window splits that pair cleanly and stretches each click into a bar more than a tenth of a second wide.",
    "The readouts measure both blurs at half amplitude, 6 dB down, from the window itself: how long a click stays above half its peak, and how wide a pure tone’s peak is. Double N and one doubles while the other halves; their product stays at 0.93 for every size. That is the uncertainty principle of the Fourier transform, and the only way around it is a different window, which moves the constant but never removes it.",
    "The microphone stays off until you press its button, feeds the analyser only (nothing is played back, so there is no feedback), and is released when you stop or hide the tab. Nothing leaves your device. With reduced motion the live picture does not scroll: a cursor wipes across a fixed sheet instead.",
  ],
  controls: ["FFT size and Frequency axis: two selects", "Play the sample: plays the clip and draws it live", "Use microphone: asks for permission first"],
  added: "2026-12-03",
};
