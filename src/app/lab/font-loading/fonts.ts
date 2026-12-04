/**
 * Reading the page's fonts: the FontFace objects in document.fonts, the
 * @font-face rules they came from, and the Resource Timing entries of the
 * files those rules point at. Browser only.
 */

export type FaceRow = {
  face: FontFace;
  family: string;
  style: string;
  weight: string;
  display: string;
  status: FontFaceLoadStatus;
  /** "file name.woff2", "local(Times New Roman) +3", or "new FontFace()" for faces added from script. */
  source: string;
  /** Absolute URL of the file, when the face has one. */
  url?: string;
  /** What Resource Timing says about the file, if it was requested. */
  fetch?: { start: number; end: number; bytes: number; cached: boolean; via: string };
  fromScript: boolean;
};

const unquote = (s: string) => s.trim().replace(/^["']|["']$/g, "");
const keyOf = (family: string, style: string, weight: string) => `${unquote(family)}|${style || "normal"}|${weight || "normal"}`;
const base = (u: string) => u.split(/[?#]/)[0]!.split("/").pop() ?? u;

type RuleInfo = { src: string; files: string[] };

/** Every @font-face rule the page's style sheets declare, keyed by family, style and weight. */
function fontRules(): Map<string, RuleInfo> {
  const out = new Map<string, RuleInfo>();
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue; // a cross-origin sheet
    }
    for (const r of Array.from(rules)) {
      if (!(r instanceof CSSFontFaceRule)) continue;
      const st = r.style;
      const src = st.getPropertyValue("src");
      const files = [...src.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)].map((m) => m[1]!);
      out.set(keyOf(st.getPropertyValue("font-family"), st.getPropertyValue("font-style"), st.getPropertyValue("font-weight")), { src, files });
    }
  }
  return out;
}

/** The faces this page uses (the dev overlay's own faces, named __nextjs-..., are left out). */
export function inventory(scriptFaces: WeakSet<FontFace>): FaceRow[] {
  const rules = fontRules();
  const entries = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
  const rows: FaceRow[] = [];
  document.fonts.forEach((face) => {
    const family = unquote(face.family);
    if (family.startsWith("__nextjs")) return;
    const fromScript = scriptFaces.has(face);
    const rule = rules.get(keyOf(face.family, face.style, face.weight));
    let source = fromScript ? "new FontFace()" : "unknown";
    let url: string | undefined;
    let fetch: FaceRow["fetch"];
    if (rule?.files.length) {
      const file = base(rule.files[0]!);
      source = file;
      const e = entries.find((x) => base(x.name) === file);
      if (e) {
        url = e.name;
        fetch = {
          start: e.startTime,
          end: e.responseEnd,
          bytes: e.encodedBodySize || e.transferSize,
          cached: e.transferSize === 0 && e.decodedBodySize > 0,
          via: e.initiatorType === "link" ? "preload" : e.initiatorType === "css" ? "@font-face" : e.initiatorType,
        };
      } else url = new URL(rule.files[0]!, document.baseURI).href;
    } else if (rule) {
      const locals = [...rule.src.matchAll(/local\(\s*["']?([^"')]+)["']?\s*\)/g)].map((m) => m[1]!);
      if (locals.length) source = `local(${locals[0]})${locals.length > 1 ? ` +${locals.length - 1}` : ""}`;
    }
    rows.push({ face, family, style: face.style, weight: face.weight, display: face.display, status: face.status, source, url, fetch, fromScript });
  });
  return rows;
}

/** A short name for a FontFace in the log. */
export const faceName = (f: FontFace) => `${unquote(f.family)} ${f.style} ${f.weight}`;

export const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;
export const ms = (t: number) => `${Math.round(t)} ms`;

/** width: the words' advance widths added up, as if set on one line. */
export type Measure = { height: number; lines: number; starts: number[]; size: number; width: number; box: number };

/** Height of a block and the index of the first word on each of its lines (words are its child spans). */
export function measure(el: HTMLElement | null): Measure | null {
  if (!el) return null;
  const words = el.querySelectorAll<HTMLElement>("[data-w]");
  const starts: number[] = [];
  let lastTop = -Infinity;
  let width = 0;
  words.forEach((w, i) => {
    width += w.getBoundingClientRect().width;
    const top = w.offsetTop;
    if (top > lastTop + 2) {
      starts.push(i);
      lastTop = top;
    }
  });
  return { height: el.getBoundingClientRect().height, lines: starts.length, starts, size: parseFloat(getComputedStyle(el).fontSize), width, box: el.getBoundingClientRect().width };
}
