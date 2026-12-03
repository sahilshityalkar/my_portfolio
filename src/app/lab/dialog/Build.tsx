"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Controls, Hint, Readout, Select } from "@/lab/ui";

type Method = "modal" | "show";
type Initial = "field" | "none" | "heading";
type ClosedBy = "closerequest" | "any" | "none";
type Status = "expected" | "yes" | "no";
type Check = { status: Status; text: string };
type Checks = { focus: Check; inert: Check; escape: Check; back: Check };
type Row = { n: number; t: number; event: string; detail: string; open: boolean };

/** Sample data: one sheet of a drawing set, which the dialog edits. */
const REVISIONS = ["A", "B", "C", "D", "E"] as const;
const FIRST_SHEET = { title: "Ground floor plan", rev: "C" };

const methodOptions = [
  { value: "modal", label: "showModal()" },
  { value: "show", label: "show(), not modal" },
] as const satisfies readonly { value: Method; label: string }[];
const initialOptions = [
  { value: "field", label: "autofocus on the title field" },
  { value: "none", label: "no autofocus" },
  { value: "heading", label: "autofocus on the heading" },
] as const satisfies readonly { value: Initial; label: string }[];
const closedByOptions = [
  { value: "closerequest", label: "closerequest (Escape)" },
  { value: "any", label: "any (Escape or outside)" },
  { value: "none", label: "none (buttons only)" },
] as const satisfies readonly { value: ClosedBy; label: string }[];

const EXPECTED: Checks = {
  focus: { status: "expected", text: "Expected: focus goes to the element with autofocus, else the first focusable one inside." },
  inert: { status: "expected", text: "Expected: every tab stop outside the dialog stops answering, on this whole page." },
  escape: { status: "expected", text: "Expected: Escape fires cancel, then the dialog closes." },
  back: { status: "expected", text: "Expected: focus goes back to the element that opened it, with no script." },
};

const FOCUSABLE = 'a[href], button, input, select, textarea, summary, iframe, [tabindex], [contenteditable="true"]';

/** Every element Tab can reach on the page right now (visible, enabled, not tabindex -1). */
function tabStops() {
  return [...document.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => {
    if (el.tabIndex < 0 || (el as HTMLButtonElement).disabled) return false;
    if (el.closest("[inert]")) return false;
    return el.checkVisibility ? el.checkVisibility({ visibilityProperty: true }) : el.getClientRects().length > 0;
  });
}

/** A short accessible-ish name for the trace: role word and label. */
function describe(el: Element | null) {
  if (!el || el === document.body || el === document.documentElement) return "body";
  const tag = el.tagName.toLowerCase();
  const by = el.getAttribute("aria-labelledby");
  const name =
    el.getAttribute("aria-label") ||
    (by && document.getElementById(by)?.textContent) ||
    ("labels" in el && (el as HTMLInputElement).labels?.[0]?.textContent) ||
    (tag === "input" || tag === "select" || tag === "textarea" ? "" : el.textContent) ||
    "";
  const clean = name.replace(/\s+/g, " ").trim();
  const short = clean.length > 30 ? `${clean.slice(0, 29)}…` : clean;
  return short ? `${tag} "${short}"` : tag;
}

const ms = (t: number) => (t < 10 ? t.toFixed(1) : String(Math.round(t)));

