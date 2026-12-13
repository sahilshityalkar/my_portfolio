"use client";

import { useScrollSpy } from "@/lib/useScrollSpy";

/**
 * A note's sections in the wide right margin, the one being read marked
 * (aria-current, full ink and a filled number), like the lab's subject bar.
 */
export function NoteContents({ headings }: { headings: { text: string; id: string }[] }) {
  // a section is current once its heading is in the top third of the screen
  const current = useScrollSpy(
    headings.map((h) => h.id),
    () => innerHeight / 3,
  );
  return (
    <nav
      aria-label="In this note"
      className="sticky top-[calc(var(--header-h)+2rem)] col-span-2 col-start-11 row-start-1 hidden self-start xl:block"
    >
      <p className="t-meta text-ink-3">In this note</p>
      <ol className="mt-3 border-t border-rule">
        {headings.map((h, k) => (
          <li key={h.id} className="border-b border-rule">
            <a
              href={`#${h.id}`}
              aria-current={current === h.id ? "location" : undefined}
              className="group flex gap-2 py-2 text-[0.9rem] leading-snug text-ink-2 transition-colors hover:text-ink aria-[current]:text-ink"
            >
              <span className="t-meta mt-0.5 h-fit px-0.5 text-mark transition-colors group-aria-[current]:bg-mark group-aria-[current]:text-paper">
                {String(k + 1).padStart(2, "0")}
              </span>
              <span className="text-pretty">{h.text}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
