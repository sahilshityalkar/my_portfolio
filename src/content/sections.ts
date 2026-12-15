import { labLive } from "./lab.ts";

const all = [
  { id: "intro", label: "Intro" },
  { id: "work", label: "Work" },
  { id: "lab", label: "Lab" },
  { id: "experience", label: "Experience" },
  { id: "about", label: "About" },
  { id: "writing", label: "Writing" },
  { id: "contact", label: "Contact" },
] as const;

export type SectionId = (typeof all)[number]["id"];

/**
 * The home page's sections, in order: their anchors and names. SectionWatch
 * reads them to tell the header which one is in view. The lab appears once
 * its site is live (content/lab.ts).
 */
export const sections = all.filter((s) => s.id !== "lab" || labLive);

/**
 * The header's five links: the sections a visitor comes for, then the pages
 * that hold more. Lab and Writing are pages of their own; the rest are
 * anchors on the home page.
 */
export const nav: readonly { href: string; label: string }[] = [
  { href: "/#work", label: "Work" },
  { href: "/lab", label: "Lab" },
  { href: "/writing", label: "Writing" },
  { href: "/#about", label: "About" },
  { href: "/#contact", label: "Contact" },
];
