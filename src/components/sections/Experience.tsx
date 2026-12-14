import { shortUrl } from "@/lib/url";
import { education, experience } from "@/content/experience";
import { profile } from "@/content/profile";
import { T } from "@/components/Draftable";
import { SectionHead } from "@/components/SectionHead";
import { sheet } from "@/content/sections";

export function Experience() {
  return (
    <section id="experience" aria-labelledby="experience-title" data-spec="Experience" className="wrap py-12 sm:py-16">
      <SectionHead n={sheet("experience")} id="experience-title" title="Experience" />
      <ol className="mt-8 sm:mt-12">
        {experience.map((r) => (
          <li key={r.company} className="grid-12 gap-y-8" data-reveal>
            <div className="col-span-12 md:col-span-3">
              <div className="md:sticky md:top-[calc(var(--header-h)+2rem)]">
                <h3 className="font-serif text-[clamp(2rem,3.4vw,2.6rem)] font-normal italic leading-[0.9] tracking-[-0.03em]">{r.company}</h3>
                <p className="t-meta mt-5 text-ink-2">{r.title}</p>
                {r.company === profile.company && profile.companyUrl ? (
                  <a href={profile.companyUrl} data-print={shortUrl(profile.companyUrl)} target="_blank" rel="noreferrer" className="t-meta link-draw mt-1.5 inline-block text-ink-3">
                    {profile.companyUrl.replace(/^https?:\/\//, "")} ↗
                  </a>
                ) : null}
                <p className="t-meta mt-1.5 text-ink-3">
                  <T v={r.start} /> to <T v={r.end} />
                </p>
                {r.location ? <T as="p" v={r.location} className="t-meta mt-1.5 text-ink-3" /> : null}
              </div>
            </div>
            {/* on the section title's edge (column 4), like every other section's text */}
            <div className="col-span-12 max-w-[44rem] md:col-span-9 md:col-start-4">
              <T as="p" v={r.summary} className="t-lede text-balance" />
              <ul className="mt-8 border-t border-rule">
                {r.notes.map((n, i) => (
                  <li key={i} className="text-pretty border-b border-rule py-4 last:border-b-0" data-reveal style={{ ["--i" as string]: i }}>
                    <T v={n} className="text-ink-2" />
                  </li>
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ol>
      <div className="grid-12 mt-12 gap-y-4 border-t border-rule pt-5 sm:mt-16" data-reveal>
        <h3 className="t-meta col-span-12 text-ink-3 md:col-span-3">Education</h3>
        <ul className="col-span-12 max-w-[44rem] md:col-span-9 md:col-start-4">
          {education.map((e) => (
            <li key={e.school} className="grid gap-x-6 gap-y-1 sm:grid-cols-[1fr_auto]">
              <span>
                {e.degree}
                <span className="block text-ink-2">{e.school}</span>
              </span>
              <span className="t-meta pt-1 text-ink-3">{e.years}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
