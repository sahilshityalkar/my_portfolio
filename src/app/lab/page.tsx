import { labDescription } from "@/content/descriptions";
import { pageMeta } from "@/lib/social";
import type { Metadata } from "next";
import Link from "next/link";
import { builds } from "@/lab/registry";
import { categories, labAnchor as anchor } from "@/lab/types";
import { profile } from "@/content/profile";
import { JsonLd } from "@/lib/jsonld";
import { labLede } from "./lede";
import { SubjectNav } from "@/components/lab/SubjectNav";


/**
 * A first look for someone with five minutes: the interface work a frontend
 * team does every day, the browser, then layout and rendering. None opens its
 * subject's list, so no card repeats on the screen under this one. Every slug
 * must exist.
 */
const startHere = ["optimistic-ui", "dialog", "event-loop", "blueprint", "kerning", "glass"];

const shareTitle = `Lab · ${profile.name}`;

export const metadata: Metadata = pageMeta({ path: "/lab", title: "Lab", shareTitle, description: labDescription });

export default function LabIndex() {
  const groups = categories
    .map((c) => ({ category: c, items: builds.filter((b) => b.category === c) }))
    .filter((g) => g.items.length);
  const picks = startHere.map((slug) => builds.find((b) => b.slug === slug)).filter((b) => b !== undefined);

  return (
    <div className="wrap pb-20 pt-[calc(var(--header-h)+3rem)]">
      <JsonLd
        data={{
          "@type": "CollectionPage",
          name: shareTitle,
          description: labDescription,
          url: `${profile.siteUrl}/lab`,
          hasPart: builds.map((b) => ({ "@type": "CreativeWork", name: b.title, url: `${profile.siteUrl}/lab/${b.slug}` })),
        }}
      />
      <nav aria-label="Breadcrumb" className="t-meta flex gap-3 text-ink-3">
        <Link href="/#lab" className="link-draw hover:text-ink">
          ← Index
        </Link>
      </nav>
      <h1 className="t-display mt-6" data-spec-type="Newsreader">
        Lab
      </h1>
      <p className="t-lede mt-6 max-w-[42ch] text-pretty text-ink-2">{labLede}</p>
      <p className="t-meta mt-4 text-ink-3">
        {builds.length} experiments · {groups.length} subjects ·{" "}
        <a href="#lab-made" className="link-draw hover:text-ink">
          How these were made
        </a>
      </p>

      {groups.length > 1 ? (
        <SubjectNav subjects={groups.map((g) => ({ anchor: anchor(g.category), label: g.category, count: g.items.length }))} />
      ) : null}

      {picks.length ? (
        <section aria-labelledby="start-title" className="mt-12">
          <h2 id="start-title" className="t-meta border-b border-(--rule-strong) pb-3 text-ink">
            Start here
          </h2>
          <ol className="grid sm:grid-cols-2 sm:gap-x-10 lg:grid-cols-3">
            {picks.map((b) => (
              // equal cells, edge to edge: the outer columns meet the page's
              // edges like the text above, and each column rule is drawn in the
              // middle of its gap rather than as padding inside a card
              <li
                key={b.slug}
                className="relative border-b border-rule before:absolute before:inset-y-0 before:-left-5 before:hidden before:w-px before:bg-rule sm:max-lg:[&:nth-child(even)]:before:block lg:[&:not(:nth-child(3n+1))]:before:block"
              >
                <Link
                  href={`/lab/${b.slug}`}
                  aria-labelledby={`start-${b.slug}-t`}
                  aria-describedby={`start-${b.slug}-s`}
                  className="group flex h-full flex-col gap-2 py-5"
                >
                  <Thumb slug={b.slug} className="mb-2" />
                  <span className="t-meta text-ink-3">
                    <span className="text-mark">{b.index}</span> · {b.category}
                  </span>
                  <span id={`start-${b.slug}-t`} className="font-serif text-[1.5rem] leading-tight tracking-[-0.01em] text-ink transition-colors group-hover:text-mark">
                    {b.title}
                  </span>
                  <span id={`start-${b.slug}-s`} className="text-pretty text-ink-2">{b.summary}</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <div className="mt-10 space-y-14">
        {groups.map((g) => (
          <section key={g.category} id={anchor(g.category)} aria-labelledby={`${anchor(g.category)}-title`} className="scroll-mt-[calc(var(--header-h)+4.5rem)]">
            <h2 id={`${anchor(g.category)}-title`} className="t-meta border-b border-(--rule-strong) pb-3 text-ink">
              {g.category}
            </h2>
            <ol className="grid gap-x-6 sm:grid-cols-2 sm:gap-y-10 sm:pt-6 md:grid-cols-3 xl:grid-cols-4">
              {g.items.map((b) => (
                <li key={b.slug} className="border-b border-rule sm:border-0">
                  <Link
                    href={`/lab/${b.slug}`}
                    aria-labelledby={`${b.slug}-t`}
                    aria-describedby={`${b.slug}-s`}
                    className="group grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-4 py-4 sm:block sm:py-0"
                  >
                    <Thumb slug={b.slug} />
                    <span className="block sm:mt-3">
                      <span className="t-meta block text-mark">{b.index}</span>
                      <span id={`${b.slug}-t`} className="mt-1 block font-serif text-[1.3rem] leading-tight tracking-[-0.01em] text-ink transition-colors group-hover:text-mark">
                        {b.title}
                      </span>
                      {/* the card's own short line; the page has the whole summary */}
                      <span id={`${b.slug}-s`} className="mt-1 block text-pretty text-ink-2 [overflow-wrap:anywhere]">
                        {b.blurb}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>

      {/* on the page grid, like the home page's Education row: the label in the
          first three columns, the text from the fourth */}
      <section aria-labelledby="lab-made" className="grid-12 mt-20 gap-y-3 border-t border-(--rule-strong) pt-6">
        <h2 id="lab-made" className="t-meta col-span-12 text-ink-3 md:col-span-3">
          How these were made
        </h2>
        <p className="col-span-12 max-w-[60ch] text-pretty text-ink-2 md:col-span-9 md:col-start-4">
          With AI coding agents, working from a written plan and a small shared kit. Each experiment was checked by a second
          agent and by automated tests (keyboard use, both themes, phone widths, no console errors) and corrected before it
          went up.
        </p>
      </section>
    </div>
  );
}


/**
 * A still of the experiment, captured from its own stage in both themes
 * (docs/tools/lab-thumbs.cjs). Only the current theme's image is shown, and
 * a hidden lazy image is never fetched. The title beside it names the link,
 * so the image is decorative. Each still is mounted on the same paper mat,
 * inset from the frame, so a capture whose labels run to its edge (and the
 * stages' own differing grounds) still reads as one set of prints.
 */
function Thumb({ slug, className = "" }: { slug: string; className?: string }) {
  return (
    <span
      className={`lab-thumb relative block aspect-[4/3] overflow-hidden border border-rule bg-paper-2 p-[clamp(0.375rem,1.4%,0.625rem)] transition-colors group-hover:border-(--rule-strong) ${className}`}
    >
      {(["day", "night"] as const).map((t) => (
        // eslint-disable-next-line @next/next/no-img-element -- fixed-size stills, already sized and compressed
        <img
          key={t}
          src={`/lab/thumbs/${slug}-${t}.webp`}
          srcSet={`/lab/thumbs/${slug}-${t}.webp 1x, /lab/thumbs/${slug}-${t}@2x.webp 2x`}
          alt=""
          width={480}
          height={360}
          loading="lazy"
          decoding="async"
          data-theme-img={t}
          className="size-full border border-rule object-cover object-left-top"
        />
      ))}
    </span>
  );
}
