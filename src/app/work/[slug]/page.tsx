import { pageMeta } from "@/lib/social";
import type { Metadata } from "next";
import { Fragment } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { caseDescription, getCase, work } from "@/content/work";
import { T, plain } from "@/components/Draftable";
import { isDraft } from "@/content/types";
import { profile } from "@/content/profile";
import { JsonLd, personId } from "@/lib/jsonld";
import { anchor } from "@/lib/reading";
import { getPost } from "@/content/writing";
import { CaseScreenshot, CaseVisual } from "@/components/CaseVisual";
import { DecisionsPlate } from "@/components/DecisionsPlate";
import { ProofLine } from "@/components/ProofLine";

export const dynamicParams = false;

export function generateStaticParams() {
  return work.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: PageProps<"/work/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const c = getCase(slug);
  if (!c) return {};
  const title = plain(c.title, `Case study ${c.index}`);
  return pageMeta({
    path: `/work/${c.slug}`,
    title,
    shareTitle: `${title} · ${profile.name}`,
    description: caseDescription(c),
    article: {},
    feed: true,
  });
}

export default async function CaseStudy({ params }: PageProps<"/work/[slug]">) {
  const { slug } = await params;
  const c = getCase(slug);
  if (!c) notFound();
  const i = work.indexOf(c);
  const next = work[(i + 1) % work.length]!;
  // a section not written yet is left out, not shown as a placeholder; it
  // appears (and the numbering follows) once its text is in work.ts
  const sections = c.sections.filter((s) => !isDraft(s.body));
  // ReplyAI's decisions have their own drawing, keyed to the list by number
  const decisionsDrawn = c.plate === "replies";
  // a one-word title leaves the top right empty on a wide screen: the facts
  // move up beside it there, set as a column of rows
  const shortTitle = plain(c.title, "").length <= 10;
  const external = c.links.filter((l): l is { label: string; href: string } => !!l.href);

  return (
    <article data-spec="CaseStudy" className="pt-[calc(var(--header-h)+3rem)]">
      <JsonLd
        data={{
          "@graph": [
            {
              "@type": "CreativeWork",
              name: plain(c.title, `Case study ${c.index}`),
              url: `${profile.siteUrl}/work/${c.slug}`,
              author: { "@id": personId },
              // a shipped product (one with a live site) is what the case is about
              ...(c.image && external[0]
                ? { about: { "@type": "SoftwareApplication", name: plain(c.title, ""), url: external[0].href } }
                : {}),
            },
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: "Selected work", item: `${profile.siteUrl}/#work` },
                { "@type": "ListItem", position: 2, name: plain(c.title, `Case study ${c.index}`) },
              ],
            },
          ],
        }}
      />
      <header className="wrap grid-12 gap-y-8" data-spec-grid>
        <nav aria-label="Breadcrumb" className="t-meta col-span-12 flex gap-3 text-ink-3 fade-in">
          <Link href="/#work" className="link-draw hover:text-ink">
            ← Selected work
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-mark">Case {c.index}</span>
        </nav>
        <h1 className={`t-display col-span-12 text-balance ${shortTitle ? "lg:col-span-8" : "lg:col-span-10"}`} data-spec-type="Newsreader">
          <span className="mask-line">
            <span>
              <T v={c.title} />
            </span>
          </span>
        </h1>
        <div className="col-span-12 md:col-span-7 fade-in">
          <T as="p" v={c.kicker} className="t-lede max-w-[40ch] text-pretty" />
          {c.proof ? <ProofLine proof={c.proof} className="mt-5" /> : null}
          {external.length ? (
            <p className="t-meta mt-4 flex flex-wrap gap-x-5 gap-y-2">
              {external.map((l) => (
                <a key={l.label} href={l.href} target="_blank" rel="noreferrer" className="link-draw text-ink">
                  {l.label}
                  <span aria-hidden="true" className="ml-1 text-ink-3">
                    ↗
                  </span>
                </a>
              ))}
            </p>
          ) : null}
        </div>
        <dl
          data-spec="Facts"
          // a ruled column of label and value at every width, as the work rows on
          // the home page set them, so a long role or stack never wraps to nine
          // lines. Every case sheet sets them on the same row, level with the lede
          className={`t-meta col-span-12 grid grid-cols-1 border-t border-rule md:col-span-5 md:col-start-8 md:ml-6 lg:col-span-4 lg:ml-0 lg:col-start-9 fade-in`}
        >
          {(
            [
              ["Year", c.year],
              ["Role", c.role],
              ["Stack", c.stack],
            ] as const
          ).map(([k, v]) => (
            <div
              key={k}
              className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-4 border-b border-rule py-2.5"
            >
              <dt className="text-ink-3">{k}</dt>
              {/* the label is a label, in capitals; the value is content, in sentence case */}
              <T as="dd" v={v} className="normal-case [overflow-wrap:anywhere]" />
            </div>
          ))}
        </dl>
      </header>

      {/* A shipped product opens with the product itself; its drawing follows
          the decisions. Without one, the drawing opens, at a size that leaves
          the text within reach. */}
      {c.image ? (
        // no reveal: it is the largest paint on a phone, so it arrives with the page
        <div className="wrap grid-12 mt-16">
          {/* on the text column, like the plates and the decisions */}
          <div className="col-span-12 lg:col-span-8 lg:col-start-4">
            <CaseScreenshot c={c} />
          </div>
        </div>
      ) : (
        <div className="wrap grid-12 mt-16" data-reveal>
          {/* on the text column, like every other plate */}
          <div className="col-span-12 lg:col-span-8 lg:col-start-4">
            <CaseVisual c={c} seed={i + 3} />
          </div>
        </div>
      )}

      <div className="decisions-scope wrap grid-12 mt-20 gap-y-16 sm:mt-28">
        <T as="p" v={c.summary} className="t-lede col-span-12 md:col-span-8 md:col-start-4" />
        {sections.map((s, n) => (
          <Fragment key={s.heading}>
            <section id={anchor(s.heading)} className="col-span-12 grid grid-cols-subgrid gap-y-4 border-t border-rule pt-5" data-reveal>
              <h2 className="t-meta col-span-12 flex gap-3 md:col-span-3">
                <span className="text-mark">{String(n + 1).padStart(2, "0")}</span>
                {s.heading}
              </h2>
              <T as="p" v={s.body} className="col-span-12 max-w-[31rem] text-pretty text-[1.15rem] text-ink-2 md:col-span-8 md:col-start-4" />
              {s.points?.length ? (
                // the lead takes its own 11rem column, so the list is that much wider
                // than the body: its text keeps the body's measure, not 19rem. From lg
                // the rules run to the figures' edge and the text keeps a 36rem measure
                <dl className="col-span-12 max-w-[31rem] border-t border-rule text-[1.15rem] md:col-span-8 md:col-start-4 sm:max-w-[43rem] lg:max-w-none">
                  {s.points.map((pt, k) => (
                    <div
                      key={pt.lead}
                      data-callout={decisionsDrawn && s.heading === "Decisions" ? k + 1 : undefined}
                      className="decision-row grid gap-x-6 gap-y-1 border-b border-rule py-3 last:border-b-0 lg:grid-cols-[11rem_minmax(0,1fr)]"
                    >
                      <dt className="t-meta flex gap-2 pt-1 text-mark">
                        {/* keyed to the numbers on the drawing below */}
                        {decisionsDrawn && s.heading === "Decisions" ? (
                          <span aria-hidden="true" className="decision-num">
                            {k + 1}
                          </span>
                        ) : null}
                        {pt.lead}
                      </dt>
                      <dd className="max-w-[36rem] text-pretty text-ink-2">
                        {pt.text}
                        {pt.href ? (
                          <>
                            {" "}
                            <a
                              href={pt.href}
                              target="_blank"
                              rel="noreferrer"
                              className="t-meta link-draw whitespace-nowrap text-ink"
                              aria-label={`The code for “${pt.lead}”, on GitHub`}
                            >
                              Code ↗
                            </a>
                          </>
                        ) : null}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : null}
            </section>
            {/* the drawing of the idea, right after the decisions that shaped it */}
            {s.heading === "Decisions" && c.image ? (
              // the drawing sits right under the list it is keyed to, on the same
              // column, so a hovered row and its part of the drawing share a screen
              <div
                className={decisionsDrawn ? "col-span-12 md:col-span-8 md:col-start-4 sm:-mt-8" : "col-span-12 lg:col-span-8 lg:col-start-4"}
                data-reveal
              >
                {decisionsDrawn ? <DecisionsPlate caption={`Plate ${c.index}, the decisions: numbered as listed above`} /> : <CaseVisual c={c} seed={i + 3} />}
              </div>
            ) : null}
          </Fragment>
        ))}
        {/* the longer story, where there is one */}
        {c.notes?.length ? (
          <div className="col-span-12 border-t border-rule pt-5 md:col-span-8 md:col-start-4">
            <p className="t-meta text-ink-3">Read the note</p>
            {c.notes.map((slug) => {
              const post = getPost(slug);
              return post ? (
                <Link key={slug} href={`/writing/${slug}`} className="group mt-2 block">
                  <span className="font-serif text-[1.5rem] leading-snug transition-colors group-hover:text-mark">{post.title} →</span>
                  <span className="mt-1 block max-w-[60ch] text-ink-2">{post.dek}</span>
                </Link>
              ) : null;
            })}
          </div>
        ) : null}
        {/* labelled in the section column like every section above, so the
            page does not end on links that seem to belong to nothing */}
        {external.length ? (
          <section aria-labelledby="case-links" className="col-span-12 grid grid-cols-subgrid gap-y-3 border-t border-rule pt-5">
            <h2 id="case-links" className="t-meta col-span-12 text-ink-3 md:col-span-3">
              Links
            </h2>
            <ul className="t-meta col-span-12 flex flex-wrap gap-x-6 gap-y-2 md:col-span-9 md:col-start-4">
              {external.map((l) => (
                <li key={l.label}>
                  <a href={l.href} className="link-draw" target="_blank" rel="noreferrer">
                    {l.label} ↗
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      <footer className="wrap mt-32">
        <Link href={`/work/${next.slug}`} className="group block border-t border-(--rule-strong) pt-5">
          <span className="t-meta text-ink-3">Next · Case {next.index}</span>
          <span className="t-title mt-3 block transition-transform duration-700 ease-(--ease-out) group-hover:translate-x-2">
            <T v={next.title} /> →
          </span>
        </Link>
      </footer>
    </article>
  );
}
