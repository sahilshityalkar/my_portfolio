/**
 * One heading system for every section: a printed rule, the sheet number in
 * the corner under it, and the title, at one size for every section, so the
 * sections read as equals and the items inside them (a case, an employer)
 * step down from it. Work is the page's primary section: its head aligns to
 * the bottom and is printed rather than revealed.
 *
 * The rule and number are printed, not revealed: they are on the page from
 * the first frame, so the next section's rule can peek above the fold. Work's
 * title is printed too (it sits on the first screen at desktop sizes); the
 * other titles and the asides rise in.
 */
export function SectionHead({
  n,
  title,
  id,
  aside,
  size = "compact",
}: {
  n: string;
  title: string;
  id: string;
  aside?: React.ReactNode;
  size?: "primary" | "compact";
}) {
  return (
    <div data-section-head className={`grid-12 gap-y-3 border-t border-(--rule-strong) pt-4 ${size === "primary" ? "items-end gap-y-4" : "items-baseline"}`}>
      {/* the sheet number sits in the corner under the rule, like a drawing's;
          below lg it stands above the title, so both share the left edge with
          the section's text; from lg the title takes column 4, over the
          content column, and the number keeps the intro column */}
      <p className="t-meta col-span-12 self-start text-mark lg:col-span-3 print:hidden">{n}</p>
      <h2
        id={id}
        className="t-title col-span-12 text-[clamp(1.8rem,3vw,2.6rem)] lg:col-span-6"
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
