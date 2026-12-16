"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { glassReady, inspect, lastPointer, letterKey, useStore } from "@/lib/store";
import { isGlassKey } from "./glass/keys";

// the glass's measuring and drawing code, fetched the first time it is wanted
const Loupe = dynamic(() => import("./Loupe").then((m) => m.Loupe), { ssr: false });

/**
 * Loads the glass on first use, so a page that is only read never downloads
 * it. Until then this listens for the one key that opens it (the Inspect
 * buttons open it through the store) and keeps the pointer's position, so
 * the lens opens where the pointer is. The glass never opens by itself. Once
 * loaded it stays.
 *
 * The keys are answered here until the glass's own handler is mounted
 * (glassReady): L toggles and Escape closes, so a second press made while
 * its code is still arriving is not dropped.
 */
export function GlassMount() {
  const mode = useStore(inspect, "off");
  const [wanted, setWanted] = useState(false);
  // the store opened it (a button, or the key below): load, and stay loaded
  if (mode !== "off" && !wanted) setWanted(true);

  // while the glass is open the document says so (data-glass), so the hero's
  // readouts can show themselves; set here, not in the glass, so it holds
  // from the moment the store opens, before the glass's code has arrived
  useEffect(() => {
    const root = document.documentElement;
    if (mode === "off") root.removeAttribute("data-glass");
    else root.setAttribute("data-glass", mode);
    return () => root.removeAttribute("data-glass");
  }, [mode]);

  useEffect(() => {
    if (wanted) return;
    const onMove = (e: PointerEvent) => {
      lastPointer.x = e.clientX;
      lastPointer.y = e.clientY;
      lastPointer.seen = true;
    };
    addEventListener("pointermove", onMove, { passive: true });
    return () => removeEventListener("pointermove", onMove);
  }, [wanted]);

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
