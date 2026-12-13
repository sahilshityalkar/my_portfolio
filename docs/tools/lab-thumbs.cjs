// Thumbnails for the /lab index, captured from each experiment's own stage
// (uses the machine's Playwright and Next's sharp; neither is a project
// dependency of this script).
// Usage: node docs/tools/lab-thumbs.cjs [--base http://localhost:3100] [slug...]
// With no slugs, every experiment. For each slug and theme it loads
// /lab/<slug> at 1280 wide, lets the experiment settle, picks the largest
// canvas, svg or [data-thumb] element inside the stage (falling back to the
// stage itself), and writes public/lab/thumbs/<slug>-<day|night>.webp at
// 480x360, cropped to 4:3 around that element's centre.
const { chromium } = require("playwright");
const sharp = require("sharp");
const path = require("path");
const fs = require("fs");

const args = process.argv.slice(2);
const bi = args.indexOf("--base");
const base = bi >= 0 ? args.splice(bi, 2)[1] : "http://localhost:3100";
const root = path.join(__dirname, "../..");
const labDir = path.join(root, "src/app/lab");
const out = path.join(root, "public/lab/thumbs");
fs.mkdirSync(out, { recursive: true });
const slugs = args.length
  ? args
  : fs.readdirSync(labDir).filter((d) => fs.existsSync(path.join(labDir, d, "meta.ts")));

const STAGE = 'main section[aria-label$="the experiment"]';
// Where the largest picture is not the experiment (an empty track, a faint
// background drawing), say what to take instead: "top" is the stage's top
// left corner, 720 px wide (most interface experiments: the component and
// its readout), "right" its top right corner; "stage" is the top of the
// whole stage; anything else is a
// selector inside the stage. Or mark the element with data-thumb.
const OVERRIDES = {
  combobox: "top",
  "command-palette": "top",
  dialog: "top",
  "event-loop": "top",
  flip: "top",
  "optimistic-ui": "top",
  "pan-and-zoom": "top",
  "scroll-timeline": "top",
  sortable: "top",
  sorting: "top",
  "swipe-actions": "top",
  toasts: "top",
  springs: "top",
  "tooltip-placement": "right",
};
const W = 480;
const H = 360;

(async () => {
  const browser = await chromium.launch();
  for (const theme of ["day", "night"]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
    await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
    for (const slug of slugs) {
      await page.goto(`${base}/lab/${slug}`, { waitUntil: "networkidle" });
      const stage = page.locator(STAGE).first();
      await stage.scrollIntoViewIfNeeded();
      await page.waitForTimeout(2200);
      // the largest picture inside the stage, in page coordinates
      const box = await page.evaluate(([sel, mode]) => {
        const s = document.querySelector(sel);
        if (!s) return null;
        const sr = s.getBoundingClientRect();
        let best = null;
        let area = 0;
        if (mode === "top" || mode === "right") {
          const w = Math.min(sr.width, 720);
          const x = mode === "right" ? sr.right - w : sr.x;
          return { x: x + scrollX, y: sr.y + scrollY, width: w, height: Math.min(sr.height, (w * 3) / 4), fallback: true };
        }
        for (const el of mode === "stage" ? [] : s.querySelectorAll(mode || "[data-thumb], canvas, svg")) {
          if (el.closest("button, label")) continue;
          const r = el.getBoundingClientRect();
          const a = r.width * r.height * (el.hasAttribute("data-thumb") ? 1e6 : 1);
          if (r.width >= 160 && r.height >= 100 && a > area) {
            area = a;
            best = r;
          }
        }
        const r = best ?? sr;
        return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height, fallback: !best };
      }, [STAGE, OVERRIDES[slug] ?? null]);
      if (!box) {
        console.log(slug, theme, "no stage");
        continue;
      }
      // a 4:3 window around the picture's centre, as large as fits inside it
      let w = box.width;
      let h = (w * 3) / 4;
      if (h > box.height) {
        h = box.height;
        w = (h * 4) / 3;
      }
      const clip = { x: box.x + (box.width - w) / 2, y: box.y + (box.height - h) / 2, width: w, height: h };
      if (box.fallback) clip.y = box.y;
      const png = await page.screenshot({ clip, fullPage: true });
      await sharp(png).resize(W, H, { fit: "cover" }).webp({ quality: 74 }).toFile(path.join(out, `${slug}-${theme}.webp`));
      console.log(slug, theme, box.fallback ? "stage" : "picture", Math.round(w), "x", Math.round(h));
    }
    await page.close();
  }
  await browser.close();
})();
