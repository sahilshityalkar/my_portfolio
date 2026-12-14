import { test } from "node:test";
import assert from "node:assert/strict";
import { firstPageKb, lastPaint, sessionCls } from "../src/lib/vitals.ts";

const s = (startTime: number, value: number, hadRecentInput = false) => ({ startTime, value, hadRecentInput });

test("CLS is the largest session window, not the sum of every shift", () => {
  assert.equal(sessionCls([]), 0);
  // two windows (a gap over 1 s): the larger one wins
  assert.equal(sessionCls([s(100, 0.02), s(500, 0.03), s(3000, 0.04)]), 0.05);
  // a window closes at 5 s even with shifts under 1 s apart
  const steady = Array.from({ length: 12 }, (_, i) => s(i * 900, 0.01));
  assert.ok(Math.abs(sessionCls(steady) - 0.06) < 1e-9);
});

test("CLS skips shifts after input and after leaving the first page", () => {
  assert.equal(sessionCls([s(100, 0.1, true), s(200, 0.01)]), 0.01);
  assert.equal(sessionCls([s(100, 0.01), s(2000, 0.5)], 1500), 0.01);
});

test("LCP is the last candidate before the cut-off", () => {
  assert.equal(lastPaint([]), null);
  assert.equal(lastPaint([{ startTime: 80 }, { startTime: 400 }]), 400);
  assert.equal(lastPaint([{ startTime: 80 }, { startTime: 400 }], 300), 80);
  assert.equal(lastPaint([{ startTime: 400 }], 300), null);
});

test("transfer counts what the first page fetched, and says when it all came from cache", () => {
  assert.equal(firstPageKb(undefined, [], 0), null);
  assert.equal(firstPageKb({}, [], 0), null);
  const nav = { transferSize: 20 * 1024, encodedBodySize: 19 * 1024 };
  const res = [
    { startTime: 10, transferSize: 100 * 1024, encodedBodySize: 99 * 1024 },
    { startTime: 900, transferSize: 50 * 1024, encodedBodySize: 50 * 1024 }, // after load
  ];
  assert.equal(firstPageKb(nav, res, 500), 120);
  assert.equal(firstPageKb({ transferSize: 300, encodedBodySize: 19 * 1024 }, [{ startTime: 1, transferSize: 0, encodedBodySize: 5000 }], 500), -1);
});
