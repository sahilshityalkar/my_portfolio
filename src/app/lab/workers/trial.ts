export type Where = "main" | "worker";

export type Trial = {
  where: Where;
  n: number;
  /** When each animation frame ran, in ms from the start of the trial. */
  frames: number[];
  /** The sieve, from the call (or the postMessage) to the answer, in ms from the start. */
  start: number;
  end: number;
  count: number;
  last: number;
  /** For the worker: the sieve's own time, measured inside the worker. */
  inner?: number;
};

/** Time watched before the sieve starts and after it ends, in ms. */
export const LEAD = 300;
export const TAIL = 300;
/** The marker crosses its track and back in this many ms. */
export const PERIOD = 1000;

/** The marker's place along its track (0 to 1) at a time, as a triangle wave. */
export const markerAt = (t: number) => {
  const p = (t / PERIOD) % 1;
  return p < 0.5 ? p * 2 : 2 - p * 2;
};

type Work = (n: number) => { count: number; last: number; inner?: number } | Promise<{ count: number; last: number; inner?: number }>;

/**
 * Watch the animation frames for LEAD ms, run the sieve, and keep watching
 * until TAIL ms after it answers. The frame loop is the instrument: when the
 * main thread is busy no frame runs, and the gap shows in the record.
 */
export function runTrial(where: Where, n: number, work: Work, onFrame: (t: number) => void, signal: AbortSignal): Promise<Trial> {
  return new Promise((resolve, reject) => {
    const frames: number[] = [];
    const t0 = performance.now();
    let stopAt = Infinity;
    let result: Omit<Trial, "frames" | "where" | "n"> | null = null;
    let raf = 0;
    // leaving the page mid-trial stops the frame loop, even if the worker never answers
    signal.addEventListener(
      "abort",
      () => {
        cancelAnimationFrame(raf);
        clearTimeout(lead);
        reject(new DOMException("Trial stopped", "AbortError"));
      },
      { once: true },
    );
    const tick = () => {
      if (signal.aborted) return;
      const t = performance.now() - t0;
      frames.push(t);
      onFrame(t);
      if (result && t >= stopAt) resolve({ where, n, frames, ...result });
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const lead = setTimeout(async () => {
      const start = performance.now() - t0;
      const out = work(n);
      const r = out instanceof Promise ? await out : out;
      const end = performance.now() - t0;
      result = { start, end, ...r };
      stopAt = end + TAIL;
    }, LEAD);
  });
}

/** What the frame record says: the longest gap, where it was, the usual interval, and frames inside the sieve. */
export function analyse(tr: Trial) {
  let gap = 0;
  let at = 0;
  const intervals: number[] = [];
  for (let i = 1; i < tr.frames.length; i++) {
    const d = tr.frames[i]! - tr.frames[i - 1]!;
    intervals.push(d);
    if (d > gap) {
      gap = d;
      at = tr.frames[i - 1]!;
    }
  }
  const sorted = [...intervals].sort((a, b) => a - b);
  const median = sorted.length ? sorted[Math.floor(sorted.length / 2)]! : 0;
  const during = tr.frames.filter((t) => t > tr.start && t < tr.end).length;
  return { gap, at, median, during };
}
