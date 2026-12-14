import { demo, draft, type CaseStudy } from "./types";
import { profile } from "./profile";

/**
 * Case I is written from the public ReplyAI repository, its test report and the
 * live site. Cases II and III describe real Clyra product areas (heyclyra.com);
 * everything about your specific contribution there is demo copy to replace.
 */
export const work: CaseStudy[] = [
  {
    slug: "replyai",
    notes: ["a-green-build-is-not-a-working-product"],
    index: "I",
    plate: "replies",
    title: "ReplyAI",
    kicker: "A workspace for answering customer complaints: generate, review and send on-brand replies across email and\u00a0WhatsApp.",
    year: "2026",
    role: "Independent project: product, interface and engineering",
    stack: "Next.js 16, React 19, TypeScript, Tailwind 4, Clerk, Supabase, Groq, Resend, Vitest",
    stackShort: "Next.js 16, Supabase, Groq, Vitest",
    /** From the repo README (three replies in under five seconds) and
     * src/lib/safety.ts at 209c9de (risky complaints go to a person, never an
     * automatic reply). The save bug the tests missed is the note's story. */
    // "live" first: a line break after it would read "live risky complaints";
    // the long fact last, so it wraps whole onto a line of its own
    proof: "Live · 3 replies in under five seconds · risky complaints go to a person",
    description:
      "Designed and built alone by Sahil Shityalkar: a Next.js 16 and Supabase workspace that drafts three on-brand replies to a complaint in under five seconds.",
    summary:
      "Paste a customer complaint, get three professional, ready-to-send replies in under five seconds. Then keep them in the brand’s voice, check them, approve them and send them from one inbox.",
    sections: [
      {
        heading: "Context",
        body: "Support teams answer the same complaints all day, across email and WhatsApp. ReplyAI started as a micro-SaaS with one promise (paste a complaint, get three ready-to-send replies in under five seconds) and grew into a customer-response workspace built around that moment, replying in Hinglish, Hindi, English, Tamil, Marathi, Bengali and more.",
      },
      {
        heading: "My role",
        body: "An independent project: product, interface and engineering, from the Next.js App Router frontend and API routes to the Postgres schema and its migrations.",
      },
      {
        heading: "The problem",
        body: "Generating text is the easy part. A reply a business will actually send has to sound like that business, must not say anything it shouldn’t, and needs a person to approve it before it reaches a customer.",
      },
      {
        heading: "Decisions",
        body: "Each of those three constraints became a part of the product, and the rest is what a support team needs around them.",
        // each point checked against the public repo at 209c9de; the links open the code
        points: [
          {
            lead: "Sound like the business",
            text: "Brand-voice profiles distil a reusable voice “DNA” and apply it to every draft.",
            href: "https://github.com/sahilshityalkar/complaint-reply-generator/blob/209c9de34439ec94de33a486c6fe0b40c8e5cafa/src/lib/voice.ts",
          },
          {
            lead: "Say nothing it shouldn’t",
            text: "A safety engine reads each incoming complaint and sends the risky ones (legal threats, chargebacks, sensitive data) to a person instead of an automatic reply.",
            href: "https://github.com/sahilshityalkar/complaint-reply-generator/blob/209c9de34439ec94de33a486c6fe0b40c8e5cafa/src/lib/safety.ts",
          },
          {
            lead: "A person approves first",
            text: "An approval inbox sits between the AI drafts and sending.",
            href: "https://github.com/sahilshityalkar/complaint-reply-generator/blob/209c9de34439ec94de33a486c6fe0b40c8e5cafa/src/components/ApprovalInbox.tsx",
          },
          {
            lead: "Where support happens",
            text: "Email and WhatsApp channels behind authenticated webhooks, data connectors that let replies draw on the business’s own Postgres data, and usage tracking per plan.",
            href: "https://github.com/sahilshityalkar/complaint-reply-generator/tree/209c9de34439ec94de33a486c6fe0b40c8e5cafa/src/app/api/webhooks",
          },
        ],
      },
      {
        heading: "The interface",
        body: "The frontend follows the App Router’s grain: the server reads, the browser handles only what needs a hand on it.",
        // checked against the public repo at 209c9de, like the decisions above
        points: [
          {
            lead: "Server pages, small client parts",
            text: "The history dashboard and the inbox are server components: they check the Clerk session and query Supabase before any HTML is sent. Only the parts you touch (search, pagination, the inbox actions) ship as client components.",
            href: "https://github.com/sahilshityalkar/complaint-reply-generator/blob/209c9de34439ec94de33a486c6fe0b40c8e5cafa/src/app/dashboard/page.tsx",
          },
          {
            lead: "Filters live in the URL",
            text: "Search, tone, business type and page number are query parameters. Changing one pushes a new URL and the server page queries again, so a filtered view can be shared and Back works.",
            href: "https://github.com/sahilshityalkar/complaint-reply-generator/blob/209c9de34439ec94de33a486c6fe0b40c8e5cafa/src/components/SearchBar.tsx",
          },
          {
            lead: "The server stays the truth",
            text: "The inbox keeps only the edited drafts and which card is busy. After approve, reject or regenerate it refreshes the server read instead of patching a local copy, and only that card’s buttons wait.",
            href: "https://github.com/sahilshityalkar/complaint-reply-generator/blob/209c9de34439ec94de33a486c6fe0b40c8e5cafa/src/components/ApprovalInbox.tsx",
          },
          {
            lead: "Signed out never renders",
            text: "The proxy (Next.js 16’s middleware) requires a session for the app and the dashboard before a page starts rendering.",
            href: "https://github.com/sahilshityalkar/complaint-reply-generator/blob/209c9de34439ec94de33a486c6fe0b40c8e5cafa/src/proxy.ts",
          },
        ],
      },
      {
        heading: "Outcome",
        body: "The core flow (generate, apply brand voice, persist, history, safety) works end to end against a real auth session, a real Supabase database and live model calls, with 22 of 22 unit tests passing (test report, June 2026). Testing the running app also caught a high-severity bug a green build had missed: a missing migration made reply-history inserts fail silently.",
      },
      {
        heading: "A trade-off",
        body: "Once the migration was applied, the question was what the route should do the next time storage breaks. It keeps answering: the replies are the product, and someone answering a complaint should still get them. The failure is made loud instead, and caught before a deploy.",
        // checked against the public repo at 209c9de; the links open the code
        points: [
          {
            lead: "Keep the replies, log the failure",
            text: "When the history insert fails, the generate route still returns the three drafts and writes the error to the logs instead of discarding it.",
            href: "https://github.com/sahilshityalkar/complaint-reply-generator/blob/209c9de34439ec94de33a486c6fe0b40c8e5cafa/src/app/api/generate/route.ts#L133-L152",
          },
          {
            lead: "Check the schema first",
            text: "A script lists every table and column the code depends on, asks the database for each, and exits non-zero if one is missing, so it can gate a deploy.",
            href: "https://github.com/sahilshityalkar/complaint-reply-generator/blob/209c9de34439ec94de33a486c6fe0b40c8e5cafa/scripts/check-schema.js",
          },
        ],
      },
      {
        heading: "In hindsight",
        body: demo(
          "I would test the running app against real services from the first week. A passing build proved far less than I assumed; running the product end to end found the bug that mattered.",
        ),
      },
    ],
    image: {
      // the product's own output on its public page; the inbox itself needs a login
      src: "/work/replyai-generates.png",
      alt: "ReplyAI’s “See what it generates” section: two customer complaints, each answered by a generated reply, one in an empathetic tone and one in an apologetic tone.",
      url: "complaint-reply-generator.vercel.app",
      // the two reply cards alone, cut from the same screen
      detail: {
        src: "/work/replyai-replies.png",
        width: 1842,
        height: 1270,
        alt: "Customer complaints from ReplyAI’s public page, each answered by a generated reply in the tone it was asked for, empathetic or apologetic.",
        // the first card as the live page lays it out at 390px wide (2x)
        phone: { src: "/work/replyai-reply-phone.png", width: 756, height: 826 },
      },
    },
    links: [
      { label: "Live site", href: "https://complaint-reply-generator.vercel.app" },
      { label: "Source", href: "https://github.com/sahilshityalkar/complaint-reply-generator" },
    ],
  },
  {
    slug: "clyra-student-app",
    at: "Clyra",
    index: "II",
    plate: "mastery",
    title: demo("Clyra student app"),
    kicker: demo("Turning an AI diagnosis of what a student doesn’t know yet into an interface that feels like progress, not a report card."),
    year: "2025",
    role: "Frontend Lead",
    stack: demo("Next.js, React, TypeScript, Tailwind CSS, design tokens"),
    stackShort: demo("Next.js, React, TypeScript"),
    summary: demo(
      "Students upload their own materials, practise with adaptive quizzes, and Clyra maps their knowledge gaps into a plan. My job was making that loop clear, quick and motivating on every device.",
    ),
    sections: [
      {
        heading: "Context",
        body: "Clyra builds assessments from a student’s own materials and pinpoints which concepts are mastered and which aren’t. The student app is where that analysis becomes something a student can act on: a mastery map, flashcards, audio lessons and a weekly study plan.",
      },
      {
        heading: "My role",
        body: demo("Frontend lead: the app’s architecture, the component system it’s built from, and the interaction design of the quiz and mastery flows, working directly with product and the AI team."),
      },
      {
        heading: "The problem",
        body: demo("A gap analysis is discouraging if it reads like a list of failures. The interface had to make weak spots feel like the next step, keep quizzes fast on low-end phones, and handle AI responses that arrive over seconds, not milliseconds."),
      },
      {
        heading: "Decisions",
        body: demo("Three choices shaped the app."),
        // the same three sentences as before, one row each; all still demo()
        points: [
          { lead: demo("Progress first"), text: demo("Made the mastery map the home screen, so progress is the first thing a student sees.") },
          { lead: demo("Nothing jumps"), text: demo("Streamed AI-generated content into stable skeleton layouts so nothing jumps as it arrives.") },
          { lead: demo("Answers never wait"), text: demo("Kept quiz interactions optimistic and local-first, so answering never waits on the network.") },
        ],
      },
      { heading: "Outcome", body: draft("Outcome to be published once results can be shared publicly") },
      { heading: "In hindsight", body: draft("Reflection in preparation") },
    ],
    links: [{ label: "heyclyra.com", href: "https://heyclyra.com" }],
  },
  {
    slug: "clyra-institutions",
    at: "Clyra",
    index: "III",
    plate: "heatmap",
    title: demo("Clyra for schools"),
    kicker: demo("Auto-grading, cohort heatmaps and live dashboards that show a school which students need help before they fall behind."),
    year: "2025",
    role: "Frontend Lead",
    stack: demo("Next.js, React, TypeScript, data visualisation, real-time updates"),
    stackShort: demo("Next.js, React, TypeScript"),
    summary: demo(
      "Teachers and school leaders get grading in seconds and a live view of every cohort. The challenge was density: a lot of data on one screen that still reads at a glance.",
    ),
    sections: [
      {
        heading: "Context",
        body: "For institutions, Clyra grades submissions with detailed feedback, flags plagiarism and AI-written work, and tracks mastery across classes in real time.",
      },
      {
        heading: "My role",
        body: demo("Frontend lead for the workspace: information architecture, the dashboard and heatmap components, and the patterns for reviewing AI-generated grades."),
      },
      {
        heading: "The problem",
        body: demo("Leaders need the whole picture; teachers need the one student who is slipping. The same data had to serve both without becoming a wall of numbers."),
      },
      {
        heading: "Decisions",
        body: demo("Three choices shaped the workspace."),
        // the same three sentences as before, one row each; all still demo()
        points: [
          { lead: demo("One anchor view"), text: demo("Built the cohort heatmap as the anchor view, with drill-down from cohort to class to student to concept.") },
          { lead: demo("Teachers decide"), text: demo("Made every AI grade reviewable and overridable inline, so teachers stay in control.") },
          { lead: demo("Smooth at scale"), text: demo("Virtualised large tables and charts so they stay smooth with whole year groups.") },
        ],
      },
      { heading: "Outcome", body: draft("Outcome to be published once results can be shared publicly") },
      { heading: "In hindsight", body: draft("Reflection in preparation") },
    ],
    links: [{ label: "heyclyra.com", href: "https://heyclyra.com" }],
  },
];

export const getCase = (slug: string) => work.find((c) => c.slug === slug);

/** A case's search description; a case still in draft says only whose it is. */
export const caseDescription = (c: CaseStudy) =>
  c.description ?? `Case study ${c.index} by ${profile.name}, ${profile.role} at ${profile.company}.`;
