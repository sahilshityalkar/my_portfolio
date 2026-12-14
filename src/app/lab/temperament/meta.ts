import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "temperament",
  index: "045",
  title: "Temperament",
  summary:
    "Play a chord in equal temperament and in just intonation, switch between them while it sounds, and see how far each note moves and how fast its harmonics beat.",
  blurb: "Play a chord in two tunings and see each note move and its harmonics beat.",
  tech: "TypeScript · Web Audio API · PeriodicWave · Canvas 2D",
  category: "Sound",
  notes: [
    "Just intonation tunes each note of a chord to a small whole-number ratio of the root: a major third is 5:4, a fifth 3:2. Then the harmonics line up. On C4 at 261.63 Hz, the fifth harmonic of C and the fourth harmonic of a just E are both 1308.13 Hz. Equal temperament instead splits the octave into twelve equal semitones, each a factor of 2 to the 1/12, and only the octave stays pure. Its major third is 400 cents where the just one is 386.31, so E sits 13.69 cents sharp, and the two harmonics that should meet land at 1308.13 and 1318.51 Hz.",
    "Two tones a few hertz apart are heard as one tone pulsing at the difference: that pulse is beating. Each row of the lower drawing sums the two near-coincident harmonics, and the band is their envelope, the square root of a squared plus b squared plus 2ab times the cosine of 2 pi times the difference times t. The equal major third on C4 beats 10.38 times a second, the minor third from E to G 17.79, while the equal fifth is so close to pure that it drifts at 0.89. Beating is a difference in hertz, so move the root up an octave and every rate doubles while the cents stay put.",
    "So why does every keyboard use equal temperament? Just intonation is pure for one root only. Tune a keyboard justly in C, with D at 9:8 and A at 5:3, and the fifth from D to A comes out at 40:27, 21.5 cents flat, a fifth that beats hard. Equal temperament spreads the error evenly so every key is a little out and none is unusable. When you switch tuning or chord while it sounds, the page restarts every oscillator in phase, so the envelope drawn is the one you hear, paged through the seconds since it began.",
  ],
  controls: ["Play chord: silent until pressed", "Equal and Just: switch while it sounds", "Root slider: arrow keys step a semitone"],
  added: "2026-12-03",
};
