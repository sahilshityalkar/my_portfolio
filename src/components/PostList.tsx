import { Fragment } from "react";
import Link from "next/link";
import { formatMonth, minutes, posts as all, type Post } from "@/content/writing";

/** A note's number, as its page shows it: the oldest is Note 01. */
const noteNumber = (p: Post) => String(all.length - all.indexOf(p)).padStart(2, "0");

/**
 * Posts as a ruled list: the note's number and date (or, for a curated pick,
 * the topic), title, dek, reading time.
 */
export function PostList({
  posts,
  headingLevel = "h3",
  lead = "date",
  reveal = true,
}: {
  posts: Post[];
  headingLevel?: "h2" | "h3";
  lead?: "date" | "topic";
  /** Off where the list is the first screen (/writing): its first row is the largest paint. */
  reveal?: boolean;
}) {
  const H = headingLevel;
  // each row's link is named by its title and described by its dek, not by
  // every word in the row
  const idPrefix = "note-";
  return (
    <ol className="border-t border-rule">
      {posts.map((p, i) => (
        <li key={p.slug} className="border-b border-rule" data-reveal={reveal || undefined} style={{ ["--i" as string]: i }}>
          <Link href={`/writing/${p.slug}`} aria-labelledby={`${idPrefix}${p.slug}-t`} aria-describedby={`${idPrefix}${p.slug}-s`} className="group grid gap-x-6 gap-y-2 py-5 sm:grid-cols-[9rem_minmax(0,1fr)_auto]">
            {/* the archive numbers its notes; a curated pick shows topics only,
                since a few numbers out of order read as notes gone missing */}
            {lead === "date" ? (
              <span className="t-meta pt-1.5 text-ink-3">
                <span className="text-mark">Note {noteNumber(p)}</span>
                {/* one line on a phone, two in the narrow column beside the title */}
                <span aria-hidden="true" className="sm:hidden">
                  {" · "}
                </span>
                <span className="sm:block">
                  <time dateTime={p.date}>{formatMonth(p.date)}</time>
                </span>
              </span>
            ) : (
              <span className="t-meta pt-1.5 text-mark">
                {/* a tag never breaks inside itself; the dot goes down with the tag after it */}
                {p.tags.slice(0, 2).map((t, i) => (
                  <Fragment key={t}>
                    {i ? " " : ""}
                    <span className="whitespace-nowrap">
                      {i ? "· " : ""}
                      {t}
                    </span>
                  </Fragment>
                ))}
              </span>
            )}
            <span>
              <H id={`${idPrefix}${p.slug}-t`} className="text-balance font-serif text-[clamp(1.35rem,2.2vw,1.75rem)] leading-tight tracking-[-0.015em] text-ink transition-transform duration-700 ease-(--ease-out) group-hover:translate-x-1.5">
                {p.title}
              </H>
              <span id={`${idPrefix}${p.slug}-s`} className="mt-1.5 block max-w-[62ch] text-ink-2">{p.dek}</span>
            </span>
            <span className="t-meta pt-1.5 text-ink-3 sm:text-right">{minutes(p)} min read</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
