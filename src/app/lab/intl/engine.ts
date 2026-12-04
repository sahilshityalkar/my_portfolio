/**
 * The formatters behind the page: one settings object turned into one Intl
 * constructor call, run for every locale. Everything here runs in the
 * browser only, because the server's ICU data and the browser's can differ
 * and the page must show what the visitor's own browser does.
 */

export type Kind = "number" | "currency" | "date" | "relative" | "plural" | "list";

export const kinds: readonly { value: Kind; label: string; ctor: string }[] = [
  { value: "currency", label: "Currency", ctor: "NumberFormat" },
  { value: "number", label: "Number", ctor: "NumberFormat" },
  { value: "date", label: "Date", ctor: "DateTimeFormat" },
  { value: "relative", label: "Relative time", ctor: "RelativeTimeFormat" },
  { value: "plural", label: "Plural", ctor: "PluralRules" },
  { value: "list", label: "List", ctor: "ListFormat" },
];

/** The fixed rows. Chosen for how differently they write the same thing. */
export const LOCALES = ["en-US", "en-IN", "de-DE", "fr-FR", "es-ES", "pl-PL", "ar-EG", "ja-JP"] as const;

export type Notation = "standard" | "compact" | "scientific" | "engineering";
export type NumStyle = "decimal" | "percent" | "unit";
export type Currency = "EUR" | "USD" | "JPY" | "INR" | "GBP";
export type CurrencyDisplay = "symbol" | "narrowSymbol" | "code" | "name";
export type DateStyle = "full" | "long" | "medium" | "short";
export type TimeStyle = "none" | "short" | "long";
export type Zone = "UTC" | "Asia/Kolkata" | "America/New_York" | "Asia/Tokyo";
export type RelUnit = "second" | "minute" | "hour" | "day" | "week" | "month" | "year";
export type ListType = "conjunction" | "disjunction" | "unit";
export type ListStyle = "long" | "short" | "narrow";

export type Settings = {
  value: number;
  notation: Notation;
  numStyle: NumStyle;
  currency: Currency;
  currencyDisplay: CurrencyDisplay;
  dateStyle: DateStyle;
  timeStyle: TimeStyle;
  zone: Zone;
  rel: number;
  relUnit: RelUnit;
  relAuto: boolean;
  count: number;
  ordinal: boolean;
  items: number;
  listType: ListType;
  listStyle: ListStyle;
};

export const initial: Settings = {
  value: 1234567.891,
  notation: "standard",
  numStyle: "decimal",
  currency: "EUR",
  currencyDisplay: "symbol",
  dateStyle: "full",
  timeStyle: "short",
  zone: "UTC",
  rel: -1,
  relUnit: "day",
  relAuto: true,
  count: 2,
  ordinal: false,
  items: 3,
  listType: "conjunction",
  listStyle: "long",
};

/** A fixed sample instant, so every visit formats the same moment. */
export const SAMPLE_DATE = "2026-12-03T14:05:09Z";
/** Sample list items. They stay in English: ListFormat only supplies the joins. */
export const SAMPLE_ITEMS = ["paper", "ink", "rule", "pencil", "compass"];

export type Part = { type: string; value: string };

export type Row =
  | {
      tag: string;
      ok: true;
      text: string;
      parts: Part[];
      /** The locale the browser actually used, from resolvedOptions(). */
      resolved: string;
      /** One fact from resolvedOptions() that explains the result. */
      detail: string;
      dir: "ltr" | "rtl";
      /** Plural only: this locale's categories and the category of each number in a window. */
      categories?: string[];
      strip?: { n: number; cat: string }[];
    }
  | { tag: string; ok: false; error: string };

export type Call = {
  ctor: string;
  options: Record<string, string | number | boolean>;
  method: string;
  args: string;
  supported: boolean;
};

