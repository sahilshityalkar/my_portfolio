"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { glassReady, inspect, lastPointer, letterKey, useStore } from "@/lib/store";
import { isGlassKey } from "./glass/keys";

// the glass's measuring and drawing code, fetched the first time it is wanted
const Loupe = dynamic(() => import("./Loupe").then((m) => m.Loupe), { ssr: false });

/** Whether this visit could see the glass demonstrate itself (see Loupe):
 * the home page, a fine pointer, motion allowed, not yet shown this session. */
function demoPossible(path: string) {
  if (path !== "/" || !matchMedia("(pointer: fine)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  try {
    return !sessionStorage.getItem("glass-demo");
  } catch {
    return false;
  }
}

/**
 * Loads the glass on first use, so a page that is only read never downloads
 * it. Until then this listens for the one key that opens it (the Inspect
 * buttons open it through the store) and keeps the pointer's position, so
 * the lens opens where the pointer is. A first visit to the home page loads
 * it at once, for the demonstration. Once loaded it stays.
 *
 * The keys are answered here until the glass's own handler is mounted
 * (glassReady): L toggles and Escape closes, so a second press made while
 * its code is still arriving is not dropped.
 */
export function GlassMount() {
  const mode = useStore(inspect, "off");
  const path = usePathname();
  const [wanted, setWanted] = useState(false);
  // the store opened it (a button, or the key below): load, and stay loaded
  if (mode !== "off" && !wanted) setWanted(true);

  useEffect(() => {
    if (wanted) return;
    if (demoPossible(path)) {
      // a microtask, not a render-time decision: matchMedia and storage are client-only
      queueMicrotask(() => setWanted(true));
      return;
    }
    const onMove = (e: PointerEvent) => {
      lastPointer.x = e.clientX;
      lastPointer.y = e.clientY;
      lastPointer.seen = true;
    };
    addEventListener("pointermove", onMove, { passive: true });
    return () => removeEventListener("pointermove", onMove);
  }, [wanted, path]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (glassReady.current) return;
      if (isGlassKey(e, letterKey.get())) inspect.set(inspect.get() === "off" ? "lens" : "off");
      else if (e.key === "Escape" && inspect.get() !== "off") inspect.set("off");
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  return wanted ? <Loupe /> : null;
}
