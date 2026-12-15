import Link from "next/link";
import { lab, labHref, labLive, labUrl } from "@/content/lab";
import { builds } from "@/lab/registry";
import type { Experiment } from "@/content/types";
import { LabPreview } from "@/components/LabPreview";
import { SectionHead } from "@/components/SectionHead";
import { sheet } from "@/content/sections";

/**
 * Three featured experiments as one compact list, each opening its page in
 * the lab (/lab). Until the featured ones are built (`labLive`) the section
 * is not on the page at all, and the sheet numbers close up around it
 * (content/sections.ts).
 */
export function Lab() {
  if (!labLive) return null;
  const featured = lab.slice(0, 3);
  return (
    <section id="lab" aria-labelledby="lab-title" data-spec="Lab" className="wrap py-12 sm:py-16">
      <SectionHead
        n={sheet("lab")}
        id="lab-title"
        title="Lab"
        aside={
          <Link href={labUrl} className="link-draw">
            All {builds.length} experiments →
          </Link>
        }
      />

      <div className="grid-12 mt-6 gap-y-6 sm:mt-10">
        <p className="col-span-12 max-w-[46ch] text-ink-2 lg:col-span-3" data-reveal>
          Each experiment is one idea, working, with a page on how it works. The three here are the interface a product
          team ships every day; the other {builds.length - featured.length} cover browser APIs, type, motion and rendering. All were{" "}
          <Link href="/lab#lab-made" className="link-draw">
            built by AI coding agents from a written plan
          </Link>
          , then checked by a second agent and by tests.
        </p>

        <ol className="col-span-12 border-t border-rule lg:col-span-9">
          {featured.map((e, i) => (
            <li
              key={e.slug}
              data-reveal
              data-spec={`Experiment ${e.index}`}
              className="border-b border-rule py-4"
              style={{ ["--i" as string]: i }}
            >
              <Link href={labHref(e.slug)} className="group block" aria-labelledby={`lab-${e.slug}-t`} aria-describedby={`lab-${e.slug}-s`}>
                <Entry e={e} />
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/**
 * One row: a small still of the experiment, what it is, and where it opens.
 * On a phone the still would leave the words a narrow column, so the row is
 * words only, led by the experiment's number.
 */
function Entry({ e }: { e: Experiment }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-4 sm:grid-cols-[9rem_minmax(0,1fr)_auto] sm:gap-x-6">
      <figure className="relative hidden aspect-[4/3] overflow-hidden border border-rule bg-paper-2 transition-colors group-hover:border-(--rule-strong) sm:block">
        <LabPreview kind={e.preview} />
        <figcaption className="t-meta absolute left-1 top-1 bg-paper-2 px-1 text-[10px] text-mark">{e.index}</figcaption>
      </figure>
      <div>
        <h3 id={`lab-${e.slug}-t`} className="font-serif text-[1.45rem] leading-tight tracking-[-0.015em] text-ink">
          <span aria-hidden="true" className="t-meta mr-3 align-[0.3em] text-mark sm:hidden">
            {e.index}
          </span>
          {e.title}
        </h3>
        <p id={`lab-${e.slug}-s`} className="mt-1 max-w-[52ch] text-ink-2 [overflow-wrap:anywhere]">{e.summary}</p>
        <p className="t-meta mt-2 text-ink-3">{e.tech}</p>
      </div>
      <div className="t-meta mt-3 sm:col-start-3 sm:mt-1.5 sm:text-right">
        <span aria-hidden="true" className="text-ink-3 transition-colors group-hover:text-ink">
          Open →
        </span>
      </div>
    </div>
  );
}
