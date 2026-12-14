import { test } from "node:test";
import assert from "node:assert/strict";
import { printUrl, shortUrl } from "../src/lib/url.ts";

test("shortUrl drops the scheme, www and a trailing slash", () => {
  assert.equal(shortUrl("https://www.linkedin.com/in/name/"), "linkedin.com/in/name");
});

test("printUrl breaks a long address before its last segment, unless told to keep it whole", () => {
  const href = "https://github.com/sahilshityalkar/complaint-reply-generator";
  assert.equal(printUrl("Source", href), "SOURCE: github.com/sahilshityalkar/\ncomplaint-reply-generator");
  assert.equal(printUrl("Source", href, { wrap: false }), "SOURCE: github.com/sahilshityalkar/complaint-reply-generator");
  assert.equal(printUrl("Live site", "https://example.com/"), "LIVE SITE: example.com");
});
