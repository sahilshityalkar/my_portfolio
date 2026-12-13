import { test } from "node:test";
import assert from "node:assert/strict";
import { Fenwick } from "../src/app/lab/virtual-list/fenwick.ts";
import { greedy, score, SCORE } from "../src/app/lab/command-palette/fuzzy.ts";
import { initial, inFlight, optimistic, pending, sample, send, tick } from "../src/app/lab/optimistic-ui/sim.ts";
import { fit, KMAX, lostSquare, SQUARES, toWorld, zoomAt, type View } from "../src/app/lab/pan-and-zoom/view.ts";

// a small seeded generator, so a failure always reproduces
function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

test("fenwick: sum and find agree with a plain array of heights, before and after corrections", () => {
  const rand = rng(7);
  for (const n of [1, 2, 3, 17, 64, 1000]) {
    const heights = new Array<number>(n).fill(40);
    const f = new Fenwick(n, 40);
    for (let round = 0; round < 3; round++) {
      const starts = [0];
      for (let i = 0; i < n; i++) starts.push(starts[i]! + heights[i]!);
      for (let i = 0; i <= n; i++) assert.equal(f.sum(i), starts[i], `sum(${i}) of ${n}`);
      for (let k = 0; k < 50; k++) {
        const y = rand() * starts[n]!;
        const row = f.find(y);
        assert.ok(starts[row]! <= y && y < starts[row + 1]!, `find(${y}) of ${n} gave ${row}`);
      }
      // past either end, find clamps to a real row
      assert.equal(f.find(-5), 0);
      assert.equal(f.find(starts[n]! + 5), n - 1);
      // measure a few rows: their heights change, the tree is corrected in place
      for (let k = 0; k < 5; k++) {
        const i = Math.floor(rand() * n);
        const h = 20 + Math.floor(rand() * 100);
        f.add(i, h - heights[i]!);
        heights[i] = h;
      }
    }
  }
});

test("fenwick: fill resets every row", () => {
  const f = new Fenwick(10, 30);
  f.add(3, 50);
  f.fill(12);
  assert.equal(f.sum(10), 120);
  assert.equal(f.find(25), 2);
});

const labels = ["Command palette", "Toggle sidebar", "Test suite", "Go to symbol", "Open recent file", "Format document", "Toggle word wrap", "Sort lines ascending"];
const queries = ["cp", "ts", "tws", "gs", "orf", "fd", "sla", "e", "toggle", "xyz", "ttt"];
const total = (cells: NonNullable<ReturnType<typeof score>>["cells"]) =>
  cells.reduce((s, c) => s + (c.kind === "match" ? c.base + c.wordStart + c.consecutive : c.kind === "gap" ? c.cost : 0), 0);

test("fuzzy: a match spells the query in order, and its per-letter breakdown adds up to its score", () => {
  for (const label of labels) {
    for (const query of queries) {
      const r = score(label, query);
      const g = greedy(label, query);
      // both find a match exactly when the query is a subsequence of the label
      assert.equal(r === null, g === null, `${query} in ${label}`);
      if (!r || !g) continue;
      assert.equal(r.positions.map((p) => label[p]!.toLowerCase()).join(""), query);
      for (let i = 1; i < r.positions.length; i++) assert.ok(r.positions[i]! > r.positions[i - 1]!);
      assert.equal(total(r.cells), r.score, `breakdown of ${query} in ${label}`);
      // the search over every alignment never does worse than first occurrences
      assert.ok(r.score >= g.score, `${query} in ${label}: ${r.score} < greedy ${g.score}`);
    }
  }
});

test("fuzzy: it prefers word starts where first occurrences would not", () => {
  // greedy takes the s inside "test"; the best alignment takes the s that starts "suite"
  assert.deepEqual(greedy("Test suite", "ts")!.positions, [0, 2]);
  const best = score("Test suite", "ts")!;
  assert.deepEqual(best.positions, [0, 5]);
  const gap = SCORE.gapOpen + 3 * SCORE.gapExtend;
  assert.equal(best.score, 2 * (SCORE.match + SCORE.wordStart) + gap);
});

test("fuzzy: no match, an empty query, spaces in the query", () => {
  assert.equal(score("Sidebar", "xyz"), null);
  assert.equal(score("ab", "abc"), null);
  assert.equal(score("Sidebar", "")!.score, 0);
  assert.deepEqual(score("Command palette", "c p")!.positions, score("Command palette", "cp")!.positions);
});

