# Decisions

How this portfolio was designed and built, and why. Written for whoever
maintains it next, including future me.

## The brief, reduced

Two audiences, one page:

1. **Recruiters** decide in about ten seconds. The first screen must answer
   *who, what, where they work, how to reach them*, with no gate and no wait.
2. **Engineers and designers** should stop scrolling and wonder how it was made.

The rule that resolves the tension: **the wow is never in front of the
essentials, it is underneath them.** The page is a calm, fast, editorial
document first. The spectacle is something you choose to uncover.

## Concept: Under the Glass

The site is a quiet gallery of work. On every page there is a **glass**, an
inspection loupe. Press `L`, or use **Inspect** in the header, and a lens
follows your pointer. Under it, the page becomes **its own engineering
drawing**:

- every component's box, padding (hatched) and size in pixels
- the vertical rhythm between sibling sections, as redline dimensions
- every line of text as its real line box, read from `Range.getClientRects()`
- display type redrawn as outlines, with baseline, x-height and cap-height
  measured by canvas text metrics, in em
- the live 12-column grid, read from computed `grid-template-columns`

Click and the glass **floods** the viewport: the whole site is now a blueprint
you can scroll, resize and re-theme, and it stays accurate because it is
measured, not drawn. Nothing under the glass is an illustration.

Why this concept:

- **Simple to grasp:** it's a magnifying glass. Anyone gets it in one second.
- **Deep to explore:** every page, every section and every viewport width has
  a different drawing, so there's always more to find.
- **Beautiful on video:** the 20-second recording writes itself. Calm
  editorial hero → the glass slides over the name and the letterforms turn
  into outlined construction lines → *wait, what?* Click: the whole page
  floods into a live blueprint → scroll, resize, switch to Night and watch the
  linework turn brass.
- **Only a frontend engineer would build it:** it's literally the box model,
  the text layout engine and the grid, made visible and beautiful. It shows
  the craft by revealing the work, not by describing it.
- **Honest:** it doesn't need a single invented claim to impress.

### Concepts considered

The candidates were sketched, and the top two alternatives were prototyped as
single-file HTML pages and checked in a real browser:

| Concept | What it was | Verdict |
| --- | --- | --- |
| **A. Under the Glass** | The loupe and live blueprint described above | **Chosen.** Legible at rest, explorable everywhere, and the payoff proves the skill. |
| **B. Galley** (prototyped) | The page as a typesetter's proof: drag the column measure and every word reflows on its own spring (FLIP) | Delightful in motion, but illegible mid-reflow (screenshotted), and it only lives inside one paragraph. Too narrow to structure a site. |
| **C. Raking light** (prototyped) | Day/Night as a light source raking across embossed paper type (WebGL normal lighting) | Handsome, but it's an *effect*: it reads as skeuomorphism, it vanishes without WebGL, and it proves shader skill rather than frontend judgment. |
| D. Exhibition rooms | Horizontal scroll through "rooms" | Scroll-jacking is hostile to recruiters and to mobile. Rejected without a prototype. |
| E. Terminal / OS desktop | The site as a fake operating system | Extremely common in developer portfolios, and it hides the content. Rejected. |

The best part of C survives as lab experiment 001, **Glass**: real refraction
optics, where WebGL actually earns its place.

## The lab is a separate site

Experiments live at **lab.sahilshityalkar.com**, a separate application with
its own repo and deploy. Heavy or unfinished work can never slow down or
break the site recruiters open, each experiment can use whatever stack suits
it, and the lab can grow at its own pace. The portfolio features three
experiments with still preview drawings; they link out once the lab is live
(`labLive` in `src/content/lab.ts`). A future
`experiments.json` feed from the lab can replace the hand-written list.

## Second pass: making the wow visible

A review found the site's best idea was hidden behind a keypress most
visitors, and most recruiters, will never press. Five additions put it on
the page without blocking anything:

