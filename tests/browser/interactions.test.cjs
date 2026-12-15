// Interaction contracts, in a real browser against a running production build.
// The logic behind them has unit tests (tests/*.test.ts); these check that the
// page keeps the promises a visitor relies on: the glass opens and closes the
// ways it says, As built toggles and announces itself, the phone menu holds
// focus and hands it back, and the theme survives a reload.
//
//   npx next build && npx next start -p 3100 &
//   npm run test:browser                 (BASE=http://host:port to point elsewhere)
//
// Playwright is not a dependency of the site: it is installed for CI's browser
// job only (npm install --no-save playwright), as for docs/tools/verify-site.cjs.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const BASE = process.env.BASE || "http://localhost:3100";
// a note: the glass specs below open it from a page with no hero readouts
const NOTE = "/writing/a-green-build-is-not-a-working-product";

let browser;
before(async () => {
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
});

async function open(path, viewport = { width: 1440, height: 900 }, options = {}) {
  const ctx = await browser.newContext({ viewport, ...options });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(BASE + path, { waitUntil: "networkidle" });
  return { ctx, page, errors };
}

const inspectButton = (page) => page.locator('body > header button[aria-keyshortcuts="L"], body > header button[aria-label="Inspect the page"], body > header button[aria-label="Close the glass"]').first();
const glassOn = (page) => page.evaluate(() => !!document.querySelector("body > header button[data-on]"));
// polled from here rather than with page.waitForFunction: the first open loads
// the glass's chunk, and an in-page wait started in that moment never settled
async function waitGlass(page, on, timeout = 5000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if ((await glassOn(page)) === on) return;
    await page.waitForTimeout(100);
  }
  assert.fail(`the glass did not turn ${on ? "on" : "off"} within ${timeout} ms`);
}

test("the glass: L opens it, L closes it, Escape closes it", async () => {
  const { ctx, page, errors } = await open(NOTE);
  await page.mouse.move(700, 450);
  await page.keyboard.press("l");
  await waitGlass(page, true);
  assert.equal(await inspectButton(page).getAttribute("aria-label"), "Close the glass");
  await page.keyboard.press("l");
  await waitGlass(page, false);
  await page.keyboard.press("l");
  await waitGlass(page, true);
  await page.keyboard.press("Escape");
  await waitGlass(page, false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("the glass: typing an l into a field does not open it", async () => {
  const { ctx, page } = await open("/lab/combobox");
  const field = page.locator("main input[type=text], main input:not([type]), main [role=combobox]").first();
  await field.click();
  await page.keyboard.type("lol");
  await page.waitForTimeout(400);
  assert.equal(await glassOn(page), false);
  await ctx.close();
});

test("the glass: a pointer click on Inspect opens it and leaves no focus ring for Escape", async () => {
  const { ctx, page } = await open(NOTE);
  await inspectButton(page).click();
  await waitGlass(page, true);
  await page.keyboard.press("Escape");
  await waitGlass(page, false);
  const focused = await page.evaluate(() => document.activeElement?.tagName);
  assert.equal(focused, "BODY");
  await ctx.close();
});

test("the glass: opens from its button by keyboard", async () => {
  const { ctx, page } = await open(NOTE);
  await inspectButton(page).focus();
  await page.keyboard.press("Enter");
  await waitGlass(page, true);
  await page.keyboard.press("Escape");
  await waitGlass(page, false);
  await ctx.close();
});

test("As built: toggles by click and by Enter, with its state pressed and announced", async () => {
  const { ctx, page, errors } = await open("/");
  const toggle = page.locator("button.asbuilt-toggle").first();
  await toggle.scrollIntoViewIfNeeded();
  const pressed = (v) =>
    page.waitForFunction((want) => document.querySelector("button.asbuilt-toggle")?.getAttribute("aria-pressed") === want, v, { timeout: 5000 });

  await toggle.click();
  await pressed("true");
  const live = page.locator("button.asbuilt-toggle + [aria-live]").first();
  assert.match(await live.textContent(), /Showing the live public page/);

  await toggle.click();
  await pressed("false");
  assert.match(await live.textContent(), /Showing the drawing/);

  await toggle.focus();
  await page.keyboard.press("Enter");
  await pressed("true");
  await page.keyboard.press("Enter");
  await pressed("false");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("the phone menu: opens, keeps focus inside, and Escape returns focus to its button", async () => {
  const { ctx, page } = await open("/", { width: 390, height: 844 }, { hasTouch: true, isMobile: true });
  const button = page.locator("body > header button[aria-expanded]").last();
  await button.focus();
  await page.keyboard.press("Enter");
  await page.waitForSelector("#menu");
  assert.equal(await button.getAttribute("aria-expanded"), "true");
  assert.equal(await button.getAttribute("aria-controls"), "menu");

  for (let i = 0; i < 20; i++) {
    await page.keyboard.press("Tab");
    // body is the hop out to the browser's own controls, not the page
    const outside = await page.evaluate(() => document.activeElement !== document.body && !document.activeElement?.closest("body > header"));
    assert.equal(outside, false, `focus left the menu after ${i + 1} Tab presses`);
  }

  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector("#menu"), null, { timeout: 3000 });
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("aria-expanded")), "false");
  await ctx.close();
});

test("the theme: the header switch flips Day and Night and the choice survives a reload", async () => {
  const { ctx, page } = await open(NOTE, { width: 1440, height: 900 }, { colorScheme: "light" });
  const theme = () => page.evaluate(() => document.documentElement.dataset.theme);
  assert.equal(await theme(), "day");
  await page.locator('body > header button[aria-label^="Day theme"]').click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === "night");
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(await theme(), "night");
  await page.locator('body > header button[aria-label^="Night theme"]').click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === "day");
  await ctx.close();
});

