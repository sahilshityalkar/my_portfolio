"use client";

import { useId, useState, type ChangeEvent } from "react";
import { Button, Controls, Hint, Readout, Select } from "@/lab/ui";
import { apcaLc, apcaNeeds, over, parseHex, toHex, wcagLarge, wcagNeeds, wcagRatio, type RGB } from "./measure";

type RGBA = [number, number, number, number];

const PRESETS = [
  { value: "grey-black", label: "Mid grey on black", text: "#767676", bg: "#000000" },
  { value: "grey-white", label: "The same grey on white", text: "#767676", bg: "#ffffff" },
  { value: "orange-white", label: "White on orange", text: "#ffffff", bg: "#f06d1f" },
  { value: "orange-black", label: "Black on the same orange", text: "#000000", bg: "#f06d1f" },
  { value: "site-day", label: "This site: ink on paper", text: "#1c1b19", bg: "#f5f2ec" },
  { value: "site-pencil", label: "This site: pencil on paper", text: "#a8402a", bg: "#f5f2ec" },
  { value: "site-night", label: "This site: faint labels at night", text: "#9a9285", bg: "#11100f" },
] as const;
type PresetKey = (typeof PRESETS)[number]["value"] | "custom";
const presetOptions = [...PRESETS.map((p) => ({ value: p.value as PresetKey, label: p.label })), { value: "custom" as PresetKey, label: "Your own colours" }];

const ROWS = [
  { px: 12, weight: 400 },
  { px: 14, weight: 400 },
  { px: 16, weight: 400 },
  { px: 16, weight: 700 },
  { px: 18, weight: 400 },
  { px: 24, weight: 400 },
  { px: 36, weight: 400 },
];
const SAMPLE = "Sphinx of black quartz, judge my vow.";

const WHITE: RGB = [255, 255, 255];
const hexToRgba = (s: string) => parseHex(s) as RGBA;

/**
 * Any CSS colour the browser understands, read back through a 1 by 1 canvas.
 * CSS.supports also accepts inherit, currentcolor and var(), which have no
 * colour of their own here, so the canvas is asked twice from two different
 * starting colours: a value it rejects leaves each start in place.
 */
let probe: CanvasRenderingContext2D | null = null;
function parseColour(s: string): RGBA | null {
  const hex = parseHex(s);
  if (hex) return hex;
  const v = s.trim();
  if (typeof document === "undefined" || !v || !CSS.supports("color", v) || /currentcolor|var\(|^(inherit|initial|unset|revert|revert-layer)$/i.test(v)) return null;
  if (!probe) {
    const c = document.createElement("canvas");
    c.width = c.height = 1;
    probe = c.getContext("2d", { willReadFrequently: true });
  }
  if (!probe) return null;
  probe.fillStyle = "#000";
  probe.fillStyle = v;
  const a = probe.fillStyle;
  probe.fillStyle = "#fff";
  probe.fillStyle = v;
  if (probe.fillStyle !== a) return null;
  probe.clearRect(0, 0, 1, 1);
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b, alpha] = probe.getImageData(0, 0, 1, 1).data;
  return [r!, g!, b!, alpha! / 255];
}

/** The ratio cut, never rounded up: WCAG says 4.499 is not 4.5. */
const ratioText = (r: number) => `${(Math.floor(r * 100) / 100).toFixed(2)}:1`;
const lcText = (lc: number) => `Lc ${lc > 0 ? "" : lc < 0 ? "-" : ""}${Math.abs(lc).toFixed(1)}`;

