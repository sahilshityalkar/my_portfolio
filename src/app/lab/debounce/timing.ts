/**
 * Debounce and throttle written the ordinary way, except that the timer
 * functions are passed in. The page hands them a virtual clock, replays the
 * recorded input through them, and gets back every call and every timer, so
 * changing the wait redraws the whole history exactly.
 */

export type Timers = {
  now: () => number;
  setTimeout: (fn: () => void, ms: number) => number;
  clearTimeout: (id: number) => void;
};

/** Trailing debounce: every event restarts the timer; the call comes `wait` after the last one. */
export function debounceTrailing(fn: () => void, wait: number, t: Timers) {
  let timer: number | null = null;
  return () => {
    if (timer !== null) t.clearTimeout(timer);
    timer = t.setTimeout(() => {
      timer = null;
      fn();
    }, wait);
  };
}

/** Leading debounce: call at once, then ignore everything until the input has been quiet for `wait`. */
export function debounceLeading(fn: () => void, wait: number, t: Timers) {
  let timer: number | null = null;
  return () => {
    if (timer === null) fn();
    else t.clearTimeout(timer);
    timer = t.setTimeout(() => {
      timer = null;
    }, wait);
  };
}

/** Throttle, leading and trailing: at most one call per `wait`, and the last event is never lost. */
export function throttle(fn: () => void, wait: number, t: Timers) {
  let last = -Infinity;
  let timer: number | null = null;
  return () => {
    const remaining = last + wait - t.now();
    if (remaining <= 0 && timer === null) {
      last = t.now();
      fn();
    } else if (timer === null) {
      timer = t.setTimeout(() => {
        timer = null;
        last = t.now();
        fn();
      }, remaining);
    }
  };
}

export type TimerRecord = { start: number; due: number; end: number; state: "pending" | "fired" | "cleared" };

/** A clock that only moves when told to, logging every timer it runs. */
export class VirtualClock implements Timers {
  private t = 0;
  private queue = new Map<number, { due: number; fn: () => void }>();
  readonly log: TimerRecord[] = [];

  now = () => this.t;

  setTimeout = (fn: () => void, ms: number) => {
    const id = this.log.length;
    const due = this.t + Math.max(0, ms);
    this.log.push({ start: this.t, due, end: due, state: "pending" });
    this.queue.set(id, { due, fn });
    return id;
  };

  clearTimeout = (id: number) => {
    if (!this.queue.delete(id)) return;
    const rec = this.log[id]!;
    rec.end = this.t;
    rec.state = "cleared";
  };

  /** Run every timer due up to `to`, in order, then stand at `to`. */
  advance(to: number) {
    for (;;) {
      let next = -1;
      let due = Infinity;
      for (const [id, q] of this.queue) {
        if (q.due <= to && (q.due < due || (q.due === due && id < next))) {
          next = id;
          due = q.due;
        }
      }
      if (next < 0) break;
      const q = this.queue.get(next)!;
      this.queue.delete(next);
      this.t = q.due;
      this.log[next]!.state = "fired";
      q.fn();
    }
    this.t = Math.max(this.t, to);
  }
}

export type Strategy = "trailing" | "leading" | "throttle";
export type Replay = { calls: number[]; timers: TimerRecord[] };

/** Feed the input times through one strategy on a virtual clock, up to `until`. */
export function replay(strategy: Strategy, events: readonly number[], wait: number, until: number): Replay {
  const clock = new VirtualClock();
  const calls: number[] = [];
  const make = strategy === "trailing" ? debounceTrailing : strategy === "leading" ? debounceLeading : throttle;
  const handler = make(() => calls.push(clock.now()), wait, clock);
  if (events.length) clock.advance(events[0]!);
  for (const e of events) {
    clock.advance(e);
    handler();
  }
  clock.advance(until);
  return { calls, timers: clock.log };
}

export type Frame = { first: number; at: number };

/** Frame throttling on an assumed 60Hz frame grid: used for the sample, never for live input. */
export function frames60(events: readonly number[]): Frame[] {
  const period = 1000 / 60;
  const out: Frame[] = [];
  for (const e of events) {
    const last = out[out.length - 1];
    if (last && e < last.at) continue;
    out.push({ first: e, at: (Math.floor(e / period) + 1) * period });
  }
  return out;
}

/**
 * For each input event, how long until the handler next runs because of it.
 * The next call (or a timer still pending) counts only if it comes before the
 * next burst of input, one that starts after a quiet gap of a whole wait:
 * a call made for a later burst did not deliver this one, so the event is
 * counted as never delivered. That is what happens to the end of every burst
 * under a leading debounce.
 */
export function latency(events: readonly number[], calls: readonly number[], pending: number | null, from: number, to: number, wait: number) {
  let longest = 0;
  let dropped = 0;
  let j = 0;
  let b = 0;
  for (let i = 0; i < events.length; i++) {
    const e = events[i]!;
    // the start of the next burst after this event
    if (b <= i) for (b = i + 1; b < events.length && events[b]! - events[b - 1]! < wait; b++);
    if (e < from || e > to) continue;
    while (j < calls.length && calls[j]! < e) j++;
    const next = j < calls.length ? calls[j]! : pending;
    const burst = b < events.length ? events[b]! : Infinity;
    if (next === null || next >= burst) dropped++;
    else longest = Math.max(longest, next - e);
  }
  return { longest, dropped };
}
