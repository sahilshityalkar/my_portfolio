import type { Metadata } from "next";
import Link from "next/link";
import { builds } from "@/lab/registry";
import { categories } from "@/lab/types";
import { profile } from "@/content/profile";
import { JsonLd } from "@/lib/jsonld";
import { labLede } from "./lede";

const description = `Small experiments by ${profile.name} in motion, rendering, sound and layout. Each one is about a single idea and runs on the web platform alone.`;
const shareTitle = `Lab · ${profile.name}`;

export const metadata: Metadata = {
  title: "Lab",
  description,
  alternates: { canonical: "/lab" },
  openGraph: { type: "website", url: "/lab", siteName: profile.name, title: shareTitle, description, locale: "en_IN" },
  twitter: { card: "summary_large_image", title: shareTitle, description, creator: "@SK_sahil05" },
};

export default function LabIndex() {
  const groups = categories
    .map((c) => ({ category: c, items: builds.filter((b) => b.category === c) }))
    .filter((g) => g.items.length);

  return (
    <div className="wrap pb-20 pt-[calc(var(--header-h)+3rem)]">
      <JsonLd
        data={{
          "@type": "CollectionPage",
          name: shareTitle,
          description,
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
        {builds.length} experiments · {groups.length} subjects
      </p>

      {groups.length > 1 ? (
        <nav aria-label="Subjects" className="t-meta mt-10 flex flex-wrap gap-x-5 gap-y-2 text-ink-3">
          {groups.map((g) => (
            <a key={g.category} href={`#${anchor(g.category)}`} className="link-draw hover:text-ink">
              {g.category} <span className="text-ink-3">{g.items.length}</span>
            </a>
          ))}
        </nav>
      ) : null}

      <div className="mt-12 space-y-14">
        {groups.map((g) => (
          <section key={g.category} id={anchor(g.category)} aria-labelledby={`${anchor(g.category)}-title`} className="scroll-mt-[calc(var(--header-h)+1.5rem)]">
            <h2 id={`${anchor(g.category)}-title`} className="t-meta border-b border-(--rule-strong) pb-3 text-ink">
              {g.category}
            </h2>
            <ol>
              {g.items.map((b) => (
                <li key={b.slug} className="border-b border-rule">
                  <Link
                    href={`/lab/${b.slug}`}
                    className="group grid grid-cols-[3rem_minmax(0,1fr)] gap-x-4 py-4 sm:grid-cols-[4rem_minmax(0,1fr)_minmax(0,16rem)] sm:gap-x-6"
                  >
                    <span className="t-meta pt-1.5 text-mark">{b.index}</span>
                    <span>
                      <span className="block font-serif text-[1.35rem] leading-tight tracking-[-0.01em] text-ink transition-colors group-hover:text-mark">
                        {b.title}
                      </span>
                      <span className="mt-1 block max-w-[60ch] text-pretty text-ink-2">{b.summary}</span>
                    </span>
                    <span className="t-meta col-start-2 mt-2 text-ink-3 sm:col-start-3 sm:mt-1.5 sm:text-right">{b.tech}</span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </div>
  );
}

const anchor = (c: string) => c.toLowerCase().replace(/[^a-z]+/g, "-");
