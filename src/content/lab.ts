import type { Experiment } from "./types";

/**
 * The lab lives on this site at /lab: one page per experiment, each folder in
 * src/app/lab (see docs/LAB-PLAN.md). The home page features three of them;
 * this list stays hand-written (not read from src/lab/registry.ts) because the
 * header imports it through sections.ts, and the registry would carry every
 * experiment's notes into the home page's script. tests/lab.test.ts checks
 * each featured entry against the registry.
 */
export const labUrl = "/lab";

/**
 * True once every featured experiment below is built. While false the Lab
 * section is left off the home page and the sheet numbers close up.
 */
export const labLive = true;

export const lab: Experiment[] = [
  {
    slug: "glass",
    index: "001",
    title: "Glass",
    summary: "A magnifying lens over live text in a WebGL2 shader: change its power and dispersion and see the optics drawn to scale beside it.",
    tech: "WebGL2 · GLSL · Canvas 2D",
    preview: "glass",
  },
  {
    slug: "springs",
    index: "002",
    title: "Springs",
    summary: "The motion engine behind this site, opened up: tune stiffness, damping and mass and watch one spring trace the same curve at 30, 60 and 144Hz.",
    tech: "TypeScript · Canvas 2D",
    preview: "spring",
  },
  {
    slug: "blueprint",
    index: "003",
    title: "Blueprint",
    summary: "Edit a small layout and watch its construction drawing redraw: every box, gap, line box and baseline read back from the browser.",
    tech: "DOM geometry · Canvas 2D",
    preview: "blueprint",
  },
];

export const labHref = (slug: string) => `/lab/${slug}`;
