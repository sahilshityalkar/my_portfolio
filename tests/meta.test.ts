import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { MAX_DESCRIPTION, metaDescription } from "../src/lib/meta-description.ts";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) return nextResolve(new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href, context);
    // the app's own imports leave off ".ts"
    if (/^\.\.?\//.test(specifier) && !/\.\w+$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
    return nextResolve(specifier, context);
  },
});
const { siteDescription, writingDescription, labDescription } = await import("../src/content/descriptions.ts");
const { work, caseDescription } = await import("../src/content/work.ts");
const { posts } = await import("../src/content/writing.ts");
const { builds } = await import("../src/lab/registry.ts");

test("metaDescription keeps short text, then whole sentences, then a clause", () => {
  assert.equal(metaDescription("Short and whole."), "Short and whole.");
  const two = "First sentence fits here nicely. " + "Second sentence is far too long ".repeat(6);
  assert.equal(metaDescription(two), "First sentence fits here nicely.");
  const clause = "Drag a handle across the canvas, watch the curve redraw, " + "and read every control point as it moves ".repeat(4);
  const out = metaDescription(clause);
  assert.ok(out.length <= MAX_DESCRIPTION);
  assert.ok(out.endsWith("…"));
  assert.doesNotMatch(out, /\s(and|the|with|of|a)…$/);
});

test("fixed pages' descriptions fit whole, with no cut", () => {
  for (const d of [siteDescription, writingDescription, labDescription]) {
    assert.ok(d.length <= MAX_DESCRIPTION, `${d.length}: ${d}`);
  }
});

test("a case's own description fits whole and names what Sahil did", () => {
  for (const c of work) {
    const d = caseDescription(c);
    assert.ok(d.length <= MAX_DESCRIPTION, `${c.slug}: ${d.length}`);
    assert.match(d, /Sahil/, c.slug);
  }
});

test("every note and experiment gets a description that search results show whole", () => {
  for (const text of [...posts.map((p) => p.dek), ...builds.map((b) => b.summary)]) {
    const d = metaDescription(text);
    assert.ok(d.length <= MAX_DESCRIPTION, d);
    assert.doesNotMatch(d, /[–—]/);
  }
});