/** A labelled colour: the native picker and a text field for any CSS colour. */
function ColourField({ label, value, draft, onDraft, onPick }: { label: string; value: RGB; draft: string; onDraft: (s: string) => void; onPick: (hex: string) => void }) {
  const id = useId();
  const valid = !!parseColour(draft);
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="t-meta text-ink-3">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          type="color"
          aria-label={`${label}, picker`}
          value={toHex(value)}
          onChange={(e) => onPick(e.target.value)}
          className="h-9 w-10 cursor-pointer border border-(--rule-strong) bg-paper p-0.5"
        />
        <input
          id={id}
          type="text"
          spellCheck={false}
          autoComplete="off"
          value={draft}
          aria-invalid={!valid}
          aria-describedby={valid ? undefined : `${id}-err`}
          onChange={(e: ChangeEvent<HTMLInputElement>) => onDraft(e.target.value)}
          className="t-mono h-9 w-36 border border-(--rule-strong) bg-paper px-2 text-ink aria-invalid:border-mark"
        />
      </div>
      {valid ? null : (
        <span id={`${id}-err`} className="t-meta text-mark">
          Not a colour
        </span>
      )}
    </div>
  );
}
/** One measure's number on its scale, thresholds ticked. Positions are computed, not drawn by hand. */
function Scale({ value, min, max, ticks, log, label }: { value: number; min: number; max: number; ticks: number[]; log?: boolean; label: string }) {
  const f = (v: number) => (log ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min));
    // rounded, so the server's and the browser's serialisation of the style agree
  const at = (v: number) => `${(Math.min(1, Math.max(0, f(v))) * 100).toFixed(2)}%`;
  return (
    <div className="relative mx-1 mt-5 h-9" aria-hidden="true">
      <div className="absolute inset-x-0 top-3 border-t border-(--rule-strong)" />
      {ticks.map((t) => (
        <div key={t} className="absolute top-1.5 h-3 border-l border-(--rule-strong)" style={{ left: at(t) }}>
          <span className="t-meta absolute left-0 top-4 -translate-x-1/2 text-ink-3">{t}</span>
        </div>
      ))}
      <div className="absolute -top-1 h-5 border-l-2 border-mark" style={{ left: at(value), marginLeft: -1 }} />
      <span className="t-meta absolute -top-5 -translate-x-1/2 whitespace-nowrap text-mark" style={{ left: `clamp(3rem, ${at(value)}, calc(100% - 3rem))` }}>
        {label}
      </span>
    </div>
  );
}

function Verdict({ needs, ok }: { needs: string; ok: boolean }) {
  return (
    <div className="flex flex-col justify-center gap-0.5 px-2 py-2 sm:px-3">
      <span className="t-meta whitespace-nowrap text-ink-3">{needs}</span>
      <span className={`t-mono ${ok ? "text-ink" : "text-mark"}`}>{ok ? "Pass" : "Fail"}</span>
    </div>
  );
}

