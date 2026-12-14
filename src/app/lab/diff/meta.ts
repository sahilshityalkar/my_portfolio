import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "diff",
  index: "081",
  title: "Diff",
  summary:
    "Compare two texts by line or by word with Myers’s algorithm, step through its search on the edit graph, and read the shortest edit script.",
  blurb: "Compare two texts by line or word and step through Myers’s search.",
  tech: "TypeScript · Canvas 2D · Int32Array",
  category: "Tools",
  notes: [
    "Lay the text before (A) across and the text after (B) down, and every diff is a path from the top left corner to the bottom right. A step right deletes a token of A, a step down inserts a token of B, and wherever the two tokens are equal a diagonal lets you advance in both for free. The shortest edit script is the path with the fewest right and down steps, which is the same as the longest run of shared tokens kept in order.",
    "Eugene Myers’s 1986 algorithm searches that graph greedily by the number of edits d. Round d keeps a single number for every diagonal k = x minus y: the furthest x a path with d edits reaches on it. Each round takes one edit from a neighbouring diagonal’s furthest point and then slides down the diagonals (the snake) as far as tokens match. The first round to reach the corner is the answer, so the work grows with the size of the texts times the number of differences, not with their product. Compare Points searched with the full table N × M that a textbook longest common subsequence would fill.",
    "When two moves reach equally far, this version prefers the step down, as the paper does, and the drawing shows the consequence: on Myers’s own example it finds his script exactly, `1D 2D 3IB 6D 7IC`. In that notation `xD` deletes token x of A and `xI` inserts tokens of B after token x of A. The diff view lists each run of deletions before its insertions, the way unified diffs read, while the script keeps the order of the path.",
    "By word, the text is cut into words and punctuation marks and each keeps the whitespace before it, so the result can be set back as prose; a change in spacing alone is not counted. Each text is cut at 400 tokens, since the search keeps every round to draw it.",
  ],
  controls: [
    "Texts: sample code, prose or Myers’s example",
    "Compare: by line or by word",
    "Round d: step the search, arrow keys move one round",
    "Before and After: edit either text",
  ],
  added: "2026-12-03",
};
