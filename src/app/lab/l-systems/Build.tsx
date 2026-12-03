"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { clamp, useCanvasSize, useFrame, useReducedMotion, useTokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Select, Slider } from "@/lab/ui";
import { expand, fmtAngle, grammars, legend, walk } from "./lsystem";

const DRAW_SECONDS = 6;
const BEFORE = 40; // symbols of context shown before the turtle
const AFTER = 260;
const SCALE_STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000];

const num = (n: number) => n.toLocaleString("en-GB");

export default function Build() {
  const [gid, setGid] = useState(grammars[0]!.id);
  const g = grammars.find((x) => x.id === gid)!;
  const [n, setN] = useState(g.start);
  const [angle, setAngle] = useState(g.angle);
  /** Symbols the turtle has read, as a float while drawing; null means all of them. */
  const [pos, setPos] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const tokens = useTokens();
  const reduced = useReducedMotion();
  const canvas = useRef<HTMLCanvasElement>(null);
  const figure = useRef<HTMLElement>(null);
  const size = useCanvasSize(canvas);

  const { str, gens } = useMemo(() => expand(g, n), [g, n]);
  const w = useMemo(() => walk(str, g, angle), [str, g, angle]);
  const len = str.length;
  const p = pos === null ? len : clamp(Math.floor(pos), 0, len);

  // on the first visit the turtle draws the snowflake once, unless motion is reduced
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      setPos(0);
      setPlaying(true);
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const choose = (id: string) => {
    const next = grammars.find((x) => x.id === id)!;
    setGid(id);
    setN(next.start);
    setAngle(next.angle);
    setPos(null);
    setPlaying(false);
  };
  const generation = (v: number) => {
    setN(v);
    setPos(null);
    setPlaying(false);
  };
  const play = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (reduced) {
      setPos(null);
      return;
    }
    if (p >= len) setPos(0);
    setPlaying(true);
  };

  useFrame(
    (dt) => {
      const nv = (pos ?? 0) + (len / DRAW_SECONDS) * dt;
      if (nv >= len) {
        setPos(null);
        setPlaying(false);
        return false;
      }
      setPos(nv);
    },
    playing,
    figure,
  );

  // the drawing
  const fit = useMemo(() => {
    if (!size) return null;
    const { x0, y0, x1, y1 } = w.bounds;
    const pad = { l: 24, r: 24, t: 40, b: 48 };
    const bw = Math.max(x1 - x0, 1);
    const bh = Math.max(y1 - y0, 1);
    const s = Math.min((size.w - pad.l - pad.r) / bw, (size.h - pad.t - pad.b) / bh);
    const cx = pad.l + (size.w - pad.l - pad.r) / 2;
    const cy = pad.t + (size.h - pad.t - pad.b) / 2;
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    return { s, X: (x: number) => cx + (x - mx) * s, Y: (y: number) => cy - (y - my) * s };
  }, [size, w]);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens || !fit) return;
    const { w: cw, h: ch, dpr } = size;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    const { s, X, Y } = fit;
    const segs = w.segs;
    const drawn = w.segAt[p]!;
    const total = segs.length / 4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const stroke = (from: number, to: number) => {
      ctx.beginPath();
      for (let k = from; k < to; k++) {
        ctx.moveTo(X(segs[k * 4]!), Y(segs[k * 4 + 1]!));
        ctx.lineTo(X(segs[k * 4 + 2]!), Y(segs[k * 4 + 3]!));
      }
      ctx.stroke();
    };
    const weight = clamp(s * 0.18, 0.75, 1.6);
    // still to draw: a faint ghost, so the whole figure is always in view
    if (drawn < total) {
      ctx.strokeStyle = tokens.ruleStrong;
      ctx.lineWidth = weight;
      stroke(drawn, total);
    }
    ctx.strokeStyle = tokens.ink;
    ctx.lineWidth = weight;
    stroke(0, drawn);

    // where the turtle started
    ctx.strokeStyle = tokens.ink3;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(X(w.state[0]!), Y(w.state[1]!), 4, 0, Math.PI * 2);
    ctx.stroke();

    // the turtle: a small arrowhead on its heading
    const tx = X(w.state[p * 3]!);
    const ty = Y(w.state[p * 3 + 1]!);
    const ta = w.state[p * 3 + 2]!;
    const dx = Math.cos(ta);
    const dy = -Math.sin(ta);
    ctx.fillStyle = tokens.mark;
    ctx.beginPath();
    ctx.moveTo(tx + dx * 9, ty + dy * 9);
    ctx.lineTo(tx - dx * 4 - dy * 5, ty - dy * 4 + dx * 5);
    ctx.lineTo(tx - dx * 4 + dy * 5, ty - dy * 4 - dx * 5);
    ctx.closePath();
    ctx.fill();

    // title and scale bar
    ctx.font = `10px ${tokens.mono}`;
    ctx.fillStyle = tokens.ink2;
    ctx.textAlign = "left";
    ctx.fillText(`${g.name.toUpperCase()} · N = ${n} · ${fmtAngle(angle)}`, 12, 20);
    const k = SCALE_STEPS.find((v) => v * s >= 36) ?? SCALE_STEPS[SCALE_STEPS.length - 1]!;
    const bar = k * s;
    const by = Math.round(ch - 16) + 0.5;
    ctx.strokeStyle = tokens.ink2;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(12, by);
    ctx.lineTo(12 + bar, by);
    ctx.moveTo(12.5, by - 4);
    ctx.lineTo(12.5, by + 4);
    ctx.moveTo(12 + bar - 0.5, by - 4);
    ctx.lineTo(12 + bar - 0.5, by + 4);
    ctx.stroke();
    ctx.fillText(`${k} ${k === 1 ? "STEP" : "STEPS"} · 1 STEP = ${s >= 10 ? s.toFixed(0) : s.toFixed(1)} PX`, 20 + bar, by + 3.5);
  }, [size, tokens, fit, w, p, g, n, angle]);

  const last = p > 0 ? str[p - 1]! : null;
  const meaning = (c: string | null) =>
    c === null
      ? "nothing read yet"
      : g.draw.includes(c)
        ? "draw one step"
        : c === "+"
          ? "turn left"
          : c === "-"
            ? "turn right"
            : c === "["
              ? "save the turtle"
              : c === "]"
                ? "restore the turtle"
                : "rewritten only, no order";
  const from = Math.max(0, Math.min(p - BEFORE, len - BEFORE - AFTER));
  const to = Math.min(len, p + AFTER);
  const growth = gens.length > 1 && gens[gens.length - 2]!.steps ? gens[gens.length - 1]!.steps / gens[gens.length - 2]!.steps : null;
  const rules = Object.entries(g.rules);

  return (
    <div className="space-y-8">
      <figure ref={figure} className="border border-rule bg-paper-2">
        <div className="grid lg:grid-cols-[minmax(0,1fr)_18rem]">
          <canvas
            ref={canvas}
            className="block h-[clamp(20rem,52vw,36rem)] w-full"
            role="img"
            aria-label={`${g.name}, generation ${n}, turn angle ${fmtAngle(angle)}: ${num(w.segAt[len]!)} steps from a string of ${num(len)} symbols. The turtle has read ${num(p)} of them and drawn ${num(w.segAt[p]!)} steps.`}
          />
          <div className="space-y-5 border-t border-rule px-4 py-4 lg:border-l lg:border-t-0">
            <div>
              <p className="t-meta text-ink-3">Grammar</p>
              <dl className="t-mono mt-2 space-y-1 text-ink">
                <div className="flex gap-3">
                  <dt className="w-12 shrink-0 text-ink-3">Axiom</dt>
                  <dd className="break-all">{g.axiom}</dd>
                </div>
                {rules.map(([k, v]) => (
                  <div key={k} className="flex gap-3">
                    <dt className="w-12 shrink-0 text-ink-3">{k} →</dt>
                    <dd className="break-all">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div>
              <p className="t-meta text-ink-3">Turtle orders</p>
              <ul className="t-mono mt-2 space-y-1 text-ink">
                {legend(g, angle).map(([sym, what]) => (
                  <li key={sym} className="flex gap-3">
                    <span className="w-12 shrink-0 text-mark">{sym}</span>
                    <span className="text-ink-2">{what}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="t-meta text-ink-3">Each generation</p>
              <table className="t-mono mt-2 w-full text-right tabular-nums">
                <thead>
                  <tr className="t-meta text-ink-3">
                    <th scope="col" className="w-8 pb-1 text-left font-normal">
                      N
                    </th>
                    <th scope="col" className="pb-1 font-normal">
                      Symbols
                    </th>
                    <th scope="col" className="pb-1 font-normal">
                      Steps
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {gens.map((x, i) => (
                    <tr key={i} className={i === n ? "text-mark" : "text-ink-2"}>
                      <td className="text-left">{i}</td>
                      <td>{num(x.symbols)}</td>
                      <td>{num(x.steps)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="border-t border-rule px-4 py-3">
          <p className="t-meta text-ink-3" aria-live={playing ? undefined : "polite"}>
            Symbol {num(p)} of {num(len)}
            {last !== null ? (
              <>
                {" · "}
                <span className="text-mark">{last}</span> {meaning(last)}
              </>
            ) : (
              ` · ${meaning(null)}`
            )}
            {w.maxDepth ? ` · stack depth ${w.depth[p]}` : ""}
          </p>
          <p aria-hidden="true" className="t-mono mt-2 h-[4.5rem] overflow-hidden break-all leading-6">
            {from > 0 ? <span className="text-ink-3">{"... "}</span> : null}
            <span className="text-ink">{str.slice(from, Math.max(from, p - 1))}</span>
            {last !== null ? <span className="bg-(--mark-soft) text-mark">{last}</span> : null}
            <span className="text-ink-3">{str.slice(p, to)}</span>
            {to < len ? <span className="text-ink-3">{" ..."}</span> : null}
          </p>
        </div>

        <figcaption className="t-meta flex flex-wrap gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-ink-3">
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-[1.5px] w-5 bg-ink" />
            Drawn
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-[1.5px] w-5 bg-(--rule-strong)" />
            Still to draw
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block size-2.5 rounded-full border border-ink-3" />
            Start
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block size-2.5 bg-mark [clip-path:polygon(0_0,100%_50%,0_100%)]" />
            Turtle
          </span>
        </figcaption>
      </figure>

      <Controls label="L-system">
        <Select label="Grammar" value={gid} options={grammars.map((x) => ({ value: x.id, label: x.name }))} onChange={choose} />
        <Slider label="Generations" value={n} min={0} max={g.max} onChange={generation} />
        <Slider label="Angle" value={angle} min={5} max={175} step={0.5} onChange={setAngle} format={fmtAngle} />
        <Slider
          label="Turtle"
          value={p}
          min={0}
          max={len}
          onChange={(v) => {
            setPlaying(false);
            setPos(v >= len ? null : v);
          }}
          format={(v) => `${num(v)} / ${num(len)}`}
          width="w-56"
        />
        <Button pressed={playing} onClick={play}>
          {playing ? "Pause" : p >= len ? "Draw again" : "Draw"}
        </Button>
        <Button onClick={() => setAngle(g.angle)} disabled={angle === g.angle}>
          Angle {fmtAngle(g.angle)}
        </Button>
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
        <Readout label="Symbols" value={num(len)} />
        <Readout label="Steps drawn" value={`${num(w.segAt[p]!)} of ${num(w.segAt[len]!)}`} />
        <Readout label="Growth per generation" value={growth === null ? "n/a" : `× ${growth.toFixed(growth % 1 ? 2 : 0)}`} />
        <Readout label="Deepest branch" value={w.maxDepth ? `${w.maxDepth} saved` : "none"} />
        <Readout label="Figure" value={`${num(Math.round(w.bounds.x1 - w.bounds.x0))} × ${num(Math.round(w.bounds.y1 - w.bounds.y0))} steps`} />
      </div>

      <Hint>Press Draw to watch the turtle read the string, or slide the Turtle to any symbol. Change the angle away from the grammar&apos;s own and the same string draws a different figure.</Hint>
    </div>
  );
}
