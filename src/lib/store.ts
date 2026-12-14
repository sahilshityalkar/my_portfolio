"use client";

import { useSyncExternalStore } from "react";

/**
 * Tiny observable store. The inspector and the theme are global UI states read
 * by several distant components (header, loupe, hero hint), which is exactly
 * the case for an external store rather than context re-rendering the tree.
 */
export function createStore<T>(initial: T) {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set(next: T | ((prev: T) => T)) {
      const value = typeof next === "function" ? (next as (p: T) => T)(state) : next;
      if (Object.is(value, state)) return;
      state = value;
      listeners.forEach((l) => l());
    },
    subscribe(l: () => void) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}

type Store<T> = ReturnType<typeof createStore<T>>;

export function useStore<T>(store: Store<T>, server: T): T {
  return useSyncExternalStore(store.subscribe, store.get, () => server);
}

/** off: normal page · lens: the glass follows the pointer · full: whole page is blueprint */
export type InspectMode = "off" | "lens" | "full";
export const inspect = createStore<InspectMode>("off");

/** Open the glass: a lens that follows a fine pointer, the whole blueprint on touch. */
export const openGlass = () => inspect.set(matchMedia("(pointer: coarse)").matches ? "full" : "lens");

/** Where the pointer was last seen before the glass loaded (GlassMount keeps
 * it), so a lens opened by the first L press starts under the pointer. */
export const lastPointer = { x: 0, y: 0, seen: false };

/** Whether the glass's own key handling is mounted (Loupe sets it). Until it
 * is, GlassMount answers L and Escape, so a key pressed while the glass's
 * code is still arriving is not lost. */
export const glassReady = { current: false };

export type Theme = "day" | "night";
export const theme = createStore<Theme>("day");

/** The home-page section currently in view (for the header and the ruler). */
export const section = createStore<string | null>(null);

/**
 * Whether the plain L key opens the glass. A single letter shortcut must be
 * possible to switch off (WCAG 2.1.4), for speech input users above all; the
 * choice is kept on this device. Escape and the Inspect buttons always work.
 */
const readKey = () => {
  try {
    return typeof window === "undefined" || localStorage.getItem("key-l") !== "off";
  } catch {
    return true;
  }
};
export const letterKey = createStore<boolean>(readKey());
letterKey.subscribe(() => {
  try {
    localStorage.setItem("key-l", letterKey.get() ? "on" : "off");
  } catch {}
});
