/**
 * The glass's rules for what happens next, apart from the DOM: what a change
 * of mode does to the lens, what a key or a click asks for, when the cached
 * scene behind the lens must be drawn again, which finished transitions move
 * anything the glass draws, and the path of the first-visit demonstration.
 * Loupe.tsx owns the listeners, the springs and the canvas, and asks these
 * functions what to do; each is pure, so the state machine is tested on its
 * own (tests/glass-controller.test.ts).
 *
 * The modes: off (the page) · lens (a glass that follows the pointer, or the
 * focus) · full (the whole sheet as a blueprint). On touch there is no lens:
 * the glass floods by a scan instead.
 */
// with its extension, so node:test can load this file as it is
import { aperture, type Mode } from "./plan.ts";

type Point = { x: number; y: number };

/** What changing mode does: reveal the page's pending content, where the lens
 * starts (a lens opening from off starts under the pointer, or right of
 * centre if the pointer has not been seen), and where the aperture or the
 * touch scan heads. */
export function modeChange(
  prev: Mode,
  next: Mode,
  env: { coarse: boolean; w: number; h: number; pointer: Point & { seen: boolean } },
): { reveal: boolean; snapTo: Point | null; scan: number | null; aperture: ReturnType<typeof aperture> | null } {
  const reveal = next !== "off";
  if (env.coarse) return { reveal, snapTo: null, scan: next === "off" ? 0 : 1, aperture: null };
  const snapTo = next === "lens" && prev === "off" ? (env.pointer.seen ? { x: env.pointer.x, y: env.pointer.y } : { x: env.w * 0.62, y: env.h * 0.5 }) : null;
  return { reveal, snapTo, scan: null, aperture: aperture(next, prev, env.w, env.h) };
}

/**
 * A key press. `plain`: no modifier and not typing in a field. While the
 * demonstration runs, any key ends it; L hands the open lens to the visitor
 * instead of closing it, Escape ends it without forcing it shut twice.
 * Otherwise Escape closes and L toggles.
 */
export function keyAction(k: { key: string; plain: boolean; letterKey: boolean; demo: boolean; mode: Mode }): {
  endDemo: "close" | "keep" | null;
  handOff: boolean;
  set: Mode | null;
} {
  const isL = k.plain && k.letterKey && k.key.toLowerCase() === "l";
  if (k.demo) {
    if (isL) return { endDemo: "keep", handOff: true, set: null };
    if (k.key !== "Escape") return { endDemo: "close", handOff: false, set: null };
    // Escape: the demo ends open, then Escape closes it like any lens
    if (!k.plain) return { endDemo: "keep", handOff: false, set: null };
    return { endDemo: "keep", handOff: false, set: k.mode !== "off" ? "off" : null };
  }
  if (!k.plain) return { endDemo: null, handOff: false, set: null };
  if (k.key === "Escape") return { endDemo: null, handOff: false, set: k.mode !== "off" ? "off" : null };
  if (isL) return { endDemo: null, handOff: false, set: k.mode === "off" ? "lens" : "off" };
  return { endDemo: null, handOff: false, set: null };
}

/**
 * A click on the page: a lens floods to the whole sheet there, a flood
 * returns to a lens there. Never on touch (the scan has no lens), on a
 * control, at the end of a drag, or when the click leaves text selected:
 * those are reading, not a request.
 */
export function clickAction(c: { coarse: boolean; interactive: boolean; moved: number; selection: boolean; mode: Mode }): "full" | "lens" | null {
  if (c.coarse || c.interactive || c.moved > 4 || c.selection) return null;
  if (c.mode === "lens") return "full";
  if (c.mode === "full") return "lens";
  return null;
}

/** The scene behind the lens is drawn again only when what it shows changed:
 * the viewport (scroll, size, density, focus ring, as sceneKey), the measured
 * model, or the palette (a theme change). */
export class SceneCache<M, P> {
  private key = "";
  private model: M | null = null;
  private palette: P | null = null;
  stale(key: string, model: M, palette: P) {
    return key !== this.key || model !== this.model || palette !== this.palette;
  }
  keep(key: string, model: M, palette: P) {
    this.key = key;
    this.model = model;
    this.palette = palette;
  }
}

// a link's colour or underline ending changes nothing the glass draws
const GEOMETRY = /^(transform|translate|scale|rotate|width|height|inset|top|left|right|bottom|margin|padding|font|letter-spacing|line-height|max-width|grid)/;

/** Whether a finished transition or animation can have moved what the glass
 * draws, so the page must be measured again (once, after the burst). */
export function movesGeometry(e: { kind: "transition" | "animation" | "other"; property?: string; inControl: boolean }) {
  if (e.kind === "transition" && !GEOMETRY.test(e.property ?? "")) return false;
  if (e.kind !== "other" && e.inControl) return false;
  return true;
}

/**
 * The demonstration's path across the surname's box: it starts at 12% of the
 * word, steps to 42, 72 and 90%, then closes. The lens stops short of the
 * row below (the role and the statement a first-time visitor is reading),
 * though never smaller than 60% of the word's height.
 */
export function demoPath(word: { left: number; top: number; width: number; height: number }, below: number | undefined, radius: number) {
  const y = word.top + word.height * 0.55;
  const at = (f: number) => word.left + word.width * f;
  return {
    start: { x: at(0.12), y },
    radius: below === undefined ? radius : Math.min(radius, Math.max(word.height * 0.6, below - y - 8)),
    steps: [
      { ms: 500, x: at(0.42), y },
      { ms: 1300, x: at(0.72), y },
      { ms: 2100, x: at(0.9), y },
    ],
    closeAt: 3300,
  };
}
