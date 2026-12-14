import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "plucked-string",
  index: "043",
  title: "Plucked string",
  summary:
    "Play a string synthesised by Karplus and Strong from your keyboard, set how long it rings and how hard it is plucked, and watch the delay line turn a burst of noise into a tone.",
  blurb: "Play a Karplus and Strong string from the keyboard and watch noise become tone.",
  tech: "TypeScript · Web Audio API · AudioBuffer · Canvas 2D",
  category: "Sound",
  notes: [
    "The whole instrument is one line of arithmetic. Fill a delay line N samples long with random noise: that is the pluck. Then read the oldest sample out, average it with the one after it, multiply by a loss factor rho a little under 1, and write the result back in at the other end. The output is whatever comes out of the line. On the first pass you hear noise; a few passes later the line holds a shape that repeats every trip, and a repeating shape is a pitch.",
    "The averaging is the clever part. Averaging two neighbouring samples is a gentle low-pass filter, and the signal goes through it once per pass, between 65 and 525 times a second here. High harmonics lose a little more on every trip than low ones, so the bright attack fades into a round tone, the way a real string loses its upper partials first. The decay plot shows it: the measured level drops fast at the start while the high harmonics die, then settles onto the slope predicted for the fundamental. Decay sets rho so that the fundamental falls 60 dB in the time you choose; brightness low-passes the noise burst before it goes in.",
    "The tuning has a catch worth noticing. The loop takes N plus half a sample (the average sits between two samples), so the pitch is the sample rate over N plus a half, and N has to be a whole number. Low notes land within a cent or so; high ones can be several cents out, because one sample is a bigger share of a short line. Real implementations add an all-pass filter to delay by a fraction of a sample. This one does not, and shows the error instead.",
    "Each note is computed in full when you press its key, up to four seconds of samples, and handed to an `AudioBufferSourceNode`, so what you hear is exactly the array the drawings read. Nothing sounds until you press a key; the first drawing is a pluck computed in silence from a fixed seed.",
  ],
  controls: [
    "Keys A W S E D F T G Y H U J K: play one octave, C to C (black keys on the top row)",
    "Keyboard buttons: Tab to a key, Enter or Space plays it",
    "Pass: look at the delay line on any trip, in silence",
    "Sliders: arrow keys step, Page Up and Page Down jump",
  ],
  added: "2026-12-03",
};
