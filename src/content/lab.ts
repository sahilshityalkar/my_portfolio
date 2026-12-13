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
 * section is left off the home page and the sheet numbers close up.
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
    preview: "optimistic",
  },
  {
    slug: "combobox",
    index: "061",
    title: "Combobox",
    summary:
      "Search every CSS property name your browser knows in an accessible autocomplete, and watch what a screen reader is told: the active option and the result count, spoken once you pause.",
    tech: "React · ARIA combobox and listbox · aria-activedescendant",
    preview: "combobox",
  },
  {
    slug: "virtual-list",
    index: "063",
    title: "Virtual list",
    summary:
      "Scroll, page and jump through a hundred thousand log lines of varying height while only the rows in view, and a few either side, exist in the DOM, counted as you go.",
    tech: "TypeScript · DOM · Fenwick tree · ResizeObserver",
    preview: "virtual",
  },
];

export const labHref = (slug: string) => `/lab/${slug}`;
