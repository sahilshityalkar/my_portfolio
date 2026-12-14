// The résumé PDF in public/ is the home page's print view, saved as A4: the
// same two pages the Print résumé button gives (uses the machine's Playwright).
// Usage: node docs/tools/resume-pdf.cjs [base=http://localhost:3100]
//        node docs/tools/resume-pdf.cjs [base] --check
// --check prints a fresh copy to a temp file and compares the words of the two
// (pdftotext, from poppler-utils): it exits 1 if public/resume.pdf is stale.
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
  await page.pdf({ path: file, format: "A4", printBackground: true });
  await browser.close();
}

const raw = (file) => execFileSync("pdftotext", ["-layout", file, "-"], { encoding: "utf8" });
// the words, not where they fall: another Chromium build wraps a line a few
// points differently, which reorders columns in the extracted text without
// the content changing; a changed, added or removed word still fails
const words = (file) => raw(file).split(/\s+/).filter(Boolean).sort();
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
    if (pages > 2) process.exit(1);
    return;
  }
  const fresh = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "resume-")), "resume.pdf");
  await print(fresh);
  const diff = fs.existsSync(target) ? difference(words(fresh), words(target)) : ["(no public/resume.pdf)"];
  if (diff.length) {
    console.error(`public/resume.pdf is out of date (${diff.slice(0, 20).join(" ")}): run npm run resume:pdf against a production build`);
    process.exit(1);
  }
  console.log("public/resume.pdf matches the print view");
})();
