"use client";

import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import {
  LOCALES,
  SAMPLE_DATE,
  canonical,
  codeLine,
  codePoints,
  describe,
  initial,
  isInvisible,
  isJoin,
  specialBlanks,
  kinds,
  localeName,
  partLabel,
  run,
  type Kind,
  type Part,
  type Row,
  type Settings,
} from "./engine";

const DEFAULT_TAG = "hi-IN-u-nu-deva";

const opts = <const T extends string>(...vs: readonly (readonly [T, string])[]) => vs.map(([value, label]) => ({ value, label }));

/** A text field in the lab's control style (the kit has none). */
function Field({
  label,
  value,
  onChange,
  invalid,
  width = "w-44",
  inputMode,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  invalid?: string;
  width?: string;
  inputMode?: "decimal" | "text";
}) {
  const id = useId();
  return (
    <div className={`flex flex-col gap-1.5 ${width} max-w-full`}>
      <label htmlFor={id} className="t-meta text-ink-3">
        {label}
      </label>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        inputMode={inputMode}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        aria-invalid={invalid ? true : undefined}
        aria-describedby={invalid ? `${id}-e` : undefined}
        className={`t-mono h-9 w-full border bg-paper px-2 text-ink ${invalid ? "border-mark" : "border-(--rule-strong)"}`}
      />
      {invalid ? (
        <span id={`${id}-e`} className="t-meta text-mark">
          {invalid}
        </span>
      ) : null}
    </div>
  );
}

/** A part's text with blank characters made visible: a plain space as a faint open box, any other blank as a dashed box. */
function Glyphs({ value }: { value: string }) {
  return (
    <span className="whitespace-pre">
      {[...value].map((ch, i) =>
        ch === " " ? (
          <span key={i} className="text-ink-3" aria-hidden="true">
            ␣
          </span>
        ) : isInvisible(ch) ? (
          <span key={i} className="mx-px inline-block h-[1.05em] w-[0.55em] border border-dashed border-mark align-[-0.2em]" aria-hidden="true" />
        ) : (
          ch
        ),
      )}
    </span>
  );
}

