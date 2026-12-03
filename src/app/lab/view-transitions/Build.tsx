"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { useReducedMotion } from "@/lab/kit";
import { Button, Controls, Hint, Readout } from "@/lab/ui";

const SLOW = 5;

/** Sample data: six drafting instruments, each drawn as a small line glyph. */
const items = [
  {
    id: "compass",
    code: "A-01",
    name: "Compass",
    text: "Two legs on a hinge, one with a needle and one with a lead. The needle holds the centre while the lead draws the circle.",
    specs: [
      ["Draws", "Circles and arcs"],
      ["Holds", "A radius"],
    ],
    glyph: (
      <>
        <circle cx="24" cy="7" r="3" />
        <path d="M23 10 L12 43 M25 10 L36 43" />
        <path d="M8 34 A22 22 0 0 0 40 34" strokeDasharray="2 3" />
      </>
    ),
  },
  {
    id: "protractor",
    code: "A-02",
    name: "Protractor",
    text: "A half disc marked in degrees from 0 to 180. Set its centre on a vertex to read or lay off an angle.",
    specs: [
      ["Measures", "Angles"],
      ["Range", "0 to 180 degrees"],
    ],
    glyph: (
      <>
        <path d="M5 36 A19 19 0 0 1 43 36 Z" />
        <path d="M24 36 L24 31 M10.6 22.6 L14.1 26.1 M37.4 22.6 L33.9 26.1 M24 17 L24 21" />
        <path d="M24 36 L36 24" />
      </>
    ),
  },
  {
    id: "french-curve",
    code: "A-03",
    name: "French curve",
    text: "A template of changing curvature. Slide it until a stretch of its edge meets three points of a smooth curve, then rule along it.",
    specs: [
      ["Draws", "Curves of varying radius"],
      ["Fits", "Three points at a time"],
    ],
    glyph: (
      <>
        <path d="M6 40 C6 20 18 8 30 8 C40 8 44 16 38 22 C32 28 22 24 20 32 C18 40 12 42 6 40 Z" />
        <circle cx="30" cy="15" r="3" />
      </>
    ),
  },
  {
    id: "set-square",
    code: "A-04",
    name: "Set square",
    text: "A right triangle, usually 45 or 30 and 60 degrees. Slid along a straight edge it rules verticals and fixed angles.",
    specs: [
      ["Draws", "Verticals and set angles"],
      ["Angles", "90, 45 or 30 and 60"],
    ],
    glyph: (
      <>
        <path d="M8 41 L41 41 L8 8 Z" />
        <path d="M14 35 L27 35 L14 22 Z" />
      </>
    ),
  },
  {
    id: "scale-rule",
    code: "A-05",
    name: "Scale rule",
    text: "A rule marked in several reduced scales, so a length on the drawing reads directly as a length in the world.",
    specs: [
      ["Measures", "Lengths at scale"],
      ["Typical", "1:20, 1:50, 1:100"],
    ],
    glyph: (
      <>
        <rect x="4" y="18" width="40" height="12" />
        <path d="M8 18 V24 M12 18 V22 M16 18 V22 M20 18 V24 M24 18 V22 M28 18 V22 M32 18 V24 M36 18 V22 M40 18 V22" />
      </>
    ),
  },
  {
    id: "dividers",
    code: "A-06",
    name: "Dividers",
    text: "A compass with two needles. It picks up a distance from one place and steps it off in another, with no numbers in between.",
    specs: [
      ["Transfers", "Distances"],
      ["Steps off", "Equal divisions"],
    ],
    glyph: (
      <>
        <circle cx="24" cy="7" r="3" />
        <path d="M23 10 L14 44 M25 10 L34 44" />
        <path d="M14 44 L34 44" strokeDasharray="2 3" />
      </>
    ),
  },
] as const;

type Item = (typeof items)[number];
type Id = Item["id"];

const vt = (name: string, pair = false): CSSProperties =>
  ({
    viewTransitionName: `vtl-${name}`,
    // the box that morphs: its group draws the frame itself (see FRAME below)
    ...(pair ? { viewTransitionClass: "vtl-pair" } : null),
  }) as CSSProperties;

/**
 * By default a group scales the old and new pictures of the box, so a 1px
 * border grows into a blurred band and the list item's unnamed text balloons.
 * The box's content is named separately, so its own pictures hold only a
 * frame and a fill: the group draws those at the true size instead, crisp at
 * every frame. Boxes that only fade keep the default.
 */
const FRAME = `
::view-transition-group(*.vtl-pair) { outline: 1px solid var(--rule-strong); outline-offset: -1px; background: var(--paper); }
::view-transition-old(*.vtl-pair), ::view-transition-new(*.vtl-pair) { animation: none; opacity: 0; }
`;

