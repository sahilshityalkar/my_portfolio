// Thumbnails for the /lab index, captured from each experiment's own stage
// (uses the machine's Playwright and Next's sharp; neither is a project
// dependency of this script).
// Usage: node docs/tools/lab-thumbs.cjs [--base http://localhost:3100] [slug...]
// With no slugs, every experiment. For each slug and theme it loads
// /lab/<slug>, lets the experiment settle, and writes
// public/lab/thumbs/<slug>-<day|night>.webp at 480x360 (and 960x720 as
// <slug>-<theme>@2x.webp) from the view described at DEFAULT below.
// --out DIR writes elsewhere (to compare before replacing).
const { chromium } = require("playwright");
const sharp = require("sharp");
const path = require("path");
const fs = require("fs");

const args = process.argv.slice(2);
const bi = args.indexOf("--base");
const base = bi >= 0 ? args.splice(bi, 2)[1] : "http://localhost:3100";
const oi = args.indexOf("--out");
const outArg = oi >= 0 ? args.splice(oi, 2)[1] : null;
const root = path.join(__dirname, "../..");
const labDir = path.join(root, "src/app/lab");
const out = outArg ? path.resolve(outArg) : path.join(root, "public/lab/thumbs");
fs.mkdirSync(out, { recursive: true });
const slugs = args.length
  ? args
  : fs.readdirSync(labDir).filter((d) => fs.existsSync(path.join(labDir, d, "meta.ts")));

const STAGE = 'main section[aria-label$="the experiment"]';
// Every thumbnail is the stage's full width at a 640 px viewport, from its
// top: the experiments lay out for a narrow screen there, so the picture and
// its readout fit whole and no line of text is cut at the sides (589 x 442
// CSS px, the same scale for all). An override takes another view, at 1280
// unless it says "@width": "auto" is the largest canvas, svg or [data-thumb]
// in the stage; "top" or "right" a 600 x 450 window at that corner; "at:X,Y"
// one centred X, Y px from the stage's top left; anything else a selector.
const DEFAULT = "fit@640";
const OVERRIDES = {
  // the construction drawing is the experiment, and it is drawn at desktop width
  blueprint: "auto",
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
      const [mode, vw] = (OVERRIDES[slug] ?? DEFAULT).split("@");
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
            }, [STAGE, mode === "auto" ? null : mode || null]);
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
