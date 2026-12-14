"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * A hairline under the header while a page is on its way. Most pages are
 * prefetched and arrive at once; this shows only when a click has waited
 * 150 ms, and goes the moment the new path renders (or after 10 s).
 * A same-page link, a hash, a new tab or a download never starts it.
 */
export function NavProgress() {
  const path = usePathname();
  const [state, setState] = useState<{ from: string; shown: boolean } | null>(null);

  useEffect(() => {
    let wait = 0;
    let giveUp = 0;
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname === location.pathname) return;
      const from = location.pathname;
      clearTimeout(wait);
      clearTimeout(giveUp);
      setState({ from, shown: false });
      wait = window.setTimeout(() => setState((s) => (s && s.from === from ? { from, shown: true } : s)), 150);
      giveUp = window.setTimeout(() => setState(null), 10000);
    };
    // capture: Next's Link cancels the click's default before it bubbles here
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      clearTimeout(wait);
      clearTimeout(giveUp);
    };
  }, []);

  // the new path has rendered: the line completes and fades, then clears
  const pending = state !== null && state.from === path && state.shown;
  const done = state !== null && state.from !== path && state.shown;
  useEffect(() => {
    if (!done) return;
    const t = window.setTimeout(() => setState(null), 400);
    return () => clearTimeout(t);
  }, [done]);

  return <div aria-hidden="true" className={`nav-progress ${pending ? "is-on" : done ? "is-done" : ""}`} />;
}
