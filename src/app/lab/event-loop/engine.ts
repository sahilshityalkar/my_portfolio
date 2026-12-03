import { kindOf, type Kind, type Snippet } from "./snippets";

export type Entry = {
  label: string;
  /** Milliseconds after the snippet started, from performance.now(). */
  t: number;
  /** Animation frames begun since the snippet started (0 before the first). */
  frame: number;
};

export type Run = { entries: Entry[]; complete: boolean };

/**
 * Run a snippet for real and record each log as it happens. A frame counter,
 * requested before the snippet runs, is first in line in every frame, so the
 * count it keeps says which frame each frame callback belongs to. Nothing
 * else is touched until the last log arrives (or a second passes), so the
 * page's own work cannot interleave with the order being measured.
 */
export function runSnippet(snippet: Snippet): Promise<Run> {
  return new Promise((resolve) => {
    const entries: Entry[] = [];
    let frame = 0;
    let done = false;
    let raf = 0;
    const tick = () => {
      frame++;
      if (!done) raf = requestAnimationFrame(tick);
    };
    const finish = (complete: boolean) => {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      clearTimeout(limit);
      resolve({ entries, complete });
    };
    const limit = setTimeout(() => finish(false), 1000);
    raf = requestAnimationFrame(tick);
    const t0 = performance.now();
    snippet.run((label) => {
      if (done) return;
      entries.push({ label, t: performance.now() - t0, frame });
      if (entries.length === snippet.logs.length) finish(true);
    });
  });
}

export type Segment = { kind: Kind; from: number; to: number; frame: number };

/**
 * Cut the actual order into the loop's steps: the script, each task, each
 * frame's callbacks, and the microtask checkpoints between them. A run of
 * microtasks is one checkpoint; every task is its own step.
 */
export function segments(entries: Entry[], snippet: Snippet): Segment[] {
  const out: Segment[] = [];
  entries.forEach((e, i) => {
    const via = snippet.logs.find((l) => l.label === e.label)?.via ?? "sync";
    const kind = kindOf[via];
    const last = out.at(-1);
    const joins =
      last &&
      last.to === i - 1 &&
      last.kind === kind &&
      (kind === "sync" || kind === "micro" || (kind === "frame" && last.frame === e.frame));
    if (joins) last.to = i;
    else out.push({ kind, from: i, to: i, frame: e.frame });
  });
  return out;
}

export const segmentName = (s: Segment) =>
  s.kind === "sync" ? "Script" : s.kind === "micro" ? "Microtasks" : s.kind === "task" ? "Task" : `Frame ${s.frame}`;

/** How close a prediction came: labels in their exact place, and pairs in the right relative order. */
export function score(predicted: string[], actual: string[]) {
  const pos = new Map(actual.map((l, i) => [l, i]));
  let inPlace = 0;
  predicted.forEach((l, i) => {
    if (actual[i] === l) inPlace++;
  });
  let pairs = 0;
  let right = 0;
  for (let i = 0; i < predicted.length; i++) {
    for (let j = i + 1; j < predicted.length; j++) {
      const a = pos.get(predicted[i]!);
      const b = pos.get(predicted[j]!);
      if (a === undefined || b === undefined) continue;
      pairs++;
      if (a < b) right++;
    }
  }
  return { inPlace, pairs, right };
}
