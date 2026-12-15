# Quiet front door Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the home page's first screen, header, Work section and lab band so the page is understood in seconds, has one lit object, and puts the lab second.

**Architecture:** The home page stays one server-rendered long page with the same sections; this work changes what each section shows, not how the site is built. Content stays in `src/content/`, checks stay in `tests/` and `docs/tools/`. Elements the printed résumé needs but the screen drops stay in the DOM as print-only.

**Tech Stack:** Next.js 16.3.8 (App Router), React 19.3, TypeScript, Tailwind CSS 4, `node:test` unit tests, Playwright 1.63 browser specs (installed with `--no-save`).

**Spec:** `docs/superpowers/specs/2026-12-15-quiet-front-door-design.md` (read it in full first; the mockup beside it is the layout reference for direction A, with the three doors upgraded to tiles as the spec says).

## Global Constraints

- Work only on the branch `redesign/quiet-front-door`. Commit locally after each task. Never push, never open a pull request, never touch `main`: every push to `main` deploys to production, and the owner decides on pushes.
- Never `git add` `research_notes/` or `reports/`; they are the owner's private research.
- No new npm dependencies. Do not change `package.json` or `package-lock.json`.
- No em or en dashes (U+2014, U+2013) in site copy; `verify-site.cjs` fails on them.
- Never invent facts, numbers, clients or quotes. `demo()` and `draft()` strings keep their wrappers. New copy is limited to the exact strings this plan gives.
- This is Next.js 16 with breaking changes: read the relevant guide in `node_modules/next/dist/docs/` before writing code (AGENTS.md).
- Do not modify `public/resume.pdf`. The printed résumé's words must not change.
- CLS stays 0. `verify-site.cjs` budgets (180 KB JS, 600 KB total, LCP 2.5 s) are not raised.
- Nothing new moves before the visitor acts. Hover and press states are under 200 ms, ease-out, and respect `prefers-reduced-motion`.
- Every new interactive element has a visible focus ring (the existing one), an accessible name, and works by keyboard. No interactive element nested inside another.

## Verification harness (run by whoever checks a task)

```bash
export NEXT_PUBLIC_SITE_URL=https://sahilshityalkar.vercel.app
npm run typecheck && npm run lint && npm test && npm run build
npx next start -p 3100 &   # stop it afterwards, by its own process id
node docs/tools/verify-site.cjs http://localhost:3100 --out "$SCRATCH/siteshots"
npm run test:browser
node docs/tools/labcheck.cjs --base http://localhost:3100 --out "$SCRATCH/lab" $(node docs/tools/lab-slugs.cjs "")
PATH="$SCRATCH/bin:$PATH" node docs/tools/resume-pdf.cjs http://localhost:3100 --check
```

`$SCRATCH` is `/private/tmp/claude-501/s/425612756984/scratchpad`. `$SCRATCH/bin/pdftotext` is a local stand-in that reads a PDF's text with macOS PDFKit, so the repo's own résumé check runs on this Mac. Expected: every command exits 0; the last prints "public/resume.pdf matches the print view".

## Review Focus

1. **Printed résumé:** any change to the hero, Work or Lab can change a printed word. Expected: the résumé check passes after every task (harness, last line).
2. **Night theme:** the Lab tile and band must stay distinct and readable when the page is already dark. Expected: body text in the band has contrast of at least 4.5:1 in both themes (Task 4 spec).
3. **No interactive nesting:** the Work tile holds the As built button and also leads to `#work`. Expected: the button is never inside a link (Task 3 spec).
4. **Arriving from another page:** "Work", "About" and "Contact" in the header are home-page anchors. Expected: clicking Work on `/lab` lands on `/` with the Work heading in view below the fixed header (Task 1 spec).
5. **Without JavaScript:** tiles, cards and the lab band are plain links and text. Expected: all three tiles and the band's links are visible with scripting off (Task 3 and 4 specs, using a context with `javaScriptEnabled: false`).

---

### Task 1: Header of five links, no ruler, no numbers

