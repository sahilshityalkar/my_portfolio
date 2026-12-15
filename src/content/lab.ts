import type { Experiment } from "./types";

/**
 * The lab lives on this site at /lab: one page per experiment, each folder in
 * src/app/lab (see docs/LAB-PLAN.md). The home page features three of them, chosen
 * from the interface patterns a product team ships;
 * this list stays hand-written (not read from src/lab/registry.ts) because the
 * header imports it through sections.ts, and the registry would carry every
 * experiment's notes into the home page's script. tests/lab.test.ts checks
 * each featured entry against the registry.
 */
export const labUrl = "/lab";

/**
 * True once every featured experiment below is built. While false the Lab
 * band is left off the home page.
 */
export const labLive = true;

export const lab: Experiment[] = [
  {
    slug: "optimistic-ui",
    index: "070",
    title: "Optimistic UI",
    summary:
      "Change a few counts against a simulated server whose latency and failure rate you set, and watch an optimistic view, a snapshot rollback and a waiting view disagree until the answers come back.",
    tech: "React · aria-live · Canvas 2D",
  },
  {
    slug: "combobox",
    index: "061",
    title: "Combobox",
    summary:
      "Search every CSS property name your browser knows in an accessible autocomplete, and watch what a screen reader is told: the active option and the result count, spoken once you pause.",
    tech: "React · ARIA combobox and listbox · aria-activedescendant",
  },
  {
    slug: "virtual-list",
    index: "063",
    title: "Virtual list",
    summary:
      "Scroll, page and jump through a hundred thousand log lines of varying height while only the rows in view, and a few either side, exist in the DOM, counted as you go.",
    tech: "TypeScript · DOM · Fenwick tree · ResizeObserver",
  },
];

/**
 * Five more, named on one line under the three stills: a spread of what the
 * rest of the lab covers (motion, rendering, the lens, the browser, the
 * interface). Checked against the registry by tests/lab.test.ts.
 */
export const labMore: readonly string[] = ["springs", "halftone", "glass", "event-loop", "dialog"];

/**
 * The one still on the first screen, faint in the Lab tile's empty lower
 * half (hero/Tiles.tsx): line work that reads as texture at low strength.
 */
export const labTileStill = "contours";

export const labHref = (slug: string) => `/lab/${slug}`;

/**
 * A still on the home band opens into its experiment's stage: its link
 * carries the transition type `labOpen`, and the still and the stage share
 * one view transition name, which only that type turns on (`labOpenShare`),
 * so Back and every other way into an experiment simply cut. The morph's
 * look is in globals.css, under "lab open".
 */
export const labOpen = "lab-open";
export const labOpenName = (slug: string) => `lab-still-${slug}`;
export const labOpenShare = { [labOpen]: "lab-morph", default: "none" };
