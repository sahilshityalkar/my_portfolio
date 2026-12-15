"use client";

import { inspect, letterKey, openGlass, useStore } from "@/lib/store";

/** The invitation. Never required, always one keypress away. */
export function InspectHint() {
  const mode = useStore(inspect, "off");
  const keyOn = useStore(letterKey, true);
  return (
    <button
      type="button"
      onClick={() => (mode !== "off" ? inspect.set("off") : openGlass())}
      // one line where there is room; the accent stays inside the drawing, so
      // the mark is in ink
      className="t-meta group flex max-w-[44ch] items-center gap-3 normal-case [html:not(.js)_&]:hidden text-left text-ink-3 transition-colors duration-150 hover:text-ink sm:max-w-none"
    >
      <span
        aria-hidden="true"
        className="relative grid size-8 shrink-0 place-items-center rounded-full border border-(--rule-strong) transition-[border-color,transform] duration-150 ease-(--ease-out) group-hover:scale-110 group-hover:border-ink-3"
      >
        <span className="size-1 rounded-full bg-ink-2" />
      </span>
      {/* both messages share one cell, so the hint never changes size when
          the glass opens */}
      <span className="grid">
        <span className={`col-start-1 row-start-1 ${mode === "off" ? "" : "invisible"}`}>
          <span className="hidden [@media(pointer:fine)]:inline">
            {keyOn ? (
              <>
                Press <kbd className="font-[inherit] text-ink">L</kbd> to look under the glass:
              </>
            ) : (
              "Click to look under the glass:"
            )}
          </span>
          <span className="[@media(pointer:fine)]:hidden">Tap to look under the glass:</span> this page, measured
          live from its own DOM.
        </span>
        <span aria-hidden={mode === "off"} className={`col-start-1 row-start-1 ${mode === "off" ? "invisible" : ""}`}>
          Under the glass. <span className="hidden [@media(pointer:fine)]:inline">Esc to close.</span>
          <span className="[@media(pointer:fine)]:hidden">Tap again to close.</span>
        </span>
      </span>
    </button>
  );
}
