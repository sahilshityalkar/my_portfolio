import Link from "next/link";
import { profile } from "@/content/profile";
import { shortUrl } from "@/lib/url";
import { about } from "@/content/about";
import { T } from "@/components/Draftable";
import { SectionHead } from "@/components/SectionHead";
import { sheet } from "@/content/sections";

/**
 * The shared compact head, then the lede, then what I bring as one row of three.
 */
const site = shortUrl(profile.siteUrl);

export function About() {
  const [lede, ...rest] = about.paragraphs;
  return (
    <section id="about" aria-labelledby="about-title" data-spec="About" className="wrap py-12 sm:py-16">
      <SectionHead n={sheet("about")} id="about-title" title="About" />
      <div className="grid-12 mt-6 gap-y-6 sm:mt-10">
        {lede ? (
          <div className="col-span-12 md:col-span-8 lg:col-span-6 lg:col-start-4" data-reveal>
            <p className="t-lede text-pretty">
              <T v={lede} /> <T v={about.screenCoda} className="print:hidden" />
            </p>
          </div>
        ) : null}
        {rest.map((p, i) => (
          <div key={i} className="col-span-12 md:col-span-4 md:self-end lg:col-span-3 lg:col-start-10" data-reveal style={{ ["--i" as string]: i + 1 }}>
            <T as="p" v={p} className="max-w-[46ch] text-ink-2" />
          </div>
        ))}
      </div>

      <div className="mt-12 sm:mt-16" data-reveal>
        <h3 className="t-meta text-ink-3">What I bring</h3>
        <ul className="mt-4 grid gap-x-[clamp(0.75rem,1.6vw,1.5rem)] lg:grid-cols-3">
          {about.capabilities.map((c) => (
            // three rows shared across the cards (subgrid): titles, bodies and
            // proofs each line up, however long a body runs
            <li key={c.title} data-spec="Capability" className="flex flex-col border-t border-rule pb-6 pt-4 lg:row-span-3 lg:grid lg:grid-rows-subgrid lg:gap-y-0 lg:pb-0">
              <h4 className="text-[1.2rem] leading-snug text-ink">{c.title}</h4>
              <T as="p" v={c.body} className="mt-1.5 max-w-[44ch] text-ink-2" />
              {/* a proof that runs to two lines hangs under itself, not under the label */}
              <p className="t-meta mt-3 flex items-baseline gap-x-[1em] normal-case text-ink-3 lg:mt-0 lg:pt-4">
                <span className="shrink-0 uppercase text-mark">Proof</span>
                {c.printProof ? (
                  // the address breaks only after the domain, never at a hyphen;
                  // a link, so the PDF résumé can open it (data-proof: the print
                  // styles do not write its address out a second time)
                  <a href={c.href} data-proof className="hidden min-w-0 hyphens-none print:inline">
                    {c.printProof}, {site}
                    <wbr />
                    {c.printPath ?? c.href?.split("#")[0]}
                  </a>
                ) : null}
                {c.href?.startsWith("#") ? (
                  <a href={c.href} className={`link-draw text-ink ${c.printProof ? "print:hidden" : ""}`}>
                    {c.proof}
                  </a>
                ) : c.href ? (
                  <Link href={c.href} className={`link-draw text-ink ${c.printProof ? "print:hidden" : ""}`}>
                    {c.proof}
                  </Link>
                ) : (
                  c.proof
                )}
              </p>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-12 border-t border-(--rule-strong) pt-5 sm:mt-16" data-reveal>
        {/* "Skills" on paper: the word a résumé parser looks for */}
        <h3 className="t-meta text-ink-3">
          <span className="print:hidden">Toolkit</span>
          <span className="hidden print:inline">Skills</span>
        </h3>
        <dl className="mt-6 grid gap-x-[clamp(0.75rem,1.6vw,1.5rem)] gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
          {about.toolkit.map((g) => (
            <div key={g.group}>
              <dt className="t-meta text-mark">{g.group}</dt>
              <dd className="mt-2 text-pretty text-ink-2">{g.items.join(", ")}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
