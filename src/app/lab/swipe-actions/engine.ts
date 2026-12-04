import { Spring, type SpringConfig } from "@/lib/spring";

/** One action button's width in px. The leading side holds one, the trailing side two. */
export const BTN = 72;
export const LEAD_W = BTN;
export const TRAIL_W = 2 * BTN;
/** The window of pointer samples the release velocity is fitted over, in ms. */
export const WINDOW = 100;
/** How a released row settles: a little under critical damping, so it lands with a small overshoot. */
export const ROW_SPRING: SpringConfig = { stiffness: 380, damping: 36 };

/** A pointer sample: ms since the gesture began, and the row's offset in px (negative is to the left). */
export type Sample = { t: number; x: number };
export type Thresholds = { open: number; fling: number; full: number };
export type Kind = "open-leading" | "open-trailing" | "close" | "commit-leading" | "commit-trailing";
export type Outcome = { kind: Kind; reason: string };

/** The full-swipe distance: a share of the row, but never inside the open actions, or opening would commit. */
export const fullDistance = (width: number, frac: number) => Math.round(Math.max(frac * width, TRAIL_W + 24));

/**
 * Release velocity in px/s: the slope of a least-squares line through the
 * samples of the last WINDOW ms. A pointer that stopped before letting go
 * has a flat window and a velocity of zero, however fast it moved earlier.
 */
export function velocity(samples: Sample[], at: number) {
  const s = samples.filter((p) => p.t >= at - WINDOW && p.t <= at);
  if (s.length < 2) return 0;
  const mt = s.reduce((a, p) => a + p.t, 0) / s.length;
  const mx = s.reduce((a, p) => a + p.x, 0) / s.length;
  let num = 0;
  let den = 0;
  for (const p of s) {
    num += (p.t - mt) * (p.x - mx);
    den += (p.t - mt) ** 2;
  }
  return den ? (num / den) * 1000 : 0;
}

const px = (v: number) => `${Math.round(Math.abs(v))} px`;
const pps = (v: number) => `${Math.round(Math.abs(v))} px/s`;

/**
 * What a release does, in order of precedence: past the full-swipe distance
 * it commits (unless flung back); fast enough it opens or closes in the
 * direction of the throw, wherever it is; otherwise distance decides.
 */
export function decide(x: number, v: number, width: number, th: Thresholds): Outcome {
  const full = fullDistance(width, th.full);
  const dir = Math.sign(x);
  if (Math.abs(x) >= full && v * dir > -th.fling) {
    return { kind: dir > 0 ? "commit-leading" : "commit-trailing", reason: `${px(x)} is past the full swipe at ${full} px` };
  }
  if (Math.abs(v) >= th.fling) {
    const vdir = Math.sign(v);
    if (dir === 0 || vdir === dir) {
      return {
        kind: vdir > 0 ? "open-leading" : "open-trailing",
        reason: `${pps(v)} is over the fling speed of ${th.fling}${Math.abs(x) < th.open ? `, though ${px(x)} is short of ${th.open}` : ""}`,
      };
    }
    return { kind: "close", reason: `flung back at ${pps(v)}, over ${th.fling}` };
  }
  if (Math.abs(x) >= th.open) {
    return { kind: dir > 0 ? "open-leading" : "open-trailing", reason: `${px(x)} is past the open distance of ${th.open} px` };
  }
  return { kind: "close", reason: `${px(x)} is short of ${th.open} px and ${pps(v)} is under ${th.fling}` };
}

export const kindLabel: Record<Kind, string> = {
  "open-leading": "Opens Read",
  "open-trailing": "Opens Flag, Archive",
  close: "Closes",
  "commit-leading": "Toggles read",
  "commit-trailing": "Archives",
};

/** Where the row rests after an outcome (an archived row leaves to the left). */
export function restOf(kind: Kind, width: number) {
  if (kind === "open-leading") return LEAD_W;
  if (kind === "open-trailing") return -TRAIL_W;
  if (kind === "commit-trailing") return -width;
  return 0;
}

export type Demo = "flick" | "creep" | "long";
export const demoOptions = [
  { value: "flick", label: "Short flick to the left" },
  { value: "creep", label: "Slow short drag" },
  { value: "long", label: "Long drag to the left" },
] as const satisfies readonly { value: Demo; label: string }[];

/** Synthetic pointer samples for the demo gestures, one every 8 ms, ending at release. */
export function demoSamples(demo: Demo, width: number): Sample[] {
  const out: Sample[] = [];
  const add = (dur: number, to: number, ease: (u: number) => number) => {
    for (let t = 0; t <= dur + 1e-9; t += 8) out.push({ t, x: Math.round(to * ease(t / dur) * 10) / 10 });
  };
  if (demo === "flick") add(96, -54, (u) => u ** 1.6);
  else if (demo === "creep") add(504, -40, (u) => u);
  else add(704, -Math.round(width * 0.82), (u) => 1 - (1 - u) ** 2);
  return out;
}

/** The settle after release, sampled at 60 Hz, for drawing a gesture that was not played live. */
export function settle(from: number, v: number, to: number): Sample[] {
  const s = new Spring(from, ROW_SPRING);
  s.target = to;
  s.velocity = v;
  const out: Sample[] = [];
  let t = 0;
  while (s.step(1 / 60) && t < 2000) {
    t += 1000 / 60;
    out.push({ t, x: s.value });
  }
  out.push({ t: t + 1000 / 60, x: to });
  return out;
}
