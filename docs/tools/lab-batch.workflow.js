export const meta = {
  name: 'lab-batch',
  description: 'Build a batch of lab experiments for the portfolio, then review, test, fix and save each group',
  phases: [
    { title: 'Build', detail: 'one agent builds each group of experiments end to end' },
    { title: 'Review', detail: 'a fresh agent drives, scores, fixes and saves each group' },
  ],
}

// args: { date: "YYYY-MM-DD", scratch: "<scratchpad dir>", groups: [[{index, slug, title, category, spec}, ...], ...] }
const groups = args.groups
const date = args.date
const scratch = args.scratch
const shots = `${scratch}/labshots`

const BUILD_SCHEMA = {
  type: 'object',
  properties: {
    builds: {
      type: 'array',
      items: {
        type: 'object',
        properties: { slug: { type: 'string' }, done: { type: 'boolean' }, report: { type: 'string' } },
        required: ['slug', 'done', 'report'],
      },
    },
  },
  required: ['builds'],
}

const REVIEW_SCHEMA = {
  type: 'object',
  properties: {
    reviews: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          slug: { type: 'string' },
          score: { type: 'number' },
          fixed: { type: 'array', items: { type: 'string' } },
          remaining: { type: 'array', items: { type: 'string' } },
          verdict: { type: 'string', enum: ['ship', 'cut'] },
        },
        required: ['slug', 'score', 'fixed', 'remaining', 'verdict'],
      },
    },
    saved: { type: 'string' },
  },
  required: ['reviews', 'saved'],
}

const spec = (e) => `- ${e.index} \`${e.slug}\`, title "${e.title}", category "${e.category}": ${e.spec}`

const env = `Environment:
- Repo: /home/user/my_portfolio (Next.js 16 app). The dev server runs on http://localhost:3000; \`bash docs/tools/dev-up.sh ${scratch}\` starts it if it does not answer.
- Browser check: \`node docs/tools/labcheck.cjs --out ${shots} <slug> [<slug>...]\`. Screenshots land in ${shots}/<slug>-<width>-<day|night>.png and <slug>-reduced.png; read them with the Read tool to see them.
- Playwright is installed on the machine: \`require('playwright')\` works from any directory and \`chromium.launch()\` needs no options. Put throwaway scripts in ${scratch}, never in the repo.
- Other agents are building other experiments in other folders of src/app/lab at the same time. Ignore type or lint errors in their folders. Never run \`next build\` (it would fight them over .next). Never edit files outside your own experiment folders (running \`node scripts/lab-registry.mjs\` is fine and expected).
- Next.js here is newer than your training data. Experiments are plain client components and rarely need Next APIs; if you do need one, read node_modules/next/dist/docs/ first.`

const buildPrompt = (g) => `You are building experiments for the lab on Sahil Shityalkar's portfolio site: small, single-idea, interactive pages at /lab/<slug>, each built on the web platform alone.

First read docs/LAB-PLAN.md, the section "Brief for builders", in full: it is the specification and the quality bar. Then study the reference experiment src/app/lab/springs/ (meta.ts and Build.tsx), the kit src/lab/kit.ts, the controls src/lab/ui.tsx, and src/components/lab/LabPage.tsx (the page your Build sits in).

Build these, one at a time, each finished with every check green before you start the next:
${g.map(spec).join('\n')}

In meta.ts use exactly the index, slug and category given, and added: "${date}". Keep the title unless a plainer one is clearly better.

The bar: a senior frontend engineer opening the page should understand the idea within 30 seconds, learn something, and find nothing broken. One idea done exactly beats many features. The first state must already be interesting (pre-populate with a good example, never an empty stage). Drawings are precise and labelled; every number shown is computed, not decorative. On a 320px phone the controls stack and the stage stays legible. It must look like a drafting instrument from this site, not a generic demo.

${env}
- Do not run git commands that change anything; the reviewer after you saves the work.

When all are done, report for each experiment: done (true only if every check in the brief passed) and a short report: what it does, the checks you ran with their results, and anything you could not do.`

const reviewPrompt = (g, built) => `You are reviewing, testing and fixing lab experiments that another engineer just built for Sahil Shityalkar's portfolio site. Act as a demanding senior frontend engineer and design lead: you are the last check before a hiring manager sees these.

The experiments (folders src/app/lab/<slug>/):
${g.map(spec).join('\n')}

The builder's report: ${JSON.stringify(built)}

Read docs/LAB-PLAN.md, section "Brief for builders": that is the bar. Glance at src/app/lab/springs/ for the house style. Then for each experiment:
1. Read meta.ts and Build.tsx in full. Check the notes are true of the code, the copy follows the brief (plain, no hype, no claims about the author, no en or em dashes anywhere), and the code is clean (no idle animation loops, listeners cleaned up, no setState in effect bodies, no reading refs during render).
2. Run labcheck on it and look at the screenshots: 320 day, 390 day, 768 night, 1440 day, 1920 night, reduced.
3. Write a Playwright script that drives every control and the main interaction by mouse and by keyboard, in Day and in Night, and checks the result is correct: the algorithm's output is right, the numbers add up, the drawing matches the state. Rendering is not enough.
4. Fix every problem you find, directly in that experiment's folder, then run the checks again (labcheck, \`npx eslint src/app/lab/<slug>\`, \`npx tsc --noEmit 2>&1 | grep src/app/lab/<slug>\`).

Look especially for: wrong maths; a canvas that goes stale after a theme switch or a resize; motion under reduced motion; focus that gets lost or trapped; labels clipped or overlapping on mobile; a dull or empty first state; hydration warnings; animation frames running while nothing moves; anything that looks generic or machine-made rather than like a precise drafting instrument.

If an experiment must be cut (still broken after your fixes and cannot be made right), delete its folder (rm -rf src/app/lab/<slug>) and run \`node scripts/lab-registry.mjs\`.

${env}

5. Save the work, so a machine restart cannot lose it: \`cd /home/user/my_portfolio && git add ${g.map((e) => `src/app/lab/${e.slug}`).join(' ')} 2>/dev/null; git commit -m "Lab work in progress: ${g.map((e) => e.slug).join(', ')}" -m "Reviewed; the integrator verifies the batch on a production build before it reaches main." -m "Co-Authored-By: Claude <noreply@anthropic.com>"\` (if git says .git/index.lock exists, wait 5 seconds and retry; another reviewer is committing), then \`git push origin HEAD:refs/heads/lab-wip\` (retry up to 4 times on network errors; never force-push, never push to main). Report what you saved in "saved".

Score each experiment 1 to 10 after your fixes (8: a hiring manager would remember it; 6: fine but forgettable; under 6: broken or off-brand). List what you fixed and anything that remains.`

const results = await pipeline(
  groups,
  (g) => agent(buildPrompt(g), { label: `build:${g.map((e) => e.slug).join('+')}`, phase: 'Build', schema: BUILD_SCHEMA }),
  (built, g) =>
    agent(reviewPrompt(g, built), { label: `review:${g.map((e) => e.slug).join('+')}`, phase: 'Review', schema: REVIEW_SCHEMA }).then(
      (review) => ({ slugs: g.map((e) => e.slug), built, review }),
    ),
)
return results.filter(Boolean)
