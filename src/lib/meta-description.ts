/** Search results cut descriptions near 155 characters; past that, they guess. */
export const MAX_DESCRIPTION = 155;

/**
 * A description that search results show whole: the text itself when it fits,
 * else as many whole sentences as fit, else the first sentence cut at a word
 * with an ellipsis.
 */
export function metaDescription(text: string, max = MAX_DESCRIPTION): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const sentences = t.match(/[^.!?]+[.!?]+(?=\s|$)/g) ?? [];
  let out = "";
  for (const s of sentences) {
    const next = (out + s).trim();
    if (next.length > max) break;
    out = next;
  }
  if (out) return out;
  // else end on a clause if one closes late enough, else on a whole word,
  // never on a word that promises more ("and", "the", "with")
  const head = t.slice(0, max);
  const clause = Math.max(head.lastIndexOf(", "), head.lastIndexOf(": "), head.lastIndexOf("; "));
  let cut = clause >= max * 0.6 ? head.slice(0, clause) : head.replace(/\s+\S*$/, "");
  while (dangling.test(cut)) cut = cut.replace(dangling, "");
  return cut.replace(/[\s,;:.(]+$/, "") + "…";
}

const dangling = /\s+(a|an|the|and|or|but|with|without|of|to|in|on|at|for|from|by|as|its|their|your|every|each|one|two|is|are|it|what|how|that|which|where|when|whose|who)$/i;
