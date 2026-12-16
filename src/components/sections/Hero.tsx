import { DotList } from "@/components/DotList";
import { shortUrl } from "@/lib/url";
import { profile, links } from "@/content/profile";
import { T, plain } from "@/components/Draftable";
import { draft } from "@/content/types";
import { InspectHint } from "@/components/InspectHint";
import { CapCallout, MeasureCallout } from "@/components/HeroCallouts";
import { Tiles } from "@/components/hero/Tiles";

/**
 * The first screen: the name, one line (the role and the statement), three
 * tiles (Work, Lab, Contact), and on fine pointers one quiet cue for the
 * glass. Nothing else is on screen; what the printed résumé needs from here
 * (since when, the city, the stack, the availability line and the profile
 * links) stays in the page as print-only, so its words do not change.
 */
export function Hero() {
  const [first, ...rest] = profile.name.split(" ");
  const last = rest.join(" ");
  // on paper only: the résumé lists where else to find him (the résumé link
  // would point at the sheet it is printed on)
  const elsewhere = [
    { label: "LinkedIn", href: links.linkedin },
    { label: "GitHub", href: links.github },
    { label: "X", href: links.x },
  ];

  return (
    <section id="intro" aria-labelledby="intro-title" data-spec="Hero" className="hero relative">
      <div className="wrap hero-wrap">
        {/* one line from lg, first name roman and surname italic; below it the
            surname takes a line of its own, set in from the left */}
        <h1 id="intro-title" className="t-display" data-spec-type="Newsreader">
          <span className="mask-line" style={{ ["--i" as string]: 0 }}>
            <span className="ink">
              <span className="relative inline-block">
                {first}
                <CapCallout />
              </span>
            </span>
          </span>
          {last ? (
            <span className="mask-line pl-[12%] italic sm:pl-[16.66%] lg:pl-0" style={{ ["--i" as string]: 1 }}>
              {/* the space sits inside the surname so on paper it is italic, as the surname is */}
              {" "}
              <span className="ink">{last}</span>
            </span>
          ) : null}
        </h1>

        <div className="hero-line grid grid-12 gap-y-3 sm:gap-y-4 print:border-t print:border-rule" data-spec-grid>
          <div data-spec="Role" className="col-span-12 md:col-span-4">
            {/* the recruiter line: who, and at which company */}
            <p className="font-(family-name:--serif-lede) text-[1.125rem] leading-snug text-ink sm:text-[1.1875rem]">
              {profile.role}{" "}
              {/* "at Clyra" stays together when the column is narrow */}
              <span className="whitespace-nowrap">
                <span className="text-ink-2">at</span>{" "}
                {profile.companyUrl ? (
                  <a href={profile.companyUrl} target="_blank" rel="noreferrer" className="link-draw">
                    {profile.company}
                  </a>
                ) : (
                  profile.company
                )}
              </span>
            </p>
            {/* on paper only: since when and where, the stack, availability */}
            <div className="hidden print:block">
              <p className="t-meta mt-2 normal-case text-ink-2">
                <DotList items={[`Since ${profile.since}`, plain(profile.location)]} />
              </p>
              <p className="t-meta mt-1 normal-case text-ink-3">
                <DotList items={plain(profile.focus).split(" · ")} />
              </p>
              <T as="p" v={profile.availabilityShort} className="mt-3 text-balance text-[1.0625rem] leading-snug text-mark" />
            </div>
          </div>

          <p
            data-spec="Statement"
            className="t-lede relative col-span-12 max-w-[18.7em] self-start text-balance md:col-span-8 lg:col-start-5 lg:max-w-[30em]"
          >
            {profile.statement}
            <MeasureCallout />
          </p>

          {/* on paper only: how to reach him */}
          <ul data-spec="Contact" aria-label="Contact and links" className="t-meta col-span-12 hidden flex-wrap gap-x-5 gap-y-2 print:flex">
            {links.email ? (
              <li className="basis-full normal-case tracking-normal">
                <a href={`mailto:${links.email}`} className="text-ink">
                  {links.email}
                </a>
              </li>
            ) : (
              <li>
                <T v={draft("Email")} />
              </li>
            )}
            {elsewhere.map((c) =>
              c.href ? (
                <li key={c.label}>
                  <a href={c.href} data-print={shortUrl(c.href)} className="text-ink" target="_blank" rel="noreferrer">
                    {c.label}
                  </a>
                </li>
              ) : (
                <li key={c.label}>
                  <T v={draft(c.label)} />
                </li>
              ),
            )}
          </ul>
        </div>

        <Tiles />

        {/* the one invitation to the glass, where there is a pointer to use it */}
        <div data-measure-yield className="hero-cue hidden [@media(pointer:fine)]:flex">
          <InspectHint />
        </div>
      </div>
    </section>
  );
}