test("the header: five links, no numbers", async () => {
  const { ctx, page } = await open("/");
  const texts = await page.$$eval('body > header nav[aria-label="Primary"] a', (as) => as.map((a) => a.textContent.trim()));
  assert.deepEqual(texts, ["Work", "Lab", "Writing", "About", "Contact"]);
  assert.equal(await page.locator("[data-ruler], .ruler").count(), 0);
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains("ruler")), false);
  await ctx.close();
});

test("the header: Work from another page lands on the Work section", async () => {
  const { ctx, page } = await open("/lab");
  await page.locator('body > header nav[aria-label="Primary"] a', { hasText: "Work" }).click();
  await page.waitForURL((u) => u.pathname === "/" && u.hash === "#work", { timeout: 5000 });
  const end = Date.now() + 3000;
  let ok = false;
  let box;
  while (Date.now() < end && !ok) {
    box = await page.evaluate(() => {
      const t = document.getElementById("work-title").getBoundingClientRect();
      const h = document.querySelector("body > header").getBoundingClientRect();
      return { top: t.top, headerBottom: h.bottom, vh: innerHeight };
    });
    ok = box.top >= 0 && box.top <= box.vh * 0.6 && box.top >= box.headerBottom;
    if (!ok) await page.waitForTimeout(100);
  }
  assert.ok(ok, `#work-title not in view below the header: ${JSON.stringify(box)}`);
  await ctx.close();
});

test("the header: the current page is marked", async () => {
  const a = await open("/lab/glass");
  const lab = a.page.locator('body > header nav[aria-label="Primary"] a', { hasText: "Lab" });
  assert.ok(await lab.getAttribute("aria-current"));
  await a.ctx.close();
  const b = await open("/writing");
  const writing = b.page.locator('body > header nav[aria-label="Primary"] a', { hasText: "Writing" });
  assert.ok(await writing.getAttribute("aria-current"));
  await b.ctx.close();
});

test("the glass: it never opens by itself", async () => {
  const { ctx, page, errors } = await open("/");
  for (let i = 0; i < 14; i++) {
    assert.equal(await glassOn(page), false, `the glass was open at sample ${i}`);
    await page.waitForTimeout(500);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

const opacityOf = (page, sel) => page.evaluate((s) => Number(getComputedStyle(document.querySelector(s)).opacity), sel);
async function waitOpacity(page, sel, above, timeout = 3000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if ((await opacityOf(page, sel)) > above) return;
    await page.waitForTimeout(50);
  }
  assert.fail(`${sel} did not rise above ${above}`);
}

test("the hero readouts: hidden until asked for", async () => {
  const { ctx, page, errors } = await open("/");
  await page.mouse.move(5, 5);
  await page.waitForTimeout(600);
  for (const sel of [".callout-cap", ".callout-measure"]) {
    const hidden = await page.evaluate((s) => {
      const c = getComputedStyle(document.querySelector(s));
      return c.opacity === "0" || c.visibility === "hidden";
    }, sel);
    assert.ok(hidden, `${sel} should rest hidden`);
  }
  await page.hover("#intro-title");
  await waitOpacity(page, ".callout-cap", 0.5);
  await page.mouse.move(5, 5);
  await page.waitForTimeout(600);
  await page.keyboard.press("l");
  await waitGlass(page, true);
  await waitOpacity(page, ".callout-cap", 0.5);
  await waitOpacity(page, ".callout-measure", 0.5);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("the hero readouts: never on touch", async () => {
  const { ctx, page } = await open("/", { width: 820, height: 1180 }, { hasTouch: true, isMobile: true });
  for (const sel of [".callout-cap", ".callout-measure"]) {
    assert.equal(await page.locator(sel).isVisible(), false, `${sel} should not show on touch`);
  }
  await ctx.close();
});
