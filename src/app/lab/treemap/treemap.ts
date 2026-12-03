import { rng } from "@/lab/kit";

/** Two levels of sample data: groups of leaves, each leaf with a size. */
export type Group = { name: string; items: { name: string; size: number }[] };
export type Leaf = { group: string; name: string; size: number; order: number };
export type Rect = { x: number; y: number; w: number; h: number };
export type Placed = Leaf & Rect & { ratio: number };
export type Layout = { groups: (Rect & { name: string })[]; leaves: Placed[] };

export type SampleId = "bundle" | "tail" | "even";

export const sampleOptions = [
  { value: "bundle", label: "A made-up app bundle, KB" },
  { value: "tail", label: "Long tail, seeded" },
  { value: "even", label: "Nearly equal, seeded" },
] as const satisfies readonly { value: SampleId; label: string }[];

const bundle: Group[] = [
  {
    name: "vendor",
    items: [
      { name: "react-dom", size: 130 },
      { name: "react", size: 8 },
      { name: "router", size: 22 },
      { name: "dates", size: 64 },
      { name: "charts", size: 96 },
      { name: "icons", size: 41 },
      { name: "polyfills", size: 12 },
    ],
  },
  {
    name: "app",
    items: [
      { name: "dashboard", size: 38 },
      { name: "settings", size: 14 },
      { name: "auth", size: 11 },
      { name: "billing", size: 23 },
      { name: "reports", size: 31 },
      { name: "onboarding", size: 9 },
    ],
  },
  {
    name: "ui",
    items: [
      { name: "table", size: 19 },
      { name: "forms", size: 16 },
      { name: "modal", size: 6 },
      { name: "tooltip", size: 4 },
      { name: "menu", size: 7 },
      { name: "tabs", size: 3 },
      { name: "toast", size: 3 },
    ],
  },
  {
    name: "data",
    items: [
      { name: "api", size: 17 },
      { name: "cache", size: 12 },
      { name: "schema", size: 21 },
      { name: "workers", size: 8 },
    ],
  },
  {
    name: "assets",
    items: [
      { name: "fonts", size: 54 },
      { name: "images", size: 27 },
    ],
  },
  {
    name: "styles",
    items: [
      { name: "base", size: 9 },
      { name: "theme", size: 5 },
      { name: "print", size: 2 },
    ],
  },
];

function seeded(kind: "tail" | "even"): Group[] {
  const r = rng(kind === "tail" ? 56 : 57);
  return "ABCDE".split("").map((g) => ({
    name: g,
    items: Array.from({ length: kind === "tail" ? 4 + Math.floor(r() * 6) : 6 }, (_, i) => ({
      name: `${g.toLowerCase()}${i + 1}`,
      // a cube of a uniform draw gives many small values and a few large ones
      size: kind === "tail" ? Math.round(1 + 99 * r() ** 3) : 9 + Math.round(r() * 3),
    })),
  }));
}

export function sample(id: SampleId): Group[] {
  return id === "bundle" ? bundle : seeded(id);
}

export function leaves(groups: Group[]): Leaf[] {
  let order = 0;
  return groups.flatMap((g) => g.items.map((it) => ({ group: g.name, name: it.name, size: it.size, order: ++order })));
}

const sum = (xs: { size: number }[]) => xs.reduce((s, x) => s + x.size, 0);
export const ratio = (r: Rect) => (r.w > 0 && r.h > 0 ? Math.max(r.w / r.h, r.h / r.w) : Infinity);

/**
 * Slice and dice (Shneiderman, 1992): cut the box into strips across its
 * width in data order, one per group, then cut each strip down its height,
 * one slice per leaf. Order is kept; shapes are not considered at all.
 */
export function sliceAndDice(groups: Group[], box: Rect): Layout {
  const total = sum(groups.map((g) => ({ size: sum(g.items) })));
  const out: Layout = { groups: [], leaves: [] };
  let x = box.x;
  let order = 0;
  for (const g of groups) {
    const gs = sum(g.items);
    const gw = (gs / total) * box.w;
    out.groups.push({ name: g.name, x, y: box.y, w: gw, h: box.h });
    let y = box.y;
    for (const it of g.items) {
      const h = (it.size / gs) * box.h;
      const rect = { x, y, w: gw, h };
      out.leaves.push({ group: g.name, name: it.name, size: it.size, order: ++order, ...rect, ratio: ratio(rect) });
      y += h;
    }
    x += gw;
  }
  return out;
}

/** The worst aspect ratio of a row of areas laid along a side of length `side`. */
function worst(areas: number[], side: number) {
  const s = areas.reduce((a, b) => a + b, 0);
  const max = Math.max(...areas);
  const min = Math.min(...areas);
  return Math.max((side * side * max) / (s * s), (s * s) / (side * side * min));
}

/**
 * Squarified (Bruls, Huizing and van Wijk, 2000): largest first, fill a row
 * along the shorter side of what is left, and close the row as soon as
 * adding the next item would make its worst ratio worse.
 */
function squarify<T extends { size: number }>(items: T[], box: Rect): (T & Rect)[] {
  const total = sum(items);
  const scale = (box.w * box.h) / total;
  const sorted = [...items].filter((it) => it.size > 0).sort((a, b) => b.size - a.size);
  const out: (T & Rect)[] = [];
  let { x, y, w, h } = box;
  let row: T[] = [];
  const area = (it: T) => it.size * scale;
  const place = () => {
    const s = row.reduce((a, it) => a + area(it), 0);
    if (w >= h) {
      // a column down the left edge
      const cw = s / h;
      let yy = y;
      for (const it of row) {
        const hh = area(it) / cw;
        out.push({ ...it, x, y: yy, w: cw, h: hh });
        yy += hh;
      }
      x += cw;
      w -= cw;
    } else {
      // a row across the top
      const rh = s / w;
      let xx = x;
      for (const it of row) {
        const ww = area(it) / rh;
        out.push({ ...it, x: xx, y, w: ww, h: rh });
        xx += ww;
      }
      y += rh;
      h -= rh;
    }
    row = [];
  };
  for (const it of sorted) {
    const side = Math.min(w, h);
    if (row.length && worst([...row, it].map(area), side) > worst(row.map(area), side)) place();
    row.push(it);
  }
  if (row.length) place();
  return out;
}

export function squarified(groups: Group[], box: Rect): Layout {
  const out: Layout = { groups: [], leaves: [] };
  const all = leaves(groups);
  const tops = squarify(
    groups.map((g) => ({ name: g.name, size: sum(g.items) })),
    box,
  );
  for (const t of tops) {
    out.groups.push({ name: t.name, x: t.x, y: t.y, w: t.w, h: t.h });
    const mine = all.filter((l) => l.group === t.name);
    for (const p of squarify(mine, t)) out.leaves.push({ ...p, ratio: ratio(p) });
  }
  return out;
}

export function stats(l: Layout) {
  const rs = l.leaves.map((p) => p.ratio);
  return {
    mean: rs.reduce((a, b) => a + b, 0) / rs.length,
    worst: Math.max(...rs),
    /** Leaves at least five times longer than wide. */
    slivers: rs.filter((r) => r >= 5).length,
  };
}
