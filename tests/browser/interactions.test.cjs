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
  assert.equal(await lab.getAttribute("aria-current"), "page");
  await a.ctx.close();
  const b = await open("/writing");
  const writing = b.page.locator('body > header nav[aria-label="Primary"] a', { hasText: "Writing" });
  assert.equal(await writing.getAttribute("aria-current"), "page");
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

// a phone: touch, a coarse pointer, and its own width
const PHONE = [{ width: 390, height: 844 }, { hasTouch: true, isMobile: true }];

test("the first screen: three tiles above the fold", async () => {
  for (const [viewport, options] of [[{ width: 1440, height: 900 }], [{ width: 1366, height: 768 }], PHONE]) {
    const { ctx, page, errors } = await open("/", viewport, options);
    const tiles = await page.$$eval("[data-tile]", (els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect();
        return { tile: e.dataset.tile, shown: e.checkVisibility() && r.width > 0 && r.height > 0, top: r.top, bottom: r.bottom };
      }),
    );
    const at = `${viewport.width}x${viewport.height}`;
    assert.deepEqual(tiles.map((t) => t.tile), ["work", "lab", "contact"], `tiles at ${at}`);
    for (const t of tiles) {
      assert.ok(t.shown, `the ${t.tile} tile is not visible at ${at}`);
      assert.ok(t.bottom <= viewport.height, `the ${t.tile} tile ends at ${Math.round(t.bottom)}, below the fold at ${at}`);
    }
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

// in the page: what a visitor can see and act on in the first viewport. A word
// is a run of text with a letter or digit in it (a lone · or → is not one);
// the header and the drawing's labels count. Text that is hidden, invisible,
// at opacity 0 or screen-reader-only is not seen, so it does not.
function firstScreen() {
  const seen = (el) =>
    el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
    // the screen-reader-only pattern: a 1px clipped box
    !(el.getBoundingClientRect().width <= 1 && el.getBoundingClientRect().height <= 1);
  const inView = (r) => r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
  let words = 0;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    if (!el || el.closest("script, style, noscript, template") || !seen(el)) continue;
    // each word on its own: a long paragraph that starts on screen may end below it
    const re = /\S+/g;
    for (let m = re.exec(n.data); m; m = re.exec(n.data)) {
      if (!/[\p{L}\p{N}]/u.test(m[0])) continue;
      range.setStart(n, m.index);
      range.setEnd(n, m.index + m[0].length);
      if ([...range.getClientRects()].some(inView)) words++;
    }
  }
  const targets = [...document.querySelectorAll("a, button")].filter((e) => seen(e) && inView(e.getBoundingClientRect())).length;
  return { words, targets };
}

test("the first screen: a budget", async () => {
  for (const [viewport, options, max] of [
    [{ width: 1440, height: 900 }, {}, { words: 95, targets: 16 }],
    [...PHONE, { words: 60, targets: 10 }],
  ]) {
    const { ctx, page } = await open("/", viewport, options);
    // past the name's ink and the first-screen fades
    await page.mouse.move(viewport.width - 5, viewport.height - 5);
    await page.waitForTimeout(1600);
    const got = await page.evaluate(firstScreen);
    const at = `${viewport.width}x${viewport.height}`;
    assert.ok(got.words <= max.words, `${got.words} words on the first screen at ${at} (at most ${max.words})`);
    assert.ok(got.targets <= max.targets, `${got.targets} clickable things on the first screen at ${at} (at most ${max.targets})`);
    await ctx.close();
  }
});

test("the first screen: no nesting", async () => {
  const { ctx, page } = await open("/");
  assert.equal(await page.evaluate(() => document.querySelector("a button, a a, button a, button button")?.outerHTML.slice(0, 120) ?? null), null);
  await ctx.close();
});

test("the first screen: without JavaScript", async () => {
  const { ctx, page } = await open("/", { width: 1440, height: 900 }, { javaScriptEnabled: false });
  const want = { work: "#work", lab: "/lab", contact: "#contact" };
  for (const [tile, href] of Object.entries(want)) {
    const el = page.locator(`[data-tile="${tile}"]`);
    assert.equal(await el.count(), 1, `one ${tile} tile`);
    assert.ok(await el.isVisible(), `the ${tile} tile is visible without JavaScript`);
    const link = page.locator(`[data-tile="${tile}"] a[href="${href}"]`);
    assert.equal(await link.count(), 1, `the ${tile} tile links to ${href}`);
    assert.ok(await link.isVisible(), `the ${tile} tile's link is visible without JavaScript`);
  }
  await ctx.close();
});

test("As built: one visible toggle", async () => {
  for (const [viewport, options] of [[{ width: 1440, height: 900 }], PHONE]) {
    const { ctx, page } = await open("/", viewport, options);
    const at = `${viewport.width}x${viewport.height}`;
    const shown = await page.$$eval("button.asbuilt-toggle", (bs) => bs.filter((b) => b.checkVisibility()).length);
    assert.equal(shown, 1, `${shown} As built toggles shown at ${at}`);
    const twice = await page.evaluate(() => {
      const seen = {};
      for (const e of document.querySelectorAll("[id]")) seen[e.id] = (seen[e.id] || 0) + 1;
      return Object.keys(seen).filter((k) => seen[k] > 1);
    });
    assert.deepEqual(twice, [], `ids used more than once at ${at}`);
    await ctx.close();
  }
});

// the lab band: its five named experiments (src/content/lab.ts, labMore) and
// its three stills (the featured entries there)
const LAB_MORE = ["springs", "halftone", "glass", "event-loop", "dialog"];
const LAB_STILLS = ["optimistic-ui", "combobox", "virtual-list"];

test("the lab band: second on the home page", async () => {
  const { ctx, page } = await open("/");
  const ids = await page.$$eval("main section[id]", (ss) => ss.map((s) => s.id));
  assert.deepEqual(ids, ["intro", "work", "lab", "experience", "about", "writing", "contact"]);
  await ctx.close();
});

test("the lab band: the count, three stills, five names", async () => {
  const index = await open("/lab");
  const count = (await index.page.locator("main h1 ~ p").filter({ hasText: /\d+ experiments/ }).first().textContent()).match(/(\d+) experiments/)[1];
  await index.ctx.close();

  const { ctx, page, errors } = await open("/");
  // the stills are lazy: each is fetched once it nears the screen
  for (const img of await page.locator("#lab img").all()) await img.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => [...document.querySelectorAll("#lab img")].every((i) => i.complete && i.currentSrc), null, { timeout: 5000 });

  assert.equal((await page.locator("#lab [data-lab-count]").textContent()).trim(), count);
  const stills = await page.$$eval("#lab img", (is) => is.filter((i) => i.currentSrc.includes("-night")).length);
  assert.equal(stills, 3, "three night stills");
  for (const slug of LAB_STILLS) assert.equal(await page.locator(`#lab a[href="/lab/${slug}"]`).count(), 1, `one link to ${slug}`);
  for (const slug of LAB_MORE) assert.equal(await page.locator(`#lab a[href="/lab/${slug}"]`).count(), 1, `one link to ${slug}`);
  assert.equal(await page.locator('#lab a[href="/lab"]').count(), 1, "one link to the lab");
  assert.equal(await page.locator('#lab a[href="/lab#lab-made"]').count(), 1, "one link to how the lab was made");
  assert.deepEqual(errors, []);
  await ctx.close();
});