/** The constructor, options and method call the settings describe, for the code line and for running. */
export function describe(kind: Kind, s: Settings): Call {
  const ctor = kinds.find((k) => k.value === kind)!.ctor;
  const has = (name: string) => typeof Intl !== "undefined" && name in Intl;
  switch (kind) {
    case "number": {
      const o: Call["options"] = {};
      if (s.numStyle !== "decimal") o.style = s.numStyle;
      if (s.numStyle === "unit") {
        o.unit = "kilometer-per-hour";
        o.unitDisplay = "short";
      }
      if (s.notation !== "standard") o.notation = s.notation;
      return { ctor, options: o, method: "formatToParts", args: String(s.value), supported: has(ctor) };
    }
    case "currency":
      return {
        ctor,
        options: { style: "currency", currency: s.currency, ...(s.currencyDisplay !== "symbol" ? { currencyDisplay: s.currencyDisplay } : {}) },
        method: "formatToParts",
        args: String(s.value),
        supported: has(ctor),
      };
    case "date":
      return {
        ctor,
        options: { dateStyle: s.dateStyle, ...(s.timeStyle !== "none" ? { timeStyle: s.timeStyle } : {}), timeZone: s.zone },
        method: "formatToParts",
        args: `new Date("${SAMPLE_DATE}")`,
        supported: has(ctor),
      };
    case "relative":
      return {
        ctor,
        options: s.relAuto ? { numeric: "auto" } : {},
        method: "formatToParts",
        args: `${s.rel}, "${s.relUnit}"`,
        supported: has(ctor),
      };
    case "plural":
      return { ctor, options: s.ordinal ? { type: "ordinal" } : {}, method: "select", args: String(s.count), supported: has(ctor) };
    case "list":
      return {
        ctor,
        options: { ...(s.listType !== "conjunction" ? { type: s.listType } : {}), ...(s.listStyle !== "long" ? { style: s.listStyle } : {}) },
        method: "formatToParts",
        args: JSON.stringify(SAMPLE_ITEMS.slice(0, s.items)),
        supported: has(ctor),
      };
  }
}

/** The code line shown above the rows. */
export function codeLine(c: Call) {
  const opts = Object.entries(c.options)
    .map(([k, v]) => `${k}: ${typeof v === "string" ? `"${v}"` : String(v)}`)
    .join(", ");
  return `new Intl.${c.ctor}(locale${opts ? `, { ${opts} }` : ""}).${c.method}(${c.args})`;
}

/** Writing direction, from Intl.Locale where the browser has it. */
function direction(tag: string): "ltr" | "rtl" {
  try {
    const loc = new Intl.Locale(tag) as Intl.Locale & {
      getTextInfo?: () => { direction?: string };
      textInfo?: { direction?: string };
    };
    const info = loc.getTextInfo ? loc.getTextInfo() : loc.textInfo;
    if (info?.direction === "rtl" || info?.direction === "ltr") return info.direction;
    return ["ar", "he", "fa", "ur", "ps", "sd", "yi", "dv", "ug", "ckb"].includes(loc.language) ? "rtl" : "ltr";
  } catch {
    return "ltr";
  }
}

const PLURAL_WINDOW = 24;

