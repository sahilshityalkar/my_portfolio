// The résumé PDF in public/ is the home page's print view, saved as A4: the
// same two pages the Print résumé button gives (uses the machine's Playwright).
// Usage: node docs/tools/resume-pdf.cjs [base=http://localhost:3100]
//        node docs/tools/resume-pdf.cjs [base] --check
// --check prints a fresh copy to a temp file and compares the words of the two
// (pdftotext, from poppler-utils): it exits 1 if public/resume.pdf is stale,
// or if a link in it points at a local address or names a profile it lost.
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const args = process.argv.slice(2);
const check = args.includes("--check");
const base = args.find((a) => !a.startsWith("--")) || "http://localhost:3100";
const target = path.join(__dirname, "../../public/resume.pdf");

async function print(file) {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(base + "/", { waitUntil: "networkidle" });
  // the file lives on the real site, not on the machine that printed it:
  // every link on the page points at the canonical address. A link whose
  // address the print styles write out after it keeps its short form there
  await page.emulateMedia({ media: "print" });
  await page.evaluate(() => {
    const site = new URL(document.querySelector('link[rel="canonical"]').href);
    const rules = [];
    document.querySelectorAll("a[href]").forEach((a, k) => {
      const url = new URL(a.getAttribute("href"), location.href);
      if (url.origin !== location.origin) return;
      // a link with its own print label (data-print) already prints its address
      if (!a.hasAttribute("data-proof") && !a.hasAttribute("data-print") && (getComputedStyle(a, "::after").content.includes("attr(href)") || /^\/(work|writing)\//.test(url.pathname))) {
        a.dataset.printed = String(k);
        rules.push(`main a[data-printed="${k}"]::after { content: " ${site.host}${url.pathname}" !important; }`);
      }
      a.href = site.origin + url.pathname + url.search + url.hash;
    });
    const style = document.createElement("style");
    style.textContent = `@media print { ${rules.join("\n")} }`;
    document.head.append(style);
  });
  await page.pdf({ path: file, format: "A4", printBackground: true, tagged: true, outline: true });
  await browser.close();
}

// the link targets written into the file (uncompressed /URI strings)
const uris = (file) => [...fs.readFileSync(file, "latin1").matchAll(/\/URI\s*\(([^)]*)\)/g)].map((m) => m[1]);
function linkProblems(file) {
  const found = uris(file);
  const local = found.filter((u) => /localhost|127\.0\.0\.1/.test(u));
  const profile = fs.readFileSync(path.join(__dirname, "../../src/content/profile.ts"), "utf8");
  const wanted = [...profile.matchAll(/(linkedin|github|x):\s*"(https:[^"]+)"/g)].map((m) => m[2]);
  const missing = wanted.filter((w) => !found.some((u) => u.replace(/\/$/, "") === w.replace(/\/$/, "")));
  return [...local.map((u) => `local link ${u}`), ...missing.map((u) => `no link to ${u}`)];
}

const raw = (file) => execFileSync("pdftotext", ["-layout", file, "-"], { encoding: "utf8" });
// the words, not where they fall: another Chromium build wraps a line a few
// points differently, which reorders columns in the extracted text without
// the content changing; a changed, added or removed word still fails;
// words split at hyphens too, since a long address may wrap after a
// different hyphen on another build, and at slashes, since a proof's address
// may break after its domain (the <wbr> in About.tsx) on one build and fit
// the line on another. A lone middle dot is a separator, not a word: a dot
// list hides the dot at each line's edge, so how many show depends on where
// that build wrapped
const words = (file) => raw(file).split(/[\s/-]+/).filter((w) => w && w !== "·").sort();
function difference(a, b) {
  const count = new Map();
  for (const w of a) count.set(w, (count.get(w) || 0) + 1);
  for (const w of b) count.set(w, (count.get(w) || 0) - 1);
  return [...count].filter(([, n]) => n !== 0).map(([w, n]) => `${n > 0 ? "+" : "-"}${w}`);
}

(async () => {
  if (!check) {
    await print(target);
    const pages = raw(target).split("\f").filter((p) => p.trim()).length;
    console.log(`wrote public/resume.pdf, ${pages} pages`);
    const bad = linkProblems(target);
    if (bad.length) console.error(bad.join("\n"));
    if (pages > 2 || bad.length) process.exit(1);
    return;
  }
  const fresh = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "resume-")), "resume.pdf");
  await print(fresh);
  const diff = fs.existsSync(target) ? difference(words(fresh), words(target)) : ["(no public/resume.pdf)"];
  const bad = fs.existsSync(target) ? linkProblems(target) : [];
  if (bad.length) {
    console.error(`public/resume.pdf has broken links:\n${bad.join("\n")}`);
    process.exit(1);
  }
  if (diff.length) {
    console.error(`public/resume.pdf is out of date (${diff.slice(0, 20).join(" ")}): run npm run resume:pdf against a production build`);
    process.exit(1);
  }
  console.log("public/resume.pdf matches the print view");
})();
