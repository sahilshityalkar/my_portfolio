"use client";

import { useEffect, useState } from "react";

/**
 * The id of the last element in `ids` whose top has scrolled above `line()`
 * (a viewport y), or null above the first: the section being read. Measured
 * once a frame at most, on scroll and resize.
 */
export function useScrollSpy(ids: string[], line: () => number): string | null {
  const [current, setCurrent] = useState<string | null>(null);
  const key = ids.join(" ");

  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const y = line();
      let at: string | null = null;
      for (const id of key.split(" ")) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= y) at = id;
      }
      setCurrent(at);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onScroll);
    };
    // `line` is read fresh on every measure; only the ids restart the spy
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return current;
}
