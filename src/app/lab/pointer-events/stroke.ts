/**
 * The data the pad records. One Frame is one dispatched event: the event's own
 * position (e), the samples the browser folded into it (c, from
 * getCoalescedEvents) and its guesses about the next few (p, from
 * getPredictedEvents). Positions are CSS pixels on the pad at the size the
 * stroke was drawn at (w by h); times are milliseconds.
 */

export type Sample = { x: number; y: number; t: number; p: number; tx: number; ty: number; alt: number; az: number };
export type Frame = { kind: "down" | "move"; e: Sample; c: Sample[]; p: Sample[] };
export type Stroke = { type: string; w: number; h: number; frames: Frame[] };

const TAU = Math.PI * 2;

/** Altitude and azimuth from tiltX and tiltY, the conversion the Pointer Events spec gives. */
export function anglesFromTilt(tiltX: number, tiltY: number): { alt: number; az: number } {
  const rad = Math.PI / 180;
  if (tiltX === 0 && tiltY === 0) return { alt: Math.PI / 2, az: 0 };
  if (Math.abs(tiltX) === 90 || Math.abs(tiltY) === 90) {
    const az = Math.abs(tiltX) === 90 ? (tiltX > 0 ? 0 : Math.PI) : tiltY > 0 ? Math.PI / 2 : (3 * Math.PI) / 2;
    return { alt: 0, az };
  }
  const tx = Math.tan(tiltX * rad);
  const ty = Math.tan(tiltY * rad);
  let az = Math.atan2(ty, tx);
  if (az < 0) az += TAU;
  return { alt: Math.atan(1 / Math.hypot(tx, ty)), az };
}

type Angled = PointerEvent & { altitudeAngle?: number; azimuthAngle?: number };

/** One sample from a pointer event, relative to the pad's box. */
export function toSample(ev: PointerEvent, box: DOMRect): Sample {
  const e = ev as Angled;
  const tx = e.tiltX || 0;
  const ty = e.tiltY || 0;
  const own = typeof e.altitudeAngle === "number" && typeof e.azimuthAngle === "number";
  const { alt, az } = own ? { alt: e.altitudeAngle!, az: e.azimuthAngle! } : anglesFromTilt(tx, ty);
  return { x: e.clientX - box.left, y: e.clientY - box.top, t: e.timeStamp, p: e.pressure, tx, ty, alt, az };
}

/** Every sample the pen reported, in order: the down, then each event's coalesced samples. */
export function pathOf(s: Stroke): Sample[] {
  const out: Sample[] = [];
  for (const f of s.frames) out.push(...(f.kind === "down" ? [f.e] : f.c));
  return out;
}

/** Where the pen was at time t, by linear interpolation along the path; null outside it. */
export function positionAt(path: Sample[], t: number): { x: number; y: number } | null {
  if (!path.length || t < path[0]!.t || t > path[path.length - 1]!.t) return null;
  let lo = 0;
  let hi = path.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (path[mid]!.t <= t) lo = mid;
    else hi = mid;
  }
  const a = path[lo]!;
  const b = path[hi]!;
  const k = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0;
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
}

