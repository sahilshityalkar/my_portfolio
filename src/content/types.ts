/**
 * Content model. Every string the site shows lives in /src/content.
 *
 * A `Draft` is a value that has not been written yet. It renders in a quiet,
 * deliberate "in preparation" style instead of looking broken, and every Draft
 * is listed in PLACEHOLDERS.md so nothing ships unnoticed.
 */
export type Draft = { draft: true; hint: string };

export type Text = string | Draft;

export const draft = (hint: string): Draft => ({ draft: true, hint });

/**
 * Demo copy: realistic, replaceable text that completes the design while real
 * facts are pending. Renders like normal text; `grep -rn "demo(" src/content`
 * lists every instance (see PLACEHOLDERS.md).
 */
export const demo = (text: string): string => text;

export const isDraft = (v: unknown): v is Draft =>
  typeof v === "object" && v !== null && (v as Draft).draft === true;

export type Link = { label: string; href: string | null };

export type Role = {
  company: string;
  title: string;
  start: Text;
  end: Text;
  location?: Text;
  summary: Text;
  notes: Text[];
};

export type CaseStudy = {
  slug: string;
  index: string;
  title: Text;
  kicker: Text;
  year: Text;
  role: Text;
  stack: Text;
  /** A short stack line for the index (at most four items); the case page keeps the full `stack`. */
  stackShort?: Text;
  /** One verifiable line of evidence, shown on the index under the kicker. Only for facts with a source. */
  proof?: string;
  summary: Text;
  /** For search results and share previews (at most 155 characters): what Sahil did, not what the product does. */
  description?: string;
  /** Case-study body. Each section renders with the same editorial template. */
  /**
   * `points`: a section's claims as a short list, each led by what it answers,
   * with `href` to the code that backs it where the source is public.
   */
  sections: { heading: string; body: Text; points?: { lead: string; text: string; href?: string }[] }[];
  links: Link[];
  /** A real screenshot of the shipped product (file in /public), shown on the case page. */
  /** The shipped product: `src` is the whole screen (the home page's As built
   * lens); `detail`, when given, is the crop the case page shows, so its words
   * can be read at the text column's width; `phone`, when given, is the
   * product's own phone layout of one card, shown below sm, where the wide
   * crop's words would be too small to read. */
  image?: {
    src: string;
    alt: string;
    url?: string;
    detail?: { src: string; width: number; height: number; alt: string; phone?: { src: string; width: number; height: number } };
  };
  /** Slugs of notes in Writing about this work. */
  notes?: string[];
  /** Where the work was done; absent for independent work. */
  at?: string;
  /** The technical drawing that represents this project on the index and the case page. */
  plate?: "replies" | "mastery" | "heatmap";
};

export type Education = { school: string; degree: string; years: string };

/** A featured experiment on the home page. Its page is /lab/<slug>. */
export type Experiment = {
  slug: string;
  index: string;
  title: string;
  summary: string;
  tech: string;
  /** Which drawing to show on the card (a still sketch of the experiment). */
  preview: "glass" | "spring" | "blueprint" | "optimistic" | "combobox" | "virtual";
};
