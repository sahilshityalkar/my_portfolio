# Quiet front door: home page redesign

Date: 15 December 2026. Status: revised after the research report
(`reports/Top tech portfolios and psychology.md`, not committed); the owner
asked for this to be built autonomously and will give his input at the end.
Branch: `redesign/quiet-front-door` (never commit this work to `main` directly:
every push to `main` deploys to production).

## Intent and why

The owner looked at the live site (https://sahilshityalkar.vercel.app) and said,
in his words: the first look has too much text and is hard to understand,
there is too much information in one view, the navigation is hard and
confusing, and the lab is "very suppressed" and looks the same as the rest of
the site.

The visitor this is for: a recruiter or hiring manager who gives the page a
few seconds. In those seconds they should learn who this is and what he does,
and see three plain ways in: Work, Lab, Contact.

This overrules earlier review rounds (docs/NEXT.md), which kept the hero's
readouts, the side ruler and the section numbers as "the signature". The
owner's reaction to the real page outranks those reviews.

## What the owner added after picking the direction

In the generative-AI era a plain site is easy to produce, so this one must not
look boring: it should be highly creative and feel premium, "worth a billion
dollars". He commissioned research on about 160 portfolios and the psychology
behind them. Its findings shape the revisions marked "(research)" below:

- Measured in a browser, the live first screen has 118 words, 30 clickable
  things, 8 type sizes and 13 bordered elements, against top-portfolio medians
  of 50, 8, 2 and 0. It is already lighter and faster than every reference
  group, with the largest display name in the set.
- Premium comes from subtraction, precision and one lit object; most admired
  sites are still on arrival and spend their accent colour in one place.
- The lens and the lab are real points of difference (no site of 50 has
  anything like the lens; about 5 of 48 peers have a lab), but unusual features
  must be optional, labelled, and started by the visitor.
- A lab is shown as a doorway: a count, a few named pieces, one link.
- Overseas employers want city and time zone stated; almost no peer does it.

## Goals

1. A first screen with only: the header, the name, the role line, one
   sentence, and three tiles (Work, Lab, Contact): under 95 words in all,
   header and drawing labels included, and at most 16 clickable things at
   1440x900 (today 118 and 30).
2. A header with five plain links and no numbers, where Lab and Writing open
   their own pages.
2a. One lit object on the first screen: the Plate I drawing with its lens
   (research).
3. The lab second on the home page, large, with a look of its own.
4. Less on the home page's Work section: three cards, not one long case.
5. Everything the site already proves stays reachable, and every check in CI
   stays green.

## Non-goals

- New facts or rewritten copy. The `demo()` and `draft()` strings stay as they
  are (step 4 of the owner's list is parked until this ships).
- Restyling `/lab`, the experiment pages, the case pages or the notes.
- Changing what the printed résumé says.
- New npm dependencies (the owner's standing rule).

## Anti-goals (a failure even if it works)

- The first screen filling up again: no index, no stack line, no dates, no
  availability line, no readouts at rest, no ruler.
- The printed résumé losing or changing words. It is the home page's print
  view, and CI compares `public/resume.pdf` against it.
- Dropping the sentence that says the lab was built with AI coding agents.
- Any layout shift (CLS stays 0), or a heavier first load.
- Em or en dashes in site copy (the owner's standing rule; verify-site fails on them).

## Constraints

- Next.js 16 with breaking changes: read the relevant guide in
  `node_modules/next/dist/docs/` before writing code (AGENTS.md).
- CI runs typecheck, lint, `npm test`, a production build, then
  `docs/tools/verify-site.cjs`, `npm run test:browser`, `docs/tools/labcheck.cjs`
  and the résumé check. All must pass. Budgets in verify-site (180 KB of JS,
  600 KB in all, LCP 2.5 s) are not to be raised for this work.
- The résumé check cannot run on the owner's Mac (no `pdftotext`); it runs in CI.
- CI runs on pushes to `main` and on pull requests only, so the branch needs a
  pull request for its checks to run. Opening it is outward-facing: ask the
  owner first.
- Do not regenerate `public/resume.pdf` in this work. The résumé's words are
  meant not to change, and the check compares a fresh print with the committed
  file: it only proves that if the committed file is the old one. If the
  check fails in CI, fix the print view until it passes. (If a later change
  does need a new PDF, build with
  `NEXT_PUBLIC_SITE_URL=https://sahilshityalkar.vercel.app` first.)
- A scheduled design task has been pushing to `main`. Rebase on `main` before
  merging, and expect conflicts in `globals.css`, `Work.tsx` and `TitleBlock.tsx`.
  The owner has been asked to pause it.
- Pushing the branch creates a Vercel preview deployment. Ask the owner before
  the first push.

## Approaches considered

The owner saw three mockups (15 December) and picked A.

- **A. Quiet front door (picked).** The same site with far less on the first
  screen: name, one line, three doors; then Work, then the lab as a large dark
  band. Fixes all four complaints with the least rebuilding; a visitor who only
  scrolls still sees everything; the printed résumé keeps working. Cost: the
  lab is prominent but below the first screen.
- **B. The lab on the first screen.** A split first screen with a live
  experiment. Rejected: two things compete for the first look again, the first
  load gets heavier, and it leads with pieces AI agents built over the owner's
  own work.
- **C. Three doors.** The home page is one screen of three panels. Rejected:
  nothing is visible without a click, it needs new Work and About pages, and
  the printed résumé (made from the home page) would have to be rebuilt.

## The design

The mockup the owner approved is the reference for layout:
`home-directions-v2.html`, direction A (a copy is kept beside this file as
`2026-12-15-quiet-front-door-mockup.html`).

### 1. Header (`src/components/Header.tsx`)

- Left: the name, linking home (as now).
- Middle, from `md`: five links, in this order, with no numbers:
  Work (`/#work`), Lab (`/lab`), Writing (`/writing`), About (`/#about`),
  Contact (`/#contact`).
- Right: the Inspect button (kept, labelled "Inspect" in words from `md`, key
  hint from `xl`, as now), the theme switch and the Résumé button.
- Phone menu: the same five links, large, without numbers; the email, Copy
  email and Résumé block under them stays.
- Current link: Lab on `/lab` and its pages, Writing on `/writing` and its
  pages; on the home page, Work, About or Contact while that section is in
  view. Today the Ruler sets the `section` store that drives this; that
  observer has to move, since the Ruler goes.

### 2. First screen (`src/components/sections/Hero.tsx`)

On screen, in order: the name on one line at desktop sizes, as in the mockup
(today it is two lines, the surname pulled up and right-aligned; first name
roman and surname italic stay, and so does its display scale: it is the
largest and best-composed name of any site measured); the role line
"Frontend Lead Engineer at Clyra" (Clyra still links to heyclyra.com); the
statement from `profile.statement`; then three tiles in a row (stacked on
phones). The mockup's three plain doors become three richer tiles (research):

| Tile | Contains | Goes to |
| --- | --- | --- |
| Work | The Plate I drawing as a raised sheet, with its As built lens and toggle exactly as they work today (hover or press to see the live product's public page). Under it: "Work" and "3 case studies" (count from `work`). | `#work` |
| Lab | Dark. The number of experiments (from the registry, 100 today) as a display numeral in the serif, then "interactive experiments". One still from the lab may sit behind or beside it. | `/lab` |
| Contact | The email address as text with its copy control, "Mumbai, India · UTC+5:30", and "Résumé" only below `lg` (the header carries it from `lg`). | `#contact` |

The Work tile is the first screen's one lit object: a raised sheet with a soft
two-layer shadow, on the paper ground. The accent colour appears on the first
screen only inside that drawing (its dimension line and lens ring), not on any
text. Nothing on the first screen moves until the visitor acts, except the
existing one-time ink of the name.

First-screen type uses four sizes: the name, the statement and tile titles,
the role and facts lines, and one mono label size.

"UTC+5:30" is Mumbai's time zone, a fact. No overlap hours, relocation,
sponsorship or start date are stated anywhere until the owner supplies them.

Off the first screen: the "Portfolio · updated" eyebrow (the date moves to the
site footer's meta line), the work index, the since date, the stack line, the
availability line (it stays in the Contact section), the LinkedIn, GitHub and
X links (they stay in the Contact section and footer), and the sheet callout.
The Inspect hint stays as one short static cue under the tiles on
fine-pointer screens: it says what L or the Inspect button does, in the
existing hint's words.

The whole first screen fits without scrolling at 1440x900, 1366x768 and
390x844.

**Print.** The résumé prints the hero's role block (dates, city, stack,
availability) and contact links. Those elements stay in the page as print-only,
so the printed résumé's words do not change.

**The readouts.** The cap-height callout and the draggable measure stay in the
code and on the page, but are invisible at rest. They appear when the name or
the statement is hovered or focused, and while the glass is open. On touch
screens they do not show at all, tablets included, so the touch-drag path in
`MeasureCallout.tsx` may go. The "Drag the measure" note
(`src/content/posts/measure.ts`) says the measure is drawn beneath the
statement, was checked with a touch drag on a tablet, and is hidden below
640 px: correct those three statements, and nothing else in the note, to say
it appears on hover or focus with a mouse or keyboard and is not shown on
touch screens. The code snippets the note quotes must still exist
(`tests/notes-code.test.ts`), and `tests/measure.test.ts` stays valid.

### 3. Ruler and numbers

- The side ruler (`src/components/Ruler.tsx`) is removed, with the `ruler`
  class the boot script adds and the right gutter the pages reserve for it.
- Section numbers go everywhere: the header, the phone menu and
  `SectionHead`. `sheet()` and the `n` field in `src/content/sections.ts` go
  with them if nothing else uses them.

### 4. Home page order (`src/app/page.tsx`)

Hero, Work, Lab, Experience, About, Writing, Contact. (Today: Hero, Work,
Experience, About, Writing, Lab, Contact.)

### 5. Work section (`src/components/sections/Work.tsx`)

Three cards in one row from `lg` (ReplyAI a little wider), stacked below it.
Each card: one picture, the title, one line (the case's `kicker`), a small
year and role line, and one link to its page. Descriptions are set in the
serif; mono is for labels of a few words.

- ReplyAI's picture is the product screenshot the case page already uses
  (`image.detail`), because its drawing, Plate I, is now on the first screen
  and nothing is shown twice. It keeps its one proof line.
- The Clyra cards show their plates (II and III) and say "Read the overview",
  as now.
- Everything else the résumé prints from this section leaves the screen but
  stays in the page as print-only: the ReplyAI decisions list, the facts
  table, the numeral and year line, and the "Live site" and "Source" links
  (the print rules for these are in `globals.css`). On paper Plate I must
  still print where the résumé expects it, or not at all if it does not print
  today: check the print view before and after.

### 6. Lab band (`src/components/sections/Lab.tsx`)

A full-width band directly after Work.

- The number of experiments as a large display numeral in the serif (100
  today, read from the registry), with the heading "Lab" and a link
  "All 100 experiments →" to `/lab` (research: no reference site states a
  count, so it is an under-used asset).
- One short sentence. It must keep the disclosure, linking to
  `/lab#lab-made` as now. Proposed wording, from the existing copy: "Each
  experiment is one idea, working, with a page on how it works. All were built
  by AI coding agents from a written plan, then checked by a second agent and
  by tests." Do not add claims about who reviewed what: that wording is the
  owner's to supply.
- Three experiments as large stills (about 400 by 300 at 1440) with their
  titles under them, each linking to its page: Optimistic UI, Combobox and
  Virtual list (today's three). Use the real stills in `public/lab/thumbs/`
  (the night ones, since the band is dark), with the `@2x` files for sharp
  screens, lazy-loaded with fixed dimensions.
- Under them, one mono line naming five more as links: Springs, Halftone,
  Glass, Event loop and Dialog (check each slug exists in the registry).
- The drawn previews (`LabPreview`, the `preview` field in
  `src/content/lab.ts`) are no longer used and go.
- The look: in Day the band is the Night paper and ink (`#11100f`, `#ebe5da`,
  accent `#cfa868`). In Night, where the page is already dark, the band is the
  raised paper (`--paper-2`) with a rule in the accent colour above and below.
- Stretch, only if every check still passes: opening a still morphs it into
  the experiment page with React's `<ViewTransition>` (see
  `node_modules/next/dist/docs/01-app/02-guides/view-transitions.md`), instant
  under reduced motion.

### 7. The glass

The owner was asked how visible the glass should be and then handed the
decision over. The research settles it: the lens is the site's hook, unusual
features must be optional and labelled, and motion that starts by itself
hurts.

- The header's Inspect button stays, so every browser check that reads the
  glass's state from it (`tests/browser/interactions.test.cjs`, four places in
  `docs/tools/verify-site.cjs`) keeps working unchanged.
- The automatic first-visit demonstration is removed: the lens no longer opens
  by itself. Take its code out of `Loupe.tsx`, `GlassMount.tsx`,
  `glass/plan.ts` and `glass/controller.ts` with its test cases, and update the
  entry in `docs/DECISIONS.md`. If `GlassMount` loaded the glass early only
  for the demo, it now loads on first use.
- The static cue under the tiles (above) is the invitation.
- The cap-height callout, the measure and any other drawing annotation on the
  home page show only on hover or focus of their element, or while the glass
  is open.

### 7a. Finish (research)

These are small, and together they are what reads as premium:

- A static paper grain on the page ground, 2 to 5 percent, made with CSS or an
  inline SVG filter (no image request, no animation). It must not affect text
  contrast or the glass's measured drawing.
- Backgrounds stay the existing off-white and off-black papers.
- On the home page, prefer surface and spacing to outlines: no more than about
  three bordered elements on the first screen.
- The accent colour has one job per screen.
- A styled text selection colour and the existing focus ring everywhere new.
- Tile and card hover states under 200 ms, ease-out, no movement of layout.

### 7b. Contact facts (research)

In the Contact section, a short labelled list of facts an overseas employer
asks first. Build it to take rows from `src/content/profile.ts`. Today only
one row is true and verified: "Location: Mumbai, India (UTC+5:30)". Add the
other rows (overlap hours, working arrangement, relocation, available from) as
`draft()` values, which the list leaves out entirely until the owner writes
them. Nothing may be invented.

### 8. Documents

- `docs/DECISIONS.md`: a new entry saying what changed and that the owner's
  reaction overruled the earlier "signature" decisions.
- `README.md`: the opening description and "Where to look" still mention the
  hero's measure as a first-screen moment; correct them.
- `docs/NEXT.md`: one dated entry pointing at this document.

## Calls made for the owner (he can overrule any of these)

1. **The glass:** the Inspect button stays in the header with its label, and
   the lens no longer opens by itself on a first visit. He was asked and then
   delegated; this follows the research.
2. **The readouts hide at rest** instead of being deleted, and never show on
   touch screens. The measure note gets three factual corrections to match.
3. **The lab's own look is on the home page only** (the tile and the band).
   `/lab` and the experiment pages keep following Day and Night for now.
4. **The three doors became three tiles** (the drawing, the "100", contact
   with city and time zone), and the lab band shows three stills and five
   named links, following the research.
5. **The "updated" date moves to the footer.**
6. **Sections below the lab keep their content** (Experience, About, Writing,
   Contact) and lose only their numbers. Trimming them is a later pass.
7. **Left for later, because they need the owner's facts or are separate
   work:** restructured case studies with decisions and rejected
   alternatives, the early-lead scope statement, the full logistics block,
   a fuller account of how he directs AI models, a command palette over the
   lab, the lab page's type labels, and the résumé's employer descriptor.

## Left to the builder

- Exact sizes, spacing and breakpoints, following the mockup's proportions and
  the site's existing type classes and grid.
- Hover, focus and pressed states for the doors and cards, using the existing
  focus ring and motion rules (including reduced motion).
- How the current header link is computed once the Ruler is gone.
- Whether the lab stills reuse the thumbnail component in
  `src/app/lab/page.tsx` or a small new one.
- Which unit tests need new cases (for example the lab's featured list in
  `tests/lab.test.ts`).

## Done when

- At 1440x900 and 390x844, in Day and Night, the first screen shows only the
  header, name, role line, statement, three tiles and (on fine pointers) the
  one-line cue; under 95 words in all and no more than 16 clickable things
  at 1440.
- The header has five links without numbers; Lab and Writing open their pages.
- The lab band is second on the home page with the count, three stills and
  five named links.
- Nothing moves on the home page before the visitor acts, apart from the
  name's one-time ink; the lens never opens by itself.
- `public/resume.pdf` is untouched and CI's résumé check passes against it,
  which proves the printed words did not change.
- All CI checks pass on the pull request, and the owner has looked at the
  result in a browser before it merges to `main`.
