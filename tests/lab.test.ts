import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
// @ts-expect-error: a plain .mjs script, no types
import { experiments, imageTemplate, pageFor, renderRegistry } from "../scripts/lab-registry.mjs";

const labDir = join(import.meta.dirname, "../src/app/lab");
const list: { slug: string; index: string }[] = experiments();
const dashes = /[–—]/;

test("the registry and every experiment's page and share card are generated and current", () => {
  assert.equal(readFileSync(join(import.meta.dirname, "../src/lab/registry.ts"), "utf8"), renderRegistry(list));
  for (const { slug } of list) {
    assert.equal(readFileSync(join(labDir, slug, "page.tsx"), "utf8"), pageFor(slug), `${slug}/page.tsx`);
    assert.equal(readFileSync(join(labDir, slug, "opengraph-image.tsx"), "utf8"), imageTemplate, `${slug}/opengraph-image.tsx`);
  }
});

test("slugs are URL-safe and indexes are unique three-digit numbers", () => {
  const seen = new Set<string>();
  for (const { slug, index } of list) {
    assert.match(slug, /^[a-z0-9]+(-[a-z0-9]+)*$/, slug);
    assert.match(index, /^\d{3}$/, slug);
    assert.ok(!seen.has(index), `index ${index} is used twice`);
    seen.add(index);
  }
});

test("each experiment has a client Build and a complete meta.ts with no en or em dashes", () => {
  for (const { slug } of list) {
    const build = join(labDir, slug, "Build.tsx");
    assert.ok(existsSync(build), `${slug}/Build.tsx`);
    assert.match(readFileSync(build, "utf8"), /^"use client";/, `${slug}/Build.tsx must start with "use client"`);
    const meta = readFileSync(join(labDir, slug, "meta.ts"), "utf8");
    assert.match(meta, new RegExp(`slug: "${slug}"`), `${slug}/meta.ts: slug must match its folder`);
    assert.match(meta, /added: "\d{4}-\d{2}-\d{2}"/, `${slug}/meta.ts: added`);
    assert.ok(!dashes.test(meta), `${slug}/meta.ts has an en or em dash`);
    assert.ok(!dashes.test(readFileSync(build, "utf8")), `${slug}/Build.tsx has an en or em dash`);
  }
});

test("no experiment imports a package outside the site's own dependencies", () => {
  const pkg = JSON.parse(readFileSync(join(import.meta.dirname, "../package.json"), "utf8"));
  const allowed = new Set(Object.keys(pkg.dependencies));
  for (const { slug } of list) {
    const src = readFileSync(join(labDir, slug, "Build.tsx"), "utf8");
    for (const [, from] of src.matchAll(/from\s+"([^"]+)"/g)) {
      if (from!.startsWith(".") || from!.startsWith("@/")) continue;
      const name = from!.startsWith("@") ? from!.split("/").slice(0, 2).join("/") : from!.split("/")[0]!;
      assert.ok(allowed.has(name), `${slug} imports ${from}`);
    }
  }
});

test("the home page's featured experiments match their pages in the lab", () => {
  // read as text: src/content imports without extensions, which node cannot resolve
  const src = readFileSync(join(import.meta.dirname, "../src/content/lab.ts"), "utf8");
  if (!/labLive = true/.test(src)) return;
  const featured = [...src.matchAll(/slug: "([^"]+)",\s*index: "(\d{3})",\s*title: "([^"]+)"/g)];
  assert.ok(featured.length >= 3, "three featured entries");
  for (const [, slug, index, title] of featured) {
    const file = join(labDir, slug!, "meta.ts");
    assert.ok(existsSync(file), `featured ${slug} is not built`);
    const meta = readFileSync(file, "utf8");
    assert.match(meta, new RegExp(`index: "${index}"`), `${slug}: index differs from the featured entry`);
    assert.match(meta, new RegExp(`title: "${title}"`), `${slug}: title differs from the featured entry`);
  }
});

test("the home page's lab band names experiments that exist, each once", async () => {
  const { lab, labMore, labTileStill } = await import("../src/content/lab.ts");
  const slugs = new Set(list.map((e) => e.slug));
  const featured = new Set(lab.map((e: { slug: string }) => e.slug));
  for (const e of lab) {
    assert.ok(slugs.has(e.slug), `featured ${e.slug} is not in the registry`);
    assert.equal("preview" in e, false, `featured ${e.slug} still has a preview`);
  }
  assert.equal(labMore.length, 5, "five more by name");
  assert.equal(new Set(labMore).size, 5, "the five are distinct");
  for (const slug of labMore) {
    assert.ok(slugs.has(slug), `${slug} is not in the registry`);
    assert.ok(!featured.has(slug), `${slug} is already featured`);
  }
  assert.ok(slugs.has(labTileStill), `the Lab tile's still, ${labTileStill}, is not in the registry`);
  for (const f of [`${labTileStill}-night.webp`, `${labTileStill}-night@2x.webp`])
    assert.ok(existsSync(join(import.meta.dirname, "../public/lab/thumbs", f)), `public/lab/thumbs/${f}`);
});

test("every code excerpt still starts on a line of its file", async () => {
  const { excerptLines } = await import("../src/lib/excerpt.ts");
  for (const { slug } of list) {
    const meta = readFileSync(join(labDir, slug, "meta.ts"), "utf8");
    const m = meta.match(/excerpt: \{\s*file: "([^"]+)",\s*from: "((?:[^"\\]|\\.)*)",\s*lines: (\d+)/);
    if (!m) continue;
    const source = readFileSync(join(labDir, slug, m[1]!), "utf8");
    const code = excerptLines(source, JSON.parse(`"${m[2]}"`), Number(m[3]));
    assert.ok(code, `${slug}: "${m[2]}" not found in ${m[1]}`);
    assert.ok(!dashes.test(code!), `${slug}: a dash in the excerpt`);
  }
});

test("every experiment has a short card line, and its notes' code marks are paired", async () => {
  for (const { slug } of list) {
    const { meta } = await import(join(labDir, slug, "meta.ts"));
    const b: unknown = meta.blurb;
    assert.ok(typeof b === "string" && b.length > 0, `${slug}: blurb missing`);
    assert.ok(b.length <= 80, `${slug}: blurb is ${b.length} characters (80 at most)`);
    assert.match(b, /\.$/, `${slug}: blurb must end in a full stop`);
    assert.ok(!b.includes("`") && !dashes.test(b), `${slug}: blurb has a backtick or a dash`);
    for (const n of meta.notes as string[]) assert.equal((n.match(/`/g) ?? []).length % 2, 0, `${slug}: unpaired backtick in "${n.slice(0, 40)}"`);
  }
});