function Glyph({ children, className }: { children: ReactNode; className: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} fill="none" stroke="currentColor" strokeWidth={1.25} vectorEffect="non-scaling-stroke" aria-hidden="true">
      {children}
    </svg>
  );
}

/** A dashed outline and its view-transition-name, drawn on a named element. */
function NameTag({ name, show }: { name: string; show: boolean }) {
  if (!show) return null;
  return (
    <span aria-hidden="true" className="pointer-events-none absolute -inset-1 border border-dashed border-ink-3">
      <span className="t-meta absolute -top-px right-0 -translate-y-full bg-paper-2 px-1 normal-case text-mark">vtl-{name}</span>
    </span>
  );
}

type Kind = "morph" | "exit" | "enter";
type Report = {
  path: "transition" | "instant" | "unsupported" | "reduced";
  /** Each named group the browser built, and what it did. */
  groups: { name: string; kind: Kind }[];
  animations: number;
  duration: number;
  rate: number;
  /** What predict() expected for this change, to check against what was measured. */
  expected?: { morph: number; enter: number; exit: number };
};

/** Read what the browser is animating: every animation on a ::view-transition pseudo-element. */
function readAnimations() {
  const list = document.getAnimations().filter((a) => {
    const pe = (a.effect as KeyframeEffect | null)?.pseudoElement;
    return !!pe && pe.startsWith("::view-transition") && pe.includes("(vtl-");
  });
  const seen = new Map<string, Set<string>>();
  let duration = 0;
  for (const a of list) {
    const pe = (a.effect as KeyframeEffect).pseudoElement!;
    const m = pe.match(/::view-transition-([a-z-]+)\(vtl-([^)]+)\)/);
    if (!m) continue;
    const parts = seen.get(m[2]!) ?? new Set<string>();
    parts.add(m[1]!);
    seen.set(m[2]!, parts);
    const d = a.effect?.getComputedTiming().duration;
    if (typeof d === "number") duration = Math.max(duration, d);
  }
  const groups = [...seen].map(([name, parts]) => ({
    name,
    kind: (parts.has("group") || (parts.has("old") && parts.has("new")) ? "morph" : parts.has("old") ? "exit" : "enter") as Kind,
  }));
  return { list, groups, duration };
}

/** The names in the DOM in each state: what the browser will pair up. */
const PARTS = ["", "-glyph", "-code", "-title"] as const;
function namesIn(open: Id | null) {
  return new Set(open ? [...PARTS.map((p) => open + p), "body"] : items.flatMap((it) => PARTS.map((p) => it.id + p)));
}
/** The groups a change should build: names in both states move, the rest fade in or out. */
function predict(from: Id | null, to: Id | null) {
  const a = namesIn(from);
  const b = namesIn(to);
  return [
    ...[...a].filter((n) => b.has(n)).map((name) => ({ name, kind: "morph" as Kind })),
    ...[...b].filter((n) => !a.has(n)).map((name) => ({ name, kind: "enter" as Kind })),
    ...[...a].filter((n) => !b.has(n)).map((name) => ({ name, kind: "exit" as Kind })),
  ];
}

