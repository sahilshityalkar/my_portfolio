"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

/**
 * The lab's controls, in the site's drafting hand: mono labels, hairline
 * borders, the vermilion (brass at night) pencil for the live value. Every
 * experiment uses these instead of inventing its own, so a hundred pages
 * read as one instrument panel.
 */

/** A row of controls under (or beside) the stage. Wraps on small screens. */
const FOCUSABLE = 'button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])';

export function Controls({ children, label = "Controls" }: { children: ReactNode; label?: string }) {
  return (
    <div role="group" aria-label={label} className="lab-controls flex flex-wrap items-end gap-x-6 gap-y-4">
      {children}
    </div>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format = (v) => String(v),
  // at least 10rem, and as wide as its label and value on one line
  width = "min-w-40",
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
  width?: string;
}) {
  const id = useId();
  return (
    <div className={`flex flex-col gap-1.5 ${width} max-w-full`}>
      <div className="t-meta flex items-baseline justify-between gap-3 whitespace-nowrap">
        <label htmlFor={id} className="text-ink-3">
          {label}
        </label>
        {/* an output is a live region by default; the slider already speaks
            its own value (aria-valuetext), so this one stays quiet */}
        <output htmlFor={id} aria-live="off" className="tabular-nums text-mark">
          {format(value)}
        </output>
      </div>
      {/* the track sits in a box as tall as a select or a button, so in a row
          of controls (aligned at the bottom) every label lines up too */}
      <div className="flex h-9 items-center">
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-valuetext={format(value)}
          onChange={(e) => onChange(Number(e.target.value))}
          className="lab-range w-full"
        />
      </div>
    </div>
  );
}

export function Button({
  children,
  onClick,
  pressed,
  disabled,
  label,
}: {
  children: ReactNode;
  onClick: () => void;
  /** Set for a toggle: renders aria-pressed and the pressed style. */
  pressed?: boolean;
  disabled?: boolean;
  /** An accessible name when the visible text is a symbol. */
  label?: string;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const hadFocus = useRef(false);
  // A button that disables itself (Clear, a last step) would drop focus to
  // the page; hand it to the nearest control in the experiment that still works.
  useEffect(() => {
    const el = ref.current;
    if (!disabled || !el || !hadFocus.current) return;
    hadFocus.current = false;
    const scope = el.closest('[aria-label$="the experiment"]') ?? document.body;
    const all = [...scope.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const i = all.indexOf(el);
    const usable = (x: HTMLElement) => !(x as HTMLButtonElement).disabled && x.getClientRects().length > 0;
    const next = [...all.slice(i + 1), ...all.slice(0, Math.max(0, i)).reverse()].find(usable);
    next?.focus();
  }, [disabled]);
  return (
    <button
      ref={ref}
      type="button"
      onClick={() => {
        hadFocus.current = document.activeElement === ref.current;
        onClick();
      }}
      aria-pressed={pressed}
      aria-label={label}
      disabled={disabled}
      className="t-meta h-9 border border-(--rule-strong) px-3 text-ink transition-colors hover:border-ink active:bg-(--rule) active:duration-0 disabled:opacity-40 [@media(pointer:coarse)]:h-11 aria-pressed:border-mark aria-pressed:bg-(--mark-soft) aria-pressed:text-mark"
    >
      {children}
    </button>
  );
}

export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="t-meta text-ink-3">
        {label}
      </label>
      {/* never wider than its column: a long option must not size the select past a phone's width */}
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="t-meta h-9 min-w-0 max-w-full border border-(--rule-strong) bg-paper px-2 text-ink"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/** A labelled number or value, read-only. `live` announces changes politely. */
export function Readout({ label, value, live }: { label: string; value: ReactNode; live?: boolean }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="t-meta text-ink-3">{label}</span>
      <span className="t-mono tabular-nums text-ink" aria-live={live ? "polite" : undefined}>
        {value}
      </span>
    </div>
  );
}

/** A short line of guidance under the stage ("Drag the handles", "Press Space to play"). */
export function Hint({ children }: { children: ReactNode }) {
  return <p className="t-meta text-ink-3">{children}</p>;
}
