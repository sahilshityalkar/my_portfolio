// Whole-site check against a running server (uses the machine's Playwright).
// Usage: node docs/tools/verify-site.cjs [base=http://localhost:3100] [--out DIR]
// Checks: horizontal overflow on / at 320 to 1920 in Day and Night; status
// and en/em dashes on every top-level route; console errors; CLS and LCP on
// / at desktop and phone sizes; the glass (L) and As built toggles; the page
// still showing the name and email without JavaScript. Prints JSON; exits 1
// on any failure.
const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");
const os = require("os");

const args = process.argv.slice(2);
const oi = args.indexOf("--out");
const out = oi >= 0 ? args.splice(oi, 2)[1] : path.join(os.tmpdir(), "siteshots");
const base = args[0] || "http://localhost:3100";
fs.mkdirSync(out, { recursive: true });

const WIDTHS = [320, 375, 390, 768, 1024, 1440, 1920];
const ROUTES = ["/", "/work/replyai", "/work/clyra-student-app", "/work/clyra-institutions", "/writing", "/lab", "/lab/springs", "/nope-404"];

(async () => {
  const browser = await chromium.launch();
  const r = { overflow: {}, routes: {}, consoleErrors: [], problems: [] };

  for (const theme of ["day", "night"]) {
    for (const w of WIDTHS) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 900 } });
      await ctx.addInitScript((t) => {
        try {
          localStorage.setItem("theme", t);
        } catch {}
      }, theme);
      const page = await ctx.newPage();
      page.on("console", (m) => m.type() === "error" && r.consoleErrors.push(`/ ${theme}@${w}: ${m.text().slice(0, 200)}`));
      page.on("pageerror", (e) => r.consoleErrors.push(`/ ${theme}@${w}: ${String(e).slice(0, 200)}`));
      await page.goto(base + "/", { waitUntil: "networkidle" });
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 600) {
          scrollTo(0, y);
          await new Promise((res) => setTimeout(res, 40));
        }
        scrollTo(0, 0);
      });
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      r.overflow[`${theme}@${w}`] = over;
      if (over > 0) r.problems.push(`overflow ${over}px on / at ${theme}@${w}`);
      if (w === 390 || w === 1440) await page.screenshot({ path: path.join(out, `home-${theme}-${w}.png`) });
      await ctx.close();
    }
  }

  for (const route of ROUTES) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    page.on("console", (m) => {
      if (m.type() !== "error") return;
      if (route === "/nope-404" && /404/.test(m.text())) return;
      r.consoleErrors.push(`${route}: ${m.text().slice(0, 200)}`);
    });
    page.on("pageerror", (e) => r.consoleErrors.push(`${route}: ${String(e).slice(0, 200)}`));
    const res = await page.goto(base + route, { waitUntil: "networkidle" });
    const status = res ? res.status() : 0;
    const text = await page.evaluate(() => document.body.innerText);
    const meta = await page.evaluate(() => [...document.querySelectorAll("title, meta[content]")].map((m) => m.textContent || m.getAttribute("content")).join(" "));
    const dashes = (text + meta).match(/[–—]/g)?.length ?? 0;
    r.routes[route] = { status, dashes };
    const want = route === "/nope-404" ? 404 : 200;
    if (status !== want) r.problems.push(`${route} answered ${status}`);
    if (dashes) r.problems.push(`${route} has ${dashes} en/em dashes`);
    await ctx.close();
  }

  // CLS and LCP on the home page
  for (const [name, vp] of [
    ["desktop", { width: 1440, height: 900 }],
    ["phone", { width: 390, height: 844 }],
  ]) {
    const ctx = await browser.newContext({ viewport: vp });
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      window.__cls = 0;
      window.__lcp = 0;
      new PerformanceObserver((l) => l.getEntries().forEach((e) => !e.hadRecentInput && (window.__cls += e.value))).observe({ type: "layout-shift", buffered: true });
      new PerformanceObserver((l) => l.getEntries().forEach((e) => (window.__lcp = e.startTime))).observe({ type: "largest-contentful-paint", buffered: true });
    });
    await page.goto(base + "/", { waitUntil: "networkidle" });
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 500) {
        scrollTo(0, y);
        await new Promise((res) => setTimeout(res, 60));
      }
    });
    await page.waitForTimeout(500);
    const m = await page.evaluate(() => ({ cls: Math.round(window.__cls * 1000) / 1000, lcp: Math.round(window.__lcp) }));
    r[`cls_${name}`] = m.cls;
    r[`lcp_${name}_ms`] = m.lcp;
    if (m.cls > 0) r.problems.push(`CLS ${m.cls} on / (${name})`);
    await ctx.close();
  }

  // the glass and As built
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(base + "/", { waitUntil: "networkidle" });
    await page.mouse.move(700, 400);
    await page.keyboard.press("l");
    await page.waitForTimeout(600);
    r.glassOn = await page.evaluate(() => !!document.querySelector('header button[aria-keyshortcuts="L"][data-on]'));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    r.glassOff = await page.evaluate(() => !document.querySelector('header button[aria-keyshortcuts="L"][data-on]'));
    if (!r.glassOn || !r.glassOff) r.problems.push("the glass did not open and close with L and Escape");
    const t = page.locator("button.asbuilt-toggle").first();
    if (await t.count()) {
      await t.scrollIntoViewIfNeeded();
      await t.click();
      // wait for the state, not a fixed time: a busy machine (a dev build
      // compiling alongside) can take longer than a second to respond
      await page.waitForFunction(() => document.querySelector("button.asbuilt-toggle")?.getAttribute("aria-pressed") === "true", null, { timeout: 5000 }).catch(() => {});
      r.asBuiltOn = await t.getAttribute("aria-pressed");
      await page.keyboard.press("Escape");
      await page.waitForTimeout(600);
      r.asBuiltAfterEsc = await t.getAttribute("aria-pressed");
      if (r.asBuiltOn !== "true") r.problems.push("As built did not switch on");
    } else r.problems.push("no As built toggle on /");
    await ctx.close();
  }

  // no JavaScript
  {
    const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.goto(base + "/");
    const html = await page.content();
    r.noJs = { name: /Shityalkar/.test(html), email: /@gmail\.com/.test(html) };
    if (!r.noJs.name || !r.noJs.email) r.problems.push("name or email missing without JavaScript");
    await ctx.close();
  }

  if (r.consoleErrors.length) r.problems.push(`${r.consoleErrors.length} console errors`);
  await browser.close();
  console.log(JSON.stringify(r, null, 1));
  process.exit(r.problems.length ? 1 : 0);
})();