- **The name is drafted, then inked.** It rises as outlined letterforms (the
  construction the glass reveals) and the ink soaks in. Pure CSS, readable
  from the first frame.
- **The glass demonstrates itself, once.** On a first visit, after a moment
  of stillness at the top of the page, the glass crosses the surname by
  itself. A deliberate mouse move hands it to the visitor; scrolling or a key
  closes it. Desktop pointer only, never with reduced motion, once per
  session.
- **Plates draft themselves** as they scroll into view, in drafting order:
  frames, then connections, then labels.
- **A drafting ruler** on the right edge maps the page: a tick per section, a
  bracket for the slice in view, click to glide. The header highlights the
  section in view.
- **Copy email**, because `mailto:` often does nothing on office machines.

The same review also found and fixed a serious bug: fast scrolls, nav jumps
and deep links could leave sections invisible (13 of 24 reveal targets).
Reveals now never leave content hidden. Each addition was re-measured: zero
layout shift including the automatic glass demo, desktop LCP about 0.3 s,
and throttled-mobile LCP 1.4 to 1.6 s.

## Third pass: As built

The glass already turns the page into its engineering drawing. The third pass
adds the reverse, in one place only: on Plate I, a small lens (or the "As
built" button) turns the drawing of ReplyAI into the real screenshot of the
live product. Only ReplyAI gets the lens because it is the only shipped,
verifiable product; Plates II and III stay drawings. The hero now shows three
redline callouts measured live from the DOM (cap height, line measure,
viewport), and the footer's title block prints this visit's measured LCP, CLS
and transfer size. Rejected for this pass: a plate-to-case morph with View
Transitions (a transition, not proof), a cooler "vellum" re-skin (replaces
rather than deepens) and variable-font hover with sound (many small ideas).

Everything else got quieter so those two moments carry the page:

- **Recruiter path on one screen.** The hero shows the email address itself,
  with a one-click copy, a focus line and a "Selected work" cue at every
  width. The eyebrow carries a freshness date (`profile.updated`).
- **Evidence where it is read.** ReplyAI's index entry has a sourced proof
  line (three replies in under five seconds, 22 of 22 tests passing, live)
  and direct links to the live site and the source. Stacks on the index list
  at most four items; the case page keeps the full stack.
- **No authoring instructions in public.** The Clyra cases' unwritten Outcome
  and Hindsight sections are `draft()` marks, shown in the quiet dotted
  "in preparation" style, not demo text telling the owner what to write.
- **No repetition.** "Leading the frontend at Clyra since January 2025" now
  appears once, in Experience. The About section opens with what the page
  proves instead of restating the job, the duplicated "Leading frontend"
  capability is gone, and the numbered-row pattern is gone from Experience
  and About.
- **No dead links.** The lab site isn't deployed yet, so its entries are a
  plain list behind `labLive = false`; flipping the flag restores the links.
- **Order follows the reader.** Hero, Work, Experience, About, Lab, Contact:
  the person comes before the side projects.
- **Contact is the address.** "Let's talk." became the email address set as
  the headline, with copy and mail-app actions under it.

## Fourth pass: the measure, and the review fixes

**Drag the measure.** Research for this pass (Awwwards and FWA winners,
Cheng Lou's Pretext demos, Lynn Fisher's resize-as-content, Rauno's
contained gestures) pointed the same way: the most shared engineering
moment of 2026 is text re-setting itself live. The hero's MEASURE dimension
now ends in a small drafting diamond. Drag it, or focus it and use the
arrow keys, and the statement is re-set at the new measure, with the
dimension reading `MEASURE n CH · n PX · n LINES` and a faint mark at the
design measure; let go and it springs back.

The hard part is honesty about layout shift. Reflowing the real paragraph
during a drag moves the page, and a drag is not a discrete input, so
browsers count it as CLS. So while the measure is live the DOM text keeps
its place (transparent, still in the accessibility tree and selectable) and
the paragraph is drawn on a canvas, broken into lines by the same rules as
CSS: greedy at spaces, plus `text-wrap: balance` reproduced by bisection
(`src/lib/measure.ts`), with the same font, size and tracking. At rest the
canvas and the DOM break identically, so the hand-off is invisible. Measured
CLS over long drags: 0.00000, and the footer title block says so live.
Rejected: a scroll-driven dimension per section (decoration), a live INP
readout (small), and a self-sweeping As built lens (hides the hand).

**Fonts that never shift.** Newsreader has optical sizes, so its width
against Times New Roman changes with size: about 2% wider at lede size,
5.5% at body size, 9% at display size. A single metric-matched fallback
made the hero statement wrap onto one more line when the web font arrived
(CLS 0.006 at 390px on a slow network, on any machine with Times). The
fallback is now three faces (body, lede, display), plus an italic matched
to the name as set. Delayed-font CLS is 0.00000 from 320 to 1920.

**Review fixes.** Four rounds with a QA and performance tester and a
three-person hiring panel took QA from 8 to 9.5 and the panel from 7 to
8.5; the panel's remaining gap is the owner's own facts. Highlights:

- The recruiter line is set in reading size and full ink: role, company,
  "Since Jan 2025", city, focus and a one-line availability.
- One section head system: Work keeps the large title; Experience, About,
  Lab and Contact use the compact one, and all show their sheet number.
- On wide screens the empty field left of the surname holds the glass
  invitation and the viewport readout, like the notes on a drawing; the
  hero is shorter, so "Selected work" is on the first screen.
- The CAP label is generated content, so the h1's text is only the name.
- Lab is a compact list that says plainly where each experiment stands;
  Blueprint, which is the glass on this page, offers "Try it here".
- The footer's LCP stops at the first scroll or input, as the browser's
  own reporting does.
- The Ruler keeps the active section's name running down the ruler below
  1600px: the right margin is too narrow to set it beside the number
  there, and a horizontal label would cover the page. (QA noted this as a
  difference from the brief; it is deliberate.)

## Fifth pass: paper, metadata, and the glass on slow machines

- **The page prints.** Printing used to give six mostly blank pages: the
  reveal states hid every section not yet scrolled to, and the fixed header
  repeated. Recruiters forward PDFs, and there is no résumé file yet, so
  print now sets the home page as a two-page A4 summary: name, role and
  contact with the addresses written out, the statement, the three cases as
  rows (what it is; then role, stack and links), experience, education,
  what I bring and the toolkit. Screen-only things (the glass, plates,
  measure, lab, colophon) step out, and it is always black on white. The
  hero's links end with **PDF summary** until `links.resume` is set.
- **The glass got cheap on slow CPUs.** A profile at 4x CPU showed the lens
  spent its frames rasterising the whole scene on every pointer move,
  though the scene only changes on scroll, resize, remeasure, focus or
  theme. It now renders once into an offscreen canvas and each frame blits
  the circle under the lens; the visible canvas is a lens-sized window
  moved by transform. 4x CPU: 21.8 ms avg and 50 ms p95 before, 17.6 ms and
  16.8 ms after.
- **Metadata, measured.** An independent Lighthouse and axe-core audit
  found case pages sharing the home page's social card (Next merges
  metadata shallowly), no structured data, two buttons whose names did not
  begin with their visible text, hero links 3px short of the 24px target
  spacing, and a 404 with the home page's canonical. All fixed; Lighthouse
  is 100 in every category, mobile and desktop, on every route.
