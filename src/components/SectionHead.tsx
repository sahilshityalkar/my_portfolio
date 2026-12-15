/**
 * One heading system for every section: a printed rule and the title, at one
 * size for every section, so the sections read as equals and the items inside them (a case, an employer)
 * step down from it. Work is the page's primary section: its head aligns to
 * the bottom and is printed rather than revealed.
 *
 * The rule is printed, not revealed: it is on the page from the first frame,
 * so the next section's rule can peek above the fold. Work's
 * title is printed too (it sits on the first screen at desktop sizes); the
 * other titles and the asides rise in.
 */
export function SectionHead({
  title,
  id,
  aside,
  size = "compact",
}: {
  title: string;
  id: string;
  aside?: React.ReactNode;
  size?: "primary" | "compact";
}) {
  return (
    <div data-section-head className={`grid-12 gap-y-3 border-t border-(--rule-strong) pt-4 ${size === "primary" ? "items-end gap-y-4" : "items-baseline"}`}>
      <h2
        id={id}
        className="t-title col-span-12 text-[clamp(1.8rem,3vw,2.6rem)] lg:col-span-6 lg:col-start-4"
        data-spec-type="Newsreader"
        {...(size === "primary" ? {} : { "data-reveal": "" })}
      >
        {title}
      </h2>
      {aside ? (
        <div className="t-meta col-span-12 text-balance text-ink-3 lg:col-span-3 lg:text-right" data-reveal style={{ ["--i" as string]: 1 }}>
          {aside}
        </div>
      ) : null}
    </div>
  );
}