/** The output exploded into its parts, each under a dimension bracket with its type. */
function Parts({ parts, dir, tag }: { parts: Part[]; dir: "ltr" | "rtl"; tag: string }) {
  return (
    <ol dir={dir} className="mt-3 flex flex-wrap items-start gap-x-[3px] gap-y-3" aria-label={`Parts of the ${tag} result`}>
      {parts.map((p, i) => {
        const join = isJoin(p.type);
        const odd = specialBlanks(p.value);
        return (
          <li key={i} className="flex min-w-6 flex-col items-stretch">
            <span lang={tag} className={`t-mono px-0.5 text-center text-[0.9375rem] leading-[1.4] ${join ? "text-mark" : "text-ink"}`}>
              <Glyphs value={p.value} />
            </span>
            <span className={`mt-0.5 h-1.5 border-x border-b ${join ? "border-mark" : "border-(--rule-strong)"}`} aria-hidden="true" />
            <span dir="ltr" className="t-meta mt-1 whitespace-nowrap px-0.5 text-center text-[0.5625rem] text-ink-3">
              {partLabel(p.type)}
              {odd ? <span className="block text-mark">{codePoints(odd)}</span> : <span className="sr-only">: {p.value}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

const CAT_LETTER: Record<string, string> = { zero: "Z", one: "O", two: "T", few: "F", many: "M", other: "" };

/** Plural rules: the category for the count, the locale's categories, and a strip of neighbouring numbers. */
function Plural({ row, count }: { row: Extract<Row, { ok: true }>; count: number }) {
  return (
    <div className="space-y-3">
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="t-mono text-[1.0625rem] text-mark">{row.text}</span>
        <span className="t-meta text-ink-3">
          {row.categories!.map((c, i) => (
            <span key={c} className={c === row.text ? "text-ink" : undefined}>
              {i ? " · " : ""}
              {c}
            </span>
          ))}
        </span>
      </p>
      <ol className="flex flex-wrap gap-[2px]" aria-label={`Plural category of ${row.strip![0]!.n} to ${row.strip!.at(-1)!.n} in ${row.tag}`}>
        {row.strip!.map(({ n, cat }) => {
          const marked = cat !== "other";
          return (
            <li
              key={n}
              className={`flex w-7 flex-col items-center border py-0.5 ${n === count ? "border-mark" : "border-rule"} ${marked ? "bg-(--mark-soft)" : ""}`}
            >
              <span className="t-mono text-[0.6875rem] tabular-nums text-ink-2">{n}</span>
              <span className="t-meta h-[1.4em] text-[0.625rem] text-mark">
                <span aria-hidden="true">{CAT_LETTER[cat] ?? "?"}</span>
                <span className="sr-only">{cat}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function RowView({ row, kind, showParts, count, label }: { row: Row; kind: Kind; showParts: boolean; count: number; label?: string }) {
  return (
    <li className="grid gap-x-6 gap-y-2 border-t border-rule px-4 py-4 sm:grid-cols-[10.5rem_minmax(0,1fr)]">
      <div className="min-w-0">
        <p className="t-mono break-all text-ink">
          {row.tag}
          {label ? <span className="t-meta block text-mark">{label}</span> : null}
        </p>
        <p className="t-meta mt-1 text-ink-3">{row.ok ? localeName(row.tag) : "not a locale"}</p>
        {row.ok ? (
          <p className="t-meta mt-0.5 text-ink-3">
            {row.resolved !== row.tag ? <span className={sameLanguage(row.resolved, row.tag) ? undefined : "text-mark"}>resolved {row.resolved}</span> : null}
            {row.resolved !== row.tag && row.detail ? " · " : ""}
            {row.detail}
          </p>
        ) : null}
      </div>
      <div className="min-w-0">
        {!row.ok ? (
          <p className="t-mono text-mark">{row.error}</p>
        ) : kind === "plural" ? (
          <Plural row={row} count={count} />
        ) : (
          <>
            <p dir={row.dir} lang={row.tag} className="t-mono break-words text-[1.0625rem] leading-snug text-ink">
              {row.text}
            </p>
            {showParts ? <Parts parts={row.parts} dir={row.dir} tag={row.tag} /> : null}
          </>
        )}
      </div>
    </li>
  );
}

/** A resolved locale in the language that was asked for (en for en-US) is the browser dropping detail it has no data for; another language is a real fallback, drawn in mark. */
const sameLanguage = (a: string, b: string) => {
  try {
    return new Intl.Locale(a).language === new Intl.Locale(b).language;
  } catch {
    return false;
  }
};
const show = (v: string) => (isInvisible(v) ? codePoints(v) : v);
const distinct = <T,>(xs: T[]) => [...new Set(xs)];

export default function Build() {
  const [kind, setKind] = useState<Kind>("currency");
  const [s, setS] = useState<Settings>(initial);
  const [raw, setRaw] = useState(String(initial.value));
  const [tag, setTag] = useState(DEFAULT_TAG);
  const [showParts, setShowParts] = useState(true);
  // Intl output depends on the browser's ICU data, so rows are computed on the client only
  const [env, setEnv] = useState<{ browser: string } | null>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      let browser = "en-US";
      try {
        browser = new Intl.NumberFormat().resolvedOptions().locale;
      } catch {}
      setEnv({ browser });
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((o) => ({ ...o, [k]: v }));
  const onValue = (v: string) => {
    setRaw(v);
    const n = Number(v.replace(/[\s_]/g, ""));
    if (v.trim() !== "" && Number.isFinite(n)) set("value", n);
  };
  const valueBad = raw.trim() === "" || !Number.isFinite(Number(raw.replace(/[\s_]/g, ""))) ? "Not a number; showing the last one" : undefined;

  const tagCanon = canonical(tag);
  const tagBad = tagCanon ? undefined : "Not a well-formed language tag";

  const call = useMemo(() => describe(kind, s), [kind, s]);
  const rows = useMemo<Row[]>(() => {
    if (!env || !call.supported) return [];
    return [run(kind, s, tagCanon ?? tag), ...LOCALES.map((l) => run(kind, s, l))];
  }, [env, call.supported, kind, s, tag, tagCanon]);

  // the readouts, all measured from the rows above
  const okRows = rows.filter((r): r is Extract<Row, { ok: true }> => r.ok);
  const texts = okRows.map((r) => r.text);
  const unique = distinct(texts).length;
  const longest = okRows.reduce<{ n: number; tag: string } | null>((m, r) => {
    const n = [...r.text].length;
    return !m || n > m.n ? { n, tag: r.tag } : m;
  }, null);
  const most = okRows.reduce<{ n: number; tag: string } | null>((m, r) => {
    const n = r.categories?.length ?? 0;
    return !m || n > m.n ? { n, tag: r.tag } : m;
  }, null);
  const invisible = okRows.reduce((sum, r) => sum + [...specialBlanks(r.text)].length, 0);
  const third = ((): { label: string; value: ReactNode } => {
    switch (kind) {
      case "number":
      case "currency": {
        const groups = distinct(okRows.flatMap((r) => r.parts.filter((p) => p.type === "group").map((p) => show(p.value))));
        return {
          label: "Group separators",
          value: groups.length ? (
            <span className="flex flex-wrap gap-x-3">
              {groups.map((g) => (
                <span key={g}>{g}</span>
              ))}
            </span>
          ) : (
            "none"
          ),
        };
      }
      case "date": {
        const hc = distinct(okRows.map((r) => r.detail.split(" · ")[1] ?? "none"));
        return { label: "Hour cycles", value: hc.join(" · ") };
      }
      case "relative": {
        const words = okRows.filter((r) => !r.parts.some((p) => p.type === "integer")).length;
        return { label: "Said without a number", value: `${words} of ${okRows.length}` };
      }
      case "plural":
        return { label: `Categories at ${s.count}`, value: distinct(texts).join(" · ") };
      case "list": {
        const joins = distinct(okRows.flatMap((r) => r.parts.filter((p) => p.type === "literal").map((p) => p.value.trim() || show(p.value))));
        return { label: "Distinct joins", value: String(joins.length) };
      }
    }
  })();

  const kindLabel = kinds.find((k) => k.value === kind)!.label;

  return (
    <div className="space-y-8">
      <Controls label="Formatter">
        {kinds.map((k) => (
          <Button key={k.value} pressed={kind === k.value} onClick={() => setKind(k.value)}>
            {k.label}
          </Button>
        ))}
      </Controls>

      <Controls label={`${kindLabel} options`}>
        {kind === "number" || kind === "currency" ? (
          <Field label="Value" value={raw} onChange={onValue} invalid={valueBad} inputMode="decimal" width="w-40" />
        ) : null}
        {kind === "number" ? (
          <>
            <Select
              label="Style"
              value={s.numStyle}
              options={opts(["decimal", "Decimal"], ["percent", "Percent"], ["unit", "Unit: km/h"])}
              onChange={(v) => set("numStyle", v)}
            />
            <Select
              label="Notation"
              value={s.notation}
              options={opts(["standard", "Standard"], ["compact", "Compact"], ["scientific", "Scientific"], ["engineering", "Engineering"])}
              onChange={(v) => set("notation", v)}
            />
          </>
        ) : null}
        {kind === "currency" ? (
          <>
            <Select
              label="Currency"
              value={s.currency}
              options={opts(["EUR", "EUR, euro"], ["USD", "USD, US dollar"], ["JPY", "JPY, yen"], ["INR", "INR, rupee"], ["GBP", "GBP, pound"])}
              onChange={(v) => set("currency", v)}
            />
            <Select
              label="Display"
              value={s.currencyDisplay}
              options={opts(["symbol", "Symbol"], ["narrowSymbol", "Narrow symbol"], ["code", "Code"], ["name", "Name"])}
              onChange={(v) => set("currencyDisplay", v)}
            />
          </>
        ) : null}
        {kind === "date" ? (
          <>
            <Select
              label="Date style"
              value={s.dateStyle}
              options={opts(["full", "Full"], ["long", "Long"], ["medium", "Medium"], ["short", "Short"])}
              onChange={(v) => set("dateStyle", v)}
            />
            <Select label="Time style" value={s.timeStyle} options={opts(["none", "None"], ["short", "Short"], ["long", "Long"])} onChange={(v) => set("timeStyle", v)} />
            <Select
              label="Time zone"
              value={s.zone}
              options={opts(["UTC", "UTC"], ["Asia/Kolkata", "Asia/Kolkata"], ["America/New_York", "America/New_York"], ["Asia/Tokyo", "Asia/Tokyo"])}
              onChange={(v) => set("zone", v)}
            />
          </>
        ) : null}
        {kind === "relative" ? (
          <>
            <Slider label="Amount" value={s.rel} min={-12} max={12} onChange={(v) => set("rel", v)} format={(v) => (v > 0 ? `+${v}` : String(v))} />
            <Select
              label="Unit"
              value={s.relUnit}
              options={opts(["second", "Second"], ["minute", "Minute"], ["hour", "Hour"], ["day", "Day"], ["week", "Week"], ["month", "Month"], ["year", "Year"])}
              onChange={(v) => set("relUnit", v)}
            />
            <Button pressed={s.relAuto} onClick={() => set("relAuto", !s.relAuto)}>
              numeric: auto
            </Button>
          </>
        ) : null}
        {kind === "plural" ? (
          <>
            <Slider label="Count" value={s.count} min={0} max={130} onChange={(v) => set("count", v)} />
            <Button pressed={s.ordinal} onClick={() => set("ordinal", !s.ordinal)}>
              Ordinal
            </Button>
          </>
        ) : null}
        {kind === "list" ? (
          <>
            <Slider label="Items" value={s.items} min={1} max={5} onChange={(v) => set("items", v)} width="w-32" />
            <Select
              label="Type"
              value={s.listType}
              options={opts(["conjunction", "Conjunction (and)"], ["disjunction", "Disjunction (or)"], ["unit", "Unit"])}
              onChange={(v) => set("listType", v)}
            />
            <Select label="Style" value={s.listStyle} options={opts(["long", "Long"], ["short", "Short"], ["narrow", "Narrow"])} onChange={(v) => set("listStyle", v)} />
          </>
        ) : null}
        {kind !== "plural" ? (
          <Button pressed={showParts} onClick={() => setShowParts((v) => !v)}>
            Show parts
          </Button>
        ) : null}
      </Controls>

      <figure className="border border-rule bg-paper-2">
        <div className="border-b border-rule px-4 py-3">
          <p className="t-meta text-ink-3">The call, once per locale</p>
          <p className="t-mono mt-1.5 text-ink-2 [overflow-wrap:anywhere]">{codeLine(call)}</p>
        </div>
        {!call.supported ? (
          <p className="t-meta px-4 py-6 text-ink-3">This browser has no Intl.{call.ctor}, so this formatter cannot run here.</p>
        ) : !env ? (
          <p className="t-meta min-h-[40rem] px-4 py-6 text-ink-3">Formatting in this browser</p>
        ) : (
          <>
            {kind === "plural" ? (
              <p className="t-meta px-4 py-3 text-ink-3">
                Strip key: <span className="text-mark">Z</span> zero · <span className="text-mark">O</span> one · <span className="text-mark">T</span> two ·{" "}
                <span className="text-mark">F</span> few · <span className="text-mark">M</span> many · blank other
              </p>
            ) : null}
            <ol className={kind === "plural" ? "" : "[&>li:first-child]:border-t-0"} aria-label={`${kindLabel} in ${rows.length} locales`}>
              {rows.map((r, i) => (
                <RowView key={i === 0 ? "custom" : r.tag} row={r} kind={kind} showParts={showParts} count={s.count} label={i === 0 ? "your tag" : undefined} />
              ))}
            </ol>
          </>
        )}
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          {kind === "plural"
            ? "PluralRules returns a category, not text: the message for each category is yours to write"
            : kind === "date"
              ? `Sample instant ${SAMPLE_DATE} · in mark: separators and literals the locale adds · ␣ a plain space · dashed boxes: other blanks`
              : kind === "list"
                ? "Sample items in English: ListFormat supplies only the joins · in mark: the literals"
                : "In mark: separators and literals the locale adds · ␣ a plain space · dashed boxes: other characters that print as blank"}
        </figcaption>
      </figure>

      <Controls label="Your locale">
        <Field label="Your tag (first row)" value={tag} onChange={setTag} invalid={tagBad} width="w-56" />
        {env ? (
          <Button onClick={() => setTag(env.browser)} disabled={tag === env.browser}>
            Use this browser&apos;s: {env.browser}
          </Button>
        ) : null}
        <Button onClick={() => setTag(DEFAULT_TAG)} disabled={tag === DEFAULT_TAG}>
          Reset
        </Button>
      </Controls>
      <Hint>
        {kind === "number" || kind === "currency"
          ? "Try 1234: Spanish and Polish leave a four digit number ungrouped. Try -u-nu-thai or -u-nu-arab on your tag."
          : kind === "date"
            ? "Try -u-ca-japanese, -u-ca-islamic or -u-hc-h23 on your tag."
            : kind === "plural"
              ? "Try 2, 5, 12 and 22 with Polish and Arabic, then switch to ordinal for English 1st, 2nd, 3rd."
              : kind === "relative"
                ? "With numeric: auto, an amount of -1, 0 or 1 may become a word such as yesterday, today or tomorrow."
                : "Unit lists join measurements, as in 5 ft, 2 in."}
      </Hint>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Distinct results" value={rows.length ? `${unique} of ${okRows.length}` : "none"} />
        {kind === "plural" ? (
          <Readout label="Most categories" value={most ? `${most.n} · ${most.tag}` : "none"} />
        ) : (
          <Readout label="Longest" value={longest ? `${longest.n} chars · ${longest.tag}` : "none"} />
        )}
        <Readout label={third.label} value={rows.length ? third.value : "none"} />
        <Readout label="Blanks other than U+0020" value={rows.length ? String(invisible) : "none"} />
      </div>
    </div>
  );
}
