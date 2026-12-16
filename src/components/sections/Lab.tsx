import Link from "next/link";
import { ViewTransition } from "react";
import { lab, labHref, labLive, labMore, labOpen, labOpenName, labOpenShare, labUrl } from "@/content/lab";
import { builds, getBuild } from "@/lab/registry";
import { LabThumb } from "@/components/lab/LabThumb";

/**
 * The lab as a band of its own, second on the home page: how many
 * experiments there are, as a numeral, one sentence (which says how they
 * were made), three of them as stills, and five more by name, each opening
 * its page in the lab (/lab). It is set on the night paper in either light
 * (globals.css, .lab-band), like the Lab tile on the first screen.
 *
 * A server component: the count and the five titles are read from the
 * registry here, so only the words reach the page, not the registry. Until
 * the featured experiments are built (`labLive`) the band is not on the
 * page at all.
 */
export function Lab() {
  if (!labLive) return null;
  const count = builds.length;
  const more = labMore.map((slug) => getBuild(slug)).filter((b) => b !== undefined);
  return (
    <section id="lab" aria-labelledby="lab-title" data-spec="Lab" className="lab-band">
      <div className="wrap">
        <div className="lab-band-head grid-12">
          <h2 id="lab-title" className="lab-band-title t-title" data-spec-type="Newsreader">
            Lab
          </h2>
          {/* the link to the whole lab says it in words; this is the number, drawn */}
          <p data-lab-count aria-hidden="true" className="lab-count">
            {count}
          </p>
          <p className="lab-band-lede t-lede">
            Each experiment is one idea, working, with a page on how it works. All were{" "}
            <Link href="/lab#lab-made" className="link-draw">
              built by AI coding agents from a written plan
            </Link>
            , then checked by a second agent and by tests.
          </p>
          {/* last in reading order; from sm it stands at the head's right */}
          <Link href={labUrl} className="lab-band-all t-meta link-draw">
            All {count} experiments →
          </Link>
        </div>

        <ol className="lab-stills">
          {lab.map((e) => (
            <li key={e.slug}>
              {/* opened from here, the still grows into its page's stage */}
              <Link href={labHref(e.slug)} transitionTypes={[labOpen]} className="lab-still group">
                <ViewTransition name={labOpenName(e.slug)} share={labOpenShare} default="none">
                  <LabThumb slug={e.slug} theme="night" sizes="(min-width: 768px) min(30vw, 28rem), calc(100vw - 2.5rem)" />
                </ViewTransition>
                <span className="lab-still-cap">
                  <span className="lab-still-title">{e.title}</span>
                  <span aria-hidden="true" className="t-meta text-ink-3">
                    {e.index}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ol>

        <ul className="lab-more t-meta">
          {more.map((b) => (
            <li key={b.slug}>
              <Link href={labHref(b.slug)} className="link-draw">
                {b.title}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
