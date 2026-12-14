import { DotList } from "@/components/DotList";
import { shortUrl } from "@/lib/url";
import { profile, links } from "@/content/profile";
import { T, plain } from "@/components/Draftable";
import { draft } from "@/content/types";
import { InspectHint } from "@/components/InspectHint";
import { CopyEmail } from "@/components/CopyEmail";
import { CapCallout, MeasureCallout, SheetCallout } from "@/components/HeroCallouts";
import { PrintButton } from "@/components/PrintButton";
import Link from "next/link";
import { work } from "@/content/work";

export function Hero() {
  const [first, ...rest] = profile.name.split(" ");
  const last = rest.join(" ");
  const contact = [
    { label: "Résumé", href: links.resume },
    { label: "LinkedIn", href: links.linkedin },
    { label: "GitHub", href: links.github },
    { label: "X", href: links.x },
  ].filter((c) => c.label !== "Résumé" || c.href);

  return (
    <section
      id="intro"
      aria-labelledby="intro-title"
      data-spec="Hero"
      className="relative flex flex-col pb-6 pt-[calc(var(--header-h)+2.5rem)] md:pb-4 lg:pb-8 lg:pt-[calc(var(--header-h)+2rem)]"
    >
      <div className="wrap grid-12 gap-y-6 sm:gap-y-10 lg:gap-y-[clamp(1.75rem,4.2svh,2.5rem)]" data-spec-grid>
        <p className="t-meta col-span-12 text-ink-3 fade-in print:hidden" style={{ ["--i" as string]: 0 }}>
          Portfolio · updated {profile.updated}
        </p>

        {/* on short, wide screens the name gives up a little size so the Work
            section's rule still peeks above the fold */}
        <div className="relative col-span-12">
          <h1
            id="intro-title"
            className="t-display"
            data-spec-type="Newsreader"
          >
            <span className="mask-line" style={{ ["--i" as string]: 0 }}>
              <span className="ink">
                <span className="relative inline-block">
                  {first}
                  <CapCallout />
                </span>
              </span>
            </span>
            {last ? (
              <span className="mask-line pl-[12%] italic sm:pl-[16.66%] lg:pl-0 lg:pr-[0.093em] lg:text-right" style={{ ["--i" as string]: 1 }}>
                <span className="ink">{last}</span>
              </span>
            ) : null}
          </h1>
          {/* Wide screens: the field left of the surname is where a drawing
              keeps its schedule, so the work is listed there, one line and
              one link per case, on the first screen at every desktop size.
              It hangs a fixed distance under the first name's baseline and
              stays in the flow, so on a short screen it pushes the next row
              down rather than climbing into the name. (The header's Inspect
              button, with its key, is the invitation.) */}
          <div
            data-measure-yield
            className="hero-index relative hidden w-[min(19rem,34%)] lg:block fade-in"
            style={{ ["--i" as string]: 4 }}
          >
            <WorkIndex id="hero-work" rowClassName="py-1 [@media(min-height:860px)]:py-1.5" />
          </div>
        </div>

        <div className="col-span-12 grid grid-cols-subgrid gap-y-4 border-t border-rule pt-5 sm:gap-y-8 sm:pt-6">
          <div
            data-spec="Role"
            className="col-span-12 md:col-span-4 lg:col-span-3"
          >
            {/* the recruiter line: who, at which company, since when, in reading
                size and full ink; the details stay in the drafting hand below */}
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
            <p className="t-meta mt-2 normal-case text-ink-2">
              <span className="whitespace-nowrap">Since {profile.since}</span> ·{" "}
              <span className="whitespace-nowrap"><T v={profile.location} /></span>
            </p>
            {/* the stack: a line breaks between items, never beside a dot */}
            <p className="t-meta mt-1 normal-case text-ink-3">
              <DotList items={plain(profile.focus).split(" · ")} />
            </p>
            <T as="p" v={profile.availabilityShort} className="mt-3 text-balance text-[1.0625rem] leading-snug text-mark" />
          </div>

          <p
            data-spec="Statement"
            className="t-lede relative col-span-12 max-w-[18.7em] self-start text-balance md:col-span-8 lg:col-span-5"
          >
            {profile.statement}
            <MeasureCallout />
          </p>

          <ul
            data-spec="Contact"
            data-measure-yield
            aria-label="Contact and links"
            className="t-meta col-span-12 flex flex-wrap gap-x-5 gap-y-2 lg:col-span-4 lg:flex-col lg:items-end lg:gap-y-2.5"
          >
            {links.email ? (
              <li className="flex basis-full flex-wrap items-center gap-x-1 normal-case tracking-normal lg:basis-auto lg:justify-end">
                <a href={`mailto:${links.email}`} className="link-draw text-ink [overflow-wrap:anywhere]">
                  {links.email.split("@")[0]}@<wbr />
                  {links.email.split("@").slice(1).join("@")}
                </a>
                <CopyEmail email={links.email} compact />
              </li>
            ) : (
              <li>
                <T v={draft("Email")} />
              </li>
            )}
            {contact.map((c) =>
              c.href ? (
                // on paper the résumé link would point at the page it is printed on
                <li key={c.label} className={c.href === links.resume ? "print:hidden" : undefined}>
                  <a
                    href={c.href}
                    data-print={c.href.startsWith("http") ? shortUrl(c.href) : undefined}
                    className="tap link-draw text-ink"
                    {...(c.href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}
                  >
                    {c.label}
                    <span aria-hidden="true" className="ml-1 text-ink-3">
                      ↗
                    </span>
                  </a>
                </li>
              ) : (
                <li key={c.label}>
                  <T v={draft(c.label)} />
                </li>
              ),
            )}
            {/* no résumé file yet: the page prints as one, ready to forward */}
            {links.resume ? null : (
              // on wide screens the header carries it
              <li className="lg:hidden">
                <PrintButton className="link-draw uppercase text-ink">
                  Print résumé
                </PrintButton>
              </li>
            )}
          </ul>
        </div>

        {/* below lg the work comes straight after the contact links, so a
            phone's first screen names it too; each line opens its case */}
        <div data-measure-yield className="col-span-12 fade-in sm:col-span-8 lg:hidden" style={{ ["--i" as string]: 5 }}>
          <WorkIndex id="hero-work-narrow" rowClassName="py-2.5" />
        </div>

        {/* one row, centred: the hint is a tall circle, so its words sit at its middle, and the callout sits there too */}
        <div data-measure-yield className="col-span-12 flex flex-wrap items-center justify-between gap-x-6 gap-y-4 fade-in lg:hidden" style={{ ["--i" as string]: 6 }}>
          <InspectHint />
          <SheetCallout className="hidden sm:inline" />
        </div>
      </div>
    </section>
  );
}

/** The cases, one line and one link each: numeral, title, year. On a short
 * desktop screen the rows close up a little. */
function WorkIndex({ id, labelClassName = "", rowClassName }: { id: string; labelClassName?: string; rowClassName: string }) {
  return (
    <>
      <p id={id} className={`t-meta mb-2.5 text-ink-3 ${labelClassName}`}>
        Selected work
      </p>
      <ol aria-labelledby={id} className="border-t border-rule">
        {work.map((c) => (
          <li key={c.slug} className="border-b border-rule">
            <Link href={`/work/${c.slug}`} className={`group grid grid-cols-[2.25rem_1fr_auto] items-baseline gap-x-3 ${rowClassName}`}>
              <span className="t-meta text-mark">{c.index}</span>
              <span className="link-draw justify-self-start text-[1.0625rem] leading-snug text-ink">
                <T v={c.title} />
              </span>
              <span className="t-meta text-ink-3">
                <T v={c.year} />
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </>
  );
}
