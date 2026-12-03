// Browser check for lab experiments (uses the machine's Playwright; not a project dependency).
// Usage: node docs/tools/labcheck.cjs [--base http://localhost:3000] [--out DIR] slug [slug...]
// For each slug: loads /lab/<slug> at 320, 390, 768, 1440 and 1920 wide, in Day
// and Night, then once with reduced motion; checks horizontal overflow, console
// and page errors, en and em dashes in visible text, and that Tab reaches the
// experiment's controls with a visible focus ring. Screenshots go to
// DIR/<slug>-<width>-<theme>.png (default: $TMPDIR/labshots). Prints JSON and
// exits 1 if anything failed.
const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");
const os = require("os");

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  if (i < 0) return fallback;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const base = opt("--base", "http://localhost:3000");
const shots = opt("--out", path.join(os.tmpdir(), "labshots"));
const slugs = args;
if (!slugs.length) {
  console.error("usage: node labcheck.cjs [--base URL] [--out DIR] slug [slug...]");
  process.exit(2);
}
fs.mkdirSync(shots, { recursive: true });

const WIDTHS = [320, 390, 768, 1440, 1920];
const STAGE = 'main section[aria-label$="the experiment"]';

(async () => {
  const browser = await chromium.launch();
  const report = {};
  let failed = false;
  for (const slug of slugs) {
    const r = (report[slug] = { overflow: {}, errors: [], dashes: 0, status: null, focus: null, problems: [] });
    for (const theme of ["day", "night"]) {
      for (const w of WIDTHS) {
        const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1 });
        await ctx.addInitScript((t) => {
          try {
            localStorage.setItem("theme", t);
          } catch {}
        }, theme);
        const page = await ctx.newPage();
        page.on("console", (m) => {
          if (m.type() === "error") r.errors.push(`${theme}@${w}: ${m.text().slice(0, 300)}`);
        });
        page.on("pageerror", (e) => r.errors.push(`${theme}@${w}: pageerror ${String(e).slice(0, 300)}`));
        const res = await page.goto(`${base}/lab/${slug}`, { waitUntil: "networkidle", timeout: 120000 }).catch((e) => {
          r.errors.push(`goto: ${e}`);
          return null;
        });
        if (res) r.status = res.status();
        await page.waitForTimeout(700);
        const o = await page
          .evaluate(() => {
            const d = document.documentElement;
            const wide = [...document.querySelectorAll("main *")]
              .filter((el) => el.getBoundingClientRect().right > d.clientWidth + 1 && getComputedStyle(el).position !== "fixed")
              .slice(0, 3)
              .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)}`);
            return { over: d.scrollWidth - d.clientWidth, wide };
          })
          .catch(() => ({ over: -1, wide: [] }));
        r.overflow[`${theme}@${w}`] = o.over;
        if (o.over > 0) r.problems.push(`overflow ${o.over}px at ${theme}@${w}: ${o.wide.join(", ")}`);
        if (theme === "day" && w === 1440) {
          r.dashes = await page.evaluate(() => (document.body.innerText.match(/[–—]/g) || []).length);
          if (r.dashes) r.problems.push(`${r.dashes} en/em dashes in visible text`);
          const count = await page.evaluate((sel) => {
            const stage = document.querySelector(sel);
            return stage ? stage.querySelectorAll('button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])').length : -1;
          }, STAGE);
          if (count < 0) r.problems.push("no experiment section on the page");
          else if (count > 0) {
            let reached = false;
            let ring = null;
            for (let i = 0; i < 40 && !reached; i++) {
              await page.keyboard.press("Tab");
              const st = await page.evaluate((sel) => {
                const a = document.activeElement;
                const stage = document.querySelector(sel);
                if (!a || !stage || !stage.contains(a)) return null;
                const cs = getComputedStyle(a);
                return { outline: cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0, shadow: cs.boxShadow !== "none" };
              }, STAGE);
              if (st) {
                reached = true;
                ring = st.outline || st.shadow;
              }
            }
            r.focus = { controls: count, reached, ring };
            if (!reached) r.problems.push("Tab never reached a control in the experiment");
            else if (!ring) r.problems.push("focused control shows no outline or ring");
          } else r.focus = { controls: 0 };
        }
        await page.screenshot({ path: path.join(shots, `${slug}-${w}-${theme}.png`), fullPage: w === 390 || w === 1440 });
        await ctx.close();
      }
    }
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    const errs = [];
    page.on("pageerror", (e) => errs.push(String(e).slice(0, 300)));
    page.on("console", (m) => m.type() === "error" && errs.push(m.text().slice(0, 300)));
    await page.goto(`${base}/lab/${slug}`, { waitUntil: "networkidle", timeout: 120000 }).catch((e) => errs.push(String(e)));
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(shots, `${slug}-reduced.png`) });
    await ctx.close();
    r.errors.push(...errs.map((e) => `reduced: ${e}`));
    if (r.status !== 200) r.problems.push(`status ${r.status}`);
    if (r.errors.length) r.problems.push(`${r.errors.length} console/page errors`);
    if (r.problems.length) failed = true;
  }
  await browser.close();
  console.log(JSON.stringify(report, null, 1));
  process.exit(failed ? 1 : 0);
})();
