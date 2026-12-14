// Which lab experiments CI should check in a browser (docs/tools/labcheck.cjs):
// the six on the /lab "Start here" row, plus every experiment whose folder
// changed since the given commit. All 100 take about half an hour; these
// cover what a push can have broken and what a visitor sees first.
// Usage: node docs/tools/lab-slugs.cjs [since-commit]   prints slugs, one line
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "../..");
const lab = path.join(root, "src/app/lab");
const page = fs.readFileSync(path.join(lab, "page.tsx"), "utf8");
const startHere = JSON.parse(page.match(/const startHere = (\[[^\]]*\])/)[1]);

const since = process.argv[2];
let changed = [];
if (since && !/^0+$/.test(since)) {
  try {
    const out = execFileSync("git", ["diff", "--name-only", since, "HEAD", "--", "src/app/lab"], { cwd: root, encoding: "utf8" });
    changed = out
      .split("\n")
      .map((f) => f.split("/")[3])
      .filter((slug) => slug && fs.existsSync(path.join(lab, slug, "meta.ts")));
  } catch {
    // an unknown commit (a force-push, a shallow clone): the start row alone
  }
}
console.log([...new Set([...startHere, ...changed])].join(" "));
