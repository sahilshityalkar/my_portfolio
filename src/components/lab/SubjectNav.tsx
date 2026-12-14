"use client";

import { useEffect, useRef, useState } from "react";
import { useScrollSpy } from "@/lib/useScrollSpy";

type Subject = { anchor: string; label: string; count: number };

/**
 * The lab index's subject bar: it sticks under the header, marks the subject
 * you are reading (aria-current, the same drawn underline as a hover) and,
 * on a phone where it scrolls sideways, keeps that subject in view, goes back
 * to the start above the first subject, and fades at an edge with more beyond.
 */
export function SubjectNav({ subjects }: { subjects: Subject[] }) {
  const nav = useRef<HTMLDivElement>(null);
  const current = useScrollSpy(
    subjects.map((s) => s.anchor),
    () => (nav.current?.getBoundingClientRect().bottom ?? 0) + 8,
  );
  const [edges, setEdges] = useState({ start: false, end: false });

  // which ends have more subjects past them
  useEffect(() => {
    const bar = nav.current;
    if (!bar) return;
    const read = () =>
      setEdges({
        start: bar.scrollLeft > 2,
        end: bar.scrollLeft + bar.clientWidth < bar.scrollWidth - 2,
      });
    read();
    bar.addEventListener("scroll", read, { passive: true });
    addEventListener("resize", read);
    return () => {
      bar.removeEventListener("scroll", read);
      removeEventListener("resize", read);
    };
  }, []);

  useEffect(() => {
    const bar = nav.current;
    if (!bar || bar.scrollWidth <= bar.clientWidth) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const link = current
      ? bar.querySelector<HTMLElement>(`a[href="#${current}"]`)
      : null;
    bar.scrollTo({
      left: link ? link.offsetLeft - 16 : 0,
      behavior: reduce ? "auto" : "smooth",
    });
  }, [current]);

  const fade = `${edges.start ? "transparent, #000 1.5rem" : "#000"}, ${edges.end ? "#000 calc(100% - 2.5rem), transparent" : "#000"}`;

  return (
    // the bar (paper and rule) stays whole; only the scrolling row inside it
    // fades at an edge, so nothing behind shows through the fade
    <nav
      aria-label="Subjects"
      className="t-meta sticky top-(--header-h) z-20 -mx-(--gutter) mt-10 border-b border-rule bg-paper lg:mx-0"
    >
      <div
        ref={nav}
        style={
          edges.start || edges.end
            ? { maskImage: `linear-gradient(90deg, ${fade})` }
            : undefined
        }
        className="overflow-x-auto px-(--gutter) [scrollbar-width:none] lg:px-0"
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
      </div>
    </nav>
  );
}