export default function Build() {
  const [preset, setPreset] = useState<PresetKey>("grey-black");
  const [text, setText] = useState<RGBA>(hexToRgba(PRESETS[0].text));
  const [bg, setBg] = useState<RGBA>(hexToRgba(PRESETS[0].bg));
  const [textDraft, setTextDraft] = useState<string>(PRESETS[0].text);
  const [bgDraft, setBgDraft] = useState<string>(PRESETS[0].bg);

  // what is actually on screen: the background over white, the text over the background
  const bgRGB = over(bg, WHITE);
  const textRGB = over(text, bgRGB);
  const ratio = wcagRatio(textRGB, bgRGB);
  const lc = apcaLc(textRGB, bgRGB);
  const swapped = apcaLc(bgRGB, textRGB);
  const translucent = text[3] < 1 || bg[3] < 1;

  const choose = (k: PresetKey) => {
    setPreset(k);
    const p = PRESETS.find((x) => x.value === k);
    if (!p) return;
    setText(hexToRgba(p.text));
    setBg(hexToRgba(p.bg));
    setTextDraft(p.text);
    setBgDraft(p.bg);
  };
  const edit = (which: "text" | "bg") => (s: string) => {
    (which === "text" ? setTextDraft : setBgDraft)(s);
    const c = parseColour(s);
    if (!c) return;
    (which === "text" ? setText : setBg)(c);
    setPreset("custom");
  };
  const pick = (which: "text" | "bg") => (hex: string) => {
    (which === "text" ? setTextDraft : setBgDraft)(hex);
    (which === "text" ? setText : setBg)(hexToRgba(hex));
    setPreset("custom");
  };
  const swap = () => {
    setText(bg);
    setBg(text);
    setTextDraft(bgDraft);
    setBgDraft(textDraft);
    setPreset("custom");
  };

  const rows = ROWS.map((r) => {
    const w = wcagNeeds(r.px, r.weight).aa;
    const a = apcaNeeds(r.px, r.weight);
    const wOk = ratio >= w;
    const aOk = Math.abs(lc) >= a;
    return { ...r, w, a, wOk, aOk, large: wcagLarge(r.px, r.weight) };
  });
  const disagree = rows.filter((r) => r.wOk !== r.aOk).length;
  const style = { background: toHex(bgRGB), color: toHex(textRGB) };

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="grid border-b border-rule sm:grid-cols-2">
          <div className="border-b border-rule px-4 pb-4 pt-4 sm:border-b-0 sm:border-r">
            <p className="t-meta text-ink-3">WCAG 2 contrast ratio</p>
            <p className="mt-1 font-serif text-4xl tabular-nums text-ink">{ratioText(ratio)}</p>
            <p className="t-meta mt-1 text-ink-3">Luminance ratio · the same either way round</p>
            <Scale value={ratio} min={1} max={21} ticks={[1, 3, 4.5, 7, 21]} log label={ratioText(ratio)} />
          </div>
          <div className="px-4 pb-4 pt-4">
            <p className="t-meta text-ink-3">APCA lightness contrast</p>
            <p className="mt-1 font-serif text-4xl tabular-nums text-ink">{lcText(lc)}</p>
            <p className="t-meta mt-1 text-ink-3">
              {lc > 0 ? "Dark text on light" : lc < 0 ? "Light text on dark" : "Too close to measure"} · swapped {lcText(swapped)}
            </p>
            <Scale value={Math.abs(lc)} min={0} max={108} ticks={[15, 30, 45, 60, 75, 90]} label={`|Lc| ${Math.abs(lc).toFixed(1)}`} />
          </div>
        </div>

        <div role="table" aria-label="Sample text at several sizes, with the WCAG 2 AA and APCA verdict for each">
          <div role="row" className="t-meta hidden grid-cols-[7.5rem_minmax(0,1fr)_7.5rem_7.5rem] border-b border-rule text-ink-3 sm:grid">
            <span role="columnheader" className="px-3 py-2">
              Size
            </span>
            <span role="columnheader" className="px-3 py-2">
              Sample
            </span>
            <span role="columnheader" className="border-l border-rule px-3 py-2">
              WCAG 2 AA
            </span>
            <span role="columnheader" className="border-l border-rule px-3 py-2">
              APCA Bronze
            </span>
          </div>
          {rows.map((r) => (
            <div
              role="row"
              key={`${r.px}-${r.weight}`}
              className="grid grid-cols-[minmax(0,1fr)_5.5rem_5.5rem] border-b border-rule last:border-b-0 sm:grid-cols-[7.5rem_minmax(0,1fr)_7.5rem_7.5rem]"
            >
              <div role="cell" className="col-span-3 px-4 py-3 font-serif leading-tight sm:order-2 sm:col-span-1" style={{ ...style, fontSize: r.px, fontWeight: r.weight }}>
                {SAMPLE}
              </div>
              <div role="rowheader" className="flex flex-col justify-center gap-0.5 px-3 py-2 sm:order-1">
                <span className="t-mono whitespace-nowrap text-ink">
                  {r.px}px · {r.weight}
                </span>
                {r.wOk !== r.aOk ? <span className="t-meta text-mark">They disagree</span> : r.large ? <span className="t-meta text-ink-3">WCAG large</span> : null}
              </div>
              <div role="cell" className="border-l border-rule sm:order-3">
                <Verdict needs={`Min ${r.w}:1`} ok={r.wOk} />
              </div>
              <div role="cell" className="border-l border-rule sm:order-4">
                <Verdict needs={`Min Lc ${r.a}`} ok={r.aOk} />
              </div>
            </div>
          ))}
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Sample text in this site&apos;s serif · WCAG 2 AA thresholds · APCA simple (Bronze) size rules
        </figcaption>
      </figure>

      <Controls label="Colours">
        <Select label="Pair" value={preset} options={presetOptions} onChange={choose} />
        <ColourField label="Text" value={textRGB} draft={textDraft} onDraft={edit("text")} onPick={pick("text")} />
        <ColourField label="Background" value={bgRGB} draft={bgDraft} onDraft={edit("bg")} onPick={pick("bg")} />
        <Button onClick={swap}>Swap</Button>
      </Controls>
      <Hint>Type any CSS colour: hex, rgb(), hsl(), oklch() or a name. Swap to see which measure cares about direction.</Hint>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="WCAG 2 AA body text" value={ratio >= 4.5 ? "Pass" : "Fail"} />
        <Readout label="APCA body text (Lc 75)" value={Math.abs(lc) >= 75 ? "Pass" : "Fail"} />
        <Readout label="Sizes they disagree on" value={`${disagree} of ${rows.length}`} live />
        <Readout label="Measured colours" value={`${toHex(textRGB)} on ${toHex(bgRGB)}`} />
      </div>
      {translucent ? (
        <p className="t-meta text-ink-3">
          A colour with transparency is measured as it shows: the background over white, the text over the background.
        </p>
      ) : null}
    </div>
  );
}
