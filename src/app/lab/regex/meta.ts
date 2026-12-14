import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "regex",
  index: "079",
  title: "Regex",
  summary:
    "Write a regular expression and see its matches highlighted in the text and every capture group in a table, with flags to toggle; patterns run in a worker under a time limit, so a runaway one cannot freeze the page.",
  blurb: "Match a pattern in a worker, so a runaway one cannot freeze the page.",
  tech: "TypeScript · RegExp · match indices (d flag) · Web Workers",
  category: "Tools",
  notes: [
    "Every change to the pattern, the flags or the text is sent to a module worker, which compiles the expression and walks its matches the way `matchAll` does: from the left, each search starting where the last match ended, stepping one character (one code point with `u`) past an empty match so the loop cannot stall. Without `g` you get what `match` gives, the first match only. The worker always adds the `d` flag, which makes the engine report where each capture group started and ended; that is where the ranges in the table come from, and the group count comes from the engine too, by matching the pattern with an empty alternative added.",
    "A regular expression cannot be interrupted once it starts. JavaScript engines match by backtracking, and a pattern like `(a+)+$` against a run of a’s that ends in the wrong character tries every way of splitting the run between the inner and outer loop before giving up: twice as many for each extra a. Thirty five of them is billions of paths. On the main thread that would freeze the page with no way out.",
    "So the time limit is enforced from outside. The page starts a timer when it posts the job; if the worker has not answered when it fires, the page calls `terminate()`, which stops the thread mid-match, and the next pattern gets a fresh worker. The same happens when you type while a slow job is still running, since its answer would be out of date. Try the runaway example, then raise the limit: the count under the text keeps going while the page stays responsive.",
  ],
  controls: ["Pattern and Test text: type to run again", "Flags: g, i, m, s, u, y toggle", "Time limit: arrow keys step, Page Up and Page Down jump"],
  added: "2026-12-03",
};
