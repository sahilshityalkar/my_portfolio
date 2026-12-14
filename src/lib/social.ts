import type { Metadata } from "next";
import { links, profile } from "@/content/profile";
import { metaDescription } from "./meta-description";

/** "@handle" from the X profile link, or nothing when there is none. */
export const xHandle = links.x ? `@${new URL(links.x).pathname.split("/").filter(Boolean)[0]}` : undefined;

type Article = { publishedTime?: string; tags?: string[] };

/**
 * A route's description, canonical address and share metadata in one place.
 * Next merges metadata shallowly, so a route that sets none of openGraph and
 * twitter would share as the home page; every route spreads this instead.
 */
export function pageMeta({
  path,
  title,
  shareTitle,
  description,
  article,
  feed = false,
}: {
  path: string;
  title?: string;
  shareTitle: string;
  description: string;
  article?: Article;
  feed?: boolean;
}): Metadata {
  const d = metaDescription(description);
  return {
    ...(title ? { title } : {}),
    description: d,
    alternates: { canonical: path, ...(feed ? { types: { "application/rss+xml": "/feed.xml" } } : {}) },
    openGraph: {
      url: path,
      siteName: profile.name,
      title: shareTitle,
      description: d,
      locale: "en_IN",
      ...(article ? { type: "article", authors: [profile.name], ...article } : { type: "website" }),
    },
    twitter: { card: "summary_large_image", title: shareTitle, description: d, ...(xHandle ? { creator: xHandle } : {}) },
  };
}
