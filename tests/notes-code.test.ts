import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fallbacks } from "../src/content/posts/fallbacks.ts";
import { greenBuild } from "../src/content/posts/green-build.ts";
import { loupe } from "../src/content/posts/loupe.ts";
import { measure } from "../src/content/posts/measure.ts";
import { titleBlock } from "../src/content/posts/title-block.ts";

// A note that quotes this site's code must quote code that exists: every line
// of a snippet is in the file its caption names. Notes about another
// repository (ReplyAI) name files that are not here, and are skipped.
const root = new URL("../", import.meta.url);
const squash = (s: string) => s.replace(/\s+/g, " ").trim();

function fileFor(caption: string) {
  const path = caption.split(/[:,]| \(/)[0]!.trim();
  for (const candidate of [path, `src/components/${path}`, `src/${path}`]) {
    const url = new URL(candidate, root);
    if (existsSync(url)) return { path: candidate, text: squash(readFileSync(url, "utf8")) };
  }
  return null;
}

const notes = [fallbacks, greenBuild, loupe, measure, titleBlock];

for (const note of notes) {
  const blocks = note.body.filter((b): b is Extract<typeof b, { type: "code" }> => b.type === "code");
  for (const b of blocks) {
    const file = b.caption ? fileFor(b.caption) : null;
    if (!file) continue;
    test(`${note.slug}: "${b.caption}" quotes ${file.path}`, () => {
      for (const line of b.code.split("\n")) {
        const l = squash(line);
        // elisions and blank lines are the note's, not the file's
        if (!l || /^(\/\*|\/\/|\{?\/\*)?\s*\.\.\./.test(l) || l === "...") continue;
        assert.ok(file.text.includes(l), `missing from ${file.path}: ${l}`);
      }
    });
  }
}

test("notes: at least the site's own snippets were checked", () => {
  const checked = notes.flatMap((n) => n.body).filter((b) => b.type === "code" && "caption" in b && b.caption && fileFor(b.caption));
  assert.ok(checked.length >= 8, `only ${checked.length} snippets resolved`);
});
