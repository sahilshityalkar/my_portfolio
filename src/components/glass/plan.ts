/**
 * The glass's decisions, apart from the DOM and the canvas: how big the lens
 * is, which window it draws into, when the cached scene behind it is still
 * good, where the aperture is heading, when to drop quality, and whether the
 * first-visit demonstration may run. Loupe.tsx owns the state and the
 * listeners; everything here is a pure function of what it is given, so it
 * can be tested on its own (tests/glass-plan.test.ts).
 */

export type Mode = "off" | "lens" | "full";

/** The lens radius, in CSS px: a fifth of the short side, kept between 120 and 190. */
export const lensRadius = (w: number, h: number) => Math.round(Math.min(190, Math.max(120, Math.min(w, h) * 0.2)));

/**
 * The side of the small window a lens draws into. The aperture spring
 * overshoots a little and the readout hangs below, hence the margin.
 */
export const windowSide = (r: number) => Math.ceil(r * 2.3 + 64);

/** Where the small window sits so the lens centre is inside it, readout below. */
export const windowOrigin = (cx: number, cy: number, side: number) => ({
  x: Math.round(cx - side / 2),
  y: Math.round(cy - side / 2 + 16),
});

/**
 * Whether the glass draws into the small window rather than the whole
 * viewport: only a fine-pointer lens that has not opened past its own size
 * (a lens that has is flooding, and needs the whole viewport).
 */
export const wantsSmall = (coarse: boolean, mode: Mode, radius: number, lensR: number) =>
  !coarse && mode !== "full" && radius <= lensR * 1.12;

/** What the cached scene depends on besides the model and palette: rerender when it changes. */
export const sceneKey = (s: { scrollX: number; scrollY: number; w: number; h: number; dpr: number; focusGen: number }) =>
  `${s.scrollX},${s.scrollY},${s.w},${s.h},${s.dpr},${s.focusGen}`;

/**
 * Where the aperture heads for a mode, and on which spring: flooding (and
 * shrinking back from a flood to a lens) uses the slower flood spring.
 */
export function aperture(mode: Mode, prev: Mode, w: number, h: number): { target: number; spring: "aperture" | "flood" } {
  if (mode === "lens") return { target: lensRadius(w, h), spring: prev === "full" ? "flood" : "aperture" };
  if (mode === "full") return { target: Math.hypot(w, h) + 40, spring: "flood" };
  return { target: 0, spring: "aperture" };
}

/**
 * Adaptive quality, one frame at a time: after 40 frames in a row averaging
 * over 24 ms, a high-density screen drops to 1x. Returns the next counter and
 * whether to drop now.
 */
export function quality(frameAvg: number, dpr: number, slowFrames: number): { slowFrames: number; drop: boolean } {
  if (frameAvg > 24 && dpr > 1) {
    const n = slowFrames + 1;
    return n > 40 ? { slowFrames: 0, drop: true } : { slowFrames: n, drop: false };
  }
  return { slowFrames: 0, drop: false };
}

/**
 * Whether the first-visit demonstration may start: a fine pointer, no
 * reduced motion, the glass closed, the visitor still at the top of the page,
 * and the surname wide enough and on screen.
 */
export function demoMayRun(s: {
  fine: boolean;
  reduced: boolean;
  mode: Mode;
  scrollY: number;
  word: { width: number; top: number; bottom: number } | null;
  viewportH: number;
}) {
  if (!s.fine || s.reduced || s.mode !== "off" || s.scrollY > 40 || !s.word) return false;
  return s.word.width >= 50 && s.word.bottom >= 0 && s.word.top <= s.viewportH;
}
