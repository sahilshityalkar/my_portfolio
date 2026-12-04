# The lab: 100 small experiments

The lab lives in this repo at `/lab` (index) and `/lab/<slug>` (one page per
experiment). Each experiment is one idea, built on the web platform alone,
with no new dependencies, in the site's drafting look. The list below is the
plan; a box is ticked when the experiment is merged on `main` and verified.

## Brief for builders

Read this whole section before writing code.

**Files.** An experiment is a folder `src/app/lab/<slug>/` with:

- `meta.ts`: `export const meta: LabMeta = {...}` (type in `src/lab/types.ts`).
- `Build.tsx`: starts with `"use client";`, `export default function Build()`.
  It takes no props.
- `page.tsx` and `opengraph-image.tsx`: never written by hand. Run
  `node scripts/lab-registry.mjs`, which writes them and regenerates
  `src/lab/registry.ts`.

Helper files inside your own folder are fine (`engine.ts`, `worker.ts`...).
Touch nothing outside your folder. If the shared kit lacks something, solve
it inside your folder and say so in your report.

**Reference.** `src/app/lab/springs/` is the model: how a canvas is sized
(`useCanvasSize`), coloured (`useTokens`, redrawn when Day and Night swap),
animated (`useFrame`, which sleeps off screen), and how controls look
(`src/lab/ui.tsx`: `Controls`, `Slider`, `Button`, `Select`, `Readout`,
`Hint`). Use these; do not invent new control styles.

**The look.** The site is a drafting sheet: warm paper, graphite ink, one
vermilion pencil (brass at night), hairline rules, mono labels in capitals,
serif for prose. Only the theme tokens (`--paper`, `--paper-2`, `--ink`,
`--ink-2`, `--ink-3`, `--rule`, `--rule-strong`, `--mark`, `--mark-soft`;
Tailwind classes `bg-paper`, `bg-paper-2`, `text-ink`, `text-ink-2`,
`text-ink-3`, `text-mark`, `border-rule`, `border-(--rule-strong)`). Never:
gradients, glows, neon, blobs, particle showers, glassmorphism, drop shadows
for decoration, rounded pill cards, emoji, purple. Thin lines, exact numbers,
labelled axes. Stages sit in `border border-rule bg-paper-2` frames.

**Copy.** Never use the en dash or the em dash, anywhere: not in meta, not in
JSX, not in canvas text, not in comments (the test fails on them). Use a
comma, a colon, "to" for ranges ("45 to 75"), or a middle dot. No hype, no
"blazing", no "seamless", no exclamation marks. `summary`: one plain
sentence, what the visitor can do. `notes`: two to four short paragraphs,
how it works and the one choice that shapes it, written so an engineer
learns something. Vary the wording: no stock openers repeated across
experiments (an early batch said "The decision worth noticing" 39 times). State only things that are true of the code. Never claim
anything about the author (years, employers, clients, numbers). Sample data
is called sample data on the page.

**Behaviour.**

- Works from 320px to 1920px wide with no horizontal scroll. Canvases take
  their width from CSS (`w-full`) and a height from CSS (`h-[...]` or an
  aspect ratio).
- Keyboard: every control reachable with Tab, visible focus (the global
  `:focus-visible` style does this for native controls; custom widgets need
  `tabIndex={0}`, a role, a label and key handlers). Anything you can do by
  dragging you can also do with keys or controls.
- Screen readers: a canvas gets `role="img"` and an `aria-label` that says
  what it currently shows, or an adjacent text equivalent.
- Reduced motion (`useReducedMotion`): nothing moves on its own; animations
  start paused or show their end state; user-started motion is instant or
  minimal.
- Nothing runs while idle or off screen (`useFrame(cb, active, ref)`).
- No sound until the visitor presses a button. No microphone, camera or
  file access until they ask for it; everything stays on their device.
- WebGL2 or an API that may be missing: feature-detect and show a quiet
  one-line explanation instead of a broken stage.
- No console errors or warnings. No hydration mismatches: anything that
  depends on `window`, time or randomness is computed in an effect or from a
  seeded `rng()` (kit).
