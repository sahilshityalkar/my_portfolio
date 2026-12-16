import { printUrl } from "@/lib/url";
import Link from "next/link";
import Image from "next/image";
import { work } from "@/content/work";
import { profile } from "@/content/profile";
import { T, plain } from "@/components/Draftable";
import { CaseVisual } from "@/components/CaseVisual";
import { SectionHead } from "@/components/SectionHead";
import { ProofLine } from "@/components/ProofLine";
import { DotList } from "@/components/DotList";

/**
 * The case whose drawing lives on the first screen from lg: the Work tile
 * shows its plate with the As built lens (hero/Tiles.tsx), and its card here
 * shows the product screenshot instead, so nothing is shown twice. Both read
 * it from here, so they cannot disagree: it needs a screenshot to stand in
 * for the plate (`image.detail`), which also gives As built its picture.
 */
export const heroCase = work.find((c) => c.image?.detail);

/** "1 independent · 2 at Clyra", counted from work.ts. */
function Tally() {
  const counts = new Map<string, number>();
  for (const c of work) counts.set(c.at ?? "", (counts.get(c.at ?? "") ?? 0) + 1);
  const parts = [...counts].map(([at, n]) => (at ? `${n} at ${at}` : `${n} independent`));
  return <DotList items={parts} align="end-md" />;
}

/**
 * Three cards: a picture, the title, one line, a small year and role line,
 * and one link. From lg they stand in one row (ReplyAI a little wider) with
 * their pictures at one height; below lg they stack (globals.css, .case-card).
 *
 * The card's one link is its "Read the..." line, and it covers the whole card
 * (its ::after), so nothing interactive nests in another. The plate is a
 * direct child of the card, so As built's hover lens (which listens on the
 * plate's parent) still opens with the pointer over the link; the As built
 * toggle sits above the link.
 *
 * The rest of what the printed résumé carries for the shipped case stays in
 * the page for paper only: the numeral and year line, the decisions, the
 * role and stack, and the Live site and Source links. The Clyra cards do not
 * print (Experience carries that work on paper).
 */
export function Work() {
  return (
    <section id="work" aria-labelledby="work-title" data-spec="Work" data-measure-yield className="wrap pb-16 pt-10 sm:pb-24 sm:pt-12 lg:pt-8">
      <SectionHead id="work-title" title="Selected work" aside={<span className="print:hidden"><Tally /></span>} size="primary" />
      <ol className="case-cards mt-8 sm:mt-12">
        {work.map((c, i) => {
          const href = `/work/${c.slug}`;
          const external = c.image ? c.links.filter((l): l is { label: string; href: string } => !!l.href) : [];
          const shot = c === heroCase && c.image?.detail ? c.image.detail : undefined;
          const printPoints = c.image ? c.sections.find((x) => x.points?.length)?.points : undefined;
          const titleId = `case-${c.slug}`;
          const ctaId = `case-${c.slug}-cta`;
          return (
            <li
              key={c.slug}
              data-reveal
              data-spec={`Case ${c.index}`}
              // on paper the Clyra work is the Experience entry; a card here would repeat it
              data-compact={!c.image || undefined}
              data-shot={shot ? "" : undefined}
              className="case-card"
            >
              {/* below lg the hero case keeps its plate with As built here (the
                  tiles are compact there); from lg the screenshot stands in */}
              <CaseVisual c={c} seed={i + 3} asBuilt={c.image} />
              {shot ? (
                <div className="case-shot case-pic">
                  {/* filled into an inset box: the plates set the row's height */}
                  <div className="absolute inset-4">
                    <Image src={shot.src} alt={shot.alt} fill sizes="(min-width: 1440px) 470px, 33vw" className="object-contain" />
                  </div>
                </div>
              ) : null}
              <div className="case-text">
                <p className="t-meta hidden gap-3 text-ink-3 print:flex">
                  <span className="text-mark">{c.index}</span>
                  <T v={c.year} />
                </p>
                <h3 id={titleId} className="case-title t-title text-balance" data-spec-type="Newsreader">
                  <T v={c.title} />
                </h3>
                <T as="p" v={c.kicker} className="case-kicker text-pretty text-ink-2" />
                {c.proof ? <ProofLine proof={c.proof} className="mt-4" /> : null}
                {/* the shipped case's decisions: on paper only, where the résumé
                    is forwarded to people who never open the site (the
                    engineering ones, so the job still leads page one) */}
                {printPoints?.length ? (
                  <ul className="hidden print:block">
                    {printPoints.slice(1).map((pt) => (
                      <li key={pt.lead}>
                        <span className="t-meta text-mark">{pt.lead}:</span> {pt.text}
                      </li>
                    ))}
                  </ul>
                ) : null}
                <dl className="t-meta hidden grid-cols-[6rem_1fr] gap-y-1.5 border-t border-rule pt-4 print:grid">
                  <dt className="text-ink-3">Role</dt>
                  <T as="dd" v={c.role} className="normal-case" />
                  <dt className="text-ink-3">Stack</dt>
                  <T as="dd" v={c.stackShort ?? c.stack} className="normal-case" />
                </dl>
                <p className="case-meta t-meta text-ink-3 print:hidden">
                  <DotList items={[plain(c.year), plain(c.role)].filter(Boolean)} />
                </p>
                <p className="case-links t-meta mt-3 flex flex-wrap items-baseline gap-x-5 gap-y-2 text-ink">
                  <span className="case-cta font-serif text-[1.0625rem] normal-case tracking-normal">
                    {/* a compact row's page is a short overview until its facts
                        arrive: the link says so rather than promising a study */}
                    <Link
                      href={href}
                      id={ctaId}
                      aria-labelledby={`${ctaId} ${titleId}`}
                      data-print={printUrl("Case study", `${profile.siteUrl}${href}`, { wrap: false })}
                      className="case-link link-draw"
                    >
                      {c.image ? "Read the case study" : "Read the overview"}
                    </Link>{" "}
                    <span aria-hidden="true" className="case-arrow">
                      →
                    </span>
                  </span>
                  {external.map((l) => (
                    <a key={l.label} href={l.href} data-print={printUrl(l.label, l.href, { wrap: false })} target="_blank" rel="noreferrer" className="hidden print:inline">
                      {l.label}
                    </a>
                  ))}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