- **Case pages lead with proof.** ReplyAI's verified proof line and its
  live links sit under the kicker; unwritten sections are left out rather
  than shown as "in preparation".

## Sixth pass: writing

Hiring managers judge a senior engineer by how they explain their work, so
the site gained a Writing section (sheet 05) with five notes, each about
work a reader can check: ReplyAI's green-build bug (from its public test
report, code and schema verifier), and four pieces of this site's own
engineering (the measure, the font fallbacks, profiling the glass, the
print résumé), with numbers only as measured in this repository's history.
An independent editor fact-checked every post against the code and the
history and corrected what did not trace.

Posts are typed content (`src/content/posts/*.ts`), not markdown: no parser
dependency, and every block renders in the site's own typography. Each post
has its own share card, BlogPosting JSON-LD, a sitemap entry and an RSS
item; the ReplyAI case links to its note. Print leaves Writing out, so the
résumé stays two pages.

## Seventh pass: the quiet front door (15 December 2026)

The plan for this entry called it the "Fifth pass"; that number was already
taken above, so it is numbered in order.

**Why.** The owner's reaction to the live page overruled earlier "signature"
decisions. The first screen was too dense, the navigation was confusing and
the lab was suppressed. A research pass over about 160 portfolios supported a
quiet first screen with one lit object. This pass follows that reaction and
that research.

