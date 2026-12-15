import { shortUrl } from "@/lib/url";
import { siteDescription } from "@/content/descriptions";
import { pageMeta } from "@/lib/social";
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { NavProgress } from "@/components/NavProgress";
import { SiteFooter } from "@/components/SiteFooter";
import { Header } from "@/components/Header";
import { GlassMount } from "@/components/GlassMount";
import { RevealObserver } from "@/components/Reveal";
import { SmoothAnchors } from "@/components/SmoothAnchors";
import { profile } from "@/content/profile";
import { posts } from "@/content/writing";
import { builds } from "@/lab/registry";
import { PAPER, themeBootScript } from "@/lib/theme-boot";
import "./globals.css";

const newsreader = localFont({
  src: [
    { path: "./fonts/newsreader-roman.woff2", style: "normal", weight: "300 400" },
    { path: "./fonts/newsreader-italic.woff2", style: "italic", weight: "300 400" },
  ],
  variable: "--font-newsreader",
  display: "swap",
  // next/font derives a single roman fallback, so italics fell back to a
  // synthesized oblique about 4% narrower and the right-aligned surname moved
  // on swap. Both faces are declared in globals.css instead.
  adjustFontFallback: false,
  fallback: ["Newsreader Fallback", "Iowan Old Style", "Palatino Linotype", "Georgia", "serif"],
});

const plexMono = localFont({
  src: [
    { path: "./fonts/plex-mono-400.woff2", weight: "400" },
    { path: "./fonts/plex-mono-500.woff2", weight: "500" },
  ],
  variable: "--font-plex-mono",
  display: "swap",
  // next/font can only derive a fallback from Arial or Times New Roman, both
  // proportional, so mono lines wrapped differently until Plex arrived. The
  // fallback is declared in globals.css instead: Courier New, whose advance
  // (0.6 em) already matches Plex Mono, with Plex's vertical metrics.
  adjustFontFallback: false,
  fallback: ["Plex Mono Fallback", "ui-monospace", "Menlo", "monospace"],
});

/** Newsreader's own family name, without its fallbacks: the size-tiered
 * fallback stacks in globals.css (--serif-lede, --serif-display) start with it. */
const newsreaderFace = (newsreader.style.fontFamily.split(",")[0] ?? "").trim();

const title = `${profile.name} · ${profile.role}`;
// the résumé closes on the note with the clearest measured result
const printedNote = posts.find((p) => p.slug === "profiling-a-canvas-loupe");
// The hero states the role once, visually; search results still need it in words.

export const metadata: Metadata = {
  metadataBase: new URL(profile.siteUrl),
  title: { default: title, template: `%s · ${profile.name}` },
  applicationName: profile.name,
  authors: [{ name: profile.name }],
  ...pageMeta({ path: "/", shareTitle: title, description: siteDescription, feed: true }),
};

// Day is the default whatever the OS prefers; a chosen Night is applied by
// the boot script and setTheme (lib/theme.ts)
export const viewport: Viewport = { themeColor: PAPER.day };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme="day" className={`${newsreader.variable} ${plexMono.variable}`}
      // --site-host: the address the print styles write after a link to a case or a note
      style={{ ["--nr-face" as string]: newsreaderFace, ["--site-host" as string]: JSON.stringify(shortUrl(profile.siteUrl)) }}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      {/* browser extensions (e.g. ColorZilla) add attributes to <body> before React loads */}
      <body suppressHydrationWarning>
        <a
          id="skip"
          href="#main"
          className="t-meta fixed left-4 top-3 z-[60] -translate-y-20 bg-ink px-3 py-2 text-paper focus:translate-y-0"
        >
          Skip to content
        </a>
        <Header />
        <NavProgress />
        <main id="main" className="relative z-10">
          {children}
        </main>
        {/* paper only, under the home page's résumé: where it came from and what
            else is there (the notes and the lab are left off paper) */}
        <SiteFooter
          printNote={`Printed from ${shortUrl(profile.siteUrl)}, which also has ${posts.length} technical notes at ${shortUrl(profile.siteUrl)}/writing${printedNote ? `, among them “${printedNote.title}”,` : ""} and ${builds.length} interactive experiments, built with AI coding agents, at ${shortUrl(profile.siteUrl)}/lab.`}
        />
        <GlassMount />
        <RevealObserver />
        <SmoothAnchors />
      </body>
    </html>
  );
}
