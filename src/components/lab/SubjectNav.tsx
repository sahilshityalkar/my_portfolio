"use client";

import { useEffect, useRef, useState } from "react";

type Subject = { anchor: string; label: string; count: number };

/**
 * The lab index's subject bar: it sticks under the header, marks the subject
 * you are reading (aria-current, the same drawn underline as a hover) and,
 * on a phone where it scrolls sideways, keeps that subject in view.
 */
export function SubjectNav({ subjects }: { subjects: Subject[] }) {
  const nav = useRef<HTMLElement>(null);
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const bar = nav.current;
      if (!bar) return;
      // a subject is current once its heading has passed under the bar
      const line = bar.getBoundingClientRect().bottom + 8;
      let at: string | null = null;
      for (const s of subjects) {
        const el = document.getElementById(s.anchor);
        if (el && el.getBoundingClientRect().top <= line) at = s.anchor;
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
  }, [subjects]);

  useEffect(() => {
    const bar = nav.current;
    if (!bar || !current || bar.scrollWidth <= bar.clientWidth) return;
    const link = bar.querySelector<HTMLElement>(`a[href="#${current}"]`);
    if (!link) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    bar.scrollTo({ left: link.offsetLeft - 16, behavior: reduce ? "auto" : "smooth" });
  }, [current]);

  return (
    <nav
      ref={nav}
      aria-label="Subjects"
      className="t-meta sticky top-(--header-h) z-20 -mx-(--gutter) mt-10 overflow-x-auto border-b border-rule bg-paper px-(--gutter) [scrollbar-width:none]"
    >
      <ul className="flex gap-x-5 whitespace-nowrap py-3 text-ink-3">
        {subjects.map((s) => (
          <li key={s.anchor}>
            <a
              href={`#${s.anchor}`}
              aria-current={current === s.anchor ? "location" : undefined}
              className="link-draw transition-colors hover:text-ink aria-[current]:text-ink"
            >
              {s.label} <span className="text-ink-3">{s.count}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