- ESLint runs the React Compiler rules: do not call setState synchronously
  inside an effect body (wrap the first read in requestAnimationFrame, or
  derive the value), do not read `ref.current` during render, keep hooks
  pure.

**Checks before you report done.**

1. `node scripts/lab-registry.mjs`
2. `npx tsc --noEmit 2>&1 | grep "src/app/lab/<slug>"` prints nothing (other
   builders work in parallel; ignore errors in their folders).
3. `npx eslint src/app/lab/<slug>` is clean.
4. `node docs/tools/labcheck.cjs --out <dir> <slug>` (dev server on :3000;
   `bash docs/tools/dev-up.sh` starts it) reports no problems: overflow,
   errors, dashes, focus.
5. Look at the screenshots it writes (`<dir>/<slug>-390-day.png` and
   `<slug>-1440-night.png` at least) and fix anything that looks off:
   clipped labels, empty stage, unreadable night colours, cramped mobile.
6. Drive the main interaction once with Playwright (click, drag or key) and
   confirm the stage changes.

Do not commit; the integrator does.

## Process (for the integrator)

The run survives container swaps because everything it needs is in the
repo: `docs/tools/lab-batch.workflow.js` (the Workflow script: a builder
agent per group of two or three experiments, then a reviewer that drives,
scores and fixes them), `docs/tools/labcheck.cjs`, `docs/tools/verify-site.cjs`,
`docs/tools/dev-up.sh` and `docs/tools/restart-prod.sh`. Uncommitted work
does not survive, so each batch is committed as soon as it passes.

1. Launch a batch: Workflow with `scriptPath: docs/tools/lab-batch.workflow.js`
   and `args: {date, scratch, groups}`, where `groups` holds about 19 of the
   next unticked entries, in groups of two or three by theme, each entry
   `{index, slug, title, category, spec}` from the list below.
2. When it returns: remove any experiment with verdict "cut" (note why
   here), then `npm run lab:registry`, `npx tsc --noEmit`, `npx eslint .`,
   `npm test`, `bash docs/tools/restart-prod.sh`,
   `node docs/tools/labcheck.cjs --base http://localhost:3100 <new slugs>`,
   `node docs/tools/verify-site.cjs`. Look at some screenshots yourself.
3. Tick the entries, commit, push to `main`, launch the next batch.

Each reviewer also commits its group and pushes `HEAD` to the `lab-wip`
branch as a backup. After a container swap mid-batch: `git fetch origin
lab-wip`, then `git merge --ff-only origin/lab-wip` brings the reviewed
experiments back; relaunch the batch with only the groups still missing.

## The list

Featured on the home page: 001 Glass, 002 Springs, 003 Blueprint.

### Type and layout
- [x] 003 blueprint · Blueprint · A small editable sample layout (header, two columns, a card) beside its construction drawing: boxes, margins, gaps, line boxes and baselines measured live from the DOM with getBoundingClientRect and Range rects. Edit the text or drag the column split and the drawing follows.
- [x] 004 measure · Measure · Drag a column's width and see the characters per line of every line, counted from Range client rects, with the comfortable band (45 to 75) marked; shortest, longest and average line.
- [x] 005 line-breaking · Line breaking · The same paragraph broken greedily and with Knuth and Plass total fit, widths measured with canvas measureText; each line's badness in the margin; a width slider.
- [x] 006 fluid-type · Fluid type · A clamp() builder: minimum and maximum size and viewport, a draggable simulated viewport, the size against viewport graph, and the CSS to copy.
- [x] 007 type-scale · Type scale · A modular scale from a base and a ratio, set as a specimen at every step, with the custom properties to copy.
- [x] 008 text-wrap · Text wrap · text-wrap: wrap, balance and pretty side by side at a width you drag, with each line's width charted to show the rag.
- [x] 009 baseline-grid · Baseline grid · An article on a baseline grid; line height and grid unit sliders; where headings and images push text off the grid is marked.
- [x] 010 container-queries · Container queries · A card in a container you resize (drag or keys); the @container rule that applies is highlighted as it changes.
- [x] 011 flex-or-grid · Flex or grid · The same items in flex-wrap and in grid auto-fill and auto-fit side by side, at a container width you set; the orphan row explained.
- [x] 012 focal-point · Focal point · object-fit and object-position with a draggable focal point on a generated picture, previewed in square, wide and tall crops.
- [x] 013 kerning · Kerning · A word set large with font-kerning on and off and per-pair tracking you adjust with keys; each glyph's box drawn from Range rects.
- [x] 014 hanging-punctuation · Hanging punctuation · Quotes and bullets hung outside the measure versus set inside it, with the optical edge drawn.

