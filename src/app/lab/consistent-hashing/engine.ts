/**
 * Two ways to spread keys over a changing set of nodes, on the same 32-bit
 * hash: modulo (bucket = hash mod n) and a consistent-hashing ring (a key
 * belongs to the first node position at or after its own, going clockwise).
 */

export const ALL = ["A", "B", "C", "D", "E", "F", "G", "H"] as const;
export type Node = (typeof ALL)[number];

/** FNV-1a over the string's UTF-16 code units, then MurmurHash3's finaliser to mix the high bits. */
export function hash(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

export const keyName = (i: number) => `key-${i}`;
export const pointName = (n: Node, v: number) => `${n}#${v}`;

export type Point = { node: Node; v: number; at: number };

/** Every node's positions on the ring, sorted by position. */
export function ring(nodes: readonly Node[], vnodes: number): Point[] {
  const pts: Point[] = [];
  for (const node of nodes) for (let v = 0; v < vnodes; v++) pts.push({ node, v, at: hash(pointName(node, v)) });
  return pts.sort((a, b) => a.at - b.at || a.node.localeCompare(b.node));
}

/** The first point at or after h, wrapping past 2^32 to the start. Binary search. */
export function ownerOnRing(pts: Point[], h: number): Node {
  let lo = 0;
  let hi = pts.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (pts[mid]!.at < h) lo = mid + 1;
    else hi = mid;
  }
  return pts[lo === pts.length ? 0 : lo]!.node;
}

export const ownerModulo = (nodes: readonly Node[], h: number): Node => nodes[h % nodes.length]!;

export type Layout = { keys: number[]; ring: Node[]; modulo: Node[]; points: Point[] };

export function layout(nodes: readonly Node[], keyHashes: number[], vnodes: number): Layout {
  const points = ring(nodes, vnodes);
  return {
    keys: keyHashes,
    points,
    ring: keyHashes.map((h) => ownerOnRing(points, h)),
    modulo: keyHashes.map((h) => ownerModulo(nodes, h)),
  };
}

/** Keys whose owner differs between two assignments, and how many went to each new owner. */
export function moved(before: Node[], after: Node[]) {
  const which: boolean[] = [];
  const to = new Map<Node, number>();
  let count = 0;
  for (let i = 0; i < after.length; i++) {
    const m = before[i] !== after[i];
    which.push(m);
    if (m) {
      count++;
      to.set(after[i]!, (to.get(after[i]!) ?? 0) + 1);
    }
  }
  return { which, count, to };
}

export function loads(owners: Node[], nodes: readonly Node[]) {
  const m = new Map<Node, number>(nodes.map((n) => [n, 0]));
  for (const o of owners) m.set(o, (m.get(o) ?? 0) + 1);
  return m;
}

/** The share of the ring (0 to 1) each node owns: the arcs that end at its points. */
export function arcs(points: Point[]) {
  const m = new Map<Node, number>();
  points.forEach((p, i) => {
    const prev = points[(i - 1 + points.length) % points.length]!;
    let d = p.at - prev.at;
    if (d <= 0) d += 2 ** 32;
    m.set(p.node, (m.get(p.node) ?? 0) + d / 2 ** 32);
  });
  return m;
}
