/**
 * The note's sections where there is no margin to hold them (below 1280 px):
 * a closed "In this note" under the meta row, opened on demand. Plain HTML,
 * so it works without script; the wide-screen list is NoteContents.
 */
export function NoteContentsInline({ headings }: { headings: { text: string; id: string }[] }) {
  return (
    <details className="group mb-10 border-y border-rule xl:hidden print:hidden">
      <summary className="t-meta flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 text-ink-2 hover:text-ink [&::-webkit-details-marker]:hidden">
        <span>
          In this note <span className="text-ink-3">· {headings.length} sections</span>
        </span>
        <span aria-hidden="true" className="text-ink-3 transition-transform group-open:rotate-45">
          +
        </span>
      </summary>
      <nav aria-label="In this note">
        <ol className="border-t border-rule pb-2">
          {headings.map((h, k) => (
            <li key={h.id}>
              <a href={`#${h.id}`} className="group/l flex gap-3 py-2 text-[0.95rem] leading-snug text-ink-2 hover:text-ink">
                <span className="t-meta mt-0.5 text-mark">{String(k + 1).padStart(2, "0")}</span>
                <span className="text-pretty">{h.text}</span>
              </a>
            </li>
          ))}
        </ol>
      </nav>
    </details>
  );
}
