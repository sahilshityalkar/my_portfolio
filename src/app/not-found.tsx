import type { Metadata } from "next";
import Link from "next/link";
import { T } from "@/components/Draftable";
import { work } from "@/content/work";
import { posts } from "@/content/writing";
import { builds } from "@/lab/registry";

// Next marks a 404 noindex itself; this page only needs its own words and no
// canonical (it would otherwise inherit the home page's)
export const metadata: Metadata = {
  title: "Page not found",
  description: "This page is not part of the portfolio of Sahil Shityalkar.",
  alternates: { canonical: null },
  openGraph: null,
  twitter: null,
};

export default function NotFound() {
  return (
    <div data-not-found className="wrap min-h-[85svh] pb-4 pt-[calc(var(--header-h)+clamp(2rem,10vh,7rem))]">
      <p className="t-meta text-mark">404</p>
      <h1 className="t-display mt-6 hyphens-manual" data-spec-type="Newsreader">
        Page not <span className="italic pl-[0.1em]">found.</span>
      </h1>
      <p className="t-lede mt-8 max-w-[34ch] text-balance text-ink-2">The address may be mistyped, or the page has moved.</p>
      <p className="t-meta mt-10">
        <Link href="/" className="link-draw">
          ← Back to the home page
        </Link>
      </p>
      {/* a way on, for whoever followed an old link here. The page reads from the
          top, so the list settling as fonts load moves nothing above it */}
      <nav aria-label="Elsewhere on the site" className="mt-12 border-t border-rule pt-4">
        <p className="t-meta text-ink-3">Where things are</p>
        <ul className="mt-2 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
          {work.map((c) => (
            <li key={c.slug} className="border-b border-rule">
              <Link href={`/work/${c.slug}`} className="group grid grid-cols-[3rem_minmax(0,1fr)] items-baseline gap-3 py-3">
                <span className="t-meta text-mark">{c.index}</span>
                <span className="font-serif text-[1.25rem] leading-tight transition-colors group-hover:text-mark">
                  <T v={c.title} />
                </span>
              </Link>
            </li>
          ))}
          <li className="border-b border-rule">
            <Link href={`/writing/${posts[0]!.slug}`} className="group grid grid-cols-[3rem_minmax(0,1fr)] items-baseline gap-3 py-3">
              <span className="t-meta text-ink-3">Latest</span>
              <span className="font-serif text-[1.25rem] leading-tight transition-colors group-hover:text-mark">{posts[0]!.title}</span>
            </Link>
          </li>
          <li className="border-b border-rule">
            <Link href="/writing" className="group grid grid-cols-[3rem_minmax(0,1fr)] items-baseline gap-3 py-3">
              <span aria-hidden="true" />
              <span className="font-serif text-[1.25rem] leading-tight transition-colors group-hover:text-mark">
                All notes <span className="t-meta text-ink-3">{posts.length}</span>
              </span>
            </Link>
          </li>
          <li className="border-b border-rule">
            <Link href="/lab" className="group grid grid-cols-[3rem_minmax(0,1fr)] items-baseline gap-3 py-3">
              <span aria-hidden="true" />
              <span className="font-serif text-[1.25rem] leading-tight transition-colors group-hover:text-mark">
                The lab <span className="t-meta text-ink-3">{builds.length} experiments</span>
              </span>
            </Link>
          </li>
        </ul>
      </nav>
    </div>
  );
}
