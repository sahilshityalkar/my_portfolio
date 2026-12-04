import { rng } from "@/lab/kit";

/** Seconds on the timeline. */
export const SPAN = 24;

/** The shared rule: at most `limit` requests per `window` seconds. The bucket refills at limit / window and holds `burst` tokens. */
export type Cfg = { limit: number; window: number; burst: number };
export type Kind = "bucket" | "fixed" | "sliding";

export type Run = {
  kind: Kind;
  ok: boolean[];
  /** Admitted request times, ascending. */
  acc: number[];
  /** The limiter's state at time t: tokens for the bucket, admitted requests counted for the windows. */
  level: (t: number) => number;
};

const r2 = (v: number) => Math.round(v * 100) / 100;

/**
 * Token bucket: starts full; refills continuously at limit / window tokens a
 * second up to `burst`; a request takes one whole token or is refused.
 */
export function tokenBucket(times: number[], cfg: Cfg): Run {
  const rate = cfg.limit / cfg.window;
  const ok: boolean[] = [];
  const acc: number[] = [];
  const after: { t: number; tokens: number }[] = [];
  let tokens = cfg.burst;
  let last = 0;
  for (const t of times) {
    tokens = Math.min(cfg.burst, tokens + (t - last) * rate);
    last = t;
    const pass = tokens >= 1 - 1e-9;
    if (pass) {
      tokens -= 1;
      acc.push(t);
    }
    ok.push(pass);
    after.push({ t, tokens });
  }
  const level = (t: number) => {
    let i = after.length - 1;
    while (i >= 0 && after[i]!.t > t) i--;
    if (i < 0) return cfg.burst;
    return Math.min(cfg.burst, after[i]!.tokens + (t - after[i]!.t) * rate);
  };
  return { kind: "bucket", ok, acc, level };
}

/** Fixed window: the clock is cut into windows [kW, (k+1)W); each admits the first `limit` requests that land in it. */
export function fixedWindow(times: number[], cfg: Cfg): Run {
  const ok: boolean[] = [];
  const acc: number[] = [];
  const counts = new Map<number, number>();
  for (const t of times) {
    const k = Math.floor(t / cfg.window + 1e-9);
    const n = counts.get(k) ?? 0;
    const pass = n < cfg.limit;
    if (pass) {
      counts.set(k, n + 1);
      acc.push(t);
    }
    ok.push(pass);
  }
  const level = (t: number) => {
    const start = Math.floor(t / cfg.window + 1e-9) * cfg.window;
    return acc.filter((a) => a >= start - 1e-9 && a <= t).length;
  };
  return { kind: "fixed", ok, acc, level };
}

/** Sliding window (a log of admitted times): a request passes if fewer than `limit` were admitted in the `window` seconds before it. */
export function slidingWindow(times: number[], cfg: Cfg): Run {
  const ok: boolean[] = [];
  const acc: number[] = [];
  for (const t of times) {
    const n = acc.filter((a) => a > t - cfg.window + 1e-9).length;
    const pass = n < cfg.limit;
    if (pass) acc.push(t);
    ok.push(pass);
  }
  const level = (t: number) => acc.filter((a) => a > t - cfg.window + 1e-9 && a <= t).length;
  return { kind: "sliding", ok, acc, level };
}

/** The most admitted requests inside any span shorter than one window, and where it is. */
export function worst(acc: number[], window: number) {
  let best = { n: 0, from: 0, to: 0 };
  let i = 0;
  for (let j = 0; j < acc.length; j++) {
    while (acc[j]! - acc[i]! >= window - 1e-9) i++;
    if (j - i + 1 > best.n) best = { n: j - i + 1, from: acc[i]!, to: acc[j]! };
  }
  return best;
}

export type Preset = "edge" | "steady" | "random";
export const presetOptions = [
  { value: "edge", label: "Bursts across a window edge" },
  { value: "steady", label: "Steady overload" },
  { value: "random", label: "Random arrivals" },
] as const satisfies readonly { value: Preset; label: string }[];

/** Sample request streams, in seconds. */
export function stream(p: Preset, seed = 1): number[] {
  const out: number[] = [];
  const run = (from: number, n: number, gap: number) => {
    for (let i = 0; i < n; i++) out.push(r2(from + i * gap));
  };
  if (p === "edge") {
    run(0.8, 3, 1.6); // a trickle, then a quiet spell
    run(10.8, 5, 0.25); // a burst late in one window
    run(12, 5, 0.25); // and another early in the next
    run(14.5, 13, 0.75); // then more than the limit allows, evenly
  } else if (p === "steady") {
    run(0.5, 34, 0.7);
  } else {
    const r = rng(seed * 101 + 7);
    let t = 0;
    for (;;) {
      t += -Math.log(1 - r()) / 1.3;
      if (t >= SPAN - 0.1) break;
      out.push(r2(t));
    }
  }
  return out.filter((t) => t < SPAN).sort((a, b) => a - b);
}
