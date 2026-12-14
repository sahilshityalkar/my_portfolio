// Thumbnails for the /lab index, captured from each experiment's own stage
// (uses the machine's Playwright and Next's sharp; neither is a project
// dependency of this script).
// Usage: node docs/tools/lab-thumbs.cjs [--base http://localhost:3100] [slug...]
// With no slugs, every experiment. For each slug and theme it loads
// /lab/<slug> at 1280 wide, lets the experiment settle, picks the largest
// canvas, svg or [data-thumb] element inside the stage (falling back to the
// stage itself), and writes public/lab/thumbs/<slug>-<day|night>.webp at
// 480x360 (and 960x720 as <slug>-<theme>@2x.webp) from a fixed 600x450 CSS px window centred on that element (kept
// inside the stage), so every thumbnail has the same scale and type size.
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
// whole stage; "at:X,Y" centres the window X, Y CSS px from the stage's top
// left; anything else is a selector inside the stage. Or mark the element
// with data-thumb.
const OVERRIDES = {
  combobox: "top",
  "command-palette": "top",
  // the whole stage at a narrow viewport, so no line of text is cut at the edges
  dialog: "fit@640",
  kerning: "fit@640",
  glass: "fit@640",
  "event-loop": "top",
  flip: "top",
  "optimistic-ui": "top",
  "pan-and-zoom": "at:592,260",
  "scroll-timeline": "top",
  sortable: "top",
  sorting: "top",
  "swipe-actions": "right",
  toasts: "stage",
  springs: "top",
  "tooltip-placement": "right",
  // text-led experiments read from their top left, where the readout starts
  "baseline-grid": "top",
  benford: "top",
  broadcast: "top",
  contrast: "top",
  cron: "top",
  "crisp-lines": "top",
  "flex-or-grid": "top",
  "font-loading": "top",
  "frame-budget": "top",
  intl: "top",
  "layered-shadows": "at:300,270",
  measure: "top",
  "page-load": "top",
  regex: "top",
  "text-wrap": "top",
  "type-scale": "top",
  units: "top",
  "view-transitions": "top",
  "virtual-list": "top",
};
const W = 480;
const H = 360;
// the window every thumbnail is taken through, in CSS px
const WIN_W = 600;
const WIN_H = 450;

(async () => {
  const browser = await chromium.launch();
  for (const theme of ["day", "night"]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
    await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
    for (const slug of slugs) {
      // "mode@width" takes the picture at that viewport width
      const [mode, vw] = (OVERRIDES[slug] ?? "").split("@");
      await page.setViewportSize({ width: Number(vw) || 1280, height: 900 });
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
        if (mode && mode.startsWith("at:")) {
          const [ax, ay] = mode.slice(3).split(",").map(Number);
          return { cx: sr.x + ax, cy: sr.y + ay, stage: sr, sx: scrollX, sy: scrollY };
        }
        if (mode === "fit") return { fit: true, cx: 0, cy: 0, stage: sr, sx: scrollX, sy: scrollY };
        if (mode === "top" || mode === "right") {
          return { cx: mode === "right" ? sr.right - 300 : sr.x + 300, cy: sr.y + 225, stage: sr, sx: scrollX, sy: scrollY };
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
        // a picture: its centre; none: the top of the stage
        const r = best ?? sr;
        return { cx: r.x + r.width / 2, cy: best ? r.y + r.height / 2 : sr.y + 225, stage: sr, sx: scrollX, sy: scrollY };
            }, [STAGE, mode || null]);
      if (!box) {
        console.log(slug, theme, "no stage");
        continue;
      }
      // the fixed window around that centre, slid back inside the stage
      const { cx, cy, stage: st, sx, sy, fit } = box;
      const w = fit ? st.width : Math.min(WIN_W, st.width);
      const h = Math.min(fit ? Infinity : WIN_H, st.height, (w * 3) / 4);
      const x = fit ? st.x : Math.min(Math.max(cx - w / 2, st.x), st.x + st.width - w);
      const y = fit ? st.y : Math.min(Math.max(cy - h / 2, st.y), st.y + st.height - h);
      const clip = { x: x + sx, y: y + sy, width: w, height: h };
      const png = await page.screenshot({ clip, fullPage: true });
      await sharp(png).resize(W, H, { fit: "cover" }).webp({ quality: 74 }).toFile(path.join(out, `${slug}-${theme}.webp`));
      // and twice the size for high-density screens (the window is shot at 2x)
      await sharp(png).resize(W * 2, H * 2, { fit: "cover" }).webp({ quality: 66 }).toFile(path.join(out, `${slug}-${theme}@2x.webp`));
      console.log(slug, theme, Math.round(w), "x", Math.round(h));
    }
    await page.close();
  }
  await browser.close();
})();