### Motion
- [x] 002 springs · Springs · The site's spring engine opened up: stiffness, damping and mass, one curve at 30, 60 and 144Hz, and a per-frame integrator for contrast. (The reference build.)
- [x] 015 easing · Easing · A cubic-bezier editor: drag the handles, watch the curve and a moving sample, presets, copy the CSS.
- [x] 016 interruption · Interruption · A tween and a spring retargeted mid-flight by clicking: the tween restarts with a jolt, the spring keeps its velocity; the velocity of both plotted.
- [x] 017 flip · FLIP · Shuffle and sort a grid animated with First, Last, Invert, Play; slow motion; ghost boxes for first and last positions.
- [x] 018 fling · Fling · Drag and release a strip: velocity estimated from the last pointer samples, exponential friction, snapping to items; the velocity plotted.
- [x] 019 rubber-band · Rubber band · Drag past the edge of a panel: the resistance curve plotted against the pointer's offset, with the constant on a slider.
- [x] 020 stagger · Stagger · A grid that animates with delays by distance from the cell you pick: linear, radial and seeded random orders, with the Web Animations API.
- [x] 021 view-transitions · View transitions · A list item morphs into its detail with document.startViewTransition and view-transition-name; a slow-motion switch; an instant fallback.
- [x] 022 scroll-timeline · Scroll timeline · CSS scroll-driven animations (animation-timeline: view() and scroll()) inside a scroller, with a support check and a JavaScript fallback.
- [x] 023 path-following · Path following · A marker follows an SVG path by parameter and by arc length (getPointAtLength), so you see why one speeds up on curves; editable control points.
- [x] 024 frame-budget · Frame budget · Add milliseconds of work per frame and watch a JavaScript animation drop frames while a compositor-only CSS transform keeps going; a frame time histogram.
- [x] 025 double-pendulum · Double pendulum · Integrated with RK4 or Euler; the energy drift of each read out; the bob's trace in ink.
- [x] 026 choreography · Choreography · A Web Animations API sequence with a scrubber: play, pause, reverse and playback rate, with currentTime read out.

### Graphics
- [x] 001 glass · Glass · A lens you drag over a block of live text drawn into a WebGL2 texture; it refracts like a thin lens and splits colour at the rim. Sliders for power and dispersion, arrow keys move it, and a quiet fallback without WebGL2.
- [x] 027 hatching · Hatching · A sphere and a torus shaded by cross-hatching whose density follows the light, which you drag; pen-plotter strokes on Canvas 2D.
- [x] 028 isometric · Isometric · Stack cubes on an isometric grid by click or keyboard cursor; export the drawing as SVG.
- [x] 029 voronoi · Voronoi · Drag seed points; cells by half-plane clipping; the Delaunay dual on a switch.
- [x] 030 contours · Contours · Value-noise terrain drawn as a contour map with marching squares; levels slider; reseed.
- [x] 031 l-systems · L-systems · Koch, Hilbert, Sierpinski and a plant from their grammars, with iterations and angle.
- [x] 032 truchet · Truchet tiles · Click tiles to turn them; arc and diagonal sets; seeded fill.
- [x] 033 de-casteljau · Bézier construction · The De Casteljau construction of a cubic curve at a t you slide; draggable points; arc length.
- [x] 034 raymarching · Raymarching · A WebGL2 signed distance scene in ink on paper with outline shading; orbit by drag or keys; shadows on a switch.
- [x] 035 dithering · Dithering · Threshold, ordered Bayer, Floyd and Steinberg, and Atkinson dithering on a generated picture or a file you choose (it stays on your device).
- [x] 036 halftone · Halftone · A halftone screen with angle and cell size over a generated picture or your own; export PNG.
- [x] 037 spirograph · Spirograph · Ring and wheel teeth and pen offset; the curve draws itself; the greatest common divisor says how many laps it takes.
- [x] 038 moire · Moiré · Two line or circle gratings, one rotated or scaled; the fringes and the beat frequency that makes them.
- [x] 039 distance-fields · Distance fields · 2D signed distance shapes drawn as iso-lines; union, intersection and smooth union with a radius slider.
- [x] 040 crisp-lines · Crisp lines · Why a 1px line blurs: lines at whole and half pixel offsets at your device pixel ratio, magnified.