**What changed.**

- **The first screen** is the name, a role line, one sentence and three tiles.
  Work holds Plate I, the ReplyAI drawing, as the one lit object. Lab is a
  dark tile with the count of experiments. Contact shows the city and the
  time zone, with the address.
- **The ruler and the section numbers are removed.** The header is five plain
  links, with Lab and Writing as their own pages.
- **The lab is second on the page**, as a dark band, with its count and its
  own look.
- **Work is three cards**, one line each, in place of the longer index entries.
- **Paper grain** sits on the page.
- **The lens opens only when asked.** The automatic first-visit demonstration
  of the glass (second pass) is removed, with its timers, its session flag and
  its decisions. The glass's code loads on first use (L, the Inspect button or
  a click).
- **The hero's readouts**, the cap-height callout and the draggable measure,
  rest hidden instead of at reduced opacity (fourth pass): they show when the
  name or the statement is hovered or focused, while the measure is dragged and
  while the glass is open, and never on touch screens. The "Drag the measure"
  note says so.

Older entries above are history and stay as written.

## Day and Night

Day is the default: warm paper `#f5f2ec`, graphite ink, a single vermilion
"drafting pencil" accent. Night is **the same gallery after closing**, not an
inverted theme: warm charcoal paper, parchment type, and the pencil turns to
brass. A faint, warm pool of light sits at the top of the page, like one lamp
left on. No neon, no glow, no stars.

The switch is a designed moment, built with the **View Transitions API**: the
new light washes across the old view along a soft, wide edge. Dusk falls from
above and dawn rises from below, while the old view settles back very
slightly. Reduced motion gets a short crossfade, and browsers without View
Transitions switch instantly. The choice is persisted, and an inline boot
script applies it before first paint, so there's never a flash.

## Typography

- **Newsreader** (variable: weight and *optical size*) for everything you
  read. Optical sizing gives the 160px name the tight, high-contrast cut of a
  display face and the body text a sturdier text cut, from one family.
  Editorial and warm, and deliberately not Inter.
- **IBM Plex Mono** for meta, labels and the blueprint annotations: the
  draftsman's hand.
- Two families total, self-hosted with `next/font/local` (no network at build
  time, no layout shift thanks to fallback metric adjustment).

## Motion language

One integrator (`src/lib/spring.ts`): a damped spring stepped in fixed
1/240 s sub-steps on **wall-clock time**, with the frame delta clamped. The
same spring settles identically at 60, 120 or 144 Hz, and a backgrounded tab
can't explode it. Three named presets (`glass`, `aperture`, `flood`) cover
every physical motion on the site. CSS transitions share one `--ease-out`
curve for reveals, links and hovers. The hero entrance is pure CSS, so it
starts before hydration and never delays content. Every animation loop sleeps
when nothing moves.

## Navigation model

One home page, with five plain links in the header: Work and About and
Contact are sections on it, while Lab (`/lab`) and Writing (`/writing`) are
pages of their own. The sections are not numbered. Case studies
(`/work/[slug]`) and experiments (`/lab/[slug]`) are real routes with their own
URLs, metadata and static generation. The glass works identically on every
route, which is what binds the pages into one world.

## Mobile is its own design

