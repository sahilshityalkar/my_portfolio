"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { clamp, useCanvasSize, useFrame, useReducedMotion, useTokens } from "@/lab/kit";
import { Button, Controls, Hint, Readout, Slider } from "@/lab/ui";
import { counts, penAt, trace, wheelAt } from "./gears";

/** Seconds for one lap of the ring: slower for short curves, faster for long ones. */
const lapSeconds = (laps: number) => clamp(12 / laps, 0.25, 2.4);
const fmtLaps = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2));

export default function Build() {
  const [R, setR] = useState(96);
  const [r, setr] = useState(60);
  const [pen, setPen] = useState(75);
  const [gears, setGears] = useState(true);
  /** How far the wheel's centre has gone round the ring, in radians. */
  const [t, setT] = useState(0);
  const [running, setRunning] = useState(true);
  const tokens = useTokens();
  const reduced = useReducedMotion();
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvas);

  const g = useMemo(() => ({ R, r, d: pen / 100 }), [R, r, pen]);
  const c = useMemo(() => counts(g), [g]);
  const curve = useMemo(() => trace(g, c.laps), [g, c.laps]);
  const T = curve.T;
  // with reduced motion the curve is shown finished instead of drawing itself
  const shown = running && reduced ? T : Math.min(t, T);
  const lap = shown / (2 * Math.PI);

  const restart = () => {
    setT(0);
    setRunning(true);
  };
  const ring = (v: number) => {
    setR(v);
    if (r >= v) setr(v - 1);
    restart();
  };
  const wheel = (v: number) => {
    setr(Math.min(v, R - 1));
    restart();
  };
  const hole = (v: number) => {
    setPen(v);
    restart();
  };

  useFrame(
    (dt) => {
      const nt = t + ((2 * Math.PI) / lapSeconds(c.laps)) * dt;
      if (nt >= T) {
        setT(T);
        setRunning(false);
        return false;
      }
      setT(nt);
    },
    running && !reduced,
    canvas,
  );

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens) return;
    const { w, h, dpr } = size;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const k = (Math.min(w, h - 44) / 2 - 18) / R; // pixels per tooth of radius
    const ox = w / 2;
    const oy = 22 + (h - 44) / 2;
    // the ring's tooth 0 at the top: turn the page a quarter
    const X = (x: number, y: number) => ox + y * k;
    const Y = (x: number) => oy - x * k;
    const tick = clamp(k * 2.2, 2.5, 6);

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const { pts, n } = curve;
    const upto = Math.floor((shown / T) * n);
    const path = (from: number, to: number) => {
      ctx.beginPath();
      ctx.moveTo(X(pts[from * 2]!, pts[from * 2 + 1]!), Y(pts[from * 2]!));
      for (let i = from + 1; i <= to; i++) ctx.lineTo(X(pts[i * 2]!, pts[i * 2 + 1]!), Y(pts[i * 2]!));
    };
    // the whole curve, faint, then the part drawn so far in ink
    if (upto < n) {
      ctx.strokeStyle = tokens.rule;
      ctx.lineWidth = 1;
      path(upto, n);
      ctx.stroke();
    }
    const tip = penAt(g, shown);
    ctx.strokeStyle = tokens.ink;
    // a curve of many laps packs its lines close: a finer pen keeps them apart
    ctx.lineWidth = clamp(1.25 - (c.laps - 8) * 0.015, 0.6, 1.25);
    path(0, upto);
    ctx.lineTo(X(tip.x, tip.y), Y(tip.x));
    ctx.stroke();

    // the ring, its teeth pointing in, tooth 0 in the pencil colour
    ctx.lineWidth = 1;
    ctx.strokeStyle = tokens.ruleStrong;
    ctx.beginPath();
    ctx.arc(ox, oy, R * k, 0, Math.PI * 2);
    ctx.stroke();
    if (gears) {
      ctx.beginPath();
      for (let i = 0; i < R; i++) {
        const a = (2 * Math.PI * i) / R;
        const cx = Math.cos(a);
        const cy = Math.sin(a);
        ctx.moveTo(X(cx * R, cy * R), Y(cx * R));
        ctx.lineTo(X(cx * (R - tick / k), cy * (R - tick / k)), Y(cx * (R - tick / k)));
      }
      ctx.stroke();
    }
    ctx.strokeStyle = tokens.mark;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(X(R + 4 / k, 0), Y(R + 4 / k));
    ctx.lineTo(X(R - (tick + 3) / k, 0), Y(R - (tick + 3) / k));
    ctx.stroke();

    // the centre
    ctx.strokeStyle = tokens.ink3;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ox - 5, oy);
    ctx.lineTo(ox + 5, oy);
    ctx.moveTo(ox, oy - 5);
    ctx.lineTo(ox, oy + 5);
    ctx.stroke();

    // where each lap ends: the wheel's centre is back at the top, and the pen
    // has stepped round the pen hole's circle about that centre
    ctx.font = `10px ${tokens.mono}`;
    ctx.textAlign = "center";
    const done = Math.floor(lap + 1e-9);
    const labelled: [number, number][] = [];
    for (let j = 0; j <= Math.min(done, c.laps); j++) {
      const p = penAt(g, 2 * Math.PI * j);
      const px = X(p.x, p.y);
      const py = Y(p.x);
      ctx.fillStyle = j === 0 ? tokens.paper2 : tokens.ink;
      ctx.strokeStyle = tokens.ink;
      ctx.beginPath();
      ctx.arc(px, py, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (j === c.laps && j > 0) continue; // the last lap ends on the start
      if (c.laps > 12 && j > 2) continue; // many laps: number the first few, so the direction reads, and dot the rest
      // the dots lie on the pen's circle round the wheel's starting centre: label them outward from it
      const sx = X(R - r, 0);
      const sy = Y(R - r);
      // with the pen at the centre every lap ends on the same spot: label it above
      const ang = Math.hypot(px - sx, py - sy) < 4 ? -Math.PI / 2 : Math.atan2(py - sy, px - sx);
      const off = 11;
      const lx = px + Math.cos(ang) * off;
      const ly = py + Math.sin(ang) * off;
      // a small pen hole puts the lap ends close together: number only those with room
      if (labelled.some(([ax, ay]) => Math.hypot(ax - lx, ay - ly) < 13)) continue;
      labelled.push([lx, ly]);
      ctx.fillStyle = tokens.ink2;
      ctx.fillText(String(j), lx, ly + 3.5);
    }

    if (gears) {
      // the wheel at its place, turned by its own angle, tooth 0 marked
      const { cx, cy, phi } = wheelAt(g, shown);
      const wx = X(cx, cy);
      const wy = Y(cx);
      ctx.strokeStyle = tokens.ink2;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(wx, wy, r * k, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      // tooth 0 starts at the contact point, facing the ring's tooth 0
      for (let i = 0; i < r; i++) {
        const a = phi + (2 * Math.PI * i) / r;
        const ex = Math.cos(a);
        const ey = Math.sin(a);
        ctx.moveTo(X(cx + ex * r, cy + ey * r), Y(cx + ex * r));
        ctx.lineTo(X(cx + ex * (r + tick / k), cy + ey * (r + tick / k)), Y(cx + ex * (r + tick / k)));
      }
      ctx.stroke();
      ctx.strokeStyle = tokens.mark;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(X(cx + Math.cos(phi) * (r - 3 / k), cy + Math.sin(phi) * (r - 3 / k)), Y(cx + Math.cos(phi) * (r - 3 / k)));
      ctx.lineTo(X(cx + Math.cos(phi) * (r + (tick + 2) / k), cy + Math.sin(phi) * (r + (tick + 2) / k)), Y(cx + Math.cos(phi) * (r + (tick + 2) / k)));
      ctx.stroke();
      // the arm from the wheel's centre to the pen
      ctx.strokeStyle = tokens.ink3;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.lineTo(X(tip.x, tip.y), Y(tip.x));
      ctx.stroke();
      ctx.fillStyle = tokens.ink3;
      ctx.beginPath();
      ctx.arc(wx, wy, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = tokens.mark;
    ctx.beginPath();
    ctx.arc(X(tip.x, tip.y), Y(tip.x), 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.textAlign = "left";
    ctx.fillStyle = tokens.ink2;
    ctx.fillText(`RING ${R} · WHEEL ${r} · PEN ${pen}%`, 12, 18);
    ctx.textAlign = "right";
    ctx.fillText(`LAP ${Math.min(c.laps, Math.floor(lap) + (shown < T ? 1 : 0))} OF ${c.laps}`, w - 12, h - 12);
  }, [size, tokens, curve, shown, T, g, c, lap, R, r, pen, gears]);

  const ended = shown >= T - 1e-9;
  const f = (v: number) => v.toLocaleString("en-GB");

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div className="grid lg:grid-cols-[minmax(0,1fr)_18rem]">
          <canvas
            ref={canvas}
            className="block h-[clamp(21rem,64vw,38rem)] w-full"
            role="img"
            aria-label={`A wheel of ${r} teeth rolling inside a ring of ${R} teeth, pen at ${pen} percent of the wheel's radius. The curve has ${c.points} points and closes after ${c.laps} ${c.laps === 1 ? "lap" : "laps"}; ${fmtLaps(Math.round(lap * 100) / 100)} laps drawn so far.`}
          />
          <div className="space-y-5 border-t border-rule px-4 py-4 lg:border-l lg:border-t-0">
            <div>
              <p className="t-meta text-ink-3">Euclid: gcd({R}, {r})</p>
              <ol className="t-mono mt-2 space-y-1 tabular-nums text-ink-2">
                {c.steps.map((s, i) => (
                  <li key={i}>
                    {s.a} = {s.q} × {s.b} + <span className={s.r === 0 ? "text-ink-3" : "text-ink"}>{s.r}</span>
                  </li>
                ))}
              </ol>
              <p className="t-mono mt-2 text-ink">
                gcd = <span className="text-mark">{c.gcd}</span>
              </p>
            </div>
            <div>
              <p className="t-meta text-ink-3">What it decides</p>
              <ul className="t-mono mt-2 space-y-1 tabular-nums text-ink-2">
                <li>
                  laps = {r} / {c.gcd} = <span className="text-ink">{c.laps}</span>
                </li>
                <li>
                  points = {R} / {c.gcd} = <span className="text-ink">{c.points}</span>
                </li>
                <li>
                  turns = ({R} - {r}) / {c.gcd} = <span className="text-ink">{c.spins}</span>
                </li>
              </ul>
              <p className="t-meta mt-3 text-ink-3">
                After each lap the wheel is back at the top of the ring, but it {R % r === 0 ? "has made whole turns only" : `is ${(R % r) / c.gcd}/${c.laps} of a turn out of step`}. It takes {c.laps} {c.laps === 1 ? "lap" : "laps"} for that remainder to come round to a whole turn.
              </p>
            </div>
          </div>
        </div>
        <figcaption className="t-meta flex flex-wrap gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-ink-3">
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-[1.5px] w-5 bg-ink" />
            Drawn
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-[2px] w-5 bg-rule" />
            Still to draw
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block size-2.5 rounded-full border border-ink bg-ink" />
            End of each lap, numbered
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-2.5 w-[1.5px] bg-mark" />
            Tooth 0 of ring and wheel
          </span>
        </figcaption>
      </figure>

      <Controls label="Spirograph">
        <Slider label="Ring teeth" value={R} min={24} max={150} onChange={ring} />
        <Slider label="Wheel teeth" value={r} min={8} max={R - 1} onChange={wheel} />
        <Slider label="Pen hole" value={pen} min={0} max={100} onChange={hole} format={(v) => `${v}%`} />
        <Slider
          label="Laps drawn"
          value={Math.round(lap * 100) / 100}
          min={0}
          max={c.laps}
          step={0.01}
          onChange={(v) => {
            setRunning(false);
            setT(v * 2 * Math.PI);
          }}
          format={(v) => `${fmtLaps(v)} / ${c.laps}`}
          width="w-48"
        />
        {!reduced ? (
          <Button pressed={running} onClick={() => (running ? setRunning(false) : ended ? restart() : setRunning(true))}>
            {running ? "Pause" : ended ? "Draw again" : "Draw"}
          </Button>
        ) : null}
        <Button
          onClick={() => {
            setT(T);
            setRunning(false);
          }}
          disabled={ended}
        >
          Finish
        </Button>
        <Button pressed={gears} onClick={() => setGears((v) => !v)}>
          Show gears
        </Button>
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
        <Readout label="Greatest common divisor" value={c.gcd} />
        <Readout label="Laps to close" value={c.laps} />
        <Readout label="Points" value={c.points} />
        <Readout label="Wheel turns" value={c.spins} />
        <Readout label="Teeth rolled" value={f(c.teeth)} />
      </div>

      <Hint>Change the teeth and the curve starts again. Try a wheel that shares no factor with the ring, such as 96 and 49: the gcd is 1 and the pen needs 49 laps.</Hint>
    </div>
  );
}
