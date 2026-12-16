// Whole-site check against a running server (uses the machine's Playwright).
// Usage: node docs/tools/verify-site.cjs [base=http://localhost:3100] [--out DIR]
// Checks: horizontal overflow on / at 320 to 1920 in Day and Night; status,
// en/em dashes, console errors and a weight budget (JS and total bytes) on
// every route in the sitemap and the 404; CLS (largest session window, by
// src/lib/vitals.ts) and LCP on / at desktop and phone sizes, against a budget
// (LCP as a visitor gets it: taken once the page has loaded and before the
// tool scrolls, since a real visit stops LCP at the first input, while CLS is
// measured across the whole scroll);
// the glass (L) and As built toggles; the page still showing the name and
// email without JavaScript; a keyboard walk (every Tab stop ringed, on screen
// and uncovered; the skip link, the phone menu and the glass by keyboard) and
// a static accessibility pass (names, alt, labels, ids, ARIA references,
// headings) on one page of each kind. Prints JSON; exits 1 on any failure.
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

// Budgets, compressed bytes as served: about 15% over the heaviest route when
// they were set (December 2026: 164 KB of JS on /, 512 KB in all on /lab with
// its thumbnails; JS lowered to 180 when the glass began loading on first
// use, 157 KB on /), so a real regression fails and noise does not. LCP is
// generous for a shared CI machine.
const BUDGET = { jsKb: 180, totalKb: 600, lcpMs: 2500 };

// the title block's CLS, loaded into the page from its one definition
const { stripTypeScriptTypes } = require("node:module");
const quiet = process.emitWarning;
process.emitWarning = () => {}; // "experimental" notice, once per run
const vitals = stripTypeScriptTypes(fs.readFileSync(path.join(__dirname, "../../src/lib/vitals.ts"), "utf8")).replace(/^export /gm, "");
process.emitWarning = quiet;

async function sitemapRoutes() {
  const xml = await (await fetch(base + "/sitemap.xml")).text();
  const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  if (paths.length < 10) throw new Error(`sitemap.xml lists only ${paths.length} URLs`);
  return [...paths, "/nope-404"];
}

// in the page: what a static checker would catch
function audit() {
  const out = [];
  const shown = (e) => {
    const s = getComputedStyle(e);
    const r = e.getBoundingClientRect();
    return s.visibility !== "hidden" && s.display !== "none" && (r.width > 0 || r.height > 0);
  };
  const text = (e) => [...e.childNodes].map((n) => (n.nodeType === 3 ? n.textContent : n.nodeType === 1 && shown(n) && n.getAttribute("aria-hidden") !== "true" ? (n.getAttribute("alt") ?? n.getAttribute("aria-label") ?? text(n)) : "")).join("");
  const name = (e) =>
    (e.getAttribute("aria-label") || (e.getAttribute("aria-labelledby") || "").split(/\s+/).map((i) => document.getElementById(i)?.textContent || "").join(" ") || text(e) || e.getAttribute("title") || "").trim();
  for (const e of document.querySelectorAll("a[href], button, [role=button], summary"))
    if (shown(e) && !e.closest("[aria-hidden=true], [inert]") && !name(e)) out.push(`no accessible name: ${e.outerHTML.slice(0, 80)}`);
  for (const e of document.querySelectorAll("img:not([alt])")) out.push(`img without alt: ${e.getAttribute("src")}`);
  for (const e of document.querySelectorAll("input:not([type=hidden]), select, textarea"))
    if (!e.labels?.length && !e.getAttribute("aria-label") && !e.getAttribute("aria-labelledby") && !e.title) out.push(`field without a label: ${e.outerHTML.slice(0, 80)}`);
  const ids = {};
  for (const e of document.querySelectorAll("[id]")) ids[e.id] = (ids[e.id] || 0) + 1;
  for (const [k, n] of Object.entries(ids)) if (n > 1) out.push(`id "${k}" used ${n} times`);
  for (const a of ["aria-labelledby", "aria-describedby", "aria-controls", "aria-activedescendant"])
    for (const e of document.querySelectorAll(`[${a}]`)) for (const i of e.getAttribute(a).split(/\s+/)) if (i && !document.getElementById(i)) out.push(`${a} points at missing #${i}`);
  const hs = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].filter(shown).map((h) => +h.tagName[1]);
  if (hs.filter((h) => h === 1).length !== 1) out.push(`${hs.filter((h) => h === 1).length} visible h1`);
  for (let i = 1; i < hs.length; i++) if (hs[i] > hs[i - 1] + 1) out.push(`heading jumps from h${hs[i - 1]} to h${hs[i]}`);
  if (!document.querySelector("main")) out.push("no <main>");
  if (!document.documentElement.lang) out.push("no lang on <html>");
  return out;
}

