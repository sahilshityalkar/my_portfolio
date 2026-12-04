"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

/**
 * The few things every lab experiment needs, written once: the site's colours
 * as the canvas sees them (and again when the light changes), the reader's
 * motion preference, a canvas sized to its box at the screen's pixel density,
 * and an animation loop that sleeps while nobody can see it.
 */

export type Tokens = {
  paper: string;
  paper2: string;
  paper3: string;
  ink: string;
  ink2: string;
  ink3: string;
  rule: string;
  ruleStrong: string;
  mark: string;
  markSoft: string;
  /** Font stacks, ready for ctx.font: `${size}px ${tokens.mono}`. */
  mono: string;
  serif: string;
  night: boolean;
};

/** Read the theme's custom properties as resolved colours and font stacks. */
export function readTokens(): Tokens {
  const root = document.documentElement;
  const cs = getComputedStyle(root);
  const v = (name: string) => cs.getPropertyValue(name).trim();
  return {
    paper: v("--paper"),
    paper2: v("--paper-2"),
    paper3: v("--paper-3"),
    ink: v("--ink"),
    ink2: v("--ink-2"),
    ink3: v("--ink-3"),
    rule: v("--rule"),
    ruleStrong: v("--rule-strong"),
    mark: v("--mark"),
    markSoft: v("--mark-soft"),
    mono: v("--mono") || "monospace",
    serif: v("--serif") || "serif",
    night: root.dataset.theme === "night",
  };
}

/**
 * The theme's colours, re-read whenever Day and Night swap. Null on the
 * server and during the first client render; draw nothing until it is set.
 */
export function useTokens(): Tokens | null {
  const [tokens, setTokens] = useState<Tokens | null>(null);
  useEffect(() => {
    const update = () => setTokens(readTokens());
    // the first read waits a frame so the theme boot script has applied
    const id = requestAnimationFrame(update);
    const mo = new MutationObserver(update);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => {
      cancelAnimationFrame(id);
      mo.disconnect();
    };
  }, []);
  return tokens;
}

/** True when the reader asked for reduced motion. Follows the setting live. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    const id = requestAnimationFrame(update);
    mq.addEventListener("change", update);
    return () => {
      cancelAnimationFrame(id);
      mq.removeEventListener("change", update);
    };
  }, []);
  return reduced;
}

export type CanvasSize = { w: number; h: number; dpr: number };

/**
 * Keep a canvas's backing store matched to its CSS box and the device pixel
 * ratio. Returns the size in CSS pixels (null until measured). After a
 * resize, draw again: `ctx.setTransform(dpr, 0, 0, dpr, 0, 0)` and work in
 * CSS pixels. The canvas must get its size from CSS (width: 100%, a height
 * or an aspect-ratio), never from its width/height attributes.
 */
export function useCanvasSize(ref: RefObject<HTMLCanvasElement | null>, maxDpr = 2): CanvasSize | null {
  const [size, setSize] = useState<CanvasSize | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const measure = () => {
      const r = canvas.getBoundingClientRect();
      // a hidden canvas measures 0: keep the last size rather than draw into
      // nothing (a radius worked out from 1 px goes negative and arc() throws)
      if (r.width < 2 || r.height < 2) return;
      const dpr = Math.min(maxDpr, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(r.width));
      const h = Math.max(1, Math.round(r.height));
      const bw = Math.round(w * dpr);
      const bh = Math.round(h * dpr);
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw;
        canvas.height = bh;
      }
      setSize((s) => (s && s.w === w && s.h === h && s.dpr === dpr ? s : { w, h, dpr }));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(canvas);
    // a browser zoom or a move to another screen changes the pixel ratio
    // without resizing the box: watch the current ratio and measure again
    let mq: MediaQueryList | null = null;
    const onRatio = () => {
      measure();
      watchRatio();
    };
    const watchRatio = () => {
      mq?.removeEventListener("change", onRatio);
      mq = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
      mq.addEventListener("change", onRatio);
    };
    watchRatio();
    return () => {
      ro.disconnect();
      mq?.removeEventListener("change", onRatio);
    };
  }, [ref, maxDpr]);
  return size;
}

/**
 * Run `frame(dt, t)` on every animation frame while `active` is true, the tab
 * is visible and `watch` (if given) is on screen. `dt` is in seconds and
 * clamped to 1/20 s, so a frame after a pause never jumps. Return false from
 * `frame` to stop until `active` changes or the element comes back into view.
 */
export function useFrame(
  frame: (dt: number, t: number) => void | boolean,
  active = true,
  watch?: RefObject<Element | null>,
) {
  const cb = useRef(frame);
  useEffect(() => {
    cb.current = frame;
  });
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    let last = 0;
    let visible = true;
    let stopped = false;
    const tick = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      if (cb.current(dt, now / 1000) === false) {
        stopped = true;
        raf = 0;
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    const start = () => {
      if (raf || !visible || document.hidden) return;
      stopped = false;
      last = 0;
      raf = requestAnimationFrame(tick);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };
    const onVisibility = () => (document.hidden ? stop() : !stopped && start());
    let io: IntersectionObserver | undefined;
    const el = watch?.current;
    if (el) {
      io = new IntersectionObserver(([e]) => {
        visible = !!e?.isIntersecting;
        if (visible) {
          stopped = false;
          start();
        } else stop();
      });
      io.observe(el);
    }
    document.addEventListener("visibilitychange", onVisibility);
    start();
    return () => {
      stop();
      io?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [active, watch]);
}

/** A seeded pseudo-random generator (mulberry32), so a drawing is the same on every visit. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
