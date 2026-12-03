"use client";

import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import { useCanvasSize, useTokens, type Tokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import { editScript, grouped, myers, tokenize, type Diff, type Mode, type Token } from "./myers";

const LIMIT = 400;

const SAMPLES = {
  code: {
    label: "Sample code, by line",
    mode: "line" as Mode,
    a: `const total = (items) => {
  let sum = 0;
  for (const item of items) {
    sum += item.price;
  }
  return sum;
};

const label = "Total";
console.log(label, total(cart));
`,
    b: `const total = (items, tax) => {
  let sum = 0;
  for (const item of items) {
    if (item.free) continue;
    sum += item.price;
  }
  return sum * (1 + tax);
};

console.log("Total", total(cart, 0.2));
`,
  },
  prose: {
    label: "Sample prose, by word",
    mode: "word" as Mode,
    a: "A diff finds the shortest list of deletions and insertions that turns one text into another. It walks a grid of the two texts and prefers long diagonals, which are runs of matching words.",
    b: "A diff finds the shortest edit script, a list of deletions and insertions that turns one text into the other. It searches a grid of both texts and follows diagonals, the runs of words they share.",
  },
  paper: {
    label: "Myers's example, ABCABBA to CBABAC",
    mode: "word" as Mode,
    a: "A B C A B B A",
    b: "C B A B A C",
  },
} as const;
type SampleKey = keyof typeof SAMPLES | "custom";
const sampleOptions: { value: SampleKey; label: string }[] = [
  ...(Object.keys(SAMPLES) as (keyof typeof SAMPLES)[]).map((k) => ({ value: k as SampleKey, label: SAMPLES[k].label })),
  { value: "custom", label: "Your own texts" },
];
const modeOptions = [
  { value: "line", label: "By line" },
  { value: "word", label: "By word" },
] as const satisfies readonly { value: Mode; label: string }[];

const PAD = { l: 34, r: 12, t: 54, b: 30 };

/** The edit graph: matches as diagonals, every round of the search up to `upTo`, and the shortest path once the search is done. */
function drawGraph(ctx: CanvasRenderingContext2D, w: number, h: number, t: Tokens, A: Token[], B: Token[], diff: Diff, upTo: number, mode: Mode) {
  ctx.clearRect(0, 0, w, h);
  const N = A.length;
  const M = B.length;
  const s = Math.max(0.5, Math.min((w - PAD.l - PAD.r) / Math.max(1, N), (h - PAD.t - PAD.b) / Math.max(1, M)));
  const gw = s * N;
  const gh = s * M;
  const ox = Math.round(PAD.l + (w - PAD.l - PAD.r - gw) / 2);
  const oy = Math.round(PAD.t + (h - PAD.t - PAD.b - gh) / 2);
  const X = (x: number) => ox + x * s;
  const Y = (y: number) => oy + y * s;
  const unit = mode === "line" ? "LINES" : "WORDS";

  ctx.font = `10px ${t.mono}`;
  ctx.fillStyle = t.ink3;
  ctx.textAlign = "left";
  const roundText = `ROUND d = ${upTo} OF ${diff.D}`;
  const wide = ctx.measureText(`BEFORE (A) · ${N} ${unit} · ACROSS  ${roundText}`).width < w - 24;
  ctx.fillText(wide ? `BEFORE (A) · ${N} ${unit} · ACROSS` : `A · ${N} ${unit}`, 8, 14);
  ctx.fillText(`AFTER (B) · ${M} ${unit} · DOWN`, 8, h - 8);
  ctx.textAlign = "right";
  ctx.fillStyle = upTo === diff.D ? t.mark : t.ink;
  ctx.fillText(roundText, w - 8, 14);

  // the grid, one line per token when there is room
  ctx.strokeStyle = t.rule;
  ctx.lineWidth = 1;
  const every = s >= 5 ? 1 : Math.ceil(5 / s);
  ctx.beginPath();
  for (let x = 0; x <= N; x += every) {
    const px = Math.round(X(x)) + 0.5;
    ctx.moveTo(px, oy);
    ctx.lineTo(px, oy + gh);
  }
  for (let y = 0; y <= M; y += every) {
    const py = Math.round(Y(y)) + 0.5;
    ctx.moveTo(ox, py);
    ctx.lineTo(ox + gw, py);
  }
  ctx.stroke();
  ctx.strokeStyle = t.ruleStrong;
  ctx.strokeRect(Math.round(ox) + 0.5, Math.round(oy) + 0.5, Math.round(gw), Math.round(gh));

  // the free moves: a diagonal wherever A[x] equals B[y]
  ctx.strokeStyle = t.ink3;
  ctx.beginPath();
  for (let x = 0; x < N; x++)
    for (let y = 0; y < M; y++)
      if (A[x]!.text === B[y]!.text) {
        ctx.moveTo(X(x), Y(y));
        ctx.lineTo(X(x + 1), Y(y + 1));
      }
  ctx.stroke();

  // token labels along the edges, when a cell can hold them
  if (s >= 11) {
    ctx.font = `${s >= 16 ? 10 : 9}px ${t.mono}`;
    const fit = (txt: string) => {
      let out = txt.trim();
      if (ctx.measureText(out).width <= s - 2) return out;
      while (out.length > 1 && ctx.measureText(out + "…").width > s - 2) out = out.slice(0, -1);
      return out.length > 1 ? out + "…" : "";
    };
    const la = A.map((tok, i) => (mode === "line" ? String(i + 1) : fit(tok.text)));
    const lb = B.map((tok, i) => (mode === "line" ? String(i + 1) : fit(tok.text)));
    // words are labelled only when most of them fit; a scatter of stray letters reads as noise
    const readable = [...la, ...lb].filter(Boolean).length >= 0.7 * (N + M);
    if (readable) {
      ctx.fillStyle = t.ink2;
      ctx.textAlign = "center";
      la.forEach((txt, i) => ctx.fillText(txt, X(i + 0.5), oy - 7));
      ctx.textAlign = "right";
      lb.forEach((txt, i) => ctx.fillText(txt, ox - 6, Y(i + 0.5) + 3));
    }
  }

  // the search: every move of every round so far, edit then snake
  const inside = (g: { x: number; y: number }) => g.x <= N && g.y <= M;
  ctx.strokeStyle = t.ink2;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let d = 1; d <= upTo; d++)
    for (const g of diff.rounds[d]!) {
      if (!inside(g)) continue;
      ctx.moveTo(X(g.fromX), Y(g.fromY));
      ctx.lineTo(X(g.midX), Y(g.midY));
      ctx.lineTo(X(g.x), Y(g.y));
    }
  const first = diff.rounds[0]![0]!;
  ctx.moveTo(X(0), Y(0));
  ctx.lineTo(X(first.x), Y(first.y));
  ctx.stroke();

  const done = upTo === diff.D;
  if (done) {
    ctx.strokeStyle = t.mark;
    ctx.lineWidth = 2.25;
    ctx.lineJoin = "round";
    ctx.beginPath();
    diff.path.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
    ctx.stroke();
    ctx.lineJoin = "miter";
  }
  // this round's frontier: the furthest point on each diagonal
  const r = Math.max(2, Math.min(4, s / 4));
  for (const g of diff.rounds[upTo]!) {
    ctx.beginPath();
    ctx.arc(X(g.x), Y(g.y), r, 0, Math.PI * 2);
    ctx.fillStyle = t.paper2;
    ctx.fill();
    ctx.strokeStyle = done ? t.mark : t.ink;
    ctx.lineWidth = 1.25;
    ctx.stroke();
  }
  // start and end
  ctx.fillStyle = t.ink;
  ctx.beginPath();
  ctx.arc(X(0), Y(0), 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = t.ink;
  ctx.lineWidth = 1;
  ctx.strokeRect(X(N) - 3.5, Y(M) - 3.5, 7, 7);

  // legend
  ctx.font = `10px ${t.mono}`;
  ctx.textAlign = "left";
  let lx = 8;
  const ly = 32;
  const swatch = (colour: string, width: number, text: string) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(lx, ly - 3.5);
    ctx.lineTo(lx + 14, ly - 3.5);
    ctx.stroke();
    ctx.fillStyle = t.ink3;
    ctx.fillText(text, lx + 19, ly);
    lx += 19 + ctx.measureText(text).width + 14;
  };
  swatch(t.ink3, 1, "MATCH");
  swatch(t.ink2, 1, "EXPLORED");
  if (done) swatch(t.mark, 2.25, "SHORTEST");
}

