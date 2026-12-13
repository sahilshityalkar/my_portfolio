"use client";

import { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { links, profile } from "@/content/profile";
import { T } from "@/components/Draftable";
import { TitleBlock } from "@/components/TitleBlock";

/**
 * The foot of every page but the home page, which ends in its own Contact
 * section: the way to get in touch, then the title block, with this route as
 * the sheet. A case, a note or an experiment no longer just stops.
 */
const noop = () => () => {};

export function SiteFooter() {
  const path = usePathname();
  // the sheet's route comes from the address bar once hydrated: a 404 is
  // rendered ahead of time, so its server route is not the one visited
  const sheet = useSyncExternalStore(noop, () => location.pathname, () => null);
  if (path === "/") return null;
  const elsewhere = [
    { label: "LinkedIn", href: links.linkedin },
    { label: "GitHub", href: links.github },
    { label: "X", href: links.x },
  ].filter((l): l is { label: string; href: string } => Boolean(l.href));

  return (
    <footer data-spec="Footer" className="wrap relative z-10 pb-10 pt-20 print:hidden">
      <div className="grid gap-6 border-t border-(--rule-strong) pt-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
        <div>
          <h2 className="t-meta text-ink-3">Get in touch</h2>
          {links.email ? (
            <a
              href={`mailto:${links.email}`}
              className="link-draw mt-2 inline-block font-(family-name:--serif-display) text-[clamp(1.6rem,4vw,2.75rem)] leading-tight tracking-[-0.02em] [overflow-wrap:anywhere]"
            >
              {links.email.split("@")[0]}@<wbr />
              {links.email.split("@").slice(1).join("@")}
            </a>
          ) : null}
          <p className="t-meta mt-3 text-ink-3">
            {profile.name} · {profile.role}, {profile.company} · <T v={profile.location} />
          </p>
        </div>
        <ul className="t-meta flex flex-wrap gap-x-6 gap-y-1">
          {elsewhere.map((l) => (
            <li key={l.label}>
              <a href={l.href} target="_blank" rel="noreferrer" className="link-draw inline-flex min-h-8 items-center text-ink-2 hover:text-ink">
                {l.label} ↗
              </a>
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-8">
        <TitleBlock sheet={sheet ?? undefined} />
      </div>
      {/* pre-rendered pages can hydrate in a later year than they were built */}
      <p className="t-meta mt-5 text-ink-3" suppressHydrationWarning>
        © {new Date().getFullYear()} {profile.name}
      </p>
    </footer>
  );
}
