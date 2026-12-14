import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "combobox",
  index: "061",
  title: "Combobox",
  summary:
    "Search every CSS property name your browser knows in an accessible autocomplete, and watch what a screen reader is told: the active option and the result count, spoken once you pause.",
  blurb: "Search every CSS property your browser knows and hear what a screen reader says.",
  tech: "React · ARIA combobox and listbox · aria-activedescendant · aria-live · getComputedStyle · CSS.supports",
  category: "Interface",
  notes: [
    "The list is not typed in. It is read from the browser on load: `getComputedStyle` enumerates the longhands by index, and the keys of an element’s `style` object add the shorthands and legacy aliases in camelCase. Each name is converted to its CSS spelling and kept only if `CSS.supports` accepts it, which drops the `@font-face` descriptors that live on the same object. Another browser, or next year’s version of this one, gives a different count.",
    "Focus never leaves the text field. The arrow keys change `aria-activedescendant`, which points at an option’s `id`, so the screen reader reads that option while the caret stays where you were typing. The panel beside the field (under it on a phone) shows those attributes as they change.",
    "Timing the spoken count is the subtle part. A polite live region interrupts nothing, but updating it on every keystroke still queues a sentence per letter. Here it is updated once typing has been quiet for 500 milliseconds, so five quick letters produce one announcement. The log shows how many edits each announcement stood for.",
    "Matches are ranked exact, then prefix, then the start of a word after a hyphen, then anywhere, shorter names first within a rank. That is why `gap` lists `row-gap` above `grid-column-gap`. Typing camelCase, as in `flexWrap`, finds `flex-wrap`.",
  ],
  controls: [
    "Type: filter the list",
    "Down and Up: move through the options",
    "Enter: choose the active option",
    "Escape: close the list, again to clear",
  ],
  added: "2026-12-03",
  excerpt: {
    file: "Build.tsx",
    from: "/** Speak the count once the typing pauses",
    lines: 14,
    caption: "Build.tsx: one announcement per pause in typing, not one per keystroke",
  },
};
