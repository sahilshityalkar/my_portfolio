"use client";

import { useEffect } from "react";
import { section } from "@/lib/store";
import { sections } from "@/content/sections";

/**
 * Tells the header which home-page section is in view: the one whose body
 * crosses the middle of the screen. Renders nothing.
 */
export function SectionWatch() {
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) section.set(e.target.id);
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    sections.forEach((s) => {
      const node = document.getElementById(s.id);
      if (node) io.observe(node);
    });
    return () => {
      io.disconnect();
      section.set(null);
    };
  }, []);

  return null;
}
