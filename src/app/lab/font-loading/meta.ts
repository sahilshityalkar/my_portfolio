import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "font-loading",
  index: "093",
  title: "Font loading",
  summary:
    "Inspect this site’s own fonts through the FontFace API, load the ones the page has not needed yet, and replay the swap from fallback to web font with the shift it causes measured.",
  blurb: "Load this site’s unused fonts and replay the swap from fallback to web font.",
  tech: "TypeScript · CSS Font Loading API · FontFace · document.fonts · Resource Timing · Paint Timing",
  category: "Browser",
  notes: [
    "Every `@font-face` rule on the page becomes a `FontFace` object in `document.fonts`, with a status that starts as `unloaded`. A face is fetched only when some text on the page needs it, so a face can stay unloaded for the whole visit. This site preloads its four font files with `link rel=preload`, which puts the bytes in the cache early, but Resource Timing and the status column show the difference: a preloaded file is not a loaded face. Press `load()` on an unloaded face and watch its status change, and the `loading` and `loadingdone` events arrive in the log.",
    "The replay builds the swap by hand. The paragraph asks for a family name that `document.fonts` does not hold yet, so the browser draws it in the fallback. After the wait you set, the script creates `new FontFace(name, url(...))` from the same file the site uses, adds it to `document.fonts` and calls `load()`; the moment the promise resolves, the paragraph is drawn again in the web font. The wait stands in for a slow network: the file itself comes from the cache, which is why `load()` takes only a few milliseconds.",
    "The two heights beside the paragraph are measured from hidden copies set in each face, line starts are read from each word’s `offsetTop`, and the width readout adds up the words' advances in each face. If the web font is wider or narrower than its fallback, lines break in other places, and when the count of lines changes everything below the paragraph moves on the swap: the movement Cumulative Layout Shift scores. Newsreader has optical sizes, so its width against Times changes with the size; that is why this site declares one fallback per size tier, each a local Times with its own `size-adjust` and ascent and descent overrides. The readout shows how close each tier lands in your browser, with the fonts your system has.",
    "The log mixes two kinds of record. Lines marked timing and paint are reconstructed from Resource Timing and Paint Timing, because they happened before this script ran; lines marked event are heard live from `document.fonts`. Events that fired before the script started cannot be heard after the fact, which is why the API also offers `document.fonts.ready` and each face’s `loaded` promise.",
  ],
  controls: ["Replay the swap: run fallback, wait, load() and swap once", "load(): fetch and parse one of the site’s unloaded faces", "Measure and Wait before load(): arrow keys step, Page Up and Page Down jump"],
  added: "2026-12-03",
};