### Sound
- [x] 041 oscillator · Oscillator · Waveform, frequency and gain, with a live oscilloscope and spectrum from an AnalyserNode; silent until you press play.
- [x] 042 step-sequencer · Step sequencer · Sixteen steps of synthesised kick, snare and hat on a lookahead scheduler; tempo and swing; the grid works by keyboard.
- [x] 043 plucked-string · Plucked string · Karplus and Strong synthesis played from the keyboard; decay and brightness; the delay line drawn.
- [x] 044 envelope · Envelope · An ADSR editor with draggable points; play a note and see the gain automation.
- [x] 045 temperament · Temperament · Chords in equal temperament and just intonation; the beating between them drawn and heard.
- [x] 046 hear-the-chart · Hear the chart · A line chart you can listen to: value as pitch, scrubbed with arrow keys; an accessible chart pattern.
- [x] 047 spectrogram · Spectrogram · A scrolling spectrogram of a built-in sweep or, if you allow it, your microphone; FFT size select.
- [x] 048 clock-drift · Clock drift · A setInterval metronome against one scheduled on the AudioContext clock; the timer jitter of each as a histogram.

### Data
- [x] 049 bins · Bins · The same sample drawn with a bin width you slide, a rug plot under it, and the Freedman and Diaconis suggestion.
- [x] 050 scales · Scales · One growth series on linear, log and square root axes.
- [x] 051 smoothing · Smoothing · A noisy sample series under a simple and an exponential moving average; window slider; the lag each adds.
- [x] 052 least-squares · Least squares · Click to add points; the regression line and each residual's square drawn literally; drag points.
- [x] 053 percentiles · Percentiles · A simulated latency distribution with a long tail: mean against p50, p95 and p99, and why the average hides the slow requests.
- [x] 054 calendar · Calendar · A year of days as a heat map of sample data; a keyboard grid with roving focus and announcements.
- [x] 055 link-graph · Link graph · This site's own pages and links in a force-directed layout; drag nodes.
- [x] 056 treemap · Treemap · Squarified against slice-and-dice on sample data, with the mean aspect ratio of each.
- [x] 057 sparklines · Sparklines · Small multiples of sample series with first, last, minimum and maximum marked and a text description for screen readers.
- [x] 058 benford · Benford's law · Leading digits of powers of two, Fibonacci numbers and factorials against uniform random numbers.
- [x] 059 monte-carlo · Monte Carlo · Estimate pi by sampling; the estimate converging inside its error band.
- [x] 060 angle-or-length · Angle or length · The same values as a pie and as bars; guess them and see your error for each.

### Interface
- [x] 061 combobox · Combobox · An accessible autocomplete over every CSS property name your browser knows, with the result count announced.
- [x] 062 command-palette · Command palette · Ctrl K or Cmd K opens a palette with fuzzy scoring, highlighted matches and the score explained.
- [x] 063 virtual-list · Virtual list · A hundred thousand rows of varying height, windowed; the count of DOM nodes read out; keyboard navigation.
- [x] 064 sortable · Sortable · Reorder a list by drag or by keyboard (Space to lift, arrows to move, Space to drop) with live announcements.
- [x] 065 toasts · Toasts · A queue that stacks, pauses on hover and focus, announces through a live region and dismisses by keyboard.
- [x] 066 tabs · Tabs · Automatic and manual activation side by side, with roving tabindex.
- [x] 067 split-pane · Split pane · Resizable panes with a keyboard-operable separator (aria-valuenow) that collapses on Enter.
- [x] 068 pan-and-zoom · Pan and zoom · An infinite canvas that zooms toward the pointer by wheel, pinch or keys, with the transform shown.
- [x] 069 undo · Undo · Command-pattern history on a small drawing; undo, redo and a timeline you scrub.
- [x] 070 optimistic-ui · Optimistic UI · A simulated flaky server (latency and failure sliders); optimistic updates that roll back against waiting ones.
- [x] 071 dialog · Dialog · A modal built on dialog and showModal: focus moves in, the page goes inert, Escape closes, focus returns.
- [x] 072 tooltip-placement · Tooltip placement · Drag an anchor around a bounded box; the flip and shift rules that keep the tooltip inside, drawn.
- [x] 073 swipe-actions · Swipe actions · Swipe a row to reveal actions, with distance and velocity thresholds and buttons for keyboards.
- [x] 074 debounce · Debounce and throttle · Your input events on a timeline beside debounced, throttled and frame-throttled versions; a wait slider.