function TextField({ label, value, onChange }: { label: string; value: string; onChange: (s: string) => void }) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="t-meta text-ink-3">
        {label}
      </label>
      <textarea
        id={id}
        value={value}
        spellCheck={false}
        rows={11}
        onChange={(e) => onChange(e.target.value)}
        className="t-mono min-h-40 w-full resize-y border border-(--rule-strong) bg-paper px-3 py-2 leading-relaxed text-ink"
      />
    </div>
  );
}

export default function Build() {
  const [sample, setSample] = useState<SampleKey>("code");
  const [a, setA] = useState<string>(SAMPLES.code.a);
  const [b, setB] = useState<string>(SAMPLES.code.b);
  const [mode, setMode] = useState<Mode>("line");
  const [round, setRound] = useState<number | null>(null); // null: the last round
  const tokens = useTokens();

  // the texts as typed stay responsive; the diff follows them as soon as the browser has a moment
  const da = useDeferredValue(a);
  const db = useDeferredValue(b);
  const A = useMemo(() => tokenize(da, mode, LIMIT), [da, mode]);
  const B = useMemo(() => tokenize(db, mode, LIMIT), [db, mode]);
  const diff = useMemo(
    () =>
      myers(
        A.tokens.map((x) => x.text),
        B.tokens.map((x) => x.text),
      ),
    [A, B],
  );
  const upTo = round === null ? diff.D : Math.min(round, diff.D);
  const script = useMemo(
    () =>
      editScript(
        diff.ops,
        A.tokens.map((x) => x.text),
        B.tokens.map((x) => x.text),
      ),
    [diff, A, B],
  );
  const shown = useMemo(() => grouped(diff.ops), [diff]);
  // the word view: each token with its own leading whitespace, and a space restored where joining A's and B's tokens lost it
  const words = useMemo(() => {
    const toks = shown.map((op) => (op.t === "-" ? A.tokens[op.a]! : B.tokens[op.b]!));
    return toks.map((tok, i) => {
      const prev = i ? toks[i - 1]!.text : "";
      const pre = !tok.pre && /[\p{L}\p{N}]$/u.test(prev) && /^[\p{L}\p{N}]/u.test(tok.text) ? " " : tok.pre;
      return { t: shown[i]!.t, pre, text: tok.text };
    });
  }, [shown, A, B]);
  const kept = diff.ops.filter((o) => o.t === "=").length;
  const deleted = diff.ops.filter((o) => o.t === "-").length;
  const inserted = diff.ops.filter((o) => o.t === "+").length;
  const N = A.tokens.length;
  const M = B.tokens.length;
  const unit = mode === "line" ? "line" : "word";

  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !size || !tokens) return;
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    drawGraph(ctx, size.w, size.h, tokens, A.tokens, B.tokens, diff, upTo, mode);
  }, [size, tokens, A, B, diff, upTo, mode]);

  const choose = (k: SampleKey) => {
    setSample(k);
    setRound(null);
    if (k === "custom") return;
    setA(SAMPLES[k].a);
    setB(SAMPLES[k].b);
    setMode(SAMPLES[k].mode);
  };
  const editA = (s: string) => {
    setA(s);
    setSample("custom");
    setRound(null);
  };
  const editB = (s: string) => {
    setB(s);
    setSample("custom");
    setRound(null);
  };
  const swap = () => {
    setA(b);
    setB(a);
    setSample("custom");
    setRound(null);
  };

  const frontier = diff.rounds[upTo]!;
  const label = `The edit graph of ${N} ${unit}s before, across, and ${M} ${unit}s after, down. Showing round ${upTo} of ${diff.D}: the furthest points reached with ${upTo} edits are ${frontier
    .slice(0, 12)
    .map((g) => `(${g.x}, ${g.y})`)
    .join(", ")}${frontier.length > 12 ? " and more" : ""}.${upTo === diff.D ? ` The shortest path reaches the corner with ${deleted} deletions and ${inserted} insertions.` : ""}`;

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <canvas ref={canvas} role="img" aria-label={label} className="block aspect-square max-h-[34rem] w-full border-b border-rule lg:border-b-0 lg:border-r" />

          <div className="min-w-0">
            <p className="t-meta border-b border-rule px-4 py-2.5 text-ink-3">
              {mode === "line" ? "Unified diff: deletions struck, insertions in the pencil" : "Word diff: deletions struck, insertions in the pencil"}
            </p>
            {mode === "line" ? (
              <div role="table" aria-label="Unified diff by line" className="max-h-[30rem] overflow-y-auto py-2 font-mono text-[12px] leading-relaxed">
                {shown.map((op, i) => {
                  const text = op.t === "+" ? B.tokens[op.b]!.text : A.tokens[op.a]!.text;
                  return (
                    <div
                      role="row"
                      key={i}
                      className={`grid grid-cols-[2rem_2rem_1.25rem_minmax(0,1fr)] ${op.t === "+" ? "bg-(--mark-soft) text-mark" : op.t === "-" ? "text-ink-3" : "text-ink"}`}
                    >
                      <span role="cell" className="pr-2 text-right text-ink-3 tabular-nums">
                        {op.t === "+" ? "" : op.a + 1}
                      </span>
                      <span role="cell" className="pr-2 text-right text-ink-3 tabular-nums">
                        {op.t === "-" ? "" : op.b + 1}
                      </span>
                      <span role="cell" aria-label={op.t === "+" ? "inserted" : op.t === "-" ? "deleted" : "kept"}>
                        {op.t === "=" ? " " : op.t}
                      </span>
                      <span role="cell" className={`whitespace-pre-wrap break-words pr-3 ${op.t === "-" ? "line-through" : ""}`}>
                        {text || " "}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="max-h-[30rem] overflow-y-auto whitespace-pre-wrap break-words px-4 py-3 font-serif text-[1.0625rem] leading-relaxed text-ink">
                {words.map((w, i) =>
                  w.t === "=" ? (
                    <span key={i}>{w.pre + w.text}</span>
                  ) : (
                    <span key={i}>
                      {w.pre}
                      {w.t === "-" ? <del className="text-ink-3">{w.text}</del> : <ins className="bg-(--mark-soft) text-mark no-underline">{w.text}</ins>}
                    </span>
                  ),
                )}
              </p>
            )}
          </div>
        </div>

        <div className="border-t border-rule px-4 py-3">
          <p className="t-meta text-ink-3">Edit script in Myers&apos;s notation · positions count tokens of A from 1</p>
          {script.length ? (
            <ol aria-label="Edit script" className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5 font-mono text-[12px]">
              {script.map((l, i) => (
                <li key={i} className="flex min-w-0 max-w-full gap-1.5">
                  <span className="shrink-0 text-mark">{l.code}</span>
                  <span className={`truncate ${l.kind === "D" ? "text-ink-3 line-through" : "text-ink"}`}>
                    {mode === "line"
                      ? l.tokens.map((x) => x.trim() || "(blank line)").join(" / ")
                      : l.at.map((ix, j) => {
                          const tok = (l.kind === "D" ? A : B).tokens[ix]!;
                          return (j ? tok.pre.replace(/\s+/g, " ") : "") + tok.text;
                        })}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="t-mono mt-2 text-ink">The texts are the same: no edits.</p>
          )}
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3">
          Edit graph: right deletes a token of A, down inserts one of B, a diagonal keeps a shared one for free
        </figcaption>
      </figure>

      <Controls label="Diff">
        <Select label="Texts" value={sample} options={sampleOptions} onChange={choose} />
        <Select
          label="Compare"
          value={mode}
          options={modeOptions}
          onChange={(m) => {
            setMode(m);
            setRound(null);
          }}
        />
        <Slider
          label="Round d"
          value={upTo}
          min={0}
          max={Math.max(1, diff.D)}
          onChange={(v) => setRound(v >= diff.D ? null : v)}
          format={(v) => `${Math.min(v, diff.D)} of ${diff.D}`}
          width="w-48"
        />
        <Button onClick={swap}>Swap texts</Button>
      </Controls>
      <Hint>Step the rounds back to watch the search: each round allows one more edit and keeps only the furthest point on each diagonal.</Hint>

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Before (A)" value={a} onChange={editA} />
        <TextField label="After (B)" value={b} onChange={editB} />
      </div>
      {A.cut || B.cut ? (
        <p className="t-meta text-mark">
          Only the first {LIMIT} {unit}s of each text are compared.
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6">
        <Readout label="Edits D" value={diff.D} live />
        <Readout label="Deleted" value={deleted} />
        <Readout label="Inserted" value={inserted} />
        <Readout label={`Kept (common ${unit}s)`} value={kept} />
        <Readout label="Points searched" value={diff.visited} />
        <Readout label="Full table N × M" value={N * M} />
      </div>
    </div>
  );
}