const median = (v: number[]) => {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

export type Stats = {
  moves: number;
  coalesced: number;
  predicted: number;
  /** Predictions whose time falls inside the stroke, so the truth is known. */
  judged: number;
  /** Mean distance in CSS pixels between a prediction and where the pen was at that time. */
  error: number | null;
  sampleHz: number | null;
  eventHz: number | null;
};

/** The numbers under the pad, counted from the recorded frames. */
export function stats(strokes: Stroke[]): Stats {
  let moves = 0;
  let coalesced = 0;
  let predicted = 0;
  let judged = 0;
  let err = 0;
  const sampleGaps: number[] = [];
  const eventGaps: number[] = [];
  for (const s of strokes) {
    const path = pathOf(s);
    for (let i = 1; i < path.length; i++) {
      const d = path[i]!.t - path[i - 1]!.t;
      if (d > 0) sampleGaps.push(d);
    }
    let last: number | null = null;
    for (const f of s.frames) {
      if (f.kind !== "move") continue;
      moves++;
      coalesced += f.c.length;
      predicted += f.p.length;
      if (last !== null && f.e.t > last) eventGaps.push(f.e.t - last);
      last = f.e.t;
      for (const q of f.p) {
        const at = positionAt(path, q.t);
        if (!at) continue;
        judged++;
        err += Math.hypot(q.x - at.x, q.y - at.y);
      }
    }
  }
  const sg = median(sampleGaps);
  const eg = median(eventGaps);
  return {
    moves,
    coalesced,
    predicted,
    judged,
    error: judged ? err / judged : null,
    sampleHz: sg ? 1000 / sg : null,
    eventHz: eg ? 1000 / eg : null,
  };
}

/** The median gap between this stroke's events, in ms (for the strip's window). */
export function eventInterval(s: Stroke): number {
  const gaps: number[] = [];
  for (let i = 1; i < s.frames.length; i++) {
    const d = s.frames[i]!.e.t - s.frames[i - 1]!.e.t;
    if (d > 0) gaps.push(d);
  }
  return median(gaps) ?? 16.7;
}

export const SAMPLE_HZ = 240;
export const SAMPLE_FPS = 60;
const SAMPLE_SECONDS = 1.5;
const PREDICT_MS = [1000 / SAMPLE_HZ * 2, 1000 / SAMPLE_HZ * 4];

/**
 * Sample data: a looping pen stroke sampled at 240 Hz and dispatched as 60 Hz
 * events, four samples each. Pressure is heavier on the lower half of each
 * loop; the pen leans right and toward the writer. Predictions extrapolate
 * the last two samples in a straight line, 8.3 and 16.7 ms ahead.
 */
export function sampleStroke(w: number, h: number): Stroke {
  const per = SAMPLE_HZ / SAMPLE_FPS;
  // a narrow pad gets one loop fewer, drawn larger
  const narrow = w < 520;
  const R = Math.min(0.25 * h, (narrow ? 0.22 : 0.12) * w);
  // the same pen speed over a shorter path takes less time
  const n = Math.round((narrow ? 1.1 : SAMPLE_SECONDS) * SAMPLE_HZ);
  const loops = narrow ? 1.5 : 2.5;
  const left = 0.1 * w + R;
  const span = 0.8 * w - 2 * R;
  const at = (i: number): Sample => {
    const s = i / n;
    // slow at both ends, fastest in the middle: u is monotonic because 0.8 < 1
    const u = s - (0.8 * Math.sin(TAU * s)) / TAU;
    const th = -Math.PI / 2 + TAU * loops * u;
    const x = left + span * u + R * Math.cos(th) * 0.9;
    const y = h * 0.52 + R * Math.sin(th);
    const p = Math.max(0.05, Math.min(1, 0.12 + 0.78 * Math.sqrt(Math.sin(Math.PI * s)) * (0.72 + 0.28 * Math.sin(th))));
    const tx = Math.round(30 + 9 * Math.sin(TAU * s));
    const ty = Math.round(20 + 7 * Math.cos(1.5 * Math.PI * s));
    return { x, y, t: (i / SAMPLE_HZ) * 1000, p, tx, ty, ...anglesFromTilt(tx, ty) };
  };
  const all = Array.from({ length: n + 1 }, (_, i) => at(i));
  const frames: Frame[] = [{ kind: "down", e: all[0]!, c: [all[0]!], p: [] }];
  for (let k = per; k <= n; k += per) {
    const c = all.slice(k - per + 1, k + 1);
    const a = all[k - 1]!;
    const b = all[k]!;
    const dt = b.t - a.t;
    const p = PREDICT_MS.map((ahead) => ({ ...b, x: b.x + ((b.x - a.x) / dt) * ahead, y: b.y + ((b.y - a.y) / dt) * ahead, t: b.t + ahead }));
    frames.push({ kind: "move", e: b, c, p });
  }
  return { type: "sample", w, h, frames };
}