export default function Build() {
  const [open, setOpen] = useState<Id | null>(null);
  const [useVt, setUseVt] = useState(true);
  const [slow, setSlow] = useState(false);
  const [names, setNames] = useState(true);
  const [supported, setSupported] = useState<boolean | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  /** The item that last opened or closed: its list box pairs with the detail box. */
  const [pair, setPair] = useState<Id | null>(null);
  const reduced = useReducedMotion();
  const listButtons = useRef(new Map<Id, HTMLButtonElement>());
  const back = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => setSupported(typeof document.startViewTransition === "function"));
    return () => cancelAnimationFrame(id);
  }, []);

  const go = (next: Id | null) => {
    const from = open;
    const update = () => {
      flushSync(() => setOpen(next));
      // focus follows the change: into the detail, or back to the item it came from
      if (next) back.current?.focus();
      else if (from) listButtons.current.get(from)?.focus();
    };
    const path: Report["path"] = !supported ? "unsupported" : reduced ? "reduced" : useVt ? "transition" : "instant";
    if (path !== "transition") {
      update();
      setReport({ path, groups: [], animations: 0, duration: 0, rate: 1 });
      return;
    }
    // mark the list box that pairs with the detail before the old snapshot is taken
    flushSync(() => setPair(next ?? from));
    const t = document.startViewTransition(update);
    const rate = slow ? 1 / SLOW : 1;
    t.ready
      .then(() => {
        const { list, groups, duration } = readAnimations();
        for (const a of list) a.playbackRate = rate;
        groups.sort((a, b) => ["morph", "enter", "exit"].indexOf(a.kind) - ["morph", "enter", "exit"].indexOf(b.kind));
        const p = predict(from, next);
        const count = (k: Kind) => p.filter((g) => g.kind === k).length;
        setReport({
          path,
          groups,
          animations: list.length,
          duration,
          rate,
          expected: {
            morph: count("morph"),
            enter: count("enter"),
            exit: count("exit"),
          },
        });
      })
      .catch(() => undefined); // skipped by a newer transition
  };

  const current = items.find((i) => i.id === open);
  const measured = report?.path === "transition";
  // before anything has run, the tree shows what opening the first instrument will build
  const nextChange = open ? { from: open, to: null } : { from: null, to: items[0].id };
  const groups = measured ? report.groups : predict(nextChange.from, nextChange.to);
  const morph = groups.filter((g) => g.kind === "morph");
  const enter = groups.filter((g) => g.kind === "enter");
  const exit = groups.filter((g) => g.kind === "exit");
  const expected = report?.expected;
  const matches = measured && expected ? expected.morph === morph.length && expected.enter === enter.length && expected.exit === exit.length : null;
  const pathLabel: Record<Report["path"], string> = {
    transition: "View transition",
    instant: "Instant (switched off)",
    unsupported: "Instant (no API)",
    reduced: "Instant (reduced motion)",
  };

  return (
    <div className="space-y-8">
      <style>{FRAME}</style>
      <figure className="border border-rule bg-paper-2">
        <div className="t-meta flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-rule px-4 py-3">
          <span className="text-ink-3">
            Sample data <span aria-hidden="true">/</span> <span className="text-ink">{current ? current.name : "All instruments"}</span>
          </span>
          <span className="text-mark">
            {supported === false
              ? "No View Transitions in this browser: every change is instant"
              : !useVt || reduced
                ? "Instant"
                : (
                    <>
                      <span className="normal-case">startViewTransition</span>
                      {slow ? ` · ×1/${SLOW}` : ""}
                    </>
                  )}
          </span>
        </div>

        <div className="min-h-[33rem] p-4 sm:min-h-[26.5rem] sm:p-6 lg:min-h-[23rem]">
          {current ? (
            <div
              className="relative"
              onKeyDown={(e) => {
                if (e.key === "Escape") go(null);
              }}
            >
              <NameTag name={current.id} show={names} />
              <div className="relative grid gap-6 border border-(--rule-strong) bg-paper p-5 sm:grid-cols-[auto_1fr] sm:gap-8 sm:p-6" style={vt(current.id, true)}>
                <div className="relative h-32 w-32 text-ink sm:h-48 sm:w-48" style={vt(`${current.id}-glyph`)}>
                  <Glyph className="h-full w-full">{current.glyph}</Glyph>
                </div>
                <div className="min-w-0">
                  <p className="t-meta w-fit text-mark" style={vt(`${current.id}-code`)}>
                    {current.code}
                  </p>
                  <h3 className="mt-2 w-fit font-serif text-3xl leading-tight text-ink sm:text-4xl" style={vt(`${current.id}-title`)}>
                    {current.name}
                  </h3>
                  <div style={vt("body")}>
                    <p className="mt-4 max-w-[52ch] text-[1.0625rem] leading-relaxed text-pretty text-ink-2">{current.text}</p>
                    <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
                      {current.specs.map(([k, v]) => (
                        <div key={k} className="contents">
                          <dt className="t-meta pt-0.5 text-ink-3">{k}</dt>
                          <dd className="t-mono text-ink">{v}</dd>
                        </div>
                      ))}
                    </dl>
                    <div className="mt-6">
                      <button
                        ref={back}
                        type="button"
                        onClick={() => go(null)}
                        className="t-meta h-9 border border-(--rule-strong) px-3 text-ink transition-colors hover:border-ink"
                      >
                        ← Back to the list
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <ul className="grid gap-x-4 gap-y-6 sm:grid-cols-2 lg:grid-cols-3" aria-label="Sample instruments">
              {items.map((it) => (
                <li key={it.id} className="relative">
                  {/* the tag sits beside the named box, not in it, so it is not part of the box's snapshot */}
                  <NameTag name={it.id} show={names} />
                  <button
                    type="button"
                    ref={(el) => {
                      if (el) listButtons.current.set(it.id, el);
                      else listButtons.current.delete(it.id);
                    }}
                    onClick={() => go(it.id)}
                    className="relative flex w-full items-center gap-4 border border-(--rule-strong) bg-paper p-4 text-left transition-colors hover:border-ink"
                    style={vt(it.id, it.id === pair)}
                    aria-label={`${it.name}, open`}
                  >
                    <span className="block h-16 w-16 shrink-0 text-ink" style={vt(`${it.id}-glyph`)}>
                      <Glyph className="h-full w-full">{it.glyph}</Glyph>
                    </span>
                    <span className="min-w-0">
                      <span className="t-meta block w-fit text-mark" style={vt(`${it.id}-code`)}>
                        {it.code}
                      </span>
                      <span className="t-mono mt-1 block w-fit text-ink" style={vt(`${it.id}-title`)}>
                        {it.name}
                      </span>
                      <span className="t-meta mt-1.5 block text-ink-3">{it.specs[0][1]}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Dashed: each box and its view-transition-name. Inside it the glyph, the code and the title carry their own (the same name plus -glyph, -code, -title),
          in the list and in the detail.
        </figcaption>
      </figure>

      <div className="space-y-4">
        <Controls label="Transition">
          <Button pressed={useVt && supported !== false} onClick={() => setUseVt((v) => !v)} disabled={supported === false}>
            View transition
          </Button>
          <Button pressed={slow} onClick={() => setSlow((s) => !s)} disabled={!useVt || supported === false}>
            Slow motion ×{SLOW}
          </Button>
          <Button pressed={names} onClick={() => setNames((n) => !n)}>
            Show names
          </Button>
        </Controls>
        <Hint>
          {reduced
            ? "Reduced motion is on: every change is instant, the same path a browser without the API takes."
            : "Open an instrument, then go back. Switch View transition off to see the same change with nothing in between."}
        </Hint>
      </div>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout label="Last change" value={report ? pathLabel[report.path] : "none yet"} live />
        <Readout label="Groups · morph / in / out" value={measured ? `${morph.length} / ${enter.length} / ${exit.length}` : "none"} />
        <Readout label="Animations" value={measured ? String(report.animations) : "none"} />
        <Readout
          label="Duration"
          value={
            report?.path === "transition"
              ? `${Math.round(report.duration)} ms${report.rate !== 1 ? ` → ${Math.round(report.duration / report.rate)} ms` : ""}`
              : report
                ? "0 ms"
                : "none"
          }
        />
      </div>

      <section aria-label="The pseudo-element tree of the last transition" className="border border-rule">
        <h3 className="t-meta border-b border-rule px-4 py-3 text-ink-3">
          {measured ? (
            <>
              Built by the browser for the last change, read from document.getAnimations(){" "}
              {matches !== null ? (
                <span className={matches ? "text-ink" : "text-mark"}>· {matches ? "as predicted" : "differs from the prediction"}</span>
              ) : null}
            </>
          ) : (
            <>Predicted for {open ? "going back to the list" : `opening ${items[0].name}`}: names in both states morph, the rest fade</>
          )}
        </h3>
        {groups.length ? (
          <div className="t-mono overflow-x-auto px-4 py-3 leading-relaxed text-ink-2">
            <p className="text-ink">::view-transition</p>
            {[...morph, ...(enter.length > 2 ? [] : enter), ...(exit.length > 2 ? [] : exit)].map((g) => (
              <div key={g.name} className="pl-4">
                <p className="[overflow-wrap:anywhere]">
                  <span className="text-ink">::view-transition-group(vtl-{g.name})</span>{" "}
                  <span className={g.kind === "morph" ? "text-mark" : "text-ink-3"}>
                    {g.kind === "morph" ? "· moves and resizes" : g.kind === "enter" ? "· new only, fades in" : "· old only, fades out"}
                  </span>
                </p>
                <p className="pl-4 text-ink-3 [overflow-wrap:anywhere]">
                  {g.kind !== "enter" ? `::view-transition-old(vtl-${g.name})` : ""}
                  {g.kind === "morph" ? " + " : ""}
                  {g.kind !== "exit" ? `::view-transition-new(vtl-${g.name})` : ""}
                </p>
              </div>
            ))}
            {(
              [
                [enter, "new only, fades in", "new"],
                [exit, "old only, fades out", "old"],
              ] as const
            ).map(([list, what, part]) =>
              list.length > 2 ? (
                <div key={part} className="pl-4">
                  <p className="[overflow-wrap:anywhere]">
                    <span className="text-ink">::view-transition-group(…)</span>{" "}
                    <span className="text-ink-3">
                      × {list.length} · {what}, each with one ::view-transition-
                      {part}:
                    </span>
                  </p>
                  <p className="pl-4 text-ink-3">{list.map((g) => `vtl-${g.name}`).join(", ")}</p>
                </div>
              ) : null,
            )}
          </div>
        ) : null}
        {report && !measured ? (
          <p className="t-mono border-t border-rule px-4 py-3 text-ink-3">
            The last change ran no transition: the DOM changed in one step and nothing was built. Above is what a transition would build next.
          </p>
        ) : null}
      </section>
    </div>
  );
}
