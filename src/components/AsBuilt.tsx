"use client";

import Image, { getImageProps } from "next/image";
import { useEffect, useRef, useState } from "react";
import { Spring, springs } from "@/lib/spring";
import { inspect } from "@/lib/store";

export type AsBuiltImage = {
  src: string;
  alt: string;
  url?: string;
  /** the product's own phone layout of one card: below sm the desktop capture
      would be shown at a quarter of its size, its words a few pixels tall */
  detail?: { phone?: { src: string; width: number; height: number } };
};

/**
 * AS BUILT: the Loupe in reverse. The global glass turns the page into its
 * drawing; this small glass turns a plate's drawing into the shipped product.
 *
 * A round window onto the real screenshot, whose centre and radius are
 * springs. Pointer (fine) hover opens a lens that snaps to the pointer on the
 * first frame and then follows it; the corner button (keyboard, touch) floods
 * it across the whole plate.
 *
 * Compositor only: the window is a fixed-size circle (overflow hidden, radius
 * 50%) moved and scaled by transform, and the screenshot inside it gets the
 * inverse transform, so it stays put at 1:1 while the hole travels. Per frame
 * only transforms and opacity are written: no clip-path repaint, no layout
 * reads, no React state. Sizes are written once per open.
 *
 * The screenshot is only mounted once the plate is in view after load (then
 * fetched eagerly: a lazy image inside a closed window is never "visible" to
 * the browser, so it would wait for the first hover). Without JS the drawing
 * simply shows.
 */