// in the page: the focused element, its ring, and whether it can be seen
function focusState() {
  const e = document.activeElement;
  if (!e || e === document.body) return null;
  const s = getComputedStyle(e);
  const r = e.getBoundingClientRect();
  const x = Math.min(Math.max(r.x + r.width / 2, 0), innerWidth - 1);
  const y = Math.min(Math.max(r.y + r.height / 2, 0), innerHeight - 1);
  const top = document.elementFromPoint(x, y);
  return {
    label: (e.getAttribute("aria-label") || e.textContent || e.tagName).trim().replace(/\s+/g, " ").slice(0, 40),
    ring: (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none",
    onScreen: r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth,
    covered: top && !e.contains(top) && !top.contains(e) ? (top.closest("body > header") ? "the header" : `<${top.tagName.toLowerCase()}>`) : null,
  };
}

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
      // the header's controls stay inside its padding: a bar that spills into
      // the gutter shows no page overflow, so it needs its own check
      const spill = await page.evaluate(() => {
        const bar = document.querySelector("body > header .wrap");
        if (!bar) return 0;
        const edge = bar.getBoundingClientRect().right - parseFloat(getComputedStyle(bar).paddingRight);
        const right = Math.max(...[...bar.querySelectorAll("a, button")].filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect().right));
        return Math.round(right - edge);
      });
      if (spill > 0) r.problems.push(`the header runs ${spill}px into its right gutter at ${theme}@${w}`);
      if (w === 390 || w === 1440) await page.screenshot({ path: path.join(out, `home-${theme}-${w}.png`) });
      await ctx.close();
    }
  }

  const ROUTES = await sitemapRoutes();
  r.weight = {};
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
    // what the first view weighs: the document and everything requested by load
    const kb = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0];
      const end = nav.loadEventEnd || performance.now();
      let js = 0;
      let total = nav.encodedBodySize || 0;
      for (const e of performance.getEntriesByType("resource")) {
        if (e.startTime > end) continue;
        total += e.encodedBodySize || 0;
        if (e.initiatorType === "script" || /\.js(\?|$)/.test(e.name)) js += e.encodedBodySize || 0;
      }
      return { js: Math.round(js / 1024), total: Math.round(total / 1024) };
    });
    r.weight[route] = kb;
    if (kb.js > BUDGET.jsKb) r.problems.push(`${route} loads ${kb.js} KB of JS (budget ${BUDGET.jsKb})`);
    if (kb.total > BUDGET.totalKb) r.problems.push(`${route} loads ${kb.total} KB (budget ${BUDGET.totalKb})`);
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
    await page.addInitScript(`${vitals}
      window.__shifts = [];
      window.__lcp = 0;
      window.__cls = () => sessionCls(window.__shifts);
      new PerformanceObserver((l) => window.__shifts.push(...l.getEntries())).observe({ type: "layout-shift", buffered: true });
      new PerformanceObserver((l) => l.getEntries().forEach((e) => (window.__lcp = e.startTime))).observe({ type: "largest-contentful-paint", buffered: true });`);
    await page.goto(base + "/", { waitUntil: "networkidle" });
    // LCP before this tool's own scroll walk: a visitor's first scroll or key
    // ends LCP, so a block first painted during the walk (the Contact
    // address, far down the page) is not their LCP
    const lcp = await page.evaluate(() => Math.round(window.__lcp));
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 500) {
        scrollTo(0, y);
        await new Promise((res) => setTimeout(res, 60));
      }
    });
    await page.waitForTimeout(500);
    const m = { cls: await page.evaluate(() => Math.round(window.__cls() * 1000) / 1000), lcp };
    r[`cls_${name}`] = m.cls;
    r[`lcp_${name}_ms`] = m.lcp;
    if (m.cls > 0) r.problems.push(`CLS ${m.cls} on / (${name})`);
    if (!m.lcp) r.problems.push(`no LCP recorded on / (${name}) before the scroll`);
    if (m.lcp > BUDGET.lcpMs) r.problems.push(`LCP ${m.lcp} ms on / (${name}, budget ${BUDGET.lcpMs})`);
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

  // the keyboard and a static accessibility pass, on one page of each kind
  {
    const kinds = ["/", "/work/", "/writing/", "/lab", "/lab/", "/nope-404"];
    const pages = kinds.map((k) => (k.endsWith("/") && k !== "/" ? ROUTES.find((p) => p.startsWith(k) && p !== k) : k)).filter(Boolean);
    r.keyboard = {};
    for (const w of [1440, 390]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 900 } });
      const page = await ctx.newPage();
      for (const route of pages) {
        await page.goto(base + route, { waitUntil: "networkidle" });
        const found = await page.evaluate(audit);
        let stops = 0;
        for (; stops < 400; stops++) {
          await page.keyboard.press("Tab");
          const f = await page.evaluate(focusState);
          if (!f) break; // past the last stop, focus leaves for the browser
          if (!f.ring) found.push(`Tab stop "${f.label}" has no focus ring`);
          if (!f.onScreen) found.push(`Tab stop "${f.label}" is off screen`);
          if (f.covered) found.push(`Tab stop "${f.label}" is covered by ${f.covered}`);
        }
        r.keyboard[`${route}@${w}`] = stops;
        for (const m of new Set(found)) r.problems.push(`${route} at ${w}: ${m}`);
      }

      // the skip link: first stop, and the next Tab lands inside <main>
      await page.goto(base + pages[1], { waitUntil: "networkidle" });
      await page.keyboard.press("Tab");
      const first = await page.evaluate(() => document.activeElement?.id);
      await page.keyboard.press("Enter");
      await page.keyboard.press("Tab");
      const inMain = await page.evaluate(() => !!document.activeElement?.closest("main"));
      if (first !== "skip" || !inMain) r.problems.push(`skip link at ${w}: first stop "${first}", next stop in main ${inMain}`);

      if (w < 768) {
        // the phone menu: opens by keyboard, keeps focus inside, Escape hands it back
        await page.goto(base + "/", { waitUntil: "networkidle" });
        const btn = page.locator("body > header button[aria-expanded]").last();
        await btn.focus();
        await page.keyboard.press("Enter");
        await page.waitForSelector("#menu");
        let escaped = false;
        for (let i = 0; i < 20; i++) {
          await page.keyboard.press("Tab");
          // body is the hop out to the browser's own controls, not the page
          if (await page.evaluate(() => document.activeElement !== document.body && !document.activeElement?.closest("body > header"))) escaped = true;
        }
        await page.keyboard.press("Escape");
        await page.waitForTimeout(200);
        const back = await page.evaluate(() => document.activeElement?.getAttribute("aria-expanded"));
        if (escaped) r.problems.push("the phone menu let focus reach the page behind it");
        if (back !== "false") r.problems.push("Escape did not close the phone menu and return focus to its button");
      }

      // the glass from its button, by keyboard
      await page.goto(base + "/", { waitUntil: "networkidle" });
      await page.locator('body > header button[aria-keyshortcuts="L"]').first().focus();
      await page.keyboard.press("Enter");
      await page.waitForTimeout(500);
      const on = await page.evaluate(() => !!document.querySelector('header button[aria-keyshortcuts="L"][data-on]'));
      await page.keyboard.press("Escape");
      if (!on) r.problems.push(`the glass did not open from its button by keyboard at ${w}`);
      await ctx.close();
    }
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

  const heaviest = Object.entries(r.weight).sort((a, b) => b[1].js - a[1].js)[0];
  r.heaviestJs = heaviest ? `${heaviest[0]} ${heaviest[1].js} KB` : null;
  if (r.consoleErrors.length) r.problems.push(`${r.consoleErrors.length} console errors`);
  await browser.close();
  console.log(JSON.stringify(r, null, 1));
  process.exit(r.problems.length ? 1 : 0);
})();