There's no hover on touch, so a pointer-following lens is the wrong idea.
Tapping **Inspect** on a touch device runs a **scan**: a hairline sweeps down
the screen on a spring and leaves the blueprint behind it. Then you scroll
through the drawing with your thumb. The mobile header collapses to name,
Inspect, Day/Night and a full-screen typographic **Index** menu.

## Stack

| Choice | Why |
| --- | --- |
| **Next.js 16** (App Router, RSC, static generation) | What React teams hire for. Every page is static HTML with the content in it, which suits SEO, crawlers and first paint. Metadata routes generate the sitemap, robots and OG image. |
| **React 19 + TypeScript 5.9** | TypeScript 7 (the native port) was released, but 5.9 is what the Next.js and typescript-eslint toolchain is proven against today. Upgrade when the ecosystem catches up. |
| **Tailwind CSS v4** | Fast layout utilities over a hand-written token layer (`globals.css`). Design tokens are CSS variables, so the themes are pure CSS. |
| **No animation, 3D or state libraries** | Motion, GSAP, three.js and Zustand were all considered. The site needs one spring, one shader and two global flags. Hand-writing them costs ~400 lines, saves well over 100 KB, and *is* the portfolio. |
| **External store** (`useSyncExternalStore`) | The inspect mode and theme are read by distant components (header, loupe, hint). A 30-line store avoids re-rendering the tree through context. |

## Performance

Targets: **LCP < 1.8 s**, **CLS < 0.02**, **INP < 100 ms** on a mid-range
laptop; 60 fps while the glass moves on a normal laptop (and display-rate
smooth on 120 Hz); a home page that ships no third-party scripts.

How:

- Everything is statically generated. The LCP element (the name) is plain
  HTML text in a preloaded font with metric-adjusted fallback.
- The loupe measures the DOM only when something can have changed (resize,
  font load, reveal settle) and then only translates by scroll offset. Drawing
  is one 2D canvas, clipped. It sleeps when nothing moves.
- **Adaptive quality:** if frame time stays above 24 ms for ~40 frames, the
  canvas drops to 1× resolution and stops hatching padding. The lab shader
  does the same.
- No WebGL on this site at all: experiments live on the lab site.
- Fonts are instanced and subset with fontTools. Newsreader went from 279 KB
  to 142 KB: the roman keeps optical sizes 12 to 72 and weights 300 to 500, and the
  italic, which only appears at display sizes, is pinned to optical size 60.

### Measured

These numbers come from the production build (`next start`), with the cache
disabled, measured in Chromium through Playwright and CDP:

| Profile | LCP | FCP | CLS | Transfer |
| --- | --- | --- | --- | --- |
| Desktop 1440×900, unthrottled | **196 ms** | 196 ms | **0** | 395 KB |
| Mobile 390×844, 4× CPU slowdown, 1.6 Mbps / 150 ms RTT | **2.2 s** | 1.2 s | **0** | 394 KB |

The transfer breaks down as ~170 KB fonts, ~160 KB JavaScript (React and the
Next.js runtime), 20 KB HTML and 8 KB CSS. The glass under a 4×-throttled CPU
averaged 14 ms per frame (p95 28 ms) while moving and flooding. Unthrottled
it holds the display rate: the HUD reads 138 to 144 fps on a 144 Hz panel.

After cutting the hero's entrance delays from 300 ms to 120 ms, the final
production build measures **2.1 s** mobile LCP on the same throttled profile.
Every route was swept on production with no console errors or warnings.
Re-run the audit with Lighthouse (see the README) on your deployed URL.

`docs/demo.webm` is a 46-second recording of every signature moment on the
production build (November 2026): the name drafting and inking, the glass
over the name and across the surname, the flood into the blueprint, the
measure dragged narrower and wider and springing back, the As built lens on
Plate I and its flood, Night with the glass, and the title block. It was
recorded headlessly at 1440x900, so it is a reference, not a polished
capture; record your own at 60 fps for posting. Re-record it after a
change with `node docs/record-demo.cjs` (Playwright: mouse glides, wheel
scrolls, clicks) against a running production build.