export function AsBuilt({ src, alt, url, detail }: AsBuiltImage) {
  const phone = detail?.phone;
  const layerRef = useRef<HTMLDivElement>(null);
  const shotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const readRef = useRef<HTMLDivElement>(null);
  const floodRef = useRef<((on: boolean) => void) | null>(null);
  const [flooded, setFlooded] = useState(false);
  const [near, setNear] = useState(false);
  // only announce "back to the drawing" after the visitor has used the toggle
  const [announced, setAnnounced] = useState(false);

  useEffect(() => {
    const layer = layerRef.current;
    const shot = shotRef.current;
    const ring = ringRef.current;
    const read = readRef.current;
    const fig = layer?.closest("figure");
    // the figure's parent: the plate plus the case link over it (the Work
    // section), or the whole Work tile with its link (the first screen)
    const host = fig?.parentElement;
    if (!layer || !shot || !ring || !read || !fig || !host) return;

    const fine = matchMedia("(hover: hover) and (pointer: fine)");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");

    // figure geometry in document coordinates, read once per open and on resize
    let w = 0;
    let h = 0;
    let left = 0;
    let top = 0;
    let readW = 0;
    let readH = 0;
    const measure = () => {
      const r = fig.getBoundingClientRect();
      w = r.width;
      h = r.height;
      left = r.left + scrollX;
      top = r.top + scrollY;
      readW = read.offsetWidth;
      readH = read.offsetHeight;
      shot.style.width = `${w}px`;
      shot.style.height = `${h}px`;
    };

    // size the screenshot layer up front: next/image `fill` needs a sized parent
    measure();

    const x = new Spring(0, springs.glass);
    const y = new Spring(0, springs.glass);
    const r = new Spring(0, springs.aperture);
    let base = 1; // the window's and the ring's laid-out radius; both are scaled from it
    let inside = false;
    let flood = false;
    let client = { x: 0, y: 0 };

    const hoverR = () => Math.min(150, Math.max(84, w * 0.22));
    const floodR = () => Math.hypot(w, h) / 2 + 8;
    const local = () => ({ x: client.x + scrollX - left, y: client.y + scrollY - top });

    /** One size write per open, so the ring is exactly 1px at rest. */
    const setBase = (radius: number) => {
      base = Math.max(1, radius);
      ring.style.width = ring.style.height = `${base * 2}px`;
      layer.style.width = layer.style.height = `${base * 2}px`;
    };

    const paint = () => {
      const rv = Math.max(0, r.value);
      const s = rv / base;
      // the window's centre sits on (x, y) with radius rv; the screenshot gets
      // the inverse, so on screen it stays exactly where the figure is
      if (rv >= 0.5) {
        layer.style.opacity = "1";
        layer.style.transform = `translate3d(${x.value - base}px, ${y.value - base}px, 0) scale(${s})`;
        shot.style.transform = `translate3d(${base - x.value / s}px, ${base - y.value / s}px, 0) scale(${1 / s})`;
      } else {
        layer.style.opacity = "0";
      }
      // a ring much larger than its laid-out size would draw a thick border: hide it
      ring.style.opacity = rv >= 1 && s < 1.25 ? "1" : "0";
      ring.style.transform = `translate3d(${x.value - base}px, ${y.value - base}px, 0) scale(${s})`;
      let rx: number;
      let ry: number;
      if (flood) {
        rx = 12;
        ry = h - readH - 12;
      } else {
        rx = Math.min(Math.max(x.value - readW / 2, 8), w - readW - 8);
        ry = y.value + rv + 10;
        if (ry + readH > h - 8) ry = y.value - rv - 10 - readH;
      }
      read.style.opacity = rv >= 1 ? "1" : "0";
      read.style.transform = `translate3d(${Math.round(rx)}px, ${Math.round(ry)}px, 0)`;
    };

    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      raf = 0;
      const dt = last ? (now - last) / 1000 : 1 / 60;
      last = now;
      let moving = false;
      for (const s of [x, y, r]) {
        if (reduced.matches) s.snap(s.target);
        else moving = s.step(dt) || moving;
      }
      paint();
      if (moving) raf = requestAnimationFrame(tick);
      else last = 0;
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };

    const canHover = (e: PointerEvent) =>
      (e.pointerType === "mouse" || e.pointerType === "pen") && fine.matches && inspect.get() === "off";

    // the host can be larger than the drawing (on the home page's Work tile
    // it holds the tile's title too): the lens is out only over the drawing
    let out = false;
    const over = (p: { x: number; y: number }) => p.x >= 0 && p.y >= 0 && p.x <= w && p.y <= h;

    const enter = (e: PointerEvent) => {
      if (!canHover(e)) return;
      inside = true;
      setNear(true);
      client = { x: e.clientX, y: e.clientY };
      if (flood) return;
      measure();
      const p = local();
      if (!over(p)) return;
      out = true;
      // no pickup lag: the glass is already under the pointer on the first frame
      x.config = y.config = springs.glass;
      x.snap(p.x);
      y.snap(p.y);
      r.config = springs.aperture;
      setBase(hoverR());
      r.target = hoverR();
      paint();
      kick();
    };
    const close = () => {
      out = false;
      r.config = springs.aperture;
      r.target = 0;
      kick();
    };
    const move = (e: PointerEvent) => {
      if (!inside) return enter(e);
      client = { x: e.clientX, y: e.clientY };
      if (flood) return;
      const p = local();
      if (!over(p)) return out ? close() : undefined;
      if (!out) return enter(e);
      x.target = p.x;
      y.target = p.y;
      kick();
    };
    const leave = () => {
      inside = false;
      if (flood) return;
      close();
    };

    // scrolling moves the plate under a still pointer: follow it, no layout read
    const onScroll = () => {
      if (!inside || flood || !out) return;
      const p = local();
      if (!over(p)) return close();
      x.target = p.x;
      y.target = p.y;
      kick();
    };

    const setFlood = (on: boolean) => {
      if (on === flood) return;
      measure();
      flood = on;
      if (on) {
        if (r.value < 1) {
          x.snap(w / 2);
          y.snap(h / 2);
        }
        x.config = y.config = r.config = springs.flood;
        x.target = w / 2;
        y.target = h / 2;
        setBase(floodR());
        r.target = floodR();
      } else {
        x.config = y.config = springs.glass;
        r.config = springs.aperture;
        const p = local();
        out = inside && fine.matches && over(p);
        if (out) {
          x.target = p.x;
          y.target = p.y;
          setBase(hoverR());
          r.target = hoverR();
        } else {
          r.target = 0;
        }
      }
      kick();
    };
    floodRef.current = setFlood;

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !flood) return;
      setFlood(false);
      setFlooded(false);
    };

    const onResize = () => {
      if (r.value < 0.5 && r.target === 0) return;
      measure();
      if (flood) {
        x.target = w / 2;
        y.target = h / 2;
        setBase(floodR());
        r.target = floodR();
      }
      kick();
    };

    // the global glass and this one never compete: opening it closes AS BUILT
    const unsub = inspect.subscribe(() => {
      if (inspect.get() === "off") return;
      inside = false;
      out = false;
      if (flood) setFlooded(false);
      setFlood(false);
      r.target = 0;
      kick();
    });

    // fetch the screenshot only once the page has loaded and the plate is
    // actually in view (or on first intent: hover, or the toggle), so it never
    // competes with the first paint or counts toward the initial transfer
    const io = new IntersectionObserver((entries) => {
      if (entries.some((en) => en.isIntersecting)) {
        setNear(true);
        io.disconnect();
      }
    });
    const watch = () => io.observe(fig);
    if (document.readyState === "complete") watch();
    else addEventListener("load", watch, { once: true });

    host.addEventListener("pointerenter", enter);
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerleave", leave);
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onResize);
    addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(raf);
      unsub();
      io.disconnect();
      removeEventListener("load", watch);
      floodRef.current = null;
      host.removeEventListener("pointerenter", enter);
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerleave", leave);
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onResize);
      removeEventListener("keydown", onKey);
    };
  }, []);

  // the plate's caption names what is showing (toggle, Esc, or the glass)
  useEffect(() => {
    layerRef.current?.closest<HTMLElement>("[data-plate-col]")?.toggleAttribute("data-asbuilt", flooded);
  }, [flooded]);

  const toggle = () => {
    const next = !flooded;
    setNear(true);
    setAnnounced(true);
    setFlooded(next);
    floodRef.current?.(next);
  };

  return (
    <>
      <div ref={layerRef} className="asbuilt absolute left-0 top-0 z-20 pointer-events-none" data-loupe-skip aria-hidden={!flooded}>
        <div ref={shotRef} className="asbuilt-shot absolute left-0 top-0">
          {near ? (
            phone ? (
              <PhoneOrWide src={src} alt={alt} phone={phone} />
            ) : (
              <Image
                src={src}
                alt={alt}
                fill
                sizes="(min-width: 1024px) 56vw, 100vw"
                loading="eager"
                fetchPriority="low"
                className="object-cover object-top"
              />
            )
          ) : null}
        </div>
      </div>
      <div ref={ringRef} aria-hidden="true" data-loupe-skip className="asbuilt-ring absolute left-0 top-0 z-30 pointer-events-none rounded-full" />
      <div
        ref={readRef}
        aria-hidden="true"
        data-loupe-skip
        // pressed, the button already says As built: the label would repeat it
        className={`asbuilt-read t-meta absolute left-0 top-0 z-30 pointer-events-none whitespace-nowrap border border-(--rule-strong) bg-paper px-1.5 py-0.5 text-[10px] text-ink-2 ${flooded ? "invisible" : ""}`}
      >
        <span className="text-mark">As built</span>
        {url ? (
          <>
            <span className="hidden min-[400px]:inline">{" · "}</span>
            {/* on a narrow phone the address would be cut off: the label alone says it */}
            <span className="hidden normal-case tracking-normal min-[400px]:inline">{url}</span>
          </>
        ) : null}
      </div>
      {/* a toggle: one name, the state in aria-pressed (inked when on), and
          the change announced below */}
      <button
        type="button"
        aria-pressed={flooded}
        title={flooded ? "Back to the drawing" : "Show the live public page"}
        onClick={toggle}
        className="asbuilt-toggle t-meta absolute z-40 flex h-8 items-center border-(--rule-strong) bg-paper px-3 text-ink transition-colors hover:border-mark aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-paper max-[359.98px]:h-7 right-2 top-2 rounded-[2px] border lg:right-3 lg:top-3"
      >
        As built
      </button>
      <span className="sr-only" aria-live="polite">
        {flooded ? "Showing the live public page" : announced ? "Showing the drawing" : ""}
      </span>
    </>
  );
}

/** Art direction, as the Image docs show it: getImageProps feeding a <picture>. */
function PhoneOrWide({ src, alt, phone }: { src: string; alt: string; phone: { src: string; width: number; height: number } }) {
  const common = { alt, fill: true, loading: "eager" as const, fetchPriority: "low" as const };
  const {
    props: { srcSet: wide },
  } = getImageProps({ ...common, src, sizes: "(min-width: 1024px) 56vw, 100vw" });
  const {
    props: { srcSet: narrow, ...rest },
  } = getImageProps({ ...common, src: phone.src, sizes: "100vw" });
  return (
    <picture>
      <source media="(min-width: 640px)" srcSet={wide} sizes="(min-width: 1024px) 56vw, 100vw" />
      <source srcSet={narrow} sizes="100vw" />
      <img {...rest} alt={alt} className="object-cover object-top" />
    </picture>
  );
}
