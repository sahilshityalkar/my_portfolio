/**
 * Every CSS property name this browser knows, read at run time from two
 * places: getComputedStyle (the longhands, enumerable by index) and the keys
 * of a CSSStyleDeclaration (longhands, shorthands and legacy aliases, in
 * camelCase). Candidates are kept only if CSS.supports accepts them, which
 * drops @font-face and @counter-style descriptors that share the object.
 */
export type PropertyList = { names: string[]; computed: number; styleOnly: number };

/** "flexDirection" to "flex-direction", "webkitLineClamp" to "-webkit-line-clamp". */
export function kebab(name: string) {
  if (name.includes("-")) return name.toLowerCase();
  const k = name.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
  return /^(webkit|moz|ms)-/.test(k) ? `-${k}` : k;
}

export function readProperties(): PropertyList {
  const cs = getComputedStyle(document.documentElement);
  const computed = new Set<string>();
  for (let i = 0; i < cs.length; i++) computed.add(cs[i]!);

  const style = document.createElement("div").style as unknown as Record<string, unknown>;
  const fromStyle = new Set<string>();
  for (const key in style) {
    if (/^\d+$/.test(key) || typeof style[key] !== "string") continue;
    if (key === "cssText" || key === "cssFloat") continue;
    fromStyle.add(kebab(key));
  }

  const all = new Set<string>(computed);
  let styleOnly = 0;
  for (const n of fromStyle) {
    if (all.has(n) || !CSS.supports(n, "initial")) continue;
    all.add(n);
    styleOnly++;
  }
  const names = [...all].sort((a, b) => a.replace(/^-/, "~").localeCompare(b.replace(/^-/, "~")));
  return { names, computed: computed.size, styleOnly };
}

/** How a name matches: the rank sorts the list, the span is highlighted. */
export type Match = { name: string; rank: 0 | 1 | 2 | 3; at: number };
export const rankLabel = ["exact", "prefix", "word start", "inside"] as const;

export function match(names: string[], raw: string): Match[] {
  const q = normalise(raw);
  if (!q) return names.map((name) => ({ name, rank: 3, at: -1 }));
  const out: Match[] = [];
  for (const name of names) {
    const at = name.indexOf(q);
    if (at < 0) continue;
    if (name === q) out.push({ name, rank: 0, at });
    else if (at === 0) out.push({ name, rank: 1, at });
    else {
      // prefer an occurrence that starts a word ("gap" in "row-gap")
      let w = at;
      while (w >= 0 && name[w - 1] !== "-") w = name.indexOf(q, w + 1);
      out.push(w >= 0 ? { name, rank: 2, at: w } : { name, rank: 3, at });
    }
  }
  return out.sort((a, b) => a.rank - b.rank || a.name.length - b.name.length || a.name.localeCompare(b.name));
}

/** The query as matched: trimmed, lower case, and camelCase ("flexWrap") read as its CSS name. */
export function normalise(raw: string) {
  const t = raw.trim();
  return /[a-z][A-Z]/.test(t) ? kebab(t) : t.toLowerCase();
}