**Files:**
- Modify: `src/content/sections.ts`, `src/components/Header.tsx`, `src/components/SectionHead.tsx`, `src/app/page.tsx`, `src/lib/theme-boot.ts`, `src/app/globals.css` (the `html.ruler` rules and the right gutter reserved for the ruler), every caller of `sheet()` and `SectionHead` (`src/components/sections/*.tsx`, `src/components/HeroCallouts.tsx`, `src/components/InspectHint.tsx`)
- Delete: `src/components/Ruler.tsx`
- Create: `src/components/SectionWatch.tsx`
- Test: `tests/nav.test.ts`, `tests/browser/interactions.test.cjs`

**Interfaces:**
- Produces: `export const nav: readonly { href: string; label: string }[]` in `src/content/sections.ts`, exactly `[{href:"/#work",label:"Work"},{href:"/lab",label:"Lab"},{href:"/writing",label:"Writing"},{href:"/#about",label:"About"},{href:"/#contact",label:"Contact"}]`. `sections` keeps `id` and `label` and loses `n`; `sheet()` is removed. `Header.tsx` imports `nav` from there (it no longer exports its own).
- Produces: `<SectionWatch />`, a client component with no props that sets the existing `section` store to the id of the home section in view (the observer that lives in `Ruler.tsx` today), rendered by `src/app/page.tsx`.
- Produces: `SectionHead` props become `{ title, id, aside?, size? }` (no `n`).

- [ ] **Step 1: Write the failing unit test** in `tests/nav.test.ts`: `nav` deep-equals the array above; no entry in `sections` has a property `n`.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL (no export named `nav`).
- [ ] **Step 3: Write the failing browser specs** in `tests/browser/interactions.test.cjs`:
  - "the header: five links, no numbers": at 1440x900 on `/`, the texts of `body > header nav[aria-label="Primary"] a` are exactly `["Work","Lab","Writing","About","Contact"]` (trimmed), and no element matching `[data-ruler], .ruler` exists and `document.documentElement.classList.contains("ruler")` is false.
  - "the header: Work from another page lands on the Work section": at 1440x900 on `/lab`, click the header's Work link; URL path is `/` with hash `#work`; within 3 s `#work-title`'s top is between 0 and `innerHeight * 0.6` and not covered by the header.
  - "the header: the current page is marked": on `/lab/glass` the Lab link has `aria-current`; on `/writing` the Writing link has it.
- [ ] **Step 4: Implement.** Header nav renders `nav` without numbers; the phone menu lists the same five without numbers. `aria-current="page"` for Lab and Writing by pathname prefix; `aria-current="location"` for Work, About, Contact from the `section` store on `/`. Remove the Ruler, the `ruler` class from the boot script and its CSS, and the gutter it reserved, keeping header, main and footer right edges equal. Section heads lose their numbers. Keep the header's Inspect button, theme switch and Résumé button as they are.
- [ ] **Step 5: Run the harness.** Expected: all pass, including the header gutter check in `verify-site.cjs`.
- [ ] **Step 6: Commit** `Header: five plain links; the ruler and section numbers go`.

### Task 2: The glass never opens by itself; readouts rest hidden

**Files:**
- Modify: `src/components/Loupe.tsx`, `src/components/GlassMount.tsx`, `src/components/glass/plan.ts`, `src/components/glass/controller.ts`, `tests/glass-plan.test.ts`, `tests/glass-controller.test.ts`, `src/app/globals.css` (the `.callout*` rules near line 723 to 905), `src/components/hero/MeasureCallout.tsx`, `src/content/posts/measure.ts`, `docs/DECISIONS.md`
- Test: `tests/browser/interactions.test.cjs`

**Interfaces:**
- Consumes: nothing from Task 1.
- Produces: no first-visit demonstration anywhere. The exports in `glass/plan.ts` and `glass/controller.ts` that only decide or schedule the demo are deleted with their tests; every other export keeps its name and behaviour.