/** Format for one locale. Never throws: a bad tag comes back as an error row. */
export function run(kind: Kind, s: Settings, tag: string): Row {
  try {
    const dir = direction(tag);
    switch (kind) {
      case "number":
      case "currency": {
        const c = describe(kind, s);
        const f = new Intl.NumberFormat(tag, c.options as Intl.NumberFormatOptions);
        const parts = f.formatToParts(s.value);
        const r = f.resolvedOptions();
        return { tag, ok: true, text: parts.map((p) => p.value).join(""), parts, resolved: r.locale, detail: `nu ${r.numberingSystem}`, dir };
      }
      case "date": {
        const c = describe(kind, s);
        const f = new Intl.DateTimeFormat(tag, c.options as Intl.DateTimeFormatOptions);
        const parts = f.formatToParts(new Date(SAMPLE_DATE));
        const r = f.resolvedOptions();
        const detail = [r.calendar, r.hourCycle].filter(Boolean).join(" · ");
        return { tag, ok: true, text: parts.map((p) => p.value).join(""), parts, resolved: r.locale, detail, dir };
      }
      case "relative": {
        const f = new Intl.RelativeTimeFormat(tag, s.relAuto ? { numeric: "auto" } : {});
        const parts = f.formatToParts(s.rel, s.relUnit).map((p) => ({ type: p.type, value: p.value }));
        const r = f.resolvedOptions();
        return { tag, ok: true, text: parts.map((p) => p.value).join(""), parts, resolved: r.locale, detail: `nu ${r.numberingSystem}`, dir };
      }
      case "plural": {
        const f = new Intl.PluralRules(tag, s.ordinal ? { type: "ordinal" } : {});
        const r = f.resolvedOptions();
        const cat = f.select(s.count);
        const start = Math.max(0, s.count - Math.floor(PLURAL_WINDOW / 2) + 1);
        const strip = Array.from({ length: PLURAL_WINDOW }, (_, i) => ({ n: start + i, cat: f.select(start + i) }));
        const categories = r.pluralCategories as string[];
        return {
          tag,
          ok: true,
          text: cat,
          parts: [{ type: "category", value: cat }],
          resolved: r.locale,
          detail: `${categories.length} ${categories.length === 1 ? "category" : "categories"}`,
          dir,
          categories,
          strip,
        };
      }
      case "list": {
        const c = describe(kind, s);
        const f = new Intl.ListFormat(tag, c.options as Intl.ListFormatOptions);
        const parts = f.formatToParts(SAMPLE_ITEMS.slice(0, s.items));
        return { tag, ok: true, text: parts.map((p) => p.value).join(""), parts, resolved: f.resolvedOptions().locale, detail: "", dir };
      }
    }
  } catch (e) {
    return { tag, ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** Is `tag` a well-formed BCP 47 language tag? Returns the canonical form, or null. */
export function canonical(tag: string): string | null {
  try {
    return Intl.getCanonicalLocales(tag.trim())[0] ?? null;
  } catch {
    return null;
  }
}

/** The English name of a locale, without its -u- extensions. */
export function localeName(tag: string): string {
  try {
    const base = new Intl.Locale(tag).baseName;
    return new Intl.DisplayNames(["en"], { type: "language" }).of(base) ?? base;
  } catch {
    return tag;
  }
}

/** Short labels for part types, in the drafting hand. */
const LABELS: Record<string, string> = {
  integer: "int",
  group: "group",
  decimal: "decimal",
  fraction: "fraction",
  currency: "currency",
  literal: "literal",
  percentSign: "percent",
  minusSign: "minus",
  plusSign: "plus",
  unit: "unit",
  compact: "compact",
  exponentSeparator: "exp",
  exponentInteger: "exp int",
  exponentMinusSign: "exp minus",
  dayPeriod: "period",
  timeZoneName: "zone",
  fractionalSecond: "frac sec",
  relatedYear: "rel year",
  yearName: "year name",
  element: "item",
  category: "category",
};
export const partLabel = (type: string) => LABELS[type] ?? type;

/** Code points that print as blank space or nothing: spaces, no-break spaces, bidi marks and isolates, joiners. */
const blank = (c: number) =>
  c === 0x20 ||
  (c >= 0x09 && c <= 0x0d) ||
  c === 0xa0 ||
  c === 0x61c ||
  c === 0x1680 ||
  (c >= 0x2000 && c <= 0x200f) ||
  (c >= 0x2028 && c <= 0x202f) ||
  (c >= 0x205f && c <= 0x2069) ||
  c === 0x3000 ||
  c === 0xfeff;
export const isInvisible = (v: string) => v.length > 0 && [...v].every((ch) => blank(ch.codePointAt(0)!));
/** The blank characters in `v` other than a plain U+0020 space, or "" when there are none. */
export const specialBlanks = (v: string) => [...v].filter((ch) => ch !== " " && isInvisible(ch)).join("");
export const codePoints = (v: string) =>
  [...v].map((ch) => `U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`).join(" ");

/** Separators and literals: the characters the locale adds around the content. */
export const isJoin = (type: string) => ["literal", "group", "decimal", "exponentSeparator"].includes(type);