// WCAG relative luminance and contrast of two computed colours
function contrast(a, b) {
  const lum = (c) => {
    const [r, g, bl] = c.match(/[\d.]+/g).slice(0, 3).map((v) => {
      const s = Number(v) / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test("the lab band: readable in both themes", async () => {
  for (const theme of ["day", "night"]) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript((t) => localStorage.setItem("theme", t), theme);
    const page = await ctx.newPage();
    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), theme);
    const got = await page.evaluate(() => {
      const band = document.getElementById("lab");
      const sentence = [...band.querySelectorAll("p")].find((p) => p.textContent.includes("Each experiment is one idea"));
      return {
        band: getComputedStyle(band).backgroundColor,
        body: getComputedStyle(document.body).backgroundColor,
        text: sentence ? getComputedStyle(sentence).color : null,
      };
    });
    assert.ok(got.text, `the band's sentence is there in ${theme}`);
    assert.notEqual(got.band, "rgba(0, 0, 0, 0)", `the band has a ground of its own in ${theme}`);
    assert.notEqual(got.band, got.body, `the band's ground differs from the page's in ${theme}`);
    const ratio = contrast(got.text, got.band);
    assert.ok(ratio >= 4.5, `the band's sentence is ${ratio.toFixed(2)}:1 in ${theme} (at least 4.5)`);
    await ctx.close();
  }
});

test("the lab band: without JavaScript", async () => {
  const { ctx, page } = await open("/", { width: 1440, height: 900 }, { javaScriptEnabled: false });
  for (const slug of [...LAB_STILLS, ...LAB_MORE]) {
    const link = page.locator(`#lab a[href="/lab/${slug}"]`);
    await link.scrollIntoViewIfNeeded();
    assert.ok(await link.isVisible(), `the link to ${slug} is visible without JavaScript`);
  }
  await ctx.close();
});

// Every view transition the page starts, with its types and, once it is
// ready, the view-transition pseudo-elements that animate in it and for how
// long (React itself adds a few of 0 ms, which only hide what it leaves out).
function recordViewTransitions() {
  window.__viewTransitions = [];
  const start = document.startViewTransition?.bind(document);
  if (!start) return;
  document.startViewTransition = (arg) => {
    const vt = start(arg);
    const seen = { types: [...(arg?.types ?? [])], animated: null };
    window.__viewTransitions.push(seen);
    const list = () =>
      document.documentElement
        .getAnimations({ subtree: true })
        .filter((a) => a.effect?.pseudoElement?.startsWith("::view-transition"))
        .map((a) => ({ on: a.effect.pseudoElement, ms: Number(a.effect.getTiming().duration) || 0 }));
    vt.ready.then(
      () => (seen.animated = list()),
      () => (seen.animated = []),
    );
    return vt;
  };
}

test("the lab band: a still opens its page", async () => {
  const [first] = LAB_STILLS;
  for (const reducedMotion of ["no-preference", "reduce"]) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion });
    await ctx.addInitScript(recordViewTransitions);
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    const still = page.locator(`#lab a.lab-still[href="/lab/${first}"]`);
    await still.scrollIntoViewIfNeeded();
    // in view, the link prefetches its page; the morph needs it there
    await page.waitForLoadState("networkidle");

    await still.click();
    // with reduced motion the site cuts every transition to 1 ms (globals.css,
    // "motion off"), so a few of those may be on the list: nothing longer
    const running = await page.evaluate(() =>
      document
        .getAnimations()
        .filter((a) => Number(a.effect?.getTiming().duration) > 1)
        .map((a) => a.animationName || a.transitionProperty || a.effect?.pseudoElement || "an animation"),
    );
    await page.waitForURL(`**/lab/${first}`);
    await page.locator("main h1").filter({ hasText: "Optimistic UI" }).waitFor({ state: "visible" });
    await page.waitForTimeout(600);
    const seen = await page.evaluate(() => window.__viewTransitions);
    const animated = seen.flatMap((t) => t.animated ?? []);

    assert.ok(seen.find((t) => t.types.includes("lab-open")), `the still's link starts a lab-open view transition (${reducedMotion})`);
    if (reducedMotion === "reduce") {
      assert.deepEqual(running, [], "nothing animates right after the click with reduced motion");
      const moving = animated.filter((a) => a.ms > 0).map((a) => a.on);
      assert.deepEqual(moving, [], "with reduced motion the page changes at once");
    } else {
      const open = seen.find((t) => t.types.includes("lab-open"));
      const morph = (open.animated ?? []).find((a) => a.on === `::view-transition-group(lab-still-${first})`);
      assert.ok(morph && morph.ms > 0, `the still grows into its page (animated: ${JSON.stringify(open.animated)})`);
    }
    assert.deepEqual(errors, [], `no console errors (${reducedMotion})`);
    await ctx.close();
  }
});