- [ ] **Step 1: Write the failing browser specs:**
  - "the glass: it never opens by itself": new context (no storage), 1440x900, load `/`, move no mouse, wait 7 s; no `body > header button[data-on]` at any 500 ms sample.
  - "the hero readouts: hidden until asked for": at 1440x900 on `/` with the mouse parked at (5,5), `.callout-cap` and `.callout-measure` each have computed `opacity` "0" or `visibility` "hidden"; after hovering `#intro-title`, `.callout-cap` has opacity above 0.5; after pressing L (glass open) both are above 0.5.
  - "the hero readouts: never on touch": context with `hasTouch: true, isMobile: true` at 820x1180; both callouts are not visible.
- [ ] **Step 2: Run** `npm run test:browser` against a build. Expected: the first spec fails (the demo opens the lens), the second fails (readouts rest at 40%).
- [ ] **Step 3: Implement.** Remove the demo and its timers, storage flags and decisions. If `GlassMount` loaded the glass's chunk early only for the demo, load it on first use (L, Escape handling and the `glassReady` race fix must keep working: the existing specs cover them). In CSS, readouts rest at opacity 0 and are shown by hover or focus of the name or statement, by `[data-measuring]`, and while the glass is open (use the attribute the glass already sets on the document; add one if none exists). Hide them under `(pointer: coarse)`.
- [ ] **Step 4: Correct the note.** In `src/content/posts/measure.ts` change only the three statements the spec names (drawn beneath the statement; checked with a touch drag on a tablet; hidden below 640 px) so they say the measure appears on hover or focus with a mouse or keyboard and is not shown on touch screens. Keep every quoted snippet matching its file (`tests/notes-code.test.ts`).
- [ ] **Step 5: Record the decision** in `docs/DECISIONS.md`: one dated entry, "Fifth pass", saying the owner's reaction to the live page and the research overruled the earlier signature decisions: the lens is opened by the visitor, and the readouts rest hidden.
- [ ] **Step 6: Run the harness.** Expected: all pass.
- [ ] **Step 7: Commit** `The glass opens only when asked; hero readouts rest hidden`.

### Task 3: First screen of name, line and three tiles

**Files:**
- Modify: `src/components/sections/Hero.tsx`, `src/components/sections/Work.tsx` (only what moving Plate I requires), `src/components/AsBuilt.tsx` (unique ids if rendered twice), `src/components/InspectHint.tsx`, `src/components/SiteFooter.tsx` (the "updated" date), `src/app/globals.css`
- Create: `src/components/hero/Tiles.tsx`
- Test: `tests/browser/interactions.test.cjs`

**Interfaces:**
- Consumes: `nav` and `SectionWatch` from Task 1 (unchanged here).
- Produces: `<Tiles />` exporting three tiles with `data-tile="work" | "lab" | "contact"`. The Work tile's link is `a[href="#work"]`, the Lab tile is `a[href="/lab"]`, the Contact tile's main link is `a[href="#contact"]`.

