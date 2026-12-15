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

/** "1 independent · 2 at Clyra", counted from work.ts. */
function Tally() {
  const counts = new Map<string, number>();
  for (const c of work) counts.set(c.at ?? "", (counts.get(c.at ?? "") ?? 0) + 1);
  const parts = [...counts].map(([at, n]) => (at ? `${n} at ${at}` : `${n} independent`));
  return <DotList items={parts} align="end-md" />;
}

/**
 * No interactive element nests inside another: the plate is covered by a
 * pointer-only link (hidden from the accessibility tree and the tab order),
 * the title is the accessible link, and the AS BUILT toggle sits above both.
 *
 * A case with a shipped product gets the full plate and leads. A case without
 * one is a compact row: its drawing at index-card size (beside it on large
 * screens, small above it on phones),
 * the story on the left, the facts on the right. The children keep one order,
 * so the print layout (globals.css) treats both the same.
 */
export function Work() {
  return (
    <section id="work" aria-labelledby="work-title" data-spec="Work" data-measure-yield className="wrap pb-12 pt-10 sm:pb-16 sm:pt-12 lg:pt-8">
      <SectionHead id="work-title" title="Selected work" aside={<span className="print:hidden"><Tally /></span>} size="primary" />
      <ol className="mt-8 sm:mt-12">
        {work.map((c, i) => {
          const href = `/work/${c.slug}`;
          const external = c.image ? c.links.filter((l): l is { label: string; href: string } => !!l.href) : [];
          const compact = !c.image;
          // a full case before it needs the larger gap; compact rows sit close
          const afterFull = !!work[i - 1]?.image;
          const printPoints = c.image ? c.sections.find((x) => x.points?.length)?.points : undefined;
          // a compact row sits on the page grid: from md its drawing stands
          // beside its text; from lg the facts start on the same column line
          // as case I's (9), and the story fills the columns before
          const story = compact ? "lg:col-span-5" : "";
          const facts = compact ? "lg:col-span-4 lg:col-start-6" : "";
          return (
            <li
              key={c.slug}
              data-reveal
              data-spec={`Case ${c.index}`}
              // on paper the Clyra work is the Experience entry; a card here would repeat it
              data-compact={compact || undefined}
              className={`grid-12 group items-start ${
                compact
                  ? `gap-y-4 border-t border-rule pt-6 ${afterFull ? "mt-12 sm:mt-20" : "mt-8 sm:mt-10"}`
                  : `gap-y-6 ${i ? "mt-12 sm:mt-20" : ""}`
              }`}
            >
              <div
                data-plate-col
                className={
                  compact ? "col-span-12 sm:max-w-[15rem] md:col-span-4 md:max-w-none lg:col-span-3 [&_figcaption]:hidden" /* at card size the numeral names it; on a phone the drawing spans the column, like case I's */ : `col-span-12 lg:col-span-7 ${i % 2 ? "lg:order-2 lg:col-start-6" : ""}`
                }
              >
                {/* from lg Plate I is on the first screen (the Work tile), so
                    here the case shows the product itself; below lg the
                    tiles are compact and the plate stays here */}
                <div className={`relative ${c.image?.detail ? "lg:hidden" : ""}`}>
                  <CaseVisual c={c} seed={i + 3} asBuilt={c.image} />
                  <Link href={href} aria-hidden="true" tabIndex={-1} className="absolute inset-0 z-10" />
                </div>
                {c.image?.detail ? (
                  <div className="case-shot relative hidden bg-paper-2 p-4 lg:block">
                    <Image
                      src={c.image.detail.src}
                      alt={c.image.detail.alt}
                      width={c.image.detail.width}
                      height={c.image.detail.height}
                      sizes="(min-width: 1440px) 760px, 56vw"
                      className="block h-auto w-full"
                    />
                    <Link href={href} aria-hidden="true" tabIndex={-1} className="absolute inset-0 z-10" />
                  </div>
                ) : null}
                {c.image ? (
                  <p className={`t-meta mt-3 grid normal-case text-ink-3 ${c.image.detail ? "lg:hidden" : ""}`}>
                    {/* the caption names what is showing (AsBuilt sets
                        data-asbuilt); both versions share one grid cell, so
                        the swap never changes its height */}
                    <span className="col-start-1 row-start-1 [[data-asbuilt]_&]:invisible">
                      Plate {c.index}: the drawing.
                      {/* the toggle needs JS, so the instruction does too; same
                          pointer swap as the inspect hint */}
                      <span className="hidden [.js_&]:inline">
                        {" "}
                        <span className="hidden [@media(pointer:fine)]:inline">
                          Hover it, or press As built, to see the live product’s public page.
                        </span>
                        <span className="[@media(pointer:fine)]:hidden">Tap As built to see the live product’s public page.</span>
                      </span>
                    </span>
                    <span className="invisible col-start-1 row-start-1 [[data-asbuilt]_&]:visible">
                      Plate {c.index}, as built: the live product’s public page.
                    </span>
                  </p>
                ) : null}
              </div>
              <div
                className={
                  compact
                    ? "col-span-12 md:col-span-8 md:col-start-5 lg:grid lg:grid-cols-subgrid lg:col-span-9 lg:col-start-4"
                    : /* beside its plate from lg; on a tablet below it, its words at a reading
                       width and its rules to the edge, level with the rows below */ `col-span-12 lg:col-span-4 lg:pt-2 ${i % 2 ? "lg:order-1 lg:col-start-1" : "lg:col-start-9"}`
                }
              >
                <p className={`t-meta flex gap-3 text-ink-3 ${story}`}>
                  <span className="text-mark">{c.index}</span>
                  <T v={c.year} />
                </p>
                <h3
                  className={`t-title mt-3 max-w-[40rem] text-balance ${story} ${
                    compact ? "text-[clamp(1.85rem,3.2vw,2.75rem)]" : "text-[clamp(2.2rem,4.2vw,3.25rem)]"
                  }`}
                  data-spec-type="Newsreader"
                >
                  <Link href={href} aria-label={`Case study ${c.index}: ${plain(c.title, "in preparation")}`}>
                    <T v={c.title} />
                  </Link>
                </h3>
                <T as="p" v={c.kicker} className={`mt-4 max-w-[38ch] text-pretty text-ink-2 ${story}`} />
                {c.proof ? <ProofLine proof={c.proof} className={`mt-4 max-w-[40rem] ${story}`} /> : null}
                {/* on paper only: the résumé is forwarded to people who never
                    open the site, so the shipped case carries its decisions:
                    the engineering ones, so the job still leads page one */}
                {/* the case's decisions: on paper always, and on screens wide
                    enough (xl) that the plate beside it would otherwise stand
                    over empty paper */}
                {printPoints?.length ? (
                  <ul className="hidden print:block xl:mt-6 xl:block xl:space-y-3 xl:border-t xl:border-rule xl:pt-4">
                    {printPoints.slice(1).map((pt) => (
                      <li key={pt.lead} className="xl:max-w-[44ch] xl:text-[0.9375rem] xl:leading-snug xl:text-ink-2">
                        <span className="t-meta text-mark xl:mb-1 xl:block">
                          {pt.lead}
                          <span className="xl:hidden">:</span>
                        </span>{" "}
                        {pt.text}
                      </li>
                    ))}
                  </ul>
                ) : null}
                <dl
                  className={`t-meta mt-6 grid grid-cols-[6rem_1fr] gap-y-1.5 border-t border-rule pt-4 ${
                    compact ? `${facts} lg:row-span-2 lg:row-start-1 lg:mt-1 lg:content-start lg:border-t-0 lg:pt-0` : ""
                  }`}
                >
                  <dt className="text-ink-3">Role</dt>
                  <T as="dd" v={c.role} className="normal-case" />
                  <dt className="text-ink-3">Stack</dt>
                  <T as="dd" v={c.stackShort ?? c.stack} className="normal-case" />
                </dl>
                <p className={`case-links t-meta mt-6 flex flex-wrap items-baseline gap-x-5 gap-y-2 text-ink ${compact ? `${facts} lg:row-start-3 lg:mt-4` : ""}`}>
                  {/* the row's call to action, in the reading face at reading
                      size: the links beside it are references, set as metadata */}
                  {/* in the narrow column between lg and xl the call to action takes its own
                      line, so the references share the next rather than one dropping alone */}
                  <span className={`case-cta font-serif text-[1.0625rem] normal-case tracking-normal ${compact ? "" : "lg:max-xl:basis-full"}`}>
                    {/* the title above is this card's one keyboard stop; this
                        is the same page, for the pointer and for voice control */}
                    {/* a compact row's page is a short overview until its facts
                        arrive: the link says so rather than promising a study */}
                    <Link href={href} tabIndex={-1} data-print={printUrl("Case study", `${profile.siteUrl}${href}`, { wrap: false })} className="link-draw">
                      {compact ? "Read the overview" : "Read the case study"}
                    </Link>{" "}
                    <span aria-hidden="true">→</span>
                  </span>
                  {external.map((l) => (
                    <a key={l.label} href={l.href} data-print={printUrl(l.label, l.href, { wrap: false })} target="_blank" rel="noreferrer" className="link-draw text-ink-2 hover:text-ink">
                      {l.label}
                      <span aria-hidden="true" className="ml-1 text-ink-3">
                        ↗
                      </span>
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
