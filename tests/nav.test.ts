import { test } from "node:test";
import assert from "node:assert/strict";
import { nav, sections } from "../src/content/sections.ts";

test("the header nav is five plain links, in order", () => {
  assert.deepEqual(nav, [
    { href: "/#work", label: "Work" },
    { href: "/lab", label: "Lab" },
    { href: "/writing", label: "Writing" },
    { href: "/#about", label: "About" },
    { href: "/#contact", label: "Contact" },
  ]);
});

test("no section carries a number", () => {
  for (const s of sections) assert.equal("n" in s, false, `${s.id} has an n`);
});