export default function Build() {
  const [method, setMethod] = useState<Method>("modal");
  const [initial, setInitial] = useState<Initial>("field");
  const [closedBy, setClosedBy] = useState<ClosedBy>("closerequest");
  const [sheet, setSheet] = useState(FIRST_SHEET);
  const [rows, setRows] = useState<Row[]>([]);
  const [checks, setChecks] = useState<Checks>(EXPECTED);
  const [openings, setOpenings] = useState(0);
  const [focusNow, setFocusNow] = useState("body");
  const [stops, setStops] = useState<{ total: number; reachable: number } | null>(null);
  const [returned, setReturned] = useState<string | null>(null);
  const [hasClosedBy, setHasClosedBy] = useState(true);

  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleField = useRef<HTMLInputElement>(null);
  const revField = useRef<HTMLSelectElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  /** The opening being recorded; null between openings. */
  const session = useRef<{
    t0: number;
    from: Element | null;
    modal: boolean;
    log: Row[];
    escapeAt: number;
    cancelAt: number;
    cancelled: boolean;
    left: boolean;
    /** Where focus was last seen while the dialog was open. */
    inside: boolean;
  } | null>(null);

  const count = () => {
    const all = tabStops();
    const d = dialog.current;
    const modal = d?.matches(":modal") ?? false;
    const reachable = modal && d ? all.filter((el) => d.contains(el)).length : all.length;
    setStops({ total: all.length, reachable });
    return { total: all.length, reachable, inside: d ? all.filter((el) => d.contains(el)).length : 0 };
  };

  const push = (event: string, detail = "") => {
    const s = session.current;
    if (!s) return;
    const n = s.log.length;
    s.log.push({ n, t: performance.now() - s.t0, event, detail, open: !!dialog.current?.open });
    setRows([...s.log]);
  };
  const check = (key: keyof Checks, status: Status, text: string) => setChecks((c) => ({ ...c, [key]: { status, text } }));

  // first measurements wait a frame: no setState in the effect body
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      setHasClosedBy("closedBy" in HTMLDialogElement.prototype);
      count();
      setFocusNow(describe(document.activeElement));
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  // the recorder: listeners on the document and on the dialog
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    const onFocusIn = (e: FocusEvent) => {
      const el = e.target as Element;
      setFocusNow(describe(el));
      const s = session.current;
      if (!s) return;
      const inside = d.contains(el);
      if (d.open) s.inside = inside;
      push("focus", `${describe(el)}${el === s.from ? ", the opener" : inside ? ", inside" : ", outside the dialog"}`);
      if (d.open && !inside && !s.left) {
        s.left = true;
        check("inert", "no", `No: focus walked out of the open dialog to ${describe(el)}. Nothing outside it is inert.`);
      }
    };
    const onFocusOut = (e: FocusEvent) => {
      if (!e.relatedTarget) requestAnimationFrame(() => setFocusNow(describe(document.activeElement)));
    };
    const onKey = (e: KeyboardEvent) => {
      const s = session.current;
      if (!s || !d.open) return;
      if (e.key === "Tab") push("keydown", e.shiftKey ? "Shift Tab" : "Tab");
      if (e.key === "Escape") {
        push("keydown", "Escape");
        s.escapeAt = performance.now();
        s.cancelled = false;
        setTimeout(() => {
          if (session.current === s && d.open && !s.cancelled) {
            push("ignored", "no cancel event, the dialog stays open");
            check(
              "escape",
              "no",
              `No: Escape did nothing here (${s.modal ? `closedby="${d.getAttribute("closedby") ?? "auto"}"` : "show() and closedby"}). Only the buttons close it.`,
            );
          }
        }, 60);
      }
    };
    const onClick = (e: MouseEvent) => {
      const s = session.current;
      if (!s || !d.open || e.target !== d) return;
      const r = d.getBoundingClientRect();
      const outside = e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      if (outside) push("click", "on the ::backdrop; its target is the dialog itself");
    };
    const onSubmit = (e: SubmitEvent) => {
      const b = e.submitter as HTMLButtonElement | null;
      push("submit", `method=dialog, by ${describe(b)}, value "${b?.value ?? ""}"`);
    };
    const onCancel = () => {
      const s = session.current;
      if (!s) return;
      s.cancelled = true;
      s.cancelAt = performance.now();
      push("cancel", "a close request, cancelable");
    };
    const onClose = () => {
      const s = session.current;
      if (!s) return;
      const rv = d.returnValue;
      push("close", `returnValue "${rv}"`);
      setReturned(rv);
      if (s.escapeAt && s.cancelled) {
        check("escape", "yes", `Yes: Escape, cancel ${ms(s.cancelAt - s.escapeAt)} ms after the key, then the dialog closed.`);
      } else if (!s.escapeAt) {
        setChecks((c) =>
          c.escape.status === "expected" || c.escape.status === "yes"
            ? {
                ...c,
                escape: {
                  status: c.escape.status,
                  text: `${c.escape.status === "yes" ? c.escape.text : "Not tried this time:"} closed by ${rv ? `the "${rv}" button` : "a click outside"}.`,
                },
              }
            : c,
        );
      }
      const now = document.activeElement;
      if (now && now === s.from) check("back", "yes", `Yes: focus is on ${describe(now)} again, restored by the browser before the close event.`);
      else if (!s.inside)
        check(
          "back",
          "no",
          `No: focus had already left the dialog, so the browser left it on ${describe(now)} rather than take it back to ${describe(s.from)}.`,
        );
      else check("back", "no", `No: focus is on ${describe(now)}, not on ${describe(s.from)}.`);
      if (rv === "save") {
        const title = titleField.current?.value.trim() || FIRST_SHEET.title;
        setSheet({ title, rev: revField.current?.value ?? FIRST_SHEET.rev });
      }
      session.current = null;
      requestAnimationFrame(() => {
        count();
        setFocusNow(describe(document.activeElement));
      });
    };
    document.addEventListener("focusin", onFocusIn, true);
    document.addEventListener("focusout", onFocusOut, true);
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("click", onClick, true);
    d.addEventListener("submit", onSubmit);
    d.addEventListener("cancel", onCancel);
    d.addEventListener("close", onClose);
    return () => {
      document.removeEventListener("focusin", onFocusIn, true);
      document.removeEventListener("focusout", onFocusOut, true);
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("click", onClick, true);
      d.removeEventListener("submit", onSubmit);
      d.removeEventListener("cancel", onCancel);
      d.removeEventListener("close", onClose);
    };
  }, []);

  const open = () => {
    const d = dialog.current;
    const field = titleField.current;
    if (!d || !field || d.open) return;
    // prepare the next opening exactly as the selects say
    field.value = sheet.title;
    if (revField.current) revField.current.value = sheet.rev;
    field.toggleAttribute("autofocus", initial === "field");
    heading.current?.toggleAttribute("autofocus", initial === "heading");
    if (hasClosedBy) d.setAttribute("closedby", closedBy);
    // each opening starts from an empty returnValue
    d.returnValue = "";
    const from = document.activeElement;
    const modal = method === "modal";
    session.current = { t0: performance.now(), from, modal, log: [], escapeAt: 0, cancelAt: 0, cancelled: false, left: false, inside: true };
    push(modal ? "showModal()" : "show()", `called from ${describe(from)}`);
    if (modal) d.showModal();
    else d.show();
    setOpenings((n) => n + 1);

    const now = document.activeElement;
    const into = !!now && d.contains(now);
    // the words come from where focus landed, not from the select
    setChecks({
      focus:
        into && now
          ? {
              status: "yes",
              text: `Yes: focus moved to ${describe(now)}${now.hasAttribute("autofocus") ? ", which has autofocus" : now === d ? ", the dialog itself" : ", the first focusable element in tree order"}.`,
            }
          : { status: "no", text: `No: focus stayed on ${describe(now)}.` },
      inert: EXPECTED.inert,
      escape: EXPECTED.escape,
      back: EXPECTED.back,
    });
    const c = count();
    const inert = c.total - c.reachable;
    if (modal) check("inert", "yes", `Yes: ${inert} of ${c.total} tab stops on this page are inert; the ${c.reachable} left are all inside the dialog.`);
    else check("inert", "no", `No: nothing is inert. All ${c.total} tab stops stay reachable and the page still takes clicks.`);
    push("top layer", modal ? "dialog and its ::backdrop, above every z-index" : "empty: show() keeps the dialog in the page, under its stacking");
  };

  const onSubmitForm = (e: FormEvent<HTMLFormElement>) => {
    // the submitter decides; an empty title is not saved
    const b = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    if (b?.value === "save" && !titleField.current?.value.trim()) {
      e.preventDefault();
      titleField.current?.focus();
    }
  };

  const shown = rows.slice(-16);
  const hidden = rows.length - shown.length;
  const isOpen = rows.length > 0 && rows[rows.length - 1]!.open;

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          {/* the sample page the dialog belongs to */}
          <div className="relative min-w-0 p-4 sm:p-6">
            <p className="t-meta text-ink-3">Sample page · one sheet of a drawing set</p>
            <div className="mt-4 border border-(--rule-strong) bg-paper">
              <div className="flex items-baseline justify-between gap-3 border-b border-rule px-4 py-2.5">
                <span className="t-meta text-mark">Sheet A2</span>
                <span className="t-meta text-ink-3">Scale 1:100</span>
              </div>
              <div className="px-4 py-5">
                <p className="font-serif text-2xl leading-tight text-ink">{sheet.title}</p>
                <p className="t-meta mt-2 text-ink-3">Revision {sheet.rev}</p>
              </div>
              <div className="border-t border-rule px-4 py-3">
                <button
                  ref={opener}
                  type="button"
                  onClick={open}
                  aria-haspopup="dialog"
                  className="t-meta h-9 border border-(--rule-strong) px-3 text-ink transition-colors hover:border-ink"
                >
                  Edit sheet details
                </button>
              </div>
            </div>
            <p className="t-meta mt-3 text-ink-3">
              {stops ? `${stops.total} tab stops on this page · ${openings} ${openings === 1 ? "opening" : "openings"}` : " "}
            </p>

            <dialog
              ref={dialog}
              aria-labelledby={`${id}-title`}
              className="m-auto w-[min(23rem,calc(100vw-2rem))] border border-(--rule-strong) bg-paper p-0 text-ink backdrop:bg-[color-mix(in_srgb,var(--paper)_72%,transparent)]"
            >
              <form method="dialog" onSubmit={onSubmitForm}>
                <div className="flex items-center justify-between gap-3 border-b border-rule py-1.5 pl-4 pr-1.5">
                  <h2 ref={heading} id={`${id}-title`} tabIndex={-1} className="t-meta text-ink">
                    Edit sheet A2
                  </h2>
                  <button type="submit" value="close" aria-label="Close" className="t-mono grid h-8 w-8 place-items-center text-ink-3 hover:text-ink">
                    ×
                  </button>
                </div>
                <div className="space-y-4 px-4 py-5">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor={`${id}-t`} className="t-meta text-ink-3">
                      Sheet title
                    </label>
                    <input
                      ref={titleField}
                      id={`${id}-t`}
                      name="title"
                      defaultValue={FIRST_SHEET.title}
                      autoComplete="off"
                      className="t-mono h-9 w-full border border-(--rule-strong) bg-paper-2 px-2 text-ink"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor={`${id}-r`} className="t-meta text-ink-3">
                      Revision
                    </label>
                    <select
                      ref={revField}
                      id={`${id}-r`}
                      name="rev"
                      defaultValue={FIRST_SHEET.rev}
                      className="t-meta h-9 w-24 border border-(--rule-strong) bg-paper px-2 text-ink"
                    >
                      {REVISIONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="flex justify-end gap-3 border-t border-rule px-4 py-3">
                  <button type="submit" value="cancel" formNoValidate className="t-meta h-9 border border-(--rule-strong) px-3 text-ink hover:border-ink">
                    Cancel
                  </button>
                  <button type="submit" value="save" className="t-meta h-9 border border-mark bg-(--mark-soft) px-3 text-mark hover:border-ink">
                    Save
                  </button>
                </div>
              </form>
            </dialog>
          </div>

          {/* the four promises, checked against what happened */}
          <div className="min-w-0 border-t border-rule p-4 sm:p-6 lg:border-l lg:border-t-0">
            <p className="t-meta text-ink-3">The contract · {openings ? "last opening" : "before the first opening"}</p>
            <ol className="mt-3">
              {(
                [
                  ["focus", "Focus moves in"],
                  ["inert", "The page goes inert"],
                  ["escape", "Escape closes"],
                  ["back", "Focus returns"],
                ] as const
              ).map(([key, label], i) => {
                const c = checks[key];
                return (
                  <li key={key} className="grid grid-cols-[1.75rem_minmax(0,1fr)_auto] gap-x-2 border-t border-rule py-3 first:border-t-0">
                    <span className="t-meta pt-px text-ink-3">{i + 1}</span>
                    <div className="min-w-0">
                      <p className="t-meta text-ink">{label}</p>
                      <p className={`t-mono mt-1 text-[0.8125rem] leading-snug ${c.status === "expected" ? "text-ink-3" : "text-ink-2"}`}>{c.text}</p>
                    </div>
                    <span
                      className={`t-meta h-fit border px-1.5 py-0.5 ${
                        c.status === "yes"
                          ? "border-mark text-mark"
                          : c.status === "no"
                            ? "border-ink text-ink line-through decoration-1"
                            : "border-rule text-ink-3"
                      }`}
                    >
                      {c.status === "yes" ? "held" : c.status === "no" ? "broken" : "not yet"}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>

        {/* the trace */}
        <div className="border-t border-rule p-4 sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <p className="t-meta text-ink-3">Trace · events the browser fired, in milliseconds after the call</p>
            {hidden > 0 ? <p className="t-meta text-ink-3">{hidden} earlier rows not shown</p> : null}
          </div>
          <div role="table" aria-label="Trace of the last opening" className="mt-3">
            <div
              role="row"
              className="t-meta grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-3 border-b border-(--rule-strong) pb-1.5 text-ink-3 sm:grid-cols-[4.5rem_7rem_minmax(0,1fr)]"
            >
              <span role="columnheader" className="text-right">
                + ms
              </span>
              <span role="columnheader" className="hidden sm:block">
                Event
              </span>
              <span role="columnheader">
                <span className="sm:hidden">Event · </span>Detail
              </span>
            </div>
            {rows.length === 0 ? (
              <div role="row" className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-3 border-b border-rule py-2 sm:grid-cols-[4.5rem_7rem_minmax(0,1fr)]">
                <span role="cell" className="t-mono text-right text-ink-3">
                  0
                </span>
                <span role="cell" className="t-mono hidden text-ink-3 sm:block">
                  closed
                </span>
                <span role="cell" className="t-mono text-[0.8125rem] text-ink-3">
                  <span className="sm:hidden">closed · </span>
                  The dialog is in the page with display: none. Press Edit sheet details; each event is written here as it fires.
                </span>
              </div>
            ) : (
              shown.map((r) => (
                <div
                  role="row"
                  key={r.n}
                  className={`grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-3 border-b border-l-2 border-b-rule py-1.5 sm:grid-cols-[4.5rem_7rem_minmax(0,1fr)] ${
                    r.open ? "border-l-mark" : "border-l-transparent"
                  }`}
                >
                  <span role="cell" className="t-mono text-right tabular-nums text-ink-2">
                    {ms(r.t)}
                  </span>
                  <span role="cell" className={`t-mono hidden sm:block ${r.event === "ignored" ? "text-mark" : "text-ink"}`}>
                    {r.event}
                  </span>
                  <span role="cell" className="t-mono min-w-0 break-words text-[0.8125rem] leading-snug text-ink-2">
                    <span className={`sm:hidden ${r.event === "ignored" ? "text-mark" : "text-ink"}`}>{r.event} · </span>
                    {r.detail}
                  </span>
                </div>
              ))
            )}
          </div>
          <p className="t-meta mt-3 flex items-center gap-2 text-ink-3">
            <span aria-hidden="true" className="inline-block h-3 w-0.5 bg-mark" />
            {isOpen ? "Rows written while the dialog is open (it is open now)" : "Rows written while the dialog was open"}
          </p>
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Sample data · A real dialog element; the trace and the checks come from event listeners, not from the code that opens it
        </figcaption>
      </figure>

      <Controls label="Next opening">
        <Select label="Open with" value={method} options={methodOptions} onChange={setMethod} />
        <Select label="Initial focus" value={initial} options={initialOptions} onChange={setInitial} />
        {hasClosedBy ? <Select label="closedby" value={closedBy} options={closedByOptions} onChange={setClosedBy} /> : null}
      </Controls>
      {hasClosedBy ? null : <Hint>This browser has no closedby attribute, so Escape follows its default: it closes a modal dialog only.</Hint>}

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Focus now" value={focusNow} />
        <Readout label="Tab stops reachable" value={stops ? `${stops.reachable} of ${stops.total}` : "…"} />
        <Readout label="Last returnValue" value={returned === null ? "none yet" : `"${returned}"`} />
        <Readout label="Openings" value={openings} />
      </div>

      <Hint>Press Edit sheet details · Tab around inside · press Escape · or Save, and see where focus lands</Hint>
    </div>
  );
}
