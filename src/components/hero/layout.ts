/**
 * The hero callouts' shared machinery: one scheduler for every callout (run
 * after fonts load and on every resize, coalesced in one animation frame),
 * one canvas context for text metrics, and the fade-in once a callout has a
 * true number to show. Used by HeroCallouts.tsx and hero/MeasureCallout.tsx.
 */
const subs = new Set<() => void>();
let frame = 0;
let ro: ResizeObserver | null = null;
let fontsReady = false;

function schedule() {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    subs.forEach((fn) => fn());
  });
}

/** Run `fn` now-ish, after fonts load, and on every resize, coalesced in rAF. */
export function onLayout(fn: () => void) {
  subs.add(fn);
  if (!ro) {
    ro = new ResizeObserver(schedule);
    ro.observe(document.body);
    addEventListener("resize", schedule);
    const fonts = document.fonts;
    if (fonts) {
      fonts.ready.then(() => {
        fontsReady = true;
        schedule();
      });
    } else fontsReady = true;
  }
  schedule();
  return () => {
    subs.delete(fn);
    if (!subs.size && ro) {
      ro.disconnect();
      ro = null;
      removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
      frame = 0;
    }
  };
}

/** One shared 2D context for text metrics (never drawn on, never in the page). */
let metricsCtx: CanvasRenderingContext2D | null = null;
export const metrics = () => (metricsCtx ??= document.createElement("canvas").getContext("2d"));
export const fontOf = (cs: CSSStyleDeclaration) => `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;

/** Fade in once there is something true to show. */
export const ready = (el: HTMLElement) => {
  if (fontsReady && !el.hasAttribute("data-ready")) el.setAttribute("data-ready", "");
};

/* ---------------------------------------------------------------- CAP */
