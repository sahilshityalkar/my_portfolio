import { demo, type Text } from "./types";

export type Capability = {
  title: string;
  body: Text;
  /** The evidence a reviewer can check: a project, a measured result, this site. */
  proof: string;
  href?: string;
  /** On paper, a short name for the proof; the page's full address follows it. */
  printProof?: string;
  /** On paper, a shorter path than href's when that would run too long. */
  printPath?: string;
};

/**
 * The About section is written for the people deciding whether to talk to you:
 * what level you work at, what you are good at, and the proof for each claim.
 */
export const about: {
  paragraphs: Text[];
  /** ends the lede on screen only: on paper there is no construction to show */
  screenCoda: Text;
  capabilities: Capability[];
  toolkit: { group: string; items: string[] }[];
} = {
  paragraphs: [
    demo(
      "The part of an interface I care about most is the part nobody screenshots: the loading state that doesn’t jump, the keyboard path that works, the number that is measured instead of claimed.",
    ),
    demo(
      "I started in full-stack JavaScript, first MERN and then Next.js, so I’m at home below the interface too: APIs, databases, auth. I still build products end to end, like ReplyAI, to keep that range sharp.",
    ),
  ],

  screenCoda: demo("This site shows its own construction for that reason."),

  capabilities: [
    {
      title: "Frontend architecture",
      body: demo("Component systems, design tokens and the data layer underneath them. App Router, Server Components and TypeScript, end to end."),
      proof: "ReplyAI: App Router, API routes, schema and migrations",
      href: "/work/replyai",
      printProof: "the ReplyAI case study",
    },
    {
      title: "Interface quality",
      // says what the proof shows: ReplyAI's interface decisions, not an accessibility audit
      body: "Responsive and fast by default: server-rendered pages, state that lives in the URL, a screen that never runs ahead of the server, and reduced-motion care.",
      proof: "ReplyAI: server pages, filters in the URL, an inbox that keeps the server as the truth",
      href: "/work/replyai#the-interface",
      printProof: "ReplyAI’s interface",
    },
    {
      title: "Full-stack product work",
      body: "Auth, Postgres, webhooks and automated tests when the product needs them, not just the screens.",
      proof: "The note: a data-loss bug that 22 passing tests missed",
      href: "/writing/a-green-build-is-not-a-working-product",
      // on paper the note is named in full: the title is the claim
      printProof: "the note “A green build is not a working product”",
    },
  ],

  /** Plain text on purpose: scannable by people and by applicant-tracking systems. */
  toolkit: [
    { group: "Languages", items: ["TypeScript", "JavaScript", "HTML", "CSS", "SQL"] },
    { group: "Frontend", items: ["React", "Next.js", "Redux", "Tailwind CSS", "shadcn/ui", "Material UI", "Canvas & WebGL"] },
    { group: "Backend & data", items: ["Node.js", "Express", "PostgreSQL", "Supabase", "MongoDB", "REST", "WebSockets"] },
    { group: "Quality & delivery", items: ["Vitest", "Git", "Vercel", "Sentry", "Accessibility", "Core Web Vitals"] },
  ],
};
