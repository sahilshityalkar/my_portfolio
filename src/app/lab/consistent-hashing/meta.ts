import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "consistent-hashing",
  index: "099",
  title: "Consistent hashing",
  summary:
    "Add or remove a node from a small cluster and count the keys that have to move, on a consistent-hashing ring and with plain modulo hashing, side by side on the same keys.",
  blurb: "Add or remove a node and count the keys that move, ring against modulo.",
  tech: "TypeScript · Canvas 2D",
  category: "Algorithms",
  notes: [
    "Both schemes start from the same number: a 32-bit hash of the key’s name (FNV-1a, with MurmurHash3's finaliser to stir the high bits). Modulo hashing sends a key to node number `hash mod n`. The ring treats the same hash as a position on a circle from 0 to 2³², puts each node at the hashes of its own name, and gives each key to the first node point at or after it, going clockwise.",
    "Change n and modulo hashing reshuffles almost everything: a key stays put only if `hash mod n` and `hash mod n + 1` happen to name the same node, so going from four nodes to five moves about four keys in five. On the ring a new node only claims the stretch just before its own points, so the only keys that move are the ones it takes over, and removing a node hands only its own keys to its clockwise neighbours. The lettered squares show this key by key: on the ring every moved key went to the new node; under modulo they moved between all of them.",
    "One point per node leaves the ring uneven: the arcs between random points vary a lot in length, so one node can hold twice its fair share while another holds a fraction. The fix is to place every node at many points (virtual nodes). With more points the arcs average out, the node with the most ring drops toward its fair share, and a new node takes a little from every other node instead of a lot from one. The readout measures that share of the ring, which is exact; a node’s key count adds chance on top, more of it with fewer keys.",
    "Every count on the page comes from running both schemes on the keys `key-0`, `key-1` and so on, before and after the last change. The average that must move is the theory: with n nodes before and after, a fair share is the key count divided by the larger n, and no scheme that keeps the load even can move fewer on average.",
  ],
  controls: ["Node buttons A to H: add or remove a node", "Keys and Points per node sliders: arrow keys step"],
  added: "2026-12-03",
};
