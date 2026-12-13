import { test } from "node:test";
import assert from "node:assert/strict";
import { aperture, demoMayRun, lensRadius, quality, sceneKey, wantsSmall, windowOrigin, windowSide } from "../src/components/glass/plan.ts";

test("glass: the lens is a fifth of the short side, between 120 and 190 px", () => {
  assert.equal(lensRadius(390, 844), 120); // a phone: the floor
  assert.equal(lensRadius(1024, 768), 154);
  assert.equal(lensRadius(1440, 900), 180);
  assert.equal(lensRadius(2560, 1440), 190); // the ceiling
});

test("glass: the small window holds the overshooting aperture and the readout below it", () => {
  assert.equal(windowSide(180), 478);
  assert.ok(windowSide(190) >= 190 * 2 * 1.12 + 32);
  const o = windowOrigin(700, 400, windowSide(180));
  assert.deepEqual(o, { x: 461, y: 177 });
  // the lens centre sits inside the window, a little above the middle
  assert.ok(700 - o.x === 239 && 400 - o.y < 239);
});

test("glass: a fine-pointer lens draws small until it opens past its own size", () => {
  assert.equal(wantsSmall(false, "lens", 180, 180), true);
  assert.equal(wantsSmall(false, "lens", 201, 180), true); // overshoot still fits
  assert.equal(wantsSmall(false, "lens", 202, 180), false); // flooding now
  assert.equal(wantsSmall(false, "full", 10, 180), false);
  assert.equal(wantsSmall(true, "lens", 10, 180), false); // touch scans the whole screen
});

test("glass: the cached scene is redrawn when scroll, size, density or focus change", () => {
  const base = { scrollX: 0, scrollY: 120, w: 1440, h: 900, dpr: 2, focusGen: 3 };
  const k = sceneKey(base);
  assert.equal(sceneKey({ ...base }), k);
  for (const change of [{ scrollY: 121 }, { w: 1439 }, { h: 901 }, { dpr: 1 }, { focusGen: 4 }, { scrollX: 1 }])
    assert.notEqual(sceneKey({ ...base, ...change }), k, JSON.stringify(change));
});

test("glass: the aperture opens to the lens, floods past the corners, and closes", () => {
  assert.deepEqual(aperture("lens", "off", 1440, 900), { target: 180, spring: "aperture" });
  assert.deepEqual(aperture("lens", "full", 1440, 900), { target: 180, spring: "flood" });
  const full = aperture("full", "lens", 1440, 900);
  assert.equal(full.spring, "flood");
  assert.ok(full.target > Math.hypot(1440, 900)); // reaches every corner from anywhere
  assert.deepEqual(aperture("off", "lens", 1440, 900), { target: 0, spring: "aperture" });
});

test("glass: quality drops to 1x only after 41 slow frames in a row on a dense screen", () => {
  let n = 0;
  for (let i = 0; i < 40; i++) {
    const q = quality(30, 2, n);
    assert.equal(q.drop, false);
    n = q.slowFrames;
  }
  assert.deepEqual(quality(30, 2, n), { slowFrames: 0, drop: true });
  assert.deepEqual(quality(16, 2, 39), { slowFrames: 0, drop: false }); // one fast frame resets
  assert.deepEqual(quality(30, 1, 39), { slowFrames: 0, drop: false }); // already at 1x
});

test("glass: the demonstration runs only for a still visitor at the top with the surname in view", () => {
  const ok = { fine: true, reduced: false, mode: "off" as const, scrollY: 0, word: { width: 300, top: 200, bottom: 280 }, viewportH: 900 };
  assert.equal(demoMayRun(ok), true);
  assert.equal(demoMayRun({ ...ok, fine: false }), false);
  assert.equal(demoMayRun({ ...ok, reduced: true }), false);
  assert.equal(demoMayRun({ ...ok, mode: "lens" }), false);
  assert.equal(demoMayRun({ ...ok, scrollY: 41 }), false);
  assert.equal(demoMayRun({ ...ok, word: null }), false); // not the home page
  assert.equal(demoMayRun({ ...ok, word: { width: 40, top: 200, bottom: 230 } }), false);
  assert.equal(demoMayRun({ ...ok, word: { width: 300, top: 950, bottom: 1030 } }), false);
});
