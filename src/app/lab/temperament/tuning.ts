/**
 * Chords as just ratios and as equal-tempered semitones, and where their
 * harmonics nearly meet. Two tones beat at the difference between the two
 * partials that would coincide if the interval were just.
 */

export type Tuning = "equal" | "just";
export type ChordId = "major" | "minor" | "fifth" | "fourth" | "major-third" | "minor-third" | "major-sixth";

type Note = { semis: number; ratio: readonly [number, number] };
export const CHORDS: Record<ChordId, { label: string; notes: readonly Note[] }> = {
  major: { label: "Major triad, 4:5:6", notes: [{ semis: 0, ratio: [1, 1] }, { semis: 4, ratio: [5, 4] }, { semis: 7, ratio: [3, 2] }] },
  minor: { label: "Minor triad, 10:12:15", notes: [{ semis: 0, ratio: [1, 1] }, { semis: 3, ratio: [6, 5] }, { semis: 7, ratio: [3, 2] }] },
  fifth: { label: "Perfect fifth, 3:2", notes: [{ semis: 0, ratio: [1, 1] }, { semis: 7, ratio: [3, 2] }] },
  fourth: { label: "Perfect fourth, 4:3", notes: [{ semis: 0, ratio: [1, 1] }, { semis: 5, ratio: [4, 3] }] },
  "major-third": { label: "Major third, 5:4", notes: [{ semis: 0, ratio: [1, 1] }, { semis: 4, ratio: [5, 4] }] },
  "minor-third": { label: "Minor third, 6:5", notes: [{ semis: 0, ratio: [1, 1] }, { semis: 3, ratio: [6, 5] }] },
  "major-sixth": { label: "Major sixth, 5:3", notes: [{ semis: 0, ratio: [1, 1] }, { semis: 9, ratio: [5, 3] }] },
};

/** Harmonics in each tone, at amplitude 1/k: enough for the coincidences of every chord here. */
export const PARTIALS = 6;

const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
export const noteName = (midi: number) => `${NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
export const midiHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

export type Voice = { name: string; ratio: readonly [number, number]; just: number; equal: number; cents: number };
export type Beat = {
  lo: number;
  hi: number;
  /** The partial of the lower note and of the upper note that meet in just intonation. */
  kLo: number;
  kHi: number;
  /** Those partials' frequencies, and their difference: the beat rate, in each tuning. */
  equal: { fLo: number; fHi: number; rate: number };
  just: { fLo: number; fHi: number; rate: number };
};

export function analyse(chord: ChordId, root: number) {
  const f0 = midiHz(root);
  const voices: Voice[] = CHORDS[chord].notes.map(({ semis, ratio }) => {
    const just = (f0 * ratio[0]) / ratio[1];
    const equal = f0 * 2 ** (semis / 12);
    return { name: noteName(root + semis), ratio, just, equal, cents: 1200 * Math.log2(just / equal) };
  });
  const beats: Beat[] = [];
  for (let i = 0; i < voices.length; i++) {
    for (let j = i + 1; j < voices.length; j++) {
      // upper over lower as a fraction in lowest terms: a/b means partial a of
      // the lower note sits on partial b of the upper one
      const [ai, bi] = voices[i]!.ratio;
      const [aj, bj] = voices[j]!.ratio;
      let a = aj * bi;
      let b = bj * ai;
      const g = gcd(a, b);
      a /= g;
      b /= g;
      if (a > PARTIALS || b > PARTIALS) continue;
      const pair = (lo: number, hi: number) => ({ fLo: a * lo, fHi: b * hi, rate: Math.abs(a * lo - b * hi) });
      beats.push({ lo: i, hi: j, kLo: a, kHi: b, equal: pair(voices[i]!.equal, voices[j]!.equal), just: pair(voices[i]!.just, voices[j]!.just) });
    }
  }
  return { f0, voices, beats };
}
