import { demo, draft, isDraft, type Text } from "./types";

/**
 * The single source of truth about the person this site is for.
 * `demo(...)` marks replaceable copy; see PLACEHOLDERS.md.
 */
export const profile = {
  /** As written on the résumé published in the GitHub repo Personal-Portfolio-Website. */
  name: "Sahil Shityalkar",
  shortName: "Sahil",
  role: "Frontend Lead Engineer",
  company: "Clyra",
  companyUrl: "https://heyclyra.com" as string | null,
  /** Start of the current role (verified). Printed beside the role on the résumé. */
  since: "Jan 2025",
  /** One honest sentence. Shown in the hero and used as the meta description. */
  statement:
    "I build interfaces end to end: the architecture underneath, the motion on top, and the small decisions that make software feel trustworthy.",
  location: "Mumbai, India" as Text,
  /** The fourth line under the role in the hero: what you work on, in nouns. */
  /**
   * The stack, in the words a recruiter searches for: every item is in the
   * Toolkit (about.ts), which comes from the résumé and the ReplyAI repo.
   */
  focus: "TypeScript · React · Next.js · Node.js · PostgreSQL" as Text,
  availability: demo(
    "Open to conversations about senior frontend and frontend lead roles. Replies within two working days.",
  ) as Text,
  /** The one-line version of `availability`, printed on the résumé. */
  availabilityShort: demo("Open to senior frontend and frontend lead roles") as Text,
  /** Shown in the home page's footer as a freshness signal. Bump it on every content change. */
  updated: "December 2026",
  /** The canonical domain. NEXT_PUBLIC_SITE_URL overrides it (e.g. for a staging copy). */
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "https://sahilshityalkar.com",
};

/**
 * What an employer abroad asks first, shown as a short list in the Contact
 * section. Only the location is verified; the rest are drafts, which the list
 * leaves out entirely until they are written (see PLACEHOLDERS.md).
 */
export const facts: { label: string; value: Text }[] = [
  { label: "Location", value: "Mumbai, India (UTC+5:30)" },
  { label: "Overlap", value: draft("Hours you can overlap with US or European teams") },
  { label: "Arrangement", value: draft("Remote, hybrid or on site") },
  { label: "Relocation", value: draft("Whether you would relocate, and where") },
  { label: "Available from", value: draft("When you could start") },
];

/** The facts that are written, in order; drafts are left out, as the case pages leave out draft sections. */
export const shownFacts = () => facts.filter((f): f is { label: string; value: string } => !isDraft(f.value));

export const links = {
  email: "sahilshityalkar05@gmail.com" as string | null, // published on the GitHub profile README
  // the print view saved as A4 (npm run resume:pdf; CI fails if it goes stale)
  resume: "/resume.pdf" as string | null,
  github: "https://github.com/sahilshityalkar" as string | null,
  linkedin: "https://www.linkedin.com/in/sahilshityalkar/" as string | null,
  x: "https://x.com/SK_sahil05" as string | null,
  /** Set it to the GitHub repo URL if this site's repo is made public; the footer title block then links it. */
  source: null as string | null,
};
