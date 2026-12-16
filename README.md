# Portfolio: Under the Glass

[![CI](https://github.com/sahilshityalkar/my_portfolio/actions/workflows/ci.yml/badge.svg)](https://github.com/sahilshityalkar/my_portfolio/actions/workflows/ci.yml)

Personal portfolio of Sahil Shityalkar, Frontend Lead Engineer at Clyra.

A calm, editorial site. The first screen is the name, one line and three
tiles: Work (the ReplyAI drawing, Plate I), Lab (the number of experiments)
and Contact (the address, the city and the time zone). Below it come three
work cards, the lab as a band (dark by day, the raised paper with an accent
rule by night), then Experience, About, Writing and Contact.

The site's secret is optional and never starts by itself: press **L** (or
tap **Inspect**) and a glass slides over the page, showing its live
engineering drawing, measured from the DOM. Three smaller moments carry the
same idea, each one started by the visitor:

- **As built:** on Plate I, in the Work tile, a lens turns the drawing into
  the shipped product.
- **The measure:** hover or focus the hero statement with a mouse or a
  keyboard and its MEASURE dimension appears; drag its handle and the
  statement re-sets live at the new line length (drawn on a canvas with the
  same line-breaking rules, so the page never shifts). It is not shown on
  touch screens.
- **The title block:** the footer prints this visit's measured LCP, CLS and
  transfer size.

Print the home page (or use **Print résumé**) and it sets itself as a
two-page A4 summary. The concept and every trade-off are in
[docs/DECISIONS.md](docs/DECISIONS.md), and a recording of the signature flow
(from before the quiet front door: it shows the old first screen and the lens
opening by itself) is in [docs/demo.webm](docs/demo.webm).

## How this was built

The code in this repository was written by AI coding agents (Claude Code),
working from Sahil's brief and direction, and every commit is authored as
such. Each change was checked before it was committed: typecheck, lint, unit
tests and a production build, then a browser check of every route (see Build
and check). What the site says about Sahil's work is kept apart from that:
facts with a source are listed in [PLACEHOLDERS.md](PLACEHOLDERS.md), and
copy still waiting on him is marked `demo("…")`.

## Where to look

The lab is most of the code (100 self-contained experiments under
`src/app/lab/`). The site itself is a small core:

| Path | What it is |
| --- | --- |
| `src/components/Loupe.tsx`, `src/components/glass/` | The glass: measuring the live DOM and drawing it on a canvas. Its rules (what a key, a click or a mode change does; when the cached scene is stale) are pure functions in `glass/controller.ts` and `glass/plan.ts`, tested in `tests/glass-*.test.ts` |
| `src/components/TitleBlock.tsx`, `src/lib/vitals.ts` | The footer's own web vitals, and the CLS that CI uses too |
| `src/components/sections/Hero.tsx`, `src/components/hero/` | The first screen: the name, one line and the three tiles (`Tiles.tsx`); the statement's measure, shown on hover or focus and set on a canvas with the page's own line breaking |
| `src/app/work/[slug]/page.tsx`, `src/components/sections/` | Case studies and the home page sections |
| `src/app/globals.css` | Type, grid, themes and the print résumé |
| `tests/`, `tests/browser/`, `docs/tools/verify-site.cjs` | Unit tests, interaction specs, and the browser check CI runs |

## Run

Requires Node 22.18 or later (see `.nvmrc`): the unit tests run TypeScript directly with
Node's built-in type stripping.

```bash
npm install
npm run dev        # http://localhost:3000
```

## Build and check

Every push to `main` runs the same checks in GitHub Actions
(`.github/workflows/ci.yml`): typecheck, lint, unit tests and a production
build, and in a second job the production build is served and checked in
Chromium with `docs/tools/verify-site.cjs` (overflow at seven widths in Day
and Night; status, dashes and a weight budget on every route in the sitemap;
CLS and LCP on the home page; console errors; the glass and As built; the page
without JavaScript), then `docs/tools/labcheck.cjs` on the lab's start row
and any experiment the push changed. Playwright is installed for that job only.

```bash
npm run build      # static production build
npm run start      # serve the build on :3000
npm run lint
npm run typecheck  # generates route types, then tsc
npm test           # unit tests (node:test, no extra dependencies)
npm run test:browser  # interaction specs against a running build on :3100 (needs Playwright)
```

Performance audit, run against the production build:

```bash
npm run build && npm run start
npx lighthouse http://localhost:3000 --preset=desktop --view
npx lighthouse http://localhost:3000 --form-factor=mobile --throttling-method=simulate --view
```

## Deploy

The site is fully static-renderable. The easiest host is **Vercel**:

1. Import the GitHub repo at vercel.com/new (framework is detected).
2. Add the environment variable `NEXT_PUBLIC_SITE_URL` with your final domain,
   e.g. `https://sahil.dev`. Canonical URLs, the sitemap, robots and the
   Open Graph image all derive from it.
3. Deploy. Every push to `main` redeploys.

Any Node host works too (`npm run build && npm run start`), as do Netlify and
Cloudflare via their Next.js adapters.

## Edit content

Everything the site says lives in `src/content/`. You shouldn't need to touch
a component.

| File | What it holds |
| --- | --- |
| `profile.ts` | Name, role, statement, location, links (email, résumé, LinkedIn, GitHub, X) |
| `experience.ts` | Roles: company, title, dates, summary, notes |
| `work.ts` | Case studies: the home-page cards and each `/work/[slug]` page |
| `lab.ts` | The three featured lab experiments and the lab URL |
| `writing.ts`, `posts/*.ts` | The notes in Writing: typed blocks (paragraphs, headings, lists, code, quotes, notes, figures), newest first |
| `about.ts` | About paragraphs and principles |

**Demo content.** Copy written to complete the design while real details are
pending is wrapped in `demo("…")`; it renders like normal text. Every instance
is listed in [PLACEHOLDERS.md](PLACEHOLDERS.md), along with the source of
every verified fact. To find what's left:

```bash
grep -rn "demo(" src/content
```

Values that are simply unknown can use `draft("hint")`. These render as
quiet, dotted-underlined italic notes, so the site never looks broken. On
case pages a section whose text is a draft is left out entirely, and the
numbering follows.

**Images.** Each case study is drawn as a technical plate (`plate:
"replies" | "mastery" | "heatmap"`). Add `image: { src, alt, url }` to also
show a real screenshot of the shipped product on its case page.

**Résumé.** `public/resume.pdf` is the home page's print view saved as A4
(the print rules are at the end of `src/app/globals.css`), linked from the
header, the hero and Contact through `links.resume`. After changing content,
regenerate it against a production build; CI fails if it no longer matches:

```bash
npm run build && npx next start -p 3100 &
npm run resume:pdf
```

To use a résumé of your own instead, replace the file and drop the CI step.

## Writing

Notes live in `src/content/posts/`, one file per post, listed in
`src/content/writing.ts`. A post is typed content, not markdown: an array of
blocks (`p`, `h`, `list`, `code`, `quote`, `note`, `figure`), with inline
`` `code` ``, `*emphasis*` and `[links](url)` only. Each gets a page at
`/writing/<slug>`, a share card, JSON-LD, a sitemap entry and an item in
`/feed.xml`. The latest four show on the home page.

House rules: first person and specific; numbers only when measured (and say
how); no em or en dashes.

## Your wider profile

`docs/profile/` holds drafts for LinkedIn, a GitHub profile README, résumé
bullets and launch posts, written from verified facts, with `[slots]` for
what only you can supply.

## Make the glass see something new

Add attributes to any element and the loupe picks it up automatically:

| Attribute | Drawn as |
| --- | --- |
| `data-spec="Name"` | Component box, padding hatch, size, and gaps to sibling specs |
| `data-spec-type` | Letterforms as outlines, with baseline, x-height and cap height |
| `data-spec-grid` | This element's grid columns, drawn across the viewport |
| `data-loupe-skip` | Excluded from the drawing |

All other visible text gets its line boxes drawn automatically.

## The lab

The lab lives on this site at `/lab`: an index of 100 small experiments,
each about a single idea and each on its own page at `/lab/<slug>`. They
use the web platform and React only, with no other libraries.

Every experiment is a folder in `src/app/lab/<slug>/`:

| File | What it is |
| --- | --- |
| `meta.ts` | Title, index number, category, one-line summary, notes, controls, date added (`LabMeta` in `src/lab/types.ts`) |
| `Build.tsx` | The experiment itself, a client component with no props |
| `page.tsx`, `opengraph-image.tsx` | Generated; the same few lines for every experiment |

Shared pieces are in `src/lab/kit.ts` (theme colours for canvases, reduced
motion, canvas sizing, an animation loop that sleeps off screen, a seeded
random generator) and `src/lab/ui.tsx` (sliders, buttons, selects,
readouts). The page around each experiment is `src/components/lab/LabPage.tsx`.

To add one, make the folder with `meta.ts` and `Build.tsx`, then run:

```bash
npm run lab:registry
```

It writes each folder's `page.tsx` and share image and the index of all
experiments, `src/lab/registry.ts`. `npm test` fails if the registry is out
of date, if an index or slug repeats, or if an experiment imports a package
that is not in `package.json`. To check experiments in a browser (overflow
at five widths in both themes, console errors, dashes, keyboard focus,
reduced motion) against a running server:

```bash
node docs/tools/labcheck.cjs --base http://localhost:3000 halftone cron
```

The /lab index shows a still of each experiment, captured from its own stage
in both themes into `public/lab/thumbs/` (480x360 WebP, about 11 KB each).
After changing an experiment, capture it again against a production server:

```bash
node docs/tools/lab-thumbs.cjs --base http://localhost:3100 halftone
```

The home page's lab band shows three experiments as stills and names five
more, set in `src/content/lab.ts` (`lab` and `labMore`). While `labLive`
there is `false`, the band is left off the home page and the nav
(`src/content/sections.ts`).

How the 100 were planned, built and reviewed is in
[docs/LAB-PLAN.md](docs/LAB-PLAN.md).

## Structure

```
src/
  app/            routes, layout, global CSS, metadata routes (OG, sitemap, robots)
  components/     Header, Loupe, sections, Plate (drafting plates)
  content/        all copy and facts, typed
  lib/            spring integrator, global store, theme
docs/             DECISIONS.md and the rejected concept prototypes
```
