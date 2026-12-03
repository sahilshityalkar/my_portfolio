/**
 * What the worker runs: compile the pattern, walk its matches the way
 * String.prototype.match and matchAll would, and report every match with the
 * range of each capture group. Kept free of the DOM so the worker can import it.
 */

export type Job = { id: number; source: string; flags: string; text: string };

export type Group = { text: string; start: number; end: number } | null;
export type Hit = { start: number; end: number; text: string; groups: Group[] };

export type Reply =
  | { type: "ready" }
  | { type: "done"; id: number; hits: Hit[]; total: number; names: (string | null)[]; ms: number }
  | { type: "error"; id: number; message: string };

/** Matches kept for display; the rest are counted. */
export const KEEP = 500;

/**
 * The capture groups of a pattern in order, with their names (null when
 * unnamed). Skips escapes, character classes, non-capturing groups and
 * lookarounds, which is all it takes to number groups the way the engine does.
 */
export function groupNames(source: string): (string | null)[] {
  const out: (string | null)[] = [];
  let inClass = false;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === "\\") {
      i++;
      continue;
    }
    if (inClass) {
      if (c === "]") inClass = false;
      continue;
    }
    if (c === "[") inClass = true;
    else if (c === "(") {
      if (source[i + 1] !== "?") out.push(null);
      else if (source[i + 2] === "<" && source[i + 3] !== "=" && source[i + 3] !== "!") {
        const close = source.indexOf(">", i + 3);
        out.push(close > 0 ? source.slice(i + 3, close) : null);
      }
    }
  }
  return out;
}

/** Step past an empty match, by a whole code point when the pattern is in Unicode mode. */
function advance(text: string, i: number, unicode: boolean) {
  if (!unicode || i + 1 >= text.length) return i + 1;
  const c = text.charCodeAt(i);
  return c >= 0xd800 && c <= 0xdbff ? i + 2 : i + 1;
}

export function run(job: Job): Reply {
  let re: RegExp;
  try {
    // compiled as written first, so a syntax error quotes the visitor's own flags
    new RegExp(job.source, job.flags);
    // d asks the engine for each group's start and end
    re = new RegExp(job.source, job.flags.includes("d") ? job.flags : job.flags + "d");
  } catch (e) {
    return { type: "error", id: job.id, message: e instanceof Error ? e.message : String(e) };
  }
  const t0 = performance.now();
  const hits: Hit[] = [];
  let total = 0;
  const keep = (m: RegExpExecArray) => {
    total++;
    if (hits.length >= KEEP) return;
    const ind = m.indices!;
    hits.push({
      start: m.index,
      end: m.index + m[0].length,
      text: m[0],
      groups: m.slice(1).map((g, k) => {
        const r = ind[k + 1];
        return g === undefined || !r ? null : { text: g, start: r[0], end: r[1] };
      }),
    });
  };
  if (re.global) {
    // what matchAll does: every match from the left, stepping past empty ones
    let m: RegExpExecArray | null;
    while ((m = re.exec(job.text))) {
      keep(m);
      if (m[0] === "") re.lastIndex = advance(job.text, re.lastIndex, re.unicode || re.unicodeSets);
    }
  } else {
    const m = re.exec(job.text);
    if (m) keep(m);
  }
  const ms = performance.now() - t0;
  // the engine's own count of groups: an alternative that always matches the empty string
  const count = new RegExp(`${job.source}|`, job.flags.replace(/[gy]/g, "")).exec("")!.length - 1;
  const parsed = groupNames(job.source);
  const names = parsed.length === count ? parsed : Array.from({ length: count }, () => null);
  return { type: "done", id: job.id, hits, total, names, ms };
}
