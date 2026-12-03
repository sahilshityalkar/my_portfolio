import { demo, type Experiment } from "./types";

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
export const labLive = false;

export const lab: Experiment[] = [
  {
    slug: "glass",
    index: "001",
    title: "Glass",
    summary: demo("A lens you can drag over live type, with real refraction and dispersion, written as one WebGL shader."),
    tech: "WebGL2 · GLSL",
    preview: "glass",
  },
  {
    slug: "springs",
    index: "002",
    title: "Springs",
    summary: demo("The motion engine behind this site, opened up: tune stiffness and damping and watch one spring behave the same at 60, 120 and 144Hz."),
    tech: "TypeScript · Canvas",
    preview: "spring",
  },
  {
    slug: "blueprint",
    index: "003",
    title: "Blueprint",
    summary: demo("Point it at any layout and it draws the page’s own construction drawing: boxes, spacing, line boxes and type metrics, measured live."),
    tech: "DOM geometry · Canvas 2D",
    preview: "blueprint",
  },
];

export const labHref = (slug: string) => `/lab/${slug}`;
