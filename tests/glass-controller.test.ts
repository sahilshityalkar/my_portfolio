import { test } from "node:test";
import assert from "node:assert/strict";
import { clickAction, demoPath, keyAction, modeChange, movesGeometry, SceneCache } from "../src/components/glass/controller.ts";
import { lensRadius } from "../src/components/glass/plan.ts";

const env = { coarse: false, w: 1440, h: 900, pointer: { x: 500, y: 400, seen: true } };

test("glass: opening a lens starts under the pointer, or right of centre before it is seen", () => {
  const open = modeChange("off", "lens", env);
  assert.deepEqual(open.snapTo, { x: 500, y: 400 });
  assert.deepEqual(open.aperture, { target: lensRadius(1440, 900), spring: "aperture" });
  assert.equal(open.reveal, true);
  const unseen = modeChange("off", "lens", { ...env, pointer: { x: 0, y: 0, seen: false } });
  assert.deepEqual(unseen.snapTo, { x: 1440 * 0.62, y: 450 });
});

test("glass: flooding and returning use the flood spring; closing reveals nothing and does not move", () => {
  assert.deepEqual(modeChange("lens", "full", env).aperture?.spring, "flood");
  assert.equal(modeChange("lens", "full", env).snapTo, null);
  assert.deepEqual(modeChange("full", "lens", env).aperture, { target: lensRadius(1440, 900), spring: "flood" });
  const close = modeChange("lens", "off", env);
  assert.deepEqual(close, { reveal: false, snapTo: null, scan: null, aperture: { target: 0, spring: "aperture" } });
});

test("glass: on touch there is no lens, only the scan in and out", () => {
  const t = { ...env, coarse: true };
  assert.deepEqual(modeChange("off", "full", t), { reveal: true, snapTo: null, scan: 1, aperture: null });
  assert.deepEqual(modeChange("full", "off", t), { reveal: false, snapTo: null, scan: 0, aperture: null });
});

test("glass: L toggles and Escape closes, only as plain keys with the letter key on", () => {
  const k = (key: string, mode: "off" | "lens" | "full", o: Partial<Parameters<typeof keyAction>[0]> = {}) =>
    keyAction({ key, plain: true, letterKey: true, demo: false, mode, ...o }).set;
  assert.equal(k("l", "off"), "lens");
  assert.equal(k("L", "lens"), "off");
  assert.equal(k("l", "full"), "off");
  assert.equal(k("Escape", "full"), "off");
  assert.equal(k("Escape", "off"), null);
  assert.equal(k("l", "off", { plain: false }), null); // typing, or a modifier
  assert.equal(k("l", "off", { letterKey: false }), null); // switched off (WCAG 2.1.4)
  assert.equal(k("Escape", "lens", { letterKey: false }), "off"); // Escape always works
  assert.equal(k("k", "lens"), null);
});

test("glass: during the demonstration, L hands the lens over, other keys close it, Escape closes it once", () => {
  const d = (key: string, o: Partial<Parameters<typeof keyAction>[0]> = {}) => keyAction({ key, plain: true, letterKey: true, demo: true, mode: "lens", ...o });
  assert.deepEqual(d("l"), { endDemo: "keep", handOff: true, set: null });
  assert.deepEqual(d("ArrowDown"), { endDemo: "close", handOff: false, set: null });
  assert.deepEqual(d("Escape"), { endDemo: "keep", handOff: false, set: "off" });
  // L while typing is just a letter: it ends the demonstration like any key
  assert.deepEqual(d("l", { plain: false }), { endDemo: "close", handOff: false, set: null });
  assert.deepEqual(d("l", { letterKey: false }), { endDemo: "close", handOff: false, set: null });
});

test("glass: a click floods a lens and returns a flood, but not on touch, a control, a drag or a selection", () => {
  const c = (o: Partial<Parameters<typeof clickAction>[0]>) => clickAction({ coarse: false, interactive: false, moved: 0, selection: false, mode: "lens", ...o });
  assert.equal(c({}), "full");
  assert.equal(c({ mode: "full" }), "lens");
  assert.equal(c({ mode: "off" }), null);
  assert.equal(c({ coarse: true }), null);
  assert.equal(c({ interactive: true }), null);
  assert.equal(c({ moved: 5 }), null);
  assert.equal(c({ moved: 4 }), "full");
  assert.equal(c({ selection: true }), null);
});

test("glass: the cached scene is drawn again when the view, the model or the palette changes, and only then", () => {
  const cache = new SceneCache<object, object>();
  const m = {}, p = {};
  assert.ok(cache.stale("0,0", m, p), "an empty cache is stale");
  cache.keep("0,0", m, p);
  assert.ok(!cache.stale("0,0", m, p));
  assert.ok(cache.stale("0,120", m, p), "scrolled");
  assert.ok(cache.stale("0,0", {}, p), "remeasured");
  assert.ok(cache.stale("0,0", m, {}), "re-themed");
});

test("glass: only a geometry change outside a control asks for a new measurement", () => {
  assert.ok(movesGeometry({ kind: "transition", property: "transform", inControl: false }));
  assert.ok(movesGeometry({ kind: "transition", property: "max-width", inControl: false }));
  assert.ok(!movesGeometry({ kind: "transition", property: "color", inControl: false }));
  assert.ok(!movesGeometry({ kind: "transition", property: "transform", inControl: true }));
  assert.ok(movesGeometry({ kind: "animation", inControl: false }));
  assert.ok(!movesGeometry({ kind: "animation", inControl: true }));
  assert.ok(movesGeometry({ kind: "other", inControl: false })); // a resize, fonts loaded
});

test("glass: the demonstration crosses the surname left to right and stops short of the row below", () => {
  const word = { left: 700, top: 250, width: 680, height: 180 };
  const p = demoPath(word, 470, 180);
  assert.deepEqual(p.start, { x: 700 + 680 * 0.12, y: 250 + 180 * 0.55 });
  assert.deepEqual(p.steps.map((s) => s.ms), [500, 1300, 2100]);
  assert.ok(p.steps.every((s, i) => s.x > (i ? p.steps[i - 1]!.x : p.start.x) && s.y === p.start.y));
  assert.ok(p.closeAt > p.steps.at(-1)!.ms);
  // the row below is 470: the lens may reach 470 - 349 - 8 = 113, but never less than 60% of the word
  assert.equal(p.radius, 113);
  assert.equal(demoPath(word, 360, 180).radius, 180 * 0.6);
  assert.equal(demoPath(word, undefined, 180).radius, 180);
  assert.equal(demoPath(word, 2000, 180).radius, 180);
});
