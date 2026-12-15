import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, nextResolve) {
    // the app's own imports leave off ".ts"
    if (/^\.\.?\//.test(specifier) && !/\.\w+$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
    return nextResolve(specifier, context);
  },
});
const { facts, shownFacts } = await import("../src/content/profile.ts");
const { isDraft } = await import("../src/content/types.ts");

test("the Contact section shows only the facts that are written: today the location", () => {
  assert.deepEqual(shownFacts(), [{ label: "Location", value: "Mumbai, India (UTC+5:30)" }]);
});

test("the facts an overseas employer asks next wait as drafts, in order", () => {
  assert.deepEqual(
    facts.map((f) => f.label),
    ["Location", "Overlap", "Arrangement", "Relocation", "Available from"],
  );
  for (const f of facts.slice(1)) assert.ok(isDraft(f.value), `${f.label} is a draft until the owner writes it`);
});