test("optimistic ui: the sample settles with the server, and the snapshot shortcut ends one copy short", () => {
  const m = sample();
  assert.equal(inFlight(m), 0);
  assert.ok(m.reqs.every((r) => !pending(r)));
  assert.deepEqual(m.confirmed, m.server);
  for (let row = 0; row < m.server.length; row++) assert.equal(optimistic(m, row), m.server[row]);
  // A2: 3, plus three, the middle one refused: the server holds 5
  assert.equal(m.server[1], 5);
  // the shortcut restored the value it saw before the failed change (4), while a later change was still in flight
  assert.equal(m.snapshot[1], 4);
  assert.equal(m.rollbacks, 1);
  assert.equal(m.said.length, 1);
  assert.match(m.said[0]!.text, /A2 Floor plans\. Showing 5 copies\./);
});

test("optimistic ui: in flight, the optimistic count already shows the change; a refusal removes only its own", () => {
  let m = initial();
  m = send(m, 0, 1, 1000, false);
  m = send(m, 0, 1, 400, true);
  assert.equal(m.confirmed[0], 2);
  assert.equal(optimistic(m, 0), 4);
  m = tick(m, 400); // the refusal answers first
  assert.equal(optimistic(m, 0), 3);
  m = tick(m, 600);
  assert.equal(optimistic(m, 0), 3);
  assert.equal(m.server[0], 3);
});

test("optimistic ui: the server refuses to go below zero, and the client follows", () => {
  let m = initial();
  assert.equal(m.server[3], 0);
  m = send(m, 3, -1, 200, false);
  assert.equal(optimistic(m, 3), 0);
  m = tick(m, 200);
  assert.equal(m.server[3], 0);
  assert.equal(m.confirmed[3], 0);
  assert.equal(m.rollbacks, 1);
});

test("optimistic ui: one long step handles every arrival and answer in time order", () => {
  let a = initial();
  let b = initial();
  for (const [row, latency, fails] of [[1, 900, false], [1, 300, true], [2, 500, false]] as const) {
    a = send(a, row, 1, latency, fails);
    b = send(b, row, 1, latency, fails);
  }
  a = tick(a, 2000);
  for (let t = 0; t < 2000; t += 16) b = tick(b, Math.min(16, 2000 - t));
  assert.deepEqual(a.server, b.server);
  assert.deepEqual(a.confirmed, b.confirmed);
  assert.deepEqual(a.snapshot, b.snapshot);
});

test("pan and zoom: zooming about a point keeps the world point under it", () => {
  let v: View = fit({ w: 800, h: 600 });
  const p = { x: 613, y: 141 };
  const before = toWorld(v, p);
  for (const f of [1.25, 1.25, 10, 0.5, 1 / 3, 40]) {
    v = zoomAt(v, p, f);
    const after = toWorld(v, p);
    assert.ok(Math.abs(after.x - before.x) < 1e-9 * Math.max(1, Math.abs(before.x)));
    assert.ok(Math.abs(after.y - before.y) < 1e-9 * Math.max(1, Math.abs(before.y)));
  }
});

test("pan and zoom: scale stops at its limit, and the point still holds", () => {
  let v: View = fit({ w: 800, h: 600 });
  const p = { x: 400, y: 300 };
  const before = toWorld(v, p);
  for (let i = 0; i < 40; i++) v = zoomAt(v, p, 10);
  assert.equal(v.k, KMAX);
  const after = toWorld(v, p);
  assert.ok(Math.abs(after.x - before.x) < 1e-6);
});

test("pan and zoom: the fitted view centres the largest square, and losing it says which way", () => {
  const v = fit({ w: 800, h: 600 });
  const centre = toWorld(v, { x: 400, y: 300 });
  assert.ok(Math.abs(centre.x - 500) < 1e-9 && Math.abs(centre.y - 500) < 1e-9);
  assert.equal(lostSquare(v, 800, 600), null);
  // pan the drawing far off to the left: the way back is to the left
  const away = { ...v, tx: v.tx - 5000 };
  const lost = lostSquare(away, 800, 600);
  assert.ok(lost);
  assert.equal(lost.q, SQUARES[0]);
  assert.equal(lost.dir, "left");
});
