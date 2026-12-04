import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { inReadingOrder, labAnchor, type LabMeta } from "@/lab/types";
import { builds } from "@/lab/registry";
import { links, profile } from "@/content/profile";
import { JsonLd } from "@/lib/jsonld";

/** Every experiment's page metadata, from its meta.ts. */
export function labMetadata(m: LabMeta): Metadata {
  const title = `${m.title} · Lab ${m.index}`;
  const path = `/lab/${m.slug}`;
  // openGraph and twitter replace the root's whole objects (metadata merges
  // shallowly); the card itself is the folder's opengraph-image.tsx
  return {
    title,
    description: m.summary,
    alternates: { canonical: path },
    openGraph: { type: "article", url: path, siteName: profile.name, title: `${title} · ${profile.name}`, description: m.summary, locale: "en_IN" },
    twitter: { card: "summary_large_image", title: `${title} · ${profile.name}`, description: m.summary, creator: "@SK_sahil05" },
  };
}

const sourceHref = (slug: string) => (links.source ? `${links.source}/tree/main/src/app/lab/${slug}` : null);

/**
 * One experiment, set like a drawing sheet: its number and title, what you
 * can do with it, the stage, then how it works and what it is made of.
 */
export function LabPage({ meta, children }: { meta: LabMeta; children: ReactNode }) {
  // prev and next walk the lab in the order the index lists it
  const order = inReadingOrder(builds);
  const i = order.findIndex((b) => b.slug === meta.slug);
  const prev = i > 0 ? order[i - 1] : undefined;
  const next = i >= 0 && i < order.length - 1 ? order[i + 1] : undefined;
  const source = sourceHref(meta.slug);

  return (
    <article data-spec={`Experiment ${meta.index}`} className="wrap pb-20 pt-[calc(var(--header-h)+3rem)]">
      <JsonLd
        data={{
          "@type": "CreativeWork",
          name: meta.title,
          description: meta.summary,
          url: `${profile.siteUrl}/lab/${meta.slug}`,
          dateCreated: meta.added,
          // no author: who made the lab is the owner's to state (PLACEHOLDERS.md)
          isPartOf: { "@type": "WebSite", name: profile.name, url: profile.siteUrl },
        }}
      />
      <nav aria-label="Breadcrumb" className="t-meta flex flex-wrap gap-x-3 text-ink-3">
        <Link href="/lab" className="link-draw hover:text-ink">
          ← Lab
        </Link>
        <span aria-hidden="true">/</span>
        <Link href={`/lab#${labAnchor(meta.category)}`} className="link-draw hover:text-ink">
          {meta.category}
        </Link>
      </nav>

      <header className="mt-8">
        <p className="t-meta text-mark">No. {meta.index}</p>
        <h1 className="t-title mt-3 text-balance">{meta.title}</h1>
        <p className="t-lede mt-5 max-w-[46ch] text-pretty text-ink-2">{meta.summary}</p>
      </header>

      <section aria-label={`${meta.title}: the experiment`} className="mt-10">
        {/* only with scripting off: the .js class can also be lifted by the boot
            script's failsafe while a slow chunk loads, and the stage must stay */}
        <noscript>
          <style>{"[data-lab-stage]{display:none}"}</style>
          <p className="t-meta border border-rule bg-paper-2 p-6 text-ink-3">
            This experiment runs in the browser and needs JavaScript.
          </p>
        </noscript>
        <div data-lab-stage="">{children}</div>
      </section>

      <div className="grid-12 mt-14 gap-y-10 border-t border-rule pt-10">
        <section aria-labelledby="how" className="col-span-12 lg:col-span-7">
          <h2 id="how" className="t-meta text-ink-3">
            How it works
          </h2>
          <div className="mt-4 max-w-[62ch] space-y-4 text-[1.0625rem] leading-relaxed text-ink-2">
            {meta.notes.map((n) => (
              <p key={n} className="text-pretty">
                {n}
              </p>
            ))}
          </div>
        </section>

        <dl className="col-span-12 grid content-start gap-y-5 lg:col-span-4 lg:col-start-9">
          <div>
            <dt className="t-meta text-ink-3">Made with</dt>
            <dd className="t-mono mt-1.5 text-ink">{meta.tech}</dd>
          </div>
          {meta.controls?.length ? (
            <div>
              <dt className="t-meta text-ink-3">Controls</dt>
              <dd className="mt-1.5">
                <ul className="t-mono space-y-1 text-ink">
                  {meta.controls.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </dd>
            </div>
          ) : null}
          <div>
            <dt className="t-meta text-ink-3">Added</dt>
            <dd className="t-mono mt-1.5 text-ink">
              <time dateTime={meta.added}>{formatAdded(meta.added)}</time>
            </dd>
          </div>
          {source ? (
            <div>
              <dt className="t-meta text-ink-3">Source</dt>
              <dd className="t-mono mt-1.5">
                <a href={source} className="link-draw text-ink" target="_blank" rel="noreferrer">
                  src/app/lab/{meta.slug} ↗
                </a>
              </dd>
            </div>
          ) : null}
        </dl>
      </div>

      <nav aria-label="More experiments" className="mt-16 grid grid-cols-2 gap-6 border-t border-rule pt-6">
        <div>
          {prev ? (
            <Link href={`/lab/${prev.slug}`} className="group block">
              <span className="t-meta text-ink-3">← {prev.index}</span>
              <span className="mt-1 block font-serif text-xl leading-tight text-ink group-hover:text-mark">{prev.title}</span>
            </Link>
          ) : null}
        </div>
        <div className="text-right">
          {next ? (
            <Link href={`/lab/${next.slug}`} className="group block">
              <span className="t-meta text-ink-3">{next.index} →</span>
              <span className="mt-1 block font-serif text-xl leading-tight text-ink group-hover:text-mark">{next.title}</span>
            </Link>
          ) : null}
        </div>
      </nav>
    </article>
  );
}

export function formatAdded(iso: string) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
