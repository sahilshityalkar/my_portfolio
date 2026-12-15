"use client";

import { useEffect, useRef } from "react";
import { fontOf, metrics, onLayout, ready } from "@/components/hero/layout";

export { MeasureCallout } from "@/components/hero/MeasureCallout";

/**
 * The hero's two redline callouts (the name's cap height and the statement's
 * measure), read from the live DOM and canvas text metrics, the same way the
 * Loupe measures. They rest hidden and show on hover or focus, or while the
 * glass is open. They update while the window is resized, with no animation
 * on the numbers: they just change, which is the point. Decorative to
 * assistive tech (aria-hidden) and invisible to the Loupe (data-loupe-skip).
 * Server-rendered with middle-dot placeholders in fixed-width slots, and
 * shown only once fonts are ready and the first measurement is in
 * (data-ready), so nothing moves when the real numbers arrive.
 */

/**
 * A vertical dimension beside the first name, from cap line to baseline.
 * Render it inside an inline-block wrapper around the word (the text node
 * must be the wrapper's first child). It carries no text of its own.
 */
export function CapCallout() {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const range = document.createRange();
    return onLayout(() => {
      const el = ref.current;
      const word = el?.parentElement;
      const text = word?.firstChild;
      const ctx = metrics();
      if (!el || !word || !text || text.nodeType !== Node.TEXT_NODE || !ctx) return;
      if (getComputedStyle(el).display === "none") return;
      ctx.font = fontOf(getComputedStyle(word));
      const ascent = ctx.measureText("Hxg").fontBoundingBoxAscent;
      const cap = ctx.measureText("H").actualBoundingBoxAscent;
      range.selectNodeContents(text);
      const line = range.getClientRects()[0];
      if (!line) return;
      // the text's content box starts one font ascent above its baseline
      const baseline = line.top - word.getBoundingClientRect().top + ascent;
      el.style.setProperty("--cap-top", `${(baseline - cap).toFixed(2)}px`);
      el.style.setProperty("--cap-h", `${cap.toFixed(2)}px`);
      // an attribute, drawn by CSS: the h1's text stays exactly the name
      el.dataset.cap = `${Math.round(cap)}`;
      ready(el);
    });
  }, []);

  // The label is generated content (see .callout-cap::after), not text, so
  // the heading's textContent, reader mode and copy-paste get only the name.
  return <span ref={ref} aria-hidden="true" data-loupe-skip data-cap="···" className="callout callout-cap" />;
}