### Tools
- [x] 075 oklch · OKLCH · Lightness, chroma and hue sliders with the sRGB and Display P3 gamut edges drawn in the chroma and lightness plane; the CSS to copy.
- [x] 076 contrast · Contrast · WCAG 2 contrast ratio and APCA lightness contrast side by side for any text and background, on sample text at several sizes.
- [x] 077 tonal-ramp · Tonal ramp · A ten-step ramp in OKLCH from one colour, with the contrast of every pair and the custom properties.
- [x] 078 layered-shadows · Layered shadows · Build a soft shadow from layers on an easing curve and compare it with a single box-shadow; copy the CSS.
- [x] 079 regex · Regex · Matches highlighted, groups tabled, flags toggled; patterns run in a worker with a time limit so a runaway one cannot freeze the page.
- [x] 080 json-explorer · JSON explorer · Paste JSON: a collapsible tree, the path of any node to copy, size counts and the exact place of a syntax error.
- [x] 081 diff · Diff · A Myers diff of two texts by line or by word, with the edit script.
- [x] 082 cron · Cron · A cron expression in words and its next ten runs in your time zone.
- [x] 083 svg-path · SVG path · Edit a path's d string; each command listed; points draggable; convert between relative and absolute.
- [x] 084 grid-areas · Grid areas · Paint cells to name grid-template-areas; the CSS and a live preview.
- [x] 085 pixel-icon · Pixel icon · A 16 by 16 pixel editor with a palette, previews at 1x and 2x, and PNG export.
- [x] 086 units · Units · px, rem, em, ch and vw converted in a live context of root size, parent size and viewport.

### Browser
- [x] 087 event-loop · Event loop · Snippets of promises, timeouts, animation frames and microtasks: predict the order, then run them and compare.
- [x] 088 page-load · This page's load · The navigation and resource timings of this very page as a waterfall, with LCP and CLS from PerformanceObserver.
- [x] 089 pointer-events · Pointer events · Draw with pressure and tilt, with coalesced and predicted events counted.
- [x] 090 intersection · Intersection observer · Targets in a scroller with thresholds and root margin drawn and the ratios read out.
- [x] 091 workers · Workers · The same sieve of primes on the main thread and in a worker, with a moving marker that shows which one blocks.
- [x] 092 intl · Intl · Numbers, currencies, dates, relative times, plurals and lists formatted across locales.
- [x] 093 font-loading · Font loading · This site's fonts through the FontFace API: their load states, the document.fonts events, and a swap you can replay.
- [x] 094 broadcast · Broadcast channel · Open the page in two tabs and move one shared marker between them over BroadcastChannel.

### Algorithms
- [x] 095 sorting · Sorting · Insertion, merge, quick and heap sort stepping through the same seeded data, with comparisons and swaps counted.
- [x] 096 pathfinding · Pathfinding · Draw walls; breadth-first search, Dijkstra and A* expand across the grid side by side.
- [x] 097 maze · Maze · Generate with the recursive backtracker, Prim or Kruskal, then solve; seeded.
- [x] 098 life · Life · Conway's Game of Life with classic patterns, stepping and a wraparound switch.
- [x] 099 consistent-hashing · Consistent hashing · A ring of nodes and keys; add or remove a node and count the keys that move, against modulo hashing.
- [x] 100 rate-limiting · Rate limiting · A token bucket, a fixed window and a sliding window under the same request stream.