## Verification log

Everything was checked in a real browser, not assumed: Chromium through
Playwright at 360, 390, 768, 1024, 1440 and 1920 px, in Day and Night, with
reduced motion, with JavaScript disabled, with WebGL unavailable, with
keyboard only, and on a touch-emulated phone. That pass found and fixed real
bugs:

- **Italic letterforms outlined in roman.** Canvas used the `h1`'s font
  instead of each word's own `<span>` style. Fonts are now resolved per word.
- **Blueprint labels clipped under the scrollbar.** The canvas used
  `innerWidth`; it now uses `clientWidth`.
- **Transparent mobile menu.** `backdrop-filter` on the header made it the
  containing block for the fixed full-screen menu, so the menu collapsed to
  60px. The blur now lives on its own layer.
- **The glass hid the keyboard focus ring** of the very element it travels
  to. The canvas now redraws `:focus-visible` on top.
- **Glass experiment fell back on remount.** Cleanup called `loseContext()`,
  so React's dev double-invoke (or any remount) found a dead context.
  Resources are now deleted instead.
- **Display mask clipped ascenders.** The overflow-clipped entrance mask was
  shorter than the glyphs at `line-height: 0.9`. It's padded and offset now.
- **15-column grid on case pages.** A row spanning 12 columns from column 4
  created implicit tracks and narrowed the page. Every route is now verified
  at exactly 12 columns, with no horizontal overflow and one `h1`.
- **Fonts on canvas.** `next/font` renames families, so canvas text read the
  real family name from the CSS variable instead of a hard-coded name.

See the README for how to re-run the audit.

## Accessibility and resilience

- Semantic landmarks, one `h1` per page, labelled sections, a skip link, a
  visible focus ring in the accent colour.
- The glass is decorative (`aria-hidden`); everything it shows is the page
  itself. It's fully keyboard-operable: `L` toggles it, `Esc` closes it, and
  in lens mode **the glass travels to whatever has keyboard focus**, so
  tabbing through the page inspects it.
- `prefers-reduced-motion`: the composition, light and blueprint all remain;
  springs snap, the theme change crossfades, and reveals don't travel.
- No JS: all content is visible (reveal-hiding only applies under `.js`).
  No WebGL: the lab shows a still, typographic fallback, and context loss is
  handled. Fonts failing to load: metric-matched serif fallbacks.

## Honesty

All personal facts live in `src/content/`. Verified facts are cited in
`PLACEHOLDERS.md`: the GitHub profile, the published résumé, the ReplyAI
repository with its test report and live site, and heyclyra.com. Copy written
to complete the design while real details are pending is wrapped in
`demo("…")`, so `grep -rn "demo(" src/content` lists every line of it. No
metrics were invented, even in demo copy, and Clyra's company statistics are
not attributed to the person. The About section pairs every capability with proof a reviewer can check,
and lists the toolkit as plain text so people and applicant-tracking
systems can scan it.

The work index uses **technical drawings** rather than screenshots: a drawing
of each product's core idea, in the same language as the glass. That keeps
the three cases one consistent set, even though two can't show screenshots
yet. Where a real product exists (ReplyAI), its case page also shows the
shipped product.

## Known limitations

- The blueprint redraws display type with canvas `strokeText`. Canvas can't
  set variable-font axes explicitly, so optical size may differ very slightly
  from the DOM text in some browsers. Glyph positions are anchored per word,
  so drift never accumulates.
- `ctx.letterSpacing` is newer; where it's unsupported, outlined letters sit
  a fraction tighter than the real ones.
- The Clyra case studies describe Clyra's public product accurately, but the
  person's specific contributions there are demo copy until replaced.
- With the glass flooded, links still work, so clicks that land on a link
  navigate instead of returning to lens mode. This is deliberate: the page
  stays usable under the glass.
