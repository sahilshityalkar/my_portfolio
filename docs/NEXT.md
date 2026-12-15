# Next session: start here

Read README.md, docs/DECISIONS.md (especially "Fourth pass" and "Seventh
pass") and PLACEHOLDERS.md first. The latest work is on the branch
`redesign/quiet-front-door`; everything before it is on `main`.

## Latest (15 December 2026): the quiet front door

The home page was rebuilt so a recruiter understands it in a few seconds.
The work is on the branch `redesign/quiet-front-door`, not on `main` (every
push to `main` deploys), and waits for the owner to look at it in a browser.
The design and the calls made for him are in
`docs/superpowers/specs/2026-12-15-quiet-front-door-design.md`, the plan
beside it in `docs/superpowers/plans/2026-12-15-quiet-front-door.md`. The
research behind it is `reports/Top tech portfolios and psychology.md`, the
owner's own and not committed.

What changed: the first screen is the name, the role line, one sentence and
three tiles (Work with Plate I, a dark Lab tile with the count of
experiments, Contact with the address, "Mumbai, India · UTC+5:30" and Copy);
the header has five plain links; the ruler and the section numbers are gone;
the glass opens only when asked and the hero readouts rest hidden; the lab is
second on the page as a dark band (the count, three stills, five names);
Work is three cards; the page ground has a faint paper grain, the first
screen has three outlined elements, and Contact lists the facts an employer
abroad asks first (only the location until the owner writes the rest).
`docs/tools/verify-site.cjs` now takes the home page's LCP before its own
scroll walk, as a visit would.

Left for later, because they need the owner's facts or are separate work
(the design's call 7):

- Restructured case studies, with the decisions and the alternatives
  rejected.
- The early-lead scope statement.
- The full logistics block: overlap hours, working arrangement, relocation
  and start date wait as drafts in `facts` in `src/content/profile.ts`
  (PLACEHOLDERS.md, question 7).
- A fuller account of how he directs AI models.
- A command palette over the lab.
- The lab page's type labels.
- The résumé's employer descriptor.

Also open: trimming the sections below the lab (call 6), and whether `/lab`
takes the lab band's own look (call 3). Before merging: a pull request
(ask the owner first) so CI runs, the résumé check included, and a rebase
on `main`.

## 13 December 2026

A round of autonomous work from fresh design (8/10) and hiring panel
(6 / 7.5 / 5.5) reviews; see "Round, 13 December" below. The /lab index
shows a real still of every experiment (`docs/tools/lab-thumbs.cjs`), every
page ends in a contact footer and title block, ReplyAI's decisions have
their own linked drawing, the home Lab features three interface patterns,
the hero callouts and pan-and-zoom math are split out, the pure lab logic
has tests (37 in all), the résumé button says Print résumé, and a note at
the foot of /lab says the experiments were made with AI coding agents.

## Where things stood (5 November 2026)

Everything is committed on `main`. Two sessions of autonomous work with
independent reviewers (QA and performance, a hiring panel, a senior code
reviewer, a Lighthouse/axe/metadata auditor, a tech recruiter). Every
finding that did not need the owner's facts has been fixed.

The site now has, beyond the concept (glass, blueprint, As built, title
block):
- **Drag the measure** on the hero statement (canvas re-set, CLS 0).
- **A two-page print résumé** of the home page ("Résumé (PDF)" in the
  header and hero until `links.resume` exists).
- **A first screen that never waits:** role, company, city, stack and
  contact on the first painted frame; "Selected work" and the top of
  Plate I on screen from 1366x768 up.
- **Search and share:** a 143-character meta description in recruiters'
  words, a per-case share card, JSON-LD (ProfilePage/Person, CreativeWork,
  BreadcrumbList), favicon and apple icon, theme-color that follows Night.
- **Engineering:** the glass split into `glass/model.ts`, `glass/draw.ts`
  and the component; a cached lens scene (4x CPU: 17 ms a frame); nothing
  measured while closed; a reveal failsafe if scripts never run; unit
  tests (`npm test`) for the line breaker and the spring.
- **Writing:** five notes at `/writing` (home section, RSS, share cards),
  fact-checked against the code and history. Read them before sharing.
- **`docs/profile/`:** LinkedIn, GitHub README, résumé bullets and launch
  posts, ready to fill and publish.
- **A new `docs/demo.webm`** of every signature moment
  (`node docs/record-demo.cjs` re-records it).

Measured on the production build (Chromium):

| Check | Result |
| --- | --- |
| Lighthouse, every route | 100 / 100 / 100 / 100 desktop; mobile performance 99 to 100 (one noisy run at 91) |
| LCP desktop / 390 at 4x CPU / plus 1.6 Mbps, 150 ms | about 0.13 s / 0.22 s / 0.92 s |
| CLS | 0 everywhere: load, glass demo, scroll, As built, glass, measure drags, fonts delayed on a slow network |
| Overflow 320 to 1920, Day and Night, after using the measure | 0 |
| Em or en dashes in rendered HTML, every route | 0 |
| Glass lens, 4x CPU | 17 ms average, 16.8 ms p95 |

Latest round (5 November): a hiring panel (7.2, every "now" fix applied),
QA (8.5, all seven findings fixed) and a code review of the writing and
print code (7.5, all four findings fixed). Since then: "Résumé (PDF)" works
from every route (`/?print`), notes print cleanly, /writing has its own
share card, the glass follows code blocks scrolled sideways, and code
blocks are tab stops only when they scroll.

Review scores before that round: QA 7 (fresh reviewer, all its findings since
fixed), code review 7.5 (all bugs fixed), recruiter 6 and hiring panel 7.
The recruiter and panel scores are capped by the same thing: the lead
role rests on demo copy. **The six questions at the top of
PLACEHOLDERS.md are the highest-leverage next step.**

## Queued (hiring panel, 5 November: 6/10, capped by owner facts)

Done: a curated home notes list, honest proof lines, note wording; Clyra
cases II and III are compact rows (plate at index-card size on large
screens), so ReplyAI leads; ReplyAI's Decisions map each part of the
product to the constraint it answers (the second Plate I stays: it is the
drawing of those decisions); the Lab section is off the page until
`labLive` (numbers close up: Contact is 06). Next, none of which needs the
owner:
3. Print: consider a three-line Notes block if it still fits two pages.

Audit, 5 November (Lighthouse 13.6, axe 4.14): desktop 100 everywhere; axe 0
violations on every route at 1280 and 375 in both themes. Fixed: /writing
mobile LCP 3.5 s to 0.8 s (its first rows no longer wait for a reveal), the
case screenshot paints with the page (eager, high priority), code blocks are
labelled regions only while they scroll, a Blog JSON-LD on /writing, and
sitemap dates only where content has one. Then the Newsreader roman's
weight axis was cut to 300 to 400 (nothing is set heavier): 104 KB to 79 KB,
pixel-identical, every page about 25 KB lighter; /work/replyai mobile 94
(simulated LCP 3.0 s, now bound by framework JS on the throttled link).

## Panel re-score, 5 November (evening): 6.7 average

Engineering manager 6, staff engineer 7.5, recruiter 6.5. The panel found no
change without new facts that would move the average by half a point; its
three suggestions are done (ReplyAI decisions link to their code, the
printed résumé carries them, L during the glass demo keeps the lens). It
also surfaced one wrong claim, now fixed: the safety engine routes risky
incoming complaints to review; it does not check outgoing replies.

What moves the score now is the owner's, in this order: Clyra team size,
scope and one real number per Experience line; 2021 to 2024; a résumé PDF;
work mode and notice period; making this repository public (the notes quote
its code) and setting `links.source`; reading every note and the About copy
and rewriting them in your own voice.

## How to verify

```bash
npm run build && npm run start   # :3000
npx tsc --noEmit && npx eslint .
```

The checklist used every round: no horizontal overflow at 320, 375, 390,
768, 1024, 1440 and 1920 in Day and Night; reduced motion; keyboard order
and focus; the glass (L, click empty space to flood) and the As built lens;
the measure drag; no console errors; CLS 0 including the automatic glass
demo and long drags; zero U+2014 and U+2013 in the rendered HTML of every
route.

## Still pending from the owner

In priority order (details in PLACEHOLDERS.md):

1. Résumé PDF at `public/resume.pdf`, then `links.resume = "/resume.pdf"`.
2. Real Clyra facts: team size, what you own, one outcome you can share.
   These replace the demo lines in `experience.ts` and cases II and III.
3. An in-app ReplyAI screenshot (inbox, replies, approval) to replace the
   marketing-page one in `public/work/replyai.png`.
4. Confirm or remove the availability lines and the reply-time promise.
5. Read the 100 lab experiments at /lab (built by AI agents and reviewed;
   see PLACEHOLDERS.md) and decide whether to say how they were made.
6. Deploy on Vercel and connect sahilshityalkar.com.

Known, deliberately left: 320x568 phones do not show the Work rule on the
first screen. Case pages print on their own (two to three A4 pages, plates
drawn, draft sections left out), but the résumé is the home page.

## Round, 13 December (queue)

Two days of autonomous work, asked for on 13 December. A scheduled task
picks one or two items per run; findings from fresh design and hiring-panel
reviews are queued here, highest impact first.

- [x] Round 2 reviews: design done (7.5/10), accessibility and QA done (8.5/10, no blockers).
  Fixed: lab anchor offsets under the sticky subject bar, footer moved out of main
  (contentinfo landmark, h2), TitleBlock Inspect button name and shortcut, L key
  skipped inside listbox/grid/tree/menu widgets, tabs experiment heading level,
  mobile menu numbers hidden from screen readers, case caption wrapping, ReplyAI
  alt text, keyboard scroller for the decisions drawing on phones, lab cards named
  by title and described by summary, domain line breaks, footer year hydration.
- [x] A11y follow ups: the decisions drawing now sits on the text column right
  under its list (three of four rows share the screen with the whole drawing at
  1440x900); an "L key" on/off switch in the title block (aria-pressed, kept on
  the device; hints and aria-keyshortcuts follow it); slider outputs no longer a
  second live region; the home caret pulses three times, then rests.
- [x] R1. Bug: the ruler clearance subtracted a negative number below
  1440 px, ballooning the right gutter (264 px at 1024). Fixed.
- [x] R2. Night: the case page's product screenshot is dimmed like As built.
  The crop is in the image itself; a better screenshot is the owner's.
- [x] R3. Not done, by choice: at 390 the surname spans about 70% of the
  width and the first screen holds name, role, company, city, contact and
  the Work cue; a larger name pushes the cue off.
- [x] R4. /lab: the sticky subject bar should show the current subject (and
  scroll it into view on phones).
- [x] R5. Title block: "Transfer 0 KB" on a cached visit.
- [x] R6. Case pages: Year, Role and Stack beside a one word title at lg and
  up, as a ruled column (longer titles keep the facts under the lede). Clyra
  decisions became rows in H9 (demo() is a plain string, so rows keep it).
- [x] R8. One name for the print action everywhere, no down arrows.
- [x] R9. Writing at xl: a sticky contents list in the empty right margin;
  note numbers on the /writing index.
- [x] R10. 404: a way on (the cases, the latest note) and the footer.
- [x] R11. Blueprint labels were painted over by an outer box's padding
  hatch drawn after them: labels now go on after every box. (The Night
  header band is left: it is the paper colour, as by day.)
- [x] R12. Phones: section numerals and titles share no edge; the case
  screenshot caption truncates the URL.
- [x] /lab: a factual note on how the experiments were made (AI coding
  agents, a written plan, a second agent and automated tests).
- [x] Queue the design/craft review findings. Design review, 13 December:
  8/10 ("inner pages lose the visual standard the home page sets").
- [x] D1. /lab index: a real thumbnail per experiment (captured from each
  stage, Day and Night, lazy), a denser grid at lg, the tech line cut down,
  a sticky subject nav.
- [x] D2. Every page ends in the title block with contact (move TitleBlock
  into the layout, sheet named for the route).
- [x] D3. Case pages: ReplyAI's decisions get their own drawing (channels,
  safety, brand voice, approval) numbered as listed and linked both ways on
  hover, in place of a repeat of Plate I; text-balance on the h1.
- [x] D4. Header résumé button: never wraps, same case on every route.
- [x] D5. The fixed ruler's labels touch right-aligned content at lg.
- [x] D6. Touch: the Inspect control is a bare magnifier read as Search;
  show its label from about 360 px.
- [x] D7. Springs: the time axis is three quarters flat; scale it to the
  settle time. Check other charts.
- [x] D8. Writing: wider code and figures at lg, body 18 to 19 px, a figure
  or lab link in the measure note.
- [x] D9. Home Work: compact Clyra rows show no plate below lg; dead half at
  1440; a 130 px gap before Experience.
- [x] D10. Tap targets under 32 px on phones (mono links), 2 px focus ring.
- [x] D11. Separators: no line starting with a dot (ProofLine); the lab
  index no longer has a tech column to break.
- [x] D12. As built at Night: brightness(0.8) muddies the product white.
- [x] Queue the hiring panel findings. Panel, 13 December: EM 6, staff
  7.5, recruiter 5.5 (capped by owner facts, as before). Changes that need
  no new facts, in order:
- [x] P1. `profile.updated` says November 2026; the lab landed in December.
- [x] P2. "Résumé (PDF)" opens a print dialog until `links.resume` exists:
  label it for what it does (Header, Hero, Contact).
- [x] P3. Unit tests for the pure lab logic (virtual-list/fenwick,
  command-palette/fuzzy, optimistic-ui/sim) with node:test.
- [x] P4. Home Lab: feature product-frontend patterns (Optimistic UI,
  Combobox, Virtual list) instead of three graphics pieces about the site.
- [x] P5. Print résumé: a short Writing and Lab block if it still fits two
  pages (was queued item 3).
- [x] P6. Not done, by choice: the header nav already shows Writing 05 and
  Lab 06 on the first screen, and the hero is tuned to fit 1366x768.
- [x] P7. Split the largest files: HeroCallouts.tsx (577 lines) is now 99,
  with hero/MeasureCallout.tsx and hero/layout.ts; pan-and-zoom's view
  arithmetic is in view.ts with tests. Loupe.tsx and swipe-actions are
  left whole: one component each, and the Loupe is the signature.
- Not done, by choice: unlinking Clyra cases II and III (the site is not
  live; the owner's facts are the fix).


### Design review, round 4 (8/10): the lab, the notes, motion

- [x] L1. Lab sliders are the browser default and 20 px tall: hairline track,
  diamond thumb like the hero measure, 36 px hit area.
- [x] L2. Hover timing has no system: one default duration and curve.
- [x] L3. No feedback while a page loads: a thin line under the header.
- [x] L4. Lab subject bar: stays scrolled after return to top; no sign it scrolls.
- [x] L5. Lab captions: long sentences in tracked caps.
- [x] L6. Note contents list never shows the current section.
- [x] L7. Print: a lead-in sentence stays with its code; lab pages print without
  their controls or the next and previous links. (Kerning's 220 px word is still
  cropped on paper: it is HTML text, not a scalable drawing.)
- [x] L8. Page entrances inconsistent between templates.
- [x] L9. 404: counts read as index numbers.
- [x] L10. Lab index at 768: two columns of large thumbnails, very long.
- [x] L11. Thumbnails at different scales: all 200 retaken through one 600x450
  window (2.2 MB, as before).
- [x] L12. Phone lab list clamps summaries to two lines.

### Hiring panel, round 3 (tech lead 7, design EM 8, recruiter 8)

axe-core: 0 violations on 15 pages in both themes at 1280 and 390.

- [x] P3-1. Every lab page reads "Added 3 Dec 2026". Declined: the date is
  true, and /lab says plainly how the experiments were made.
- [x] P3-2. About, Interface quality: the proof pointed at the footer's web
  vitals, which prove nothing about keyboard use. Now /lab/combobox; the body
  says "a measured frame budget" (the loupe note) instead of "budgets".
- [x] P3-3. Home Writing intro: "behind ReplyAI and this site".
- [x] P3-4. Hover and L copy on touch. Not reproduced: the panel browsed with a
  fine pointer at 390; on a touch device the caption says Tap and the L switch
  is hidden.
- [x] P3-5. Hero readouts. Declined again (signature).
- [x] P3-6. Résumé: Experience first. Declined again (three pages).
- [x] P3-7. Nav numbers start at 02. Kept: they are the sheet numbers.
- [x] P3-8. Home cards had two links to the same case: Read the case study is
  now pointer only (tabIndex -1, aria-hidden); the title is the one stop.
- [x] P3-9. Theme toggle shows the current theme. Kept: it reads as a state,
  and its accessible name says what it does.
- [x] P3-10. Straight apostrophe in the print proof: that text is gone.
- [x] P3-11. No browser automation in the repo: CI now serves the production
  build and runs docs/tools/verify-site.cjs in Chromium on every push; actions
  moved to v6 (Node 24). Green on 6408da2.

### Design review, round 3 (8/10)

- [x] G1. The idle lens demo fires after As built was pressed, and turns it off.
- [x] G2. Case facts cramped at 768 to 1440 (three narrow columns), off grid on Clyra.
- [x] G3. Plate II centred on a left aligned grid (Clyra student app).
- [x] G4. Header moves between / and other pages (ruler gutter applies to it).
- [x] G5. Drawing labels about 5 px at small plate sizes.
- [x] G6. Separators hang at line ends (proof line, work aside, Source).
- [x] G7. Straight apostrophes in notes and lab copy.
- [x] G8. Footer title block: the L switch reads as a second label; order differs on /.
- [x] G9. Print: short links indented; Live site in sentence case.
- [x] G10. Product frame crops mid line: needs a new screenshot from the owner.
  Night already dims it (brightness 0.9); left there.
- [x] G11. Lab control labels misaligned (kerning, easing).
- [x] G12. 404 list column; phone menu Print résumé case; double rules on phones.

### Hiring panel, round 2 (EM 6.5, staff 8, recruiter 7)

- [x] H1. ReplyAI case: frontend decisions mined from the public repo (server
  and client split, streaming drafts, approval inbox state), with Code links.
- [x] H2. ReplyAI proof line leads with "caught a bug 22 tests missed", which
  reads as a testing failure. Reword truthfully, per the green build note.
- [x] H3. Mobile menu: email, copy and Print résumé in place of the Inspect tip.
- [x] H4. Hero facts (since, city, stack, open to) are 11 px grey caps.
  Declined: the role and company are already in the serif reading size, the
  details are the drafting hand by design and pass contrast (5.5 to 5.9:1).
- [x] H5. Hero instrumentation crowds the skim. Declined: it is the signature,
  and name, role, company, city and contact are all on the first screen.
- [x] H6. Home ReplyAI card opens on the wireframe. Declined: drawing first,
  product on hover or As built is the signature; the caption says so.
- [x] H7. Printed résumé: eyebrow and section numbers dropped, links print one
  short address each, the note titles are listed, still two pages. Experience
  stays on page two: first, it left half of page one empty (the ReplyAI entry
  cannot split) and ran to three pages.
- [x] H8. Loupe note: put the average and the headless caveat in the dek.
- [x] H9. Clyra decisions as rows, keeping the demo() mark on each row.
- [x] H10. Home Writing list: out of order note numbers; show topics only.
- [x] H11. Command palette lab on touch: touch wording; breakdown row wraps.
- [x] H12. Note dates: month and year only. Declined: the dates are true, and
  hiding them to look less batched would be the wrong kind of polish.

## Hiring panel round 6, 14 December (director 5, staff code review 7, search recruiter 7)

111 URLs: no errors, no console errors, no dashes, unique titles and descriptions; tsc, eslint, 93 tests pass.

- [x] P6-1 command-palette and link-graph ship the whole lab registry (75 KB gzip) and link-graph every post body.
  Done: an optional props.ts per experiment builds data on the server; the generator emits a page that spreads props() into Build. About 75 KB less JS on each page.
  Emit a slim lab index for client code; build the graph on the server.
- [x] P6-2 CI has no performance budget. Fail verify-site on JS and transfer per route, and on LCP.
- [x] P6-3 The browser check covers 8 of 111 URLs. Read routes from the sitemap; run labcheck in CI.
- [x] P6-4 74 of 111 descriptions run past 160 characters; case descriptions sell the product, not the engineer.
  Keep to 155, test it; case descriptions say what Sahil did.
- [x] P6-5 Printed proof pointers are relative paths; the print note hardcodes the domain and lists titles only.
- [x] P6-6 Printed résumé text extracts out of order (Experience columns, What I bring); a URL breaks at its hyphen.
- [x] P6-7 "Built with AI coding agents, then reviewed" reads as human review. Match the /lab wording.
- [x] P6-8 Home share card: the lens splits the surname so "Shit" reads alone at thumbnail size. Note and lab cards
  print "/writing" or "/lab", not the page's path.
- [x] P6-9 The web-vitals logic in TitleBlock is untested; verify-site sums every shift instead of session windows.
- [x] P6-10 The X handle is hardcoded in 6 files; share metadata rebuilt by hand per route; shortUrl not reused.
- [x] P6-11 Dead code (InspectButton.tsx, kit lerp), a doubled doc comment, a stale date in PLACEHOLDERS.md.
- [x] P6-12 ReplyAI code links use /blob/main/ though the claims were checked at 209c9de. Pin them.

## Design round 6, 14 December (interaction and motion, 8/10)

All 100 experiments at 1440 and 390 at 2x: no console errors, no overflow, 2x canvases, p95 16.7 ms on autoplay,
reduced motion respected (toasts aside), focus rings everywhere.

- [x] D6-1 The first-visit demo hands the lens to the pointer and leaves it open; a click (or a drag-select) then floods
  the page. Close it when the demo ends unless the visitor asked; ignore clicks after a drag or with a selection.
- [x] D6-2 The theme wash takes 1.35 s and swallows clicks; the 0.985 settle leaves a dark border. Shorter, skip a
  running transition, drop the scale.
- [x] D6-3 Stroked variable Newsreader shows overlapping contours (hero draft, glass headings). Needs an overlap-removed
  static instance for the outline phase.
  Done without a new font: stroke first, then a paper fill on top (paint-order on the hero, fillText in the glass);
  the fill covers the stroke's inner half and every overlap inside the letter. Checked at 2x in both themes.
- [x] D6-4 Notes have no contents below 1280. Add a details "In this note" under the meta row.
- [x] D6-5 Life at 390: 5 px cells, no grid lines. Bigger cells on small screens.
  Partly: the grid is drawn (fainter) down to 4 px cells. A finger-sized grid needs a pannable viewport; left.
- [x] D6-6 No :active feedback on buttons; 36 px buttons on touch.
- [x] D6-7 The lab subject bar's mask removes its background: content shows through its right edge at 390.
- [x] D6-8 The navigation line retracts on arrival instead of completing.
- [x] D6-9 The phone menu label swap nudges the header 7 px; close is instant; last row lacks a rule.
  Done: label swap holds one cell; the last row has its rule. Close stays instant (no exit animation).
- [x] D6-10 Code blocks overflow by a few px at 1440; phones scroll prose comments sideways. Wrap with a hanging indent
  on narrow screens; keep desktop lines inside the column.
  Done: below 1024 code wraps, each line hanging under its own indent. Desktop keeps scrolling.
- [x] D6-11 InspectHint tells touch visitors to press Esc.
- [x] D6-12 Pan and zoom: the "side 100" label collides with a line.

## Hiring panel round 5, 13 December (design-led HM 7, interviewer 6, founder 7)

New panel: a design-led hiring manager, the technical interviewer (checked claims against the ReplyAI repo at 209c9de),
a non-technical founder on a phone. 111 pages: no dashes, no contrast failures, no overflow, print fits 2 pages.

- [x] P5-1 "This visit" in the title block keeps the hard load's LCP and adds every later transfer after a client-side
  navigation. Label it as the first load, or measure only the route.
- [x] P5-2 Printed résumé clips "sahilshityalkar.com/writi"; the three printed proofs are set three ways.
- [x] P5-3 The open mobile menu lets Tab reach the footer (it moved outside <main>). Make it inert too.
- [x] P5-4 Interface quality claims accessibility and full keyboard support with ReplyAI as proof; ReplyAI's own inputs
  are unlabelled. Make the body say what the proof shows.
- [x] P5-5 The loupe note quotes lines that moved to glass/plan.ts. Update the snippets; test that every captioned
  snippet exists in the file it names.
  Done: tests/notes-code.test.ts found drift in three notes (loupe, measure, title block); all three now match.
- [x] P5-6 Print says "This page shows its own construction". Give paper its own sentence.
- [x] P5-7 The page ignores the OS dark setting while the favicon follows it. Start from prefers-color-scheme when
  nothing is saved.
- [x] P5-8 The ReplyAI screenshot shows the product's own em dash. Declined in code: it is the product's copy, the
  in-app screen needs the owner's login, and cropping above the buttons leaves a hero with nothing to show.

Interview probes for the owner (ReplyAI repo, not this one): ApprovalInbox drafts are seeded once from props, so a
regenerate shows the old draft; three update calls in api/replies/[id]/route.ts ignore `error`; safety rules are
English substrings ("sue" matches "issue"); one workingId re-enables a busy card's buttons.

## Design round 5, 13 December (craft 8/10)

Read-only design review at 320 to 1920, both themes, reduced motion, keyboard, 112 routes, print. axe: 0 violations
apart from the nested footer landmark on /.

- [x] D5-0 The home footer's role="contentinfo" sits inside <main> (axe: landmark-contentinfo-is-top-level). Render it
  outside <main>.
- [x] D5-1 DotList clips an item wider than its column (proof line at 768 to 783) and the headline proof orphans "live" at
  1440. Let an item wrap when it can't fit; check the work column.
  Done: an over-long fact wraps inside its own box (balanced); the ReplyAI proof now lists the two short facts first.
- [x] D5-2 Long-form measure runs 80 to 90 characters (62ch and 41rem in Newsreader). Cap in rem for about 66.
  Done: measured medians now 65 (notes), 65 (case bodies), 66 (lab bodies).
- [x] D5-3 ReplyAI screenshot: soft at 2x, unreadable on phones, cropped mid-card, and carries the product's own em dash.
  Needs a recapture from the live app (owner screenshot is already listed); meanwhile check what can be done in code.
  Done in code: recaptured at 2848x1728 from the live site with the original framing (sharp at 2x), and a square
  centre crop on phones so the text can be read. The in-app inbox needs a login: still the owner's.
- [x] D5-4 Decisions plate on phones hides step 3 off-screen with no scroll cue. Add a cue or stack it under sm.
- [x] D5-5 Hero stack line and SiteFooter meta line end lines with a dot. Use DotList.
- [x] D5-6 Lab thumbnails are 480x360 (0.59x on retina in Start here) and many crops cut words. Shoot at 2x, frame
  whole elements.
  Done: every thumbnail also ships at 960x720 (@2x, srcset). Reframing crops that cut words is left: the fixed
  window keeps every card at one scale, which the last round asked for.
- [x] D5-7 Home Writing and Lab lists use 9rem and 8rem lead columns; neither lands on the grid. Share one width.
- [x] D5-8 "What I bring" proof labels sit at different heights. Top-align them across the cards.
- [x] D5-9 Inline code chips' side padding reads as a space before punctuation. Trim it.
- [x] D5-10 Add text-wrap: pretty to prose, case bodies, Experience bullets, toolkit values, the case kicker.
- [x] D5-11 Plate II "NEXT" label touches its ring (Plate.tsx:137). Move it out.

## Hiring panel round 4, 13 December (EM 6, staff 7, recruiter 7)

Read-only panel against the production build, 111 routes crawled: 0 console errors, 0 overflow, 0 contrast failures,
0 dashes, CLS 0, LCP 0.12 s, résumé prints on 2 pages.

- [x] P4-1 The lab's AI-agent disclosure sits only at the foot of /lab while the home page and the About proof use the lab
  as evidence of skill. Say it where the lab is introduced (home intro, /lab header) and point the Interface quality proof
  at the owner's own ReplyAI interface code instead.
- [x] P4-2 All 100 experiments show "Added 3 Dec 2026" (and dateCreated). Drop the visible row and the JSON-LD field.
- [x] P4-3 Experience: the Clyra role is a <p>; make it an h3 like Education.
- [x] P4-4 Card links (PostList, home Lab rows) take the whole card text as their name. Name them by the title.
- [x] P4-5 "Read the case study" is aria-hidden (voice control can't reach it). Keep tabIndex -1, drop aria-hidden.
- [x] P4-6 The ruler repeats the 7 header nav links as tab stops. Take it out of the tab order and the tree.
- [x] P4-7 Home has no contentinfo landmark. Move the title block and © into a <footer> outside <main>.
- [x] P4-8 README says Node 20.9+, but the tests need native type stripping (22.18+). Add engines and .nvmrc; quiet
  MODULE_TYPELESS warnings.
- [x] P4-9 Unit tests cover 4 logic modules. Add table tests for cron, undo history, rate limiting, JSON parse, glass model.
  Done: tests/lab-logic-2.test.ts, 36 cases (the lens maths is in glass/optics.ts; model.ts only reads the DOM). They
  found two bugs, both fixed: cron runs came out of time order in the repeated hour of a clock going back, and a lone
  surrogate half was counted as four bytes.
- [x] P4-10 Loupe.tsx is one 400-line effect. Extract pure pieces (sizing, cache key, demo scheduling) and test them.
  Done: the decisions (lens size, window, small or full, scene key, aperture target and spring, adaptive quality,
  whether the demo may run) live in src/components/glass/plan.ts with tests/glass-plan.test.ts. The effect still owns
  the springs, listeners and canvas; splitting those further would trade clarity for indirection.
- [x] P4-11 The first-visit lens demo still fires after a scroll down and back. Clear the timer on scroll.
- [x] P4-12 DotList separators are read aloud. Use content: "·" / "".

## Lab review, 4 December (QA and hiring panel)

Fixed: a hidden stage no longer crashes four canvases or floods five SVG
experiments with NaN (the canvas-size hook and each SVG measure ignore a
zero box); the no-JS note shows only with scripting off (noscript), not
when the boot failsafe lifts `.js` during a slow load; a button that
disables itself hands focus on instead of dropping it; `--ink-3` darkened
to pass 4.5:1 on every panel in both themes; prev/next follows the index's
subject order (Interface first) and the breadcrumb subject links back; a
"Start here" six on /lab; the repeated "decision worth noticing" opener
rewritten in 38 notes; Springs opens on the per-frame comparison with a
stiff spring and a drift readout; Glass fits phones; home summaries match
the experiment pages; the lab JSON-LD no longer names an author.

Left, none of which needs the owner:
1. ~~hatching: a 190 to 240 ms long task on load~~ Done 4 December: the
   ray tracing runs in four bands and the outline in its own task, after
   first paint; the longest load task is now 108 to 127 ms (5 runs, desktop
   Chromium), the drawing pixel-identical. What remains is shading plus
   hatching in one render (about 80 ms warm), kept together so a drag of
   the light stays one update; a worker is the next step if phones need it.
2. ~~Tap targets under 24 px on phones~~ Done 4 December: json-explorer's
   text buttons are 24 px tall. The other two were not real: least-squares
   points already take touches within 22 px (44 across), and the contours
   probe is the whole map (any tap picks a cell).

Needs the owner: whether to say the lab was built by AI agents and
reviewed; a public repo so `links.source` shows each experiment's source;
first-person notes on the Start here six, in your own words.


## Design round 7 (14 December, 8/10)

- [x] D7-1 The As built reveal and the ReplyAI image show the marketing hero ("Try it free — no card needed" puts an em dash on screen). Recapture "See what it generates"; dim in Night.
- [x] D7-2 Printed résumé: Clyra Experience starts on page 2. Print Experience straight after the header.
- [x] D7-3 About a quarter of the lab thumbnails crop to fragments (regex, cron, contrast, layered shadows, pan and zoom, virtual list, swipe actions, toasts...). Override crops and regenerate.
- [x] D7-4 Lab cards clamp descriptions mid-word ("a scre…"). Clamp at a sentence or clause.
- [ ] D7-5 Clyra case pages are text only next to ReplyAI. A small drawn plate per decision until the owner's facts arrive.
  Parked: those decisions are demo copy, and a drawing of them would dress placeholder claims as evidence. Draw them once the owner confirms the facts (PLACEHOLDERS.md).
- [x] D7-6 Decisions get about 290 px at 1440 with 500 px empty beside them. Widen .decision-row at lg.
- [x] D7-7 Home Writing tags wrap as "PERFORMANCE ·" / "CANVAS". No break inside a tag; the dot travels with the next tag.
- [x] D7-8 Five notes dated 3 to 5 November read as a batch. Month and year on the index and cards.
- [x] D7-9 Loupe note: title says p95 50 to 16.8 ms, summary says average 21.8 to 17.6 ms. Lead with the p95.
- [x] D7-10 Touch targets under 24 px on phones: header name link, "Selected work ↓", the X link.
- [x] D7-11 Theme toggle loses its label only at 1024; the case summary nearly touches the meta table at 768.
- [x] D7-12 Footer Inspect cell reads "PRESS L  L SHORTCUT ON". One label.

## Hiring panel round 7 (14 December: director 6, principal 5, product 5.5)

- [ ] P7-1 OWNER: the repo is public, so PLACEHOLDERS.md ("demo content"), docs/NEXT.md (panel scores) and docs/profile (drafted posts) are readable. Make the repo private or move those docs out (history keeps them either way).
- [x] P7-2 Authorship: all commits are by Claude. Say how the site was built in the README (done here); a footer line is the owner's call.
- [ ] P7-3 OWNER: 36 demo() strings carry the whole Clyra story. Answer PLACEHOLDERS.md 1 to 3, or cut cases II and III to a paragraph.
- [ ] P7-4 OWNER: first-person notes describe work the history attributes to agents. Redo and rewrite, or disclose.
- [x] P7-5 The printed lab line drops the AI disclosure the web page carries.
- [x] P7-6 No résumé file to forward (links.resume is null).
- [x] P7-7 ReplyAI's proof line leads with a bug (now the safety decision); its Outcome about users waits on the owner.
- [ ] P7-8 OWNER: Clyra decisions show no constraint, alternative or result.
- [x] P7-9 The lab is 87% of the code; point reviewers at the core.
- [x] P7-10 Seven review screenshots in the repo root (removed); six @media print blocks in globals.css.
  Kept: each print block sits beside the component rules it overrides (main résumé block at the page rule); merging them would separate each from its screen styles.
- [x] P7-11 Tests are logic only; add a Playwright spec for the glass and keyboard path, and an axe pass. Done inside verify-site (CI): a Tab walk on one page of each kind at 1440 and 390 (ring, on screen, not covered), skip link, phone menu focus and Escape, glass by keyboard, and a static pass (names, alt, labels, ids, ARIA references, headings). No axe: it would be a new dependency; the static pass covers what axe flagged here before. Proven to fail on a page with rings removed. Found one bug: aria-controls pointed at a menu that only exists when open.
  Parked: verify-site and labcheck already drive the glass, As built, keyboard focus and every route in a real browser in CI; @playwright/test and axe-core would be the first new dependencies. Revisit if the owner wants them.
- [x] P7-12 Print: "Toolkit" for skills (done: "Skills" on paper); Type 3 fonts; About runs long on paper.
  Type 3: Chrome embeds the variable Newsreader that way, but every font carries a ToUnicode map (pdffonts: uni yes) and pdftotext reads the text cleanly, so a second static print font is not worth its weight. About still fits page two.

Interview probes: what did you decide and what did agents write (show a rejected change); Clyra team size and one heatmap decision you got wrong; when is returning 200 after a failed history insert the wrong call.

## Design round 8 (14 December, 8/10)

- [x] D8-1 Back navigation replays reveals and re-inks the hero name. Instant on back/forward; ink once per session.
- [x] D8-2 Header Résumé button clipped at 768 to 818 px (sm:flex while the full nav shows from md).
- [x] D8-3 Phone menu still says Print résumé; inner-page footer leaves out Résumé.
- [x] D8-4 /lab scrolls 24 px sideways at 320 ("document.startViewTransition" in a card summary).
- [x] D8-5 404 copy is museum language; its footer shifts (CLS 0.001) when the sheet path fills in.
  Done: plain copy, sheet path drawn by the server (no hydration mismatch). What is left (0.002 at 1440) is fonts swapping in: Next does not preload fonts on an unknown route.
- [x] D8-6 Experience body starts on column 6, two columns off its heading; note and lab-note edges drift.
  Done: Experience and the note reading column start on column 4 from lg. "How these were made" stays on the lab page's own 4rem subject grid, which it mirrors.
- [x] D8-7 Next links, breadcrumbs and numbering differ by template; lab sequence reads 060 · 027.
- [x] D8-8 Home Writing tags start a line with a middle dot. Use DotList.
- [x] D8-9 Home Lab rows on phones: 88 px thumbnails and 7-line summaries.
- [x] D8-10 As built shows "AS BUILT" twice (button and stamp; stamp clipped at 390).
- [x] D8-11 Note endings: email twice within 500 px. "Written by" to name and role.
- [x] D8-12 Doubled rule in the phone menu above Get in touch.

## Hiring panel round 8 (14 December: director 6, principal 7, design 8)

- [x] H8-1 Résumé PDF links pointed at localhost; LinkedIn, GitHub and X were not clickable (zero-height boxes in print). Now canonical, tagged PDF with outline, and --check fails on a local or missing profile link.
- [x] H8-2 Résumé names no note: list the two strongest notes with titles and addresses in print.
- [x] H8-3 The lab's AI line reads as a disclaimer. Frame it as the method: written plan, second-agent review, tests for keyboard, themes, phone widths, console.
- [x] H8-4 ReplyAI decisions are features. Add the real trade-off (history insert fails: return replies, log loudly, schema gate) with the code links.
- [~] H8-5 Proof undersells: the note measured 2.6 to 2.9 s live. Check the note before changing "under 5 s".
  Parked: the 2.6 to 2.9 s figure is one localhost session in the note. The headline keeps the product promise until the owner confirms a measured number.
- [x] H8-6 First-visit glass demo covers the statement at 1440; first FPS sample reads 0.
- [x] H8-7 ReplyAI on a phone: the screenshot text is about 5 px; the Decisions plate scrolls sideways and hides approval and Send.
  Done: below 700px the decisions are drawn top to bottom (every step and Send on screen). The screenshot stays an overview on a phone; its address now opens the live page, where the words can be read.
- [~] H8-8 Product screenshot carries em dashes (ReplyAI's own copy). Crop to a dash-free pair, or owner recaptures.
  Owner: both reply labels in the live page carry the dash, so no crop avoids it. Remove the dashes in ReplyAI, then recapture.
- [x] H8-9 axe label-content-name-mismatch: title block "Open the glass" vs aria-label "Inspect the page"; card links named by title only.
  Done: the title block button is named by its visible words. Cards keep the title as their name and the summary as description: the name is the words a speech user would say, and the whole card read as a name is worse for a screen reader.
- [x] H8-10 768 header has no Résumé or menu; hero readouts compete with role and statement at 1440.
  Done: the header Résumé shows from 860px (hidden only from 768 to 859, where the full nav needs the room). The hero readouts stay: they are the drawing the site is built on, and they sit in ink-3 beside the ink role and statement.

## Design round 9 (14 December, 8.5/10)

- [x] D9-1 Lab stages grow after hydration: kerning (CLS 0.06), split-pane (0.059), line-breaking (0.021). Reserve the stage height.
- [x] D9-2 Home header right edge 8 to 15 px past the content when the ruler shows (1024+).
- [x] D9-3 Plate I hides its "< 5 s" label on phones, leaving a bare dimension line.
- [x] D9-4 plucked-string labels overprint the plot at 320 and 390.
- [~] D9-5 As built toggle inset 0 on phones vs 8 to 12 px elsewhere; 28 px tall at 320.
  Kept: on a phone the toggle is a tab cut into the plate corner (border on two sides), which is why it has no inset; with one it would sit on the top card.
- [x] D9-6 Hero bottom row on three baselines from 640 to 1023 (callout pb-[0.6875rem]).
- [x] D9-7 "UNDER 5 S" in tracked capitals.
- [x] D9-8 "a data-loss bug 22 passing tests missed" misreads.
- [x] D9-9 Case facts table starts on different rows across the three case pages.
- [x] D9-10 Footer sheet cell breaks the domain at 320 and 390.
- [x] D9-11 /lab Start here repeats the Interface cards right below. One pick per subject.
- [x] D9-12 Glass bar says "flood".

## Hiring panel round 9 (14 December: director 6, principal 7, design 7.5)

- [x] H9-1 Lab intro leads with volume and agents; lead with what the three featured experiments show, disclosure as one clause.
- [x] H9-2 No code visible behind the lab: a short excerpt on the featured lab pages.
- [x] H9-3 Résumé proof addresses on page 2 are plain text; the interface proof drops #the-interface.
- [x] H9-4 ReplyAI case: the 853 px screenshot fills the second screen; cap it.
- [x] H9-5 Clyra rows: "Read the case study" overpromises four short sections; Experience repeats the rows.
  Done: compact rows say "Read the overview". Experience keeps its bullets until the owner's Clyra facts arrive (they are demo copy).
- [x] H9-6 Case calls to action are 11 px mono like metadata.
- [x] H9-7 Reveals start at the viewport edge and take 0.9 s; a skimmer sees half-faded sections.
- [x] H9-8 Lab thumbnails cut live text mid-word (Dialog, Kerning, Glass).
- [~] H9-9 768 to 859 has no header Résumé. Kept: decided in H8-10; the hero links it on the first screen.
- [x] H9-10 "L KEY [ON]" reads as a status light; theme toggle shows the current theme.
  Done: the footer switch reads "Shortcut L [on]". The theme button keeps showing the current theme with its half-moon icon, the usual pattern.

## Design round 10 (14 December, 8.5/10)

- [x] D10-1 First screen gives its best spot to the Inspect hint; put the three-case index there, availability in serif.
- [x] D10-2 ReplyAI screenshot cropped mid-line at 1024+, unreadable square on phones.
- [x] D10-3 Proof line wraps into "live risky complaints go to a person"; separators lost at the break.
- [x] D10-4 Home heading sizes inverted (Selected work 64px vs 41.6px; item h3 as large as section h2).
- [x] D10-5 Header is frosted glass (backdrop blur); make it opaque with a rule once scrolled.
- [x] D10-6 Lab index thumbnails uneven, small type, Start here inset 20px.
- [x] D10-7 About 94 lab cards end in an ellipsis.
- [x] D10-8 Work row I cramped at 768; stack below lg.
- [x] D10-9 Lab notes set identifiers in serif; render backticks as code.
- [x] D10-10 Compact work plates capped at 13rem on phones leave a hole.
- [x] D10-11 Résumé is a pill and Inspect/theme rings are round; everything else is square.
- [x] D10-12 Header padding differs on home (ruler) vs inner pages; nav shifts on navigation.
- [x] D10-13 "How these were made" on /lab sits on a private 4rem grid.
- Note: /lab weighs 586 KB against the 600 KB budget after the thumbnail re-shoot (lazy images counted). Raise the budget or lower webp quality before adding thumbnails.

## Hiring panel round 10 (14 December: director 5.5, principal 6, design 7.5)

- [ ] H10-1 OWNER: every line about Clyra is demo(); "Lead" has nothing behind it. PLACEHOLDERS.md 1 to 3.
- [ ] H10-2 OWNER decides: notes signed "Written by" describe work the history credits to agents. Rewrite, disclose, or unlist.
- [ ] H10-3 OWNER decides (was P7-3): Clyra case pages are full templates around demo text; retire to Experience until facts arrive.
- [x] H10-4 Phone first screen names no work; render the case index below lg too.
- [x] H10-5 Résumé is the home page printed: Clyra cards duplicate Experience, ReplyAI columns interleave in text order, page 2 ends blank.
- [ ] H10-6 OWNER: no real product screens (needs a login or permission).
- [ ] H10-7 OWNER: a note in his own words on how he directs agents.
- [ ] H10-8 OWNER: ReplyAI's speed is the tagline, not a measurement; usage unstated.
- [ ] H10-9 OWNER: availability copy is demo; remote, relocation, notice missing.
- [x] H10-10 Uppercase mono labels are about 30% of home's words; trim to eyebrows and section labels. Content strings (role, stack, proof, availability, plate captions, the lens hint) are now sentence case; capitals stay on labels and buttons. Uppercase share 26% to 14% (137 of 1011 words). Print keeps capitals; résumé regenerated, 2 pages.
- [x] H10-11 Loupe.tsx is one 430-line effect; extract a tested controller.
- [x] H10-12 Every route ships the glass; load it on first use.

## Design review round 11, 14 December (8.3/10)

- [ ] D11-1 OWNER: Clyra cases are thinner than the side project. Needs real facts (Interface, Outcome, Trade-off) or a redrawn to-scale wireframe; see P7-3, H10-1.
- [ ] D11-2 OWNER: the home Lab intro and print footer lead with "built by AI coding agents". Needs the owner's decision on authorship wording (P7-4, H10-2); no first-person claims can be written for them.
- [x] D11-3 Section titles sit in column 4 below lg while intro text starts in column 1 (768, 1024); About lede and Contact email start in column 1 at 1440. Fixed: below lg the number stands above the title and both share the text's left edge; from lg the About lede starts in column 4 under its title. The Contact email stays a full-width display line, like the hero name.
- [x] D11-4 Hero work list cramped at 1024 to 1399 on short screens: label hidden, rows py-0.5, top rule on the baseline of "Sahil". Fixed: the list hangs 1.5rem under the first name's baseline and stays in the flow (a --name-fs variable drives both), the label shows at every lg size, rows py-1 on short screens. Label 22 to 24px under "Sahil" from 1024x768 to 1920x1080; the Work rule stays above the fold.
- [x] D11-5 The surname loses its scale on phones (213 of 358px at 390). Fixed: below sm the name is clamp(3.4rem, 19.5vw, 7.5rem); the surname spans 296 of 358px at 390 and the email still fits on the first screen at 320x568.
- [x] D11-6 ReplyAI screenshot unreadable at 390 (needs a mobile crop) and muddy at night (brightness filter; mount on a paper-2 mat instead). Fixed on the case page: below sm a <picture> serves the first card as the live product lays it out at 390px (captured from the public page, 2x), so its words read near 12px; the shot sits on a paper-2 mat and is no longer dimmed at night. CLS 0 at both crops. The As built lens keeps its 0.86 night dimming (a full-plate reveal, not a mounted print). The em dashes inside the image are the product's own output and stay.
- [x] D11-7 Lab thumbnails: labels flush to the crop edge, mixed mats, lone cards at the end of a subject. Fixed: every still is mounted on the same paper-2 mat, inset about 8px inside the frame with its own hairline, so captures read as one set of prints. Lone cards at a subject's end are kept: every card is already shown, and a filler cell would be decoration.
- [x] D11-8 The right edge jumps 8px between header and home content (ruler padding). Fixed: every page reserves the ruler gutter at lg (header, main, footer), so right edges match at 1384 at 1440 on every page.
- [x] D11-9 Print: source URL breaks at the slash, mixed link labels, arrows on paper, page 2 half empty. Fixed: on paper the links read one a line, labelled alike (CASE STUDY, LIVE SITE, SOURCE), whole and without arrows; resume-pdf.cjs no longer overrides a link that has its own print label; tests for printUrl. Page 2's spare space is left: the Clyra rows are out of print until they have real facts (H10-5, D11-1).
- [x] D11-10 Work row hover nudges the title 8px out of line (group-hover:translate-x-2). Fixed: translate removed; the drawn underline stays.
- [x] D11-11 Focus ring stays on Inspect after a pointer open and Esc close. Fixed: a pointer click on Inspect blurs the button, so Escape leaves focus on body.
- [x] D11-12 404 italic "f" hangs into the gutter at 320; /lab subject row cut off at 390 with no sign it scrolls. Fixed: italic inset 0.1em; the subject row end fade widened to 4rem.

## Hiring panel round 11, 14 December (director 6, principal 7, design 7)

- [ ] H11-1 OWNER: confirm or cut every Clyra demo() line (experience.ts, work.ts II and III, about.ts); team size and reporting line only if true.
- [ ] H11-2 OWNER decision: demo() copy renders like verified text. Hiding it (as draft() is hidden) would empty the Clyra cases and About; the brief says unverified copy goes in demo(), so this waits for the owner.
- [ ] H11-3 OWNER: say how the site and notes were made (colophon), rewrite or remove notes the owner cannot defend line by line; commit authorship is visible once the repo is public. Joins D11-2, P7-4, H10-2.
- [ ] H11-4 OWNER: logistics in Contact (remote, relocation, notice); "Replies within two working days" is still demo().
- [x] H11-5 As built shows ReplyAI's public page, not the inbox, yet is captioned "the shipped product". Re-caption now; OWNER: a real inbox screen later. Re-captioned: "the live product's public page" on the home plate, the As built button title and announcement, and the case page figure ("The live public page"). The OWNER part (a real inbox screen) stays open under H10-6.
- [ ] H11-6 OWNER: CI on the ReplyAI repo (another repository; out of this site's scope), then update the note's "next step" line.
- [ ] H11-7 OWNER: 2021 to 2024 history (fills page 2 of the résumé).
- [ ] H11-8 OWNER: ReplyAI "In hindsight" in the owner's words.
- [x] H11-9 Writing leans to the site itself (4 of 5 notes). Home should lead with the ReplyAI note; OWNER: a lead-level Clyra note if true. Home now features two notes, the ReplyAI bug first, then the loupe profile; the self-measuring footer note waits in the archive. OWNER part (a lead-level Clyra note) stays open.
- [x] H11-10 Meta type floor 10 to 11px, including the first-screen "Since Jan 2025 · Mumbai, India"; raise required facts to 12px. Fixed: .t-meta is 12px (was 11px); the date and city each stay whole. Header fits from 768 up, no overflow at any width, the email still on the first screen at 320x568. Sub-12px text left is decorative only (ruler numbers, key cap, drawing labels).
- [x] H11-11 Hero callouts (CAP 88 PX, the measure) read as telemetry in the first 30 seconds on a laptop. Fixed: the callouts rest at 40% opacity and come up to full when the name or statement is hovered, the handle is focused, or the measure is live; the measure stays draggable.
- [x] H11-12 Promote the CI browser checks for the glass, As built and the phone menu to named specs beside tests/. Done: tests/browser/interactions.test.cjs (node:test plus Playwright, no new dependency), 7 specs: the glass by L, Escape, pointer and keyboard, typing l in a field, As built by click and Enter with its announcement, the phone menu focus trap, the theme across a reload. `npm run test:browser`, run in CI's browser job. The specs found a real race: L or Escape pressed while the glass's chunk was still loading was dropped; GlassMount now answers both until the Loupe's handler is mounted (glassReady).

## Design review round 12, 14 December (8/10)

- [ ] D12-1 OWNER: Clyra cases have no product evidence. Needs screens the owner may show (an As built of heyclyra.com's public page would only be honest if the owner built that page).
- [ ] D12-2 OWNER: the lab's AI-build line on home and in print, in the owner's words (joins D11-2, H11-3).
- [x] D12-3 The measure handle and Drag cue rest at 40% (about 1.8:1): nobody finds the handle. Keep the reading quiet, the handle and cue at full. Fixed: only the reading (label and dimension line) and the cap callout rest at 40%; the handle, its end ticks and the Drag cue stay at full.
- [x] D12-4 "Selected work" twice on the first screen at lg (hero list label and section 02). Fixed: the hero list is labelled "Index".
- [x] D12-5 768 to 880: header loses Résumé, right gutter 0, hero right half empty, compact plates alone at 240px. Fixed: the compact Clyra plates stand beside their text from md (4 columns and 8), not alone above it. The header's theme switch shows the dot alone from md to 1200px, so the bar keeps its right gutter; that also fixes a 40px spill at 1024 left by the 12px labels (H11-10). verify-site now fails if the header runs into its gutter (proved against the old header: 30px at 768, 40px at 1024). Résumé stays out of the bar below 860px; it is in the hero's contact links on the same screen.
- [x] D12-6 /lab Start here: only column 1 drops its padding, so the first thumb is larger and the row's labels sit 15px lower. Fixed: equal cells with a 2.5rem gap, the column rules drawn in the middle of each gap; every Start here thumbnail is 419x314 at 1440 and the outer columns meet both edges.
- [x] D12-7 Event loop overflows 3px at 320 (the kit Select sizes to its longest option). Fixed in the kit: Select and its wrapper are min-w-0 and the select max-w-full; event-loop 320px wide has no overflow.
- [x] D12-8 Event loop copy: "drained in order, then and queueMicrotask alike" lost `.then`. Fixed: ".then callbacks and queueMicrotask callbacks alike".
- [x] D12-9 Wrapped dot lists: dangling dots, PostgreSQL orphaned, proof line's second clause unmarked, tags inconsistent. Fixed where it was a slip: the hero's date and city now use DotList, so no dot ends a line (1024 breaks after "Since Jan 2025"). Kept by design: DotList clips the dot at a line's edge, so a wrapped tag or proof clause starts without one; a lone last stack item is the column's width, not a bug.
- [x] D12-10 By night the case page screenshot is the brightest thing on the page. Fixed: by night the case page screenshot is brightness(0.9) on its mat (the As built lens stays 0.86).
- [x] D12-11 Home Plate I leaves a large empty area beside it at 1366 to 1920. Fixed with evidence rather than a smaller plate (every plate is already a 4:3 drawing): from xl the row shows ReplyAI's three decisions (verified copy, the same lines the résumé prints) between the proof and the facts; the text column now runs 650px beside a 554 to 609px plate.
- [x] D12-12 Optimistic UI: request timeline half empty; the code block clips its comment line. Fixed: the excerpted comment in sim.ts is two lines, so the code block no longer clips at 1440. Kept: the timeline reserves rows for the last seven requests, so it does not jump as they arrive.

## Hiring panel round 12, 15 December (director 5, principal 6, design 7)

- [ ] H12-1 OWNER: confirm or replace the three Experience bullets; team size, reporting line, hiring or mentoring, one real number each (biggest lift).
- [ ] H12-2 OWNER: confirm or cut the Clyra cases; or show Clyra as one short overview until facts can be public.
- [ ] H12-3 OWNER: a paragraph in the owner's words on how he directs and verifies AI agents (About), so the README and the site agree.
- [ ] H12-4 OWNER: own or re-voice the notes, keeping only what he can defend line by line.
- [ ] H12-5 OWNER: 2021 to 2024 history.
- [ ] H12-6 OWNER: logistics (remote, relocation, notice) and confirm the availability line.
- [ ] H12-7 OWNER: an in-app ReplyAI screen (inbox or safety routing) for As built.
- [ ] H12-8 OWNER: name the code that is his in the README; decide repo visibility.
- [x] H12-9 Case page metadata values are letter-spaced caps (ROLE values, STACK values); set values in sentence case, keep caps for labels.
- [x] H12-10 /writing: group by subject (ReplyAI, then this site) so product work leads.
- [ ] H12-11 Hero chrome (CAP callout, side ruler) competes in a 30-second read. Already quieted to 40% (H11-11); hiding until the glass opens would remove the identity's first sign, so this stays as is unless a later review disagrees.
- [ ] H12-12 OWNER: leadership facts on résumé page 1 once H12-1 and H12-5 exist.

## Design review round 13, 15 December (8.5)

- [ ] D13-1 OWNER: Clyra cases thin next to ReplyAI; need an outcome, a trade-off and a real or redacted screen, then Outcome and In hindsight sections.
- [x] D13-2 As built plate: `sizes` wrong between 768 and 1023, too bright at night, toggle flush in the corner on phones. Done: sizes from lg, warm dim by night, toggle inset 8px (12px from lg). OWNER part still open: a signed-in inbox screen.
- [x] D13-3 Glass blueprint on phones: size readouts struck by the next box's border; x-height label covers the surname.
- [x] D13-4 Case page at lg: decisions table stops 195px short of the figures.
- [x] D13-5 Home: Writing and Lab title columns 16px apart (9rem vs 8rem).
- [x] D13-6 Footer strip off the 12-column grid; Sheet cell too narrow for long URLs.
- [x] D13-7 Lab sliders: long labels wrap at w-40; fling's two buttons split at 390.
- [x] D13-8 Home 1024: "Source" wraps alone in work row I.
- [ ] D13-9 OWNER: next note should come from product work (Clyra).
- [x] D13-10 Home 768: row I's meta rule stops short of rows II and III.
- [x] D13-11 Focus rings in three colours; use var(--mark) everywhere.
- [x] D13-12 Case facts on phones stack label over value; use the home rows' 6rem grid.

## Hiring panel round 13, 15 December (director 5, principal 6, design 8)

- [ ] H13-1 OWNER: no evidence of leading (team size, reporting line, hiring or mentoring, one number per note).
- [x] H13-2 Authorship: provenance line added to the "This site" group and the footer's Built with cell. OWNER: a note in his words on how he directed the agents; keep only notes he can defend line by line.
- [ ] H13-3 OWNER: Clyra cases need outcomes and a real screen; else merge II and III into one honest entry.
- [ ] H13-4 OWNER: nothing between the degree (2024) and the Lead title (Jan 2025).
- [ ] H13-5 OWNER (ReplyAI repo): wire check:schema and a smoke test into ReplyAI's CI, then update the note and Outcome.
- [x] H13-6 As built on phones renders the desktop capture at a quarter scale; use the phone crop below sm. OWNER: a recapture without the product's own dashes.
- [x] H13-7 Résumé: the "own construction" sentence is screen only now. Page 2 stays as is until the owner's facts arrive (they will fill it).
- [ ] H13-8 OWNER: one scope sentence on the first screen (team size).
- [ ] H13-9 Parked: an axe-core scan would add a dependency (the brief rules out new npm dependencies, even CI-only). verify-site's own checks stay.
- [ ] H13-10 OWNER: work mode, relocation, notice period, reply time.
- [x] H13-11 /resume 404s; redirect to /resume.pdf.

## Design review round 14, 15 December (8.5)

- [ ] D14-1 OWNER: Clyra case pages need real screens, an outcome with a number and a trade-off.
- [x] D14-2 Print résumé: Clyra h3 now 14pt, under the 15pt section heads. Length stays until the owner's facts arrive.
- [x] D14-3 .grid-12 gutter 12px at 768; text sizes nearly touch.
- [x] D14-4 Case decisions side by side at 768 leave a 33ch text column; stack below lg.
- [ ] D14-5 Off-grid edges at 1440: /writing titles, Experience rules, lab Start here, 404 columns.
- [x] D14-6 Compact work rows: doubled hairline from the facts' own top rule at lg.
- [x] D14-7 Dangling middle dots at line ends (footer Built with, note Topics, lab Made with).
- [ ] D14-8 Night As built reads as a muddy slab; mat it and dim it less.
- [x] D14-9 Hero measure readout about 1.8:1 at rest.
- [x] D14-10 Contact availability line set in the quietest style; set it in the serif.
- [x] D14-11 Case pages end on unlabelled links.