// the Work section's cards, scrolled into view and risen in (a card waiting
// for its reveal is at opacity 0, so none of its words would count)
async function workCards(page) {
  await page.locator("#work").scrollIntoViewIfNeeded();
  await page.waitForFunction(() => {
    const cards = document.querySelectorAll('#work [data-spec^="Case "]');
    return cards.length > 0 && [...cards].every((c) => !document.documentElement.classList.contains("js") || c.hasAttribute("data-in"));
  }, null, { timeout: 5000 });
  // past the rise (0.6 s)
  await page.waitForTimeout(800);
  return page.locator('#work [data-spec^="Case "]');
}

test("Work: three cards in a row", async () => {
  const { ctx, page, errors } = await open("/");
  await workCards(page);
  const cards = await page.$$eval('#work [data-spec^="Case "]', (els) =>
    els.map((e) => {
      // in the tab order: shown, not taken out by tabindex, not inside something hidden from everyone
      const tabbable = (a) => a.tabIndex >= 0 && a.checkVisibility({ visibilityProperty: true }) && !a.closest("[inert], [aria-hidden=true]");
      const links = [...e.querySelectorAll('a[href^="/work/"]')].filter(tabbable).map((a) => a.getAttribute("href"));
      return { spec: e.dataset.spec, top: e.getBoundingClientRect().top, links };
    }),
  );
  assert.equal(cards.length, 3, "three cards");
  const tops = cards.map((c) => c.top);
  assert.ok(Math.max(...tops) - Math.min(...tops) <= 4, `the cards do not share a row: tops ${tops.map(Math.round).join(", ")}`);
  for (const c of cards) {
    assert.equal(c.links.length, 1, `${c.spec} has ${c.links.length} links to a case page in the tab order (want 1): ${c.links.join(", ")}`);
    assert.match(c.links[0], /^\/work\/[a-z0-9-]+$/, `${c.spec} links to a case page`);
  }
  assert.equal(new Set(cards.map((c) => c.links[0])).size, 3, "each card links to its own case page");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Work: one line each", async () => {
  const { ctx, page } = await open("/");
  await workCards(page);
  const counts = await page.$$eval('#work [data-spec^="Case "]', (els) =>
    els.map((card) => {
      // as the first screen's budget counts: seen text, a word has a letter or digit
      const seen = (el) =>
        el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
        !(el.getBoundingClientRect().width <= 1 && el.getBoundingClientRect().height <= 1);
      let words = 0;
      const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const el = n.parentElement;
        if (!el || !seen(el)) continue;
        words += (n.data.match(/\S+/g) || []).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
      }
      return { spec: card.dataset.spec, words };
    }),
  );
  assert.equal(counts.length, 3, "three cards");
  for (const c of counts) assert.ok(c.words <= 45, `${c.spec} shows ${c.words} words (at most 45)`);
  await ctx.close();
});

test("Contact: only verified facts show", async () => {
  const { ctx, page, errors } = await open("/");
  const rows = await page.$$eval("#contact [data-facts] > *", (rs) => rs.map((r) => [...r.children].map((c) => c.textContent.trim())));
  assert.deepEqual(rows, [["Location", "Mumbai, India (UTC+5:30)"]]);
  const text = await page.evaluate(() => document.body.innerText);
  for (const label of ["Overlap", "Arrangement", "Relocation", "Available from"]) assert.ok(!text.includes(label), `the page shows "${label}"`);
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
