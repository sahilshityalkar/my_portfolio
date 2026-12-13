"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { links, profile } from "@/content/profile";
import { letterKey, openGlass, useStore } from "@/lib/store";

/** undefined: not measured yet · null: this browser does not report it */
type Reading = number | null | undefined;

/*
 * The browser measures one load: the page the visitor arrived on. A later
 * page reached by a link reuses what that load fetched, so the numbers stay
 * the first page's, labelled as such, and stop at the first route change.
 */
let landed: string | null = null;
let leftAt = Infinity;
const startPath = () => (landed ??= location.pathname);
const noop = () => () => {};

/** Fits every slot; the full wording is in the title attribute. */
const NOT_REPORTED = "n/a";

/**
 * The colophon as a drafting title block: what this sheet is, how this visit
 * actually performed (measured by the visitor's own browser, not claimed), what
 * it is built with, and the way under the glass. Server-rendered with
 * middle-dot placeholders in fixed-width slots; values arrive once after load
 * and again if layout shift changes.
 */
export function TitleBlock({ sheet }: { sheet?: string } = {}) {
  const keyOn = useStore(letterKey, true);
  const [lcp, setLcp] = useState<Reading>(undefined);
  const [cls, setCls] = useState<Reading>(undefined);
  const [kb, setKb] = useState<Reading>(undefined);
  const path = usePathname();
  // read after hydration: the server does not know where the visit began
  const start = useSyncExternalStore(noop, startPath, () => null);
  const first = start && path !== start ? start : null;
  useEffect(() => {
    if (first) leftAt = Math.min(leftAt, performance.now());
  }, [first]);

  useEffect(() => {
    const types = (typeof PerformanceObserver !== "undefined" && PerformanceObserver.supportedEntryTypes) || [];
    const observers: PerformanceObserver[] = [];
    let lcpMs: number | null = types.includes("largest-contentful-paint") ? 0 : null;
    let shift: number | null = types.includes("layout-shift") ? 0 : null;
    let loaded = false;
    let frame = 0;

    // kilobytes over the network; -1 when everything came from the cache
    // (a reload or a return visit transfers nothing, which is not "0 KB")
    const transfer = (): number | null => {
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      if (!nav || typeof nav.transferSize !== "number") return null;
      let bytes = nav.transferSize;
      let body = nav.encodedBodySize || 0;
      // what the first page needed: requests started before it finished loading
      const end = nav.loadEventEnd || performance.now();
      for (const r of performance.getEntriesByType("resource") as PerformanceResourceTiming[]) {
        if (r.startTime > end) continue;
        bytes += r.transferSize || 0;
        body += r.encodedBodySize || 0;
      }
      if (bytes < 1024 && body > 0) return -1;
      return Math.round(bytes / 1024);
    };

    const publish = () => {
      if (!loaded || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        setLcp(lcpMs === null || lcpMs === 0 ? null : lcpMs / 1000);
        setCls(shift);
      });
    };

    // LCP is the first view's metric: like the browser's own reporting, it
    // stops at the visitor's first interaction or scroll. A section revealed
    // further down is not this visit's first paint. (A scripted scroll is not
    // an input, so without this the reading kept growing on scroll-throughs.)
    let lcpUntil = Infinity;
    const freeze = () => {
      lcpUntil = Math.min(lcpUntil, performance.now());
      removeEventListener("scroll", freeze);
      removeEventListener("pointerdown", freeze);
      removeEventListener("keydown", freeze);
    };
    addEventListener("scroll", freeze, { passive: true, once: true });
    addEventListener("pointerdown", freeze, { once: true });
    addEventListener("keydown", freeze, { once: true });

    if (lcpMs !== null) {
      const o = new PerformanceObserver((list) => {
        // buffered entries painted before the first input still count
        const last = list.getEntries().filter((e) => e.startTime < Math.min(lcpUntil, leftAt)).at(-1);
        if (last) lcpMs = last.startTime;
        publish();
      });
      o.observe({ type: "largest-contentful-paint", buffered: true });
      observers.push(o);
    }
    if (shift !== null) {
      // CLS as the browsers define it: the largest session window, where a
      // window collects shifts less than 1 s apart and spans at most 5 s
      let windowValue = 0;
      let windowStart = 0;
      let windowLast = 0;
      const o = new PerformanceObserver((list) => {
        for (const e of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) {
          if (e.hadRecentInput || e.startTime > leftAt) continue;
          if (windowValue && e.startTime - windowLast < 1000 && e.startTime - windowStart < 5000) {
            windowValue += e.value;
          } else {
            windowValue = e.value;
            windowStart = e.startTime;
          }
          windowLast = e.startTime;
          shift = Math.max(shift ?? 0, windowValue);
        }
        publish();
      });
      o.observe({ type: "layout-shift", buffered: true });
      observers.push(o);
    }

    // after load, so the transfer covers everything the first view needed
    const onLoad = () =>
      window.setTimeout(() => {
        loaded = true;
        setKb(transfer());
        publish();
      }, 0);
    let t = 0;
    if (document.readyState === "complete") t = onLoad();
    else addEventListener("load", onLoad, { once: true });

    return () => {
      freeze();
      clearTimeout(t);
      cancelAnimationFrame(frame);
      removeEventListener("load", onLoad);
      observers.forEach((o) => o.disconnect());
    };
  }, []);

  const value = (v: Reading, fmt: (n: number) => string, dots: string) =>
    v === undefined ? dots : v === null ? NOT_REPORTED : fmt(v);
  const why = (v: Reading) => (v === null ? "Not reported by this browser" : undefined);
  const source = links.source;

  return (
    <div className="titleblock t-meta grid grid-flow-dense grid-cols-2 gap-px border border-(--rule-strong) bg-(--rule-strong) lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1.3fr)_auto]">
      <Cell label="Sheet">
        <span className="normal-case tracking-normal [overflow-wrap:anywhere]">
          {profile.siteUrl
            .replace(/^https?:\/\//, "")
            .split(".")
            .map((part, k) => (
              <span key={k}>
                {k ? (
                  <>
                    <wbr />.
                  </>
                ) : null}
                {part}
              </span>
            ))}
          {/* on a narrow cell the route breaks at its slashes, not mid-word */}
          {sheet && sheet !== "/"
            ? sheet
                .split("/")
                .slice(1)
                .map((part, k) => (
                  <span key={k}>
                    <wbr />/{part}
                  </span>
                ))
            : null}
        </span>
      </Cell>
      {/* measured by script, so without it the cell is not offered at all */}
      <Cell
        label={first ? "First page of this visit" : "This visit"}
        className="col-span-2 lg:col-span-1 [html:not(.js)_&]:hidden"
      >
        <span className="flex flex-wrap gap-x-4 gap-y-1 tabular-nums" title={first ? `Measured on ${first}, where this visit began` : undefined}>
          <span>
            LCP <Slot w="6ch" title={why(lcp)}>{value(lcp, (n) => `${n.toFixed(2)} S`, "···· S")}</Slot>
          </span>
          <span>
            CLS <Slot w="5ch" title={why(cls)}>{value(cls, (n) => n.toFixed(3), "·····")}</Slot>
          </span>
          <span>
            Transfer <Slot w="7ch" title={why(kb)}>{value(kb, (n) => (n < 0 ? "Cached" : `${n} KB`), "··· KB")}</Slot>
          </span>
        </span>
      </Cell>
      <Cell label="Built with" className="col-span-2 lg:col-span-1">
        Next.js 16 · no animation libraries
        {source ? (
          <>
            {" · "}
            <a href={source} target="_blank" rel="noreferrer" className="link-draw text-ink">
              Source ↗
            </a>
          </>
        ) : null}
      </Cell>
      <Cell label="Inspect" className="[html:not(.js)_&]:hidden">
        <span className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <button
            type="button"
            onClick={openGlass}
            aria-label="Inspect the page"
            aria-keyshortcuts={keyOn ? "L" : undefined}
            className="link-draw uppercase text-ink"
          >
            {/* same pointer swap as the hero hint: no keyboard on a phone */}
            <span className="hidden [@media(pointer:fine)]:inline">{keyOn ? "Press L" : "Open"}</span>
            <span className="[@media(pointer:fine)]:hidden">Tap to inspect</span>
          </button>
          {/* a single letter shortcut has to be possible to turn off */}
          <button
            type="button"
            aria-pressed={keyOn}
            onClick={() => letterKey.set((v) => !v)}
            className="hidden uppercase text-ink-3 hover:text-ink [@media(pointer:fine)]:inline"
          >
            L shortcut{" "}
            <span
              aria-hidden="true"
              className={`ml-1 inline-block rounded-[2px] border px-1 ${keyOn ? "border-ink bg-ink text-paper" : "border-(--rule-strong) text-ink-3"}`}
            >
              {keyOn ? "on" : "off"}
            </span>
          </button>
        </span>
      </Cell>
    </div>
  );
}

function Cell({ label, className = "", children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={`bg-paper px-3 pb-2.5 pt-2 ${className}`}>
      <p className="text-[10px] text-ink-3">{label}</p>
      <div className="mt-1.5 text-ink-2">{children}</div>
    </div>
  );
}

function Slot({ w, title, children }: { w: string; title?: string; children: React.ReactNode }) {
  return (
    <span className="inline-block text-ink" style={{ minWidth: w }} title={title}>
      {children}
    </span>
  );
}
