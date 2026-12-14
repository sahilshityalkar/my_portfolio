import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "intl",
  index: "092",
  title: "Intl",
  summary:
    "Format one amount, date, relative time, count or list in nine locales at once, and see each result taken apart into the typed pieces the browser assembled it from.",
  blurb: "One amount, date or list in nine locales, each split into its typed parts.",
  tech: "TypeScript · Intl.NumberFormat · DateTimeFormat · RelativeTimeFormat · PluralRules · ListFormat · formatToParts",
  category: "Browser",
  notes: [
    "Every row is the same call with a different locale as its first argument, run in your browser when the page loads. Nothing is precomputed on the server: the rules come from the CLDR data inside the browser’s ICU library, and a server’s copy can differ, so the page shows what your browser actually does.",
    "Under each result is the output of `formatToParts`, the same string split into typed parts: `integer`, `group`, `decimal`, `currency`, `literal` and so on. The parts are what you style or test against. Comparing whole strings is fragile, because several locales put characters there that print as blank: French groups digits with U+202F, a narrow no-break space, and puts U+00A0 before the euro sign; Arabic in Egypt opens with U+200F, a right-to-left mark, and writes Arabic-Indic digits. The dashed boxes mark them with their code points.",
    "The rules differ in more than punctuation. English in India groups by lakh and crore (12,34,567), Spanish and Polish leave a four digit number ungrouped, Japanese compacts by ten thousands (123万). `PluralRules` returns only a category: English has `one` and `other`, Polish adds `few` and `many`, Arabic uses all six. A message such as \"2 files\" needs one translation per category of the target language, not just a singular and a plural.",
    "The first row takes any language tag you type. Unicode extensions after `-u-` change one setting without changing the language: `-u-nu-deva` switches the digits to Devanagari, `-u-ca-japanese` the calendar, `-u-hc-h23` the hour cycle. The line under each tag shows what `resolvedOptions()` reports, including a fallback when the browser has no data for the exact locale you asked for.",
  ],
  controls: ["Formatter buttons: choose the Intl constructor", "Your tag: any BCP 47 language tag, extensions included", "Sliders: arrow keys step, Page Up and Page Down jump"],
  added: "2026-12-03",
};