Exact copy: Work tile "Work" and `${work.length} case studies`; Lab tile `${builds.length}` as the numeral, then "interactive experiments" and the title "Lab"; Contact tile "Contact", the email from `links.email` as plain text with its copy control (the tile's one link goes to `#contact`), "Mumbai, India · UTC+5:30", and "Résumé" only below `lg`, where the header shows no Résumé button (nothing is offered twice on one screen). The cue: keep `InspectHint`'s existing words.

- [ ] **Step 1: Write the failing browser specs:**
  - "the first screen: three tiles above the fold": at 1440x900 and at 1366x768 on `/`, each `[data-tile]` is visible and its bottom edge is at most `innerHeight`; at 390x844 the same.
  - "the first screen: a budget": at 1440x900, visible words whose boxes intersect the viewport (header and drawing labels included) number at most 95, and visible `a, button` intersecting the viewport at most 16; at 390x844 at most 60 words and 10 targets. (Today: 118 words and 30 targets at 1440.)
  - "the first screen: no nesting": `document.querySelector("a button, a a, button a, button button")` is null on `/`.
  - "the first screen: without JavaScript": context with `javaScriptEnabled: false`, 1440x900; all three `[data-tile]` are visible and their links have the hrefs above.
  - "As built: one visible toggle": at 1440x900 and at 390x844, exactly one `button.asbuilt-toggle` is visible, and all element ids on `/` are unique.
- [ ] **Step 2: Run** them. Expected: FAIL (no `[data-tile]`).
- [ ] **Step 3: Implement the first screen** as the spec's section 2 describes. From `lg` the Work tile holds the Plate I drawing with its As built lens and toggle as a raised sheet (two-layer soft shadow, no outline), and the ReplyAI card in Work shows the product screenshot (`image.detail`) instead. Below `lg` the tiles are compact (title and one line, the Lab tile dark with its numeral) and Plate I with As built stays in the ReplyAI card. If that needs two instances of the plate, only one may be displayed at any width and ids must stay unique; one instance placed by CSS is equally acceptable. The name is on one line from `lg`; first name roman, surname italic; keep its one-time ink. Role line, statement, then tiles, then the one-line cue on fine pointers. The accent colour is used on no first-screen text.
- [ ] **Step 4: Keep print whole.** The role block (since, city, stack, availability) and the contact links (email, LinkedIn, GitHub, X) stay in the DOM as print-only so the résumé's words are unchanged. Move the "updated" date to the site footer's meta line.
- [ ] **Step 5: Run the harness.** Expected: all pass; résumé check prints "matches the print view"; CLS 0.
- [ ] **Step 6: Commit** `First screen: the name, one line and three tiles`.

### Task 4: The lab, second and in its own look

**Files:**
- Modify: `src/content/lab.ts`, `src/content/types.ts` (the `Experiment` type), `src/components/sections/Lab.tsx`, `src/app/page.tsx`, `src/app/lab/page.tsx` (thumbnail markup moves out), `tests/lab.test.ts`, `src/app/globals.css`
- Create: `src/components/lab/LabThumb.tsx`
- Delete: `src/components/LabPreview.tsx`
- Test: `tests/lab.test.ts`, `tests/browser/interactions.test.cjs`

**Interfaces:**
- Produces: `lab` keeps its three entries without `preview`; new `export const labMore: readonly string[] = ["springs","halftone","glass","event-loop","dialog"]` in `src/content/lab.ts`.
- Produces: `<LabThumb slug title theme? sizes className? />` in `src/components/lab/LabThumb.tsx`: the still markup now in `src/app/lab/page.tsx`, where `theme="night"` forces the night still whatever the page theme. `/lab` uses it without `theme`, unchanged in output.

- [ ] **Step 1: Write the failing unit test** in `tests/lab.test.ts`: every slug in `labMore` and every featured slug exists in the registry; `labMore` has five distinct slugs, none featured; no featured entry has a `preview` property.
- [ ] **Step 2: Write the failing browser specs:**
  - "the lab band: second on the home page": on `/`, the `<section>` elements inside `main` with an id are ordered `intro, work, lab, experience, about, writing, contact`.
  - "the lab band: the count, three stills, five names": after scrolling `#lab` into view (the stills are lazy), inside `#lab`, an element `[data-lab-count]` whose text is the number of experiments (read it from `/lab`'s heading count); exactly three `img` whose `currentSrc` contains `-night`; five links whose hrefs are `/lab/<slug>` for `labMore`; one link to `/lab`; one link to `/lab#lab-made`.
  - "the lab band: readable in both themes": with `localStorage.theme` set to `day` and then `night`, the band's sentence has a contrast ratio of at least 4.5 against the band's computed background, and the band's background differs from `body`'s.
  - "the lab band: without JavaScript": with scripting off, the three still links and five name links are visible.
- [ ] **Step 3: Run** them. Expected: FAIL.
- [ ] **Step 4: Implement** the band as the spec's section 6 describes, and move it directly after Work in `src/app/page.tsx`. Sentence, exactly: "Each experiment is one idea, working, with a page on how it works. All were built by AI coding agents from a written plan, then checked by a second agent and by tests." with "built by AI coding agents from a written plan" linking to `/lab#lab-made`. Stills are lazy with fixed dimensions (no layout shift) and use the `@2x` files in `srcset`.
- [ ] **Step 5: Run the harness.** Expected: all pass; `/` stays inside the weight budget.
- [ ] **Step 6: Commit** `The lab is second on the home page, with its count and its own look`.

### Task 5: Work as three cards

**Files:**
- Modify: `src/components/sections/Work.tsx`, `src/app/globals.css` (Work rules, including its print rules)
- Test: `tests/browser/interactions.test.cjs`

**Interfaces:**
- Consumes: Task 3's placement of Plate I (card shows the screenshot from `lg`, the plate below it).

- [ ] **Step 1: Write the failing browser specs:**
  - "Work: three cards in a row": at 1440x900, the three `[data-spec^="Case "]` elements share one row (tops within 4 px) and each contains exactly one link to its `/work/<slug>` page that is in the tab order.
  - "Work: one line each": at 1440x900, each card's visible text is at most 45 words.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** the cards as the spec's section 5 describes: picture, title, the `kicker`, a small year and role line, one link ("Read the case study" for ReplyAI, "Read the overview" for the Clyra cases). ReplyAI keeps its proof line. Descriptions in the serif. The decisions list, facts table, numeral and year line, and the "Live site" and "Source" links leave the screen and stay as print-only.
- [ ] **Step 4: Run the harness.** Expected: all pass; résumé check passes.
- [ ] **Step 5: Commit** `Work: three cards, one line each`.

### Task 6: Finish, contact facts and documents

**Files:**
- Modify: `src/app/globals.css`, `src/content/profile.ts`, `src/components/sections/Contact.tsx`, `README.md`, `docs/NEXT.md`, `PLACEHOLDERS.md`
- Test: `tests/facts.test.ts`, `tests/browser/interactions.test.cjs`

**Interfaces:**
- Produces: `export const facts: { label: string; value: Text }[]` in `src/content/profile.ts`: `Location` with "Mumbai, India (UTC+5:30)", then `Overlap`, `Arrangement`, `Relocation` and `Available from`, each `draft("…")` with a short hint. `export const shownFacts = () => facts.filter(...)` returns only rows whose value is not a draft.

- [ ] **Step 1: Write the failing unit test** `tests/facts.test.ts`: `shownFacts()` has length 1 and its only row is `{ label: "Location", value: "Mumbai, India (UTC+5:30)" }`.
- [ ] **Step 2: Write the failing browser spec** "Contact: only verified facts show": in `#contact`, a list `[data-facts]` has exactly one row, reading "Location" and "Mumbai, India (UTC+5:30)", and the page text contains none of "Overlap", "Arrangement", "Relocation", "Available from".
- [ ] **Step 3: Implement** the list in Contact, and the finish from the spec's section 7a: a static paper grain on the page ground (CSS or inline SVG filter, no request, no animation, text contrast unchanged), at most three bordered elements on the first screen, a selection colour, hover states under 200 ms. Check the glass's drawing still measures the page correctly with the grain present.
- [ ] **Step 4: Update the documents.** `README.md`: the opening description and "Where to look" no longer describe the measure or ruler as first-screen moments. `docs/NEXT.md`: one dated entry pointing at the spec and listing what was left for later (the spec's call 7). `PLACEHOLDERS.md`: add the four draft facts under "Questions for you".
- [ ] **Step 5: Run the harness.** Expected: all pass.
- [ ] **Step 6: Commit** `Paper grain, quieter outlines, and the first contact fact`.

### Task 7 (stretch): A still that opens into its page

Only if Tasks 1 to 6 are done and green. Opening a lab still on the home band morphs it into the experiment page with React's `<ViewTransition>`, following `node_modules/next/dist/docs/01-app/02-guides/view-transitions.md`. Instant under reduced motion; no layout shift; the harness must still pass. If it fails any check, revert it and leave a line in `docs/NEXT.md`.
