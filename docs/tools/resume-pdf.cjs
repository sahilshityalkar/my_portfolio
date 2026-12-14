// The résumé PDF in public/ is the home page's print view, saved as A4: the
// same two pages the Print résumé button gives (uses the machine's Playwright).
// Usage: node docs/tools/resume-pdf.cjs [base=http://localhost:3100]
//        node docs/tools/resume-pdf.cjs [base] --check
// --check prints a fresh copy to a temp file and compares the text of the two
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
// the words in order, not their spacing: another Chromium build may set a
// column a few points apart without the content changing
const text = (file) => raw(file).replace(/\s+/g, " ").trim();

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
  if (!fs.existsSync(target) || text(fresh) !== text(target)) {
    console.error("public/resume.pdf is out of date: run npm run resume:pdf against a production build");
    process.exit(1);
  }
  console.log("public/resume.pdf matches the print view");
})();
