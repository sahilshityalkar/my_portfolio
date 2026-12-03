"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { clamp, useCanvasSize, useTokens, type CanvasSize } from "@/lab/kit";
import { Button, Controls, Hint, Readout } from "@/lab/ui";

/** screen = world × k + t, the same k on both axes. */
type View = { k: number; tx: number; ty: number };
type Pt = { x: number; y: number };
/** One zoom step, kept so its arithmetic can be shown. */
type Step = { p: Pt; k: number; k2: number; t: Pt; t2: Pt; how: string };

const KMIN = 0.01;
const KMAX = 200000;
const KEY_ZOOM = 1.25;
const PAN = 40;

/**
 * Sample drawing: squares of side 1000, 100, 10, 1, 0.1 and 0.01 world
 * units, each set inside the one before, so there is always something
 * smaller to zoom into.
 */
const SQUARES = (() => {
  const out: { x: number; y: number; s: number }[] = [];
  let x = 0;
  let y = 0;
  let s = 1000;
  for (let n = 0; n < 6; n++) {
    out.push({ x, y, s });
    x += s * 0.62;
    y += s * 0.56;
    s /= 10;
  }
  return out;
})();

const fit = (size: CanvasSize): View => {
  const k = (Math.min(size.w, size.h) * 0.78) / 1000;
  return { k, tx: size.w / 2 - 500 * k, ty: size.h / 2 - 500 * k };
};

/** Zoom by f about the screen point p: the world point under p stays under p. */
function zoomAt(v: View, p: Pt, f: number): View {
  const k2 = clamp(v.k * f, KMIN, KMAX);
  const r = k2 / v.k;
  return { k: k2, tx: p.x - (p.x - v.tx) * r, ty: p.y - (p.y - v.ty) * r };
}

/**
 * The first square the view is not inside, when none of it is on screen: the
 * way back after a pan or a zoom into empty board. Null while it is in view.
 */
function lostSquare(v: View, w: number, h: number) {
  const x0 = -v.tx / v.k;
  const y0 = -v.ty / v.k;
  const x1 = (w - v.tx) / v.k;
  const y1 = (h - v.ty) / v.k;
  const q = SQUARES.find(
    (q) => !(q.x <= x0 && q.y <= y0 && q.x + q.s >= x1 && q.y + q.s >= y1),
  );
  if (!q) return null;
  const meets = q.x < x1 && q.y < y1 && q.x + q.s > x0 && q.y + q.s > y0;
  if (meets) return null;
  const cx = (q.x + q.s / 2) * v.k + v.tx;
  const cy = (q.y + q.s / 2) * v.k + v.ty;
  const dir = [
    cy < 0 ? "up" : cy > h ? "down" : "",
    cx < 0 ? "left" : cx > w ? "right" : "",
  ]
    .filter(Boolean)
    .join(" and ");
  return { q, cx, cy, dir };
}

const toWorld = (v: View, p: Pt): Pt => ({
  x: (p.x - v.tx) / v.k,
  y: (p.y - v.ty) / v.k,
});
/** Decimals that keep a world coordinate meaningful at this scale: about a tenth of a pixel. */
const places = (k: number) => clamp(Math.ceil(Math.log10(k)) + 1, 0, 6);
const num = (v: number, d: number) => {
  const s = v.toFixed(d);
  return /^-0\.?0*$/.test(s) ? s.slice(1) : s;
};
const kStr = (k: number) => String(Number(k.toPrecision(4)));
/** The side of a square as written on it. */
const side = (s: number) => String(Number(s.toPrecision(3)));

export default function Build() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const size = useCanvasSize(canvas);
  const tokens = useTokens();
  const descId = useId();

  /** Null until the visitor moves the view: then the fitted view follows the canvas size. */
  const [user, setUser] = useState<View | null>(null);
  const [last, setLast] = useState<Step | null>(null);
  const [hover, setHover] = useState<Pt | null>(null);
  /** Spoken after a key or button press only; a drag would flood a live region. */
  const [said, setSaid] = useState("");
  // memoised so a pointer move over the untouched board does not redraw it
  const fitted = useMemo(() => (size ? fit(size) : null), [size]);
  const view: View | null = user ?? fitted;

  // handlers can run several times between renders: they read and write this
  const cur = useRef<View | null>(null);
  useEffect(() => {
    cur.current = view;
  });
  const pointers = useRef(new Map<number, Pt>());
  const lastScroll = useRef(-Infinity);

  const commit = (v: View) => {
    cur.current = v;
    setUser(v);
  };
  const zoom = (p: Pt, f: number, how: string) => {
    const v = cur.current;
    if (!v) return;
    const n = zoomAt(v, p, f);
    if (n.k === v.k) return;
    setLast({
      p,
      k: v.k,
      k2: n.k,
      t: { x: v.tx, y: v.ty },
      t2: { x: n.tx, y: n.ty },
      how,
    });
    commit(n);
  };
  const pan = (dx: number, dy: number) => {
    const v = cur.current;
    if (v) commit({ ...v, tx: v.tx + dx, ty: v.ty + dy });
  };
  const centre = (): Pt => ({ x: (size?.w ?? 0) / 2, y: (size?.h ?? 0) / 2 });
  const announce = () => {
    const v = cur.current;
    if (!v || !size) return;
    const c = toWorld(v, centre());
    const dd = places(v.k);
    setSaid(`Scale ${kStr(v.k)}, centre at ${num(c.x, dd)}, ${num(c.y, dd)}`);
  };
  const reset = () => {
    cur.current = size ? fit(size) : null;
    setUser(null);
    setLast(null);
  };

  // the wheel: a listener that may cancel (React's onWheel is passive)
  const zoomRef = useRef(zoom);
  useEffect(() => {
    zoomRef.current = zoom;
  });
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const onScroll = () => (lastScroll.current = performance.now());
    const onWheel = (e: WheelEvent) => {
      // a page scroll that carries the canvas under a resting pointer keeps scrolling the page
      if (!e.ctrlKey && performance.now() - lastScroll.current < 400) return;
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 800 : 1;
      const dy = clamp(e.deltaY * unit, -240, 240);
      // a trackpad pinch arrives as a wheel event with ctrlKey and small deltas
      const f = Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.002));
      const r = el.getBoundingClientRect();
      zoomRef.current(
        { x: e.clientX - r.left, y: e.clientY - r.top },
        f,
        e.ctrlKey ? "Pinch" : "Wheel",
      );
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.removeEventListener("scroll", onScroll);
      el.removeEventListener("wheel", onWheel);
    };
  }, []);

  const local = (e: PointerEvent<HTMLCanvasElement>): Pt => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, local(e));
  };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const p = local(e);
    setHover(p);
    const ps = pointers.current;
    const prev = ps.get(e.pointerId);
    if (!prev) return;
    if (ps.size === 1) {
      ps.set(e.pointerId, p);
      pan(p.x - prev.x, p.y - prev.y);
      return;
    }
    // two fingers: the midpoint pans, the change in their distance zooms about it
    const [a, b] = [...ps.values()];
    if (!a || !b) return;
    const before = {
      m: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      d: Math.hypot(a.x - b.x, a.y - b.y),
    };
    ps.set(e.pointerId, p);
    const [a2, b2] = [...ps.values()];
    if (!a2 || !b2) return;
    const m = { x: (a2.x + b2.x) / 2, y: (a2.y + b2.y) / 2 };
    const d = Math.hypot(a2.x - b2.x, a2.y - b2.y);
    pan(m.x - before.m.x, m.y - before.m.y);
    if (before.d > 0) zoom(m, d / before.d, "Pinch");
  };
  const onUp = (e: PointerEvent<HTMLCanvasElement>) => {
    pointers.current.delete(e.pointerId);
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? PAN * 4 : PAN;
    const keys: Record<string, () => void> = {
      ArrowLeft: () => pan(step, 0),
      ArrowRight: () => pan(-step, 0),
      ArrowUp: () => pan(0, step),
      ArrowDown: () => pan(0, -step),
      "+": () => zoom(centre(), KEY_ZOOM, "Key +"),
      "=": () => zoom(centre(), KEY_ZOOM, "Key +"),
      "-": () => zoom(centre(), 1 / KEY_ZOOM, "Key -"),
      _: () => zoom(centre(), 1 / KEY_ZOOM, "Key -"),
      "0": reset,
    };
    const act = keys[e.key];
    if (!act || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    act();
    announce();
  };

  // the drawing
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size || !tokens || !view) return;
    const { w, h, dpr } = size;
    const { k, tx, ty } = view;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const X = (x: number) => x * k + tx;
    const Y = (y: number) => y * k + ty;
    const wx0 = -tx / k;
    const wx1 = (w - tx) / k;
    const wy0 = -ty / k;
    const wy1 = (h - ty) / k;

    // the grid: the finest power of ten at least 8 px apart, and every tenth line heavier
    const g = 10 ** Math.ceil(Math.log10(8 / k));
    const major = g * 10;
    const fade = clamp((g * k - 8) / 40, 0, 1);
    const lines = (step: number, skipMajor: boolean) => {
      ctx.beginPath();
      for (let i = Math.ceil(wx0 / step); i <= Math.floor(wx1 / step); i++) {
        if (skipMajor && i % 10 === 0) continue;
        const x = Math.round(X(i * step)) + 0.5;
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let i = Math.ceil(wy0 / step); i <= Math.floor(wy1 / step); i++) {
        if (skipMajor && i % 10 === 0) continue;
        const y = Math.round(Y(i * step)) + 0.5;
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();
    };
    ctx.lineWidth = 1;
    ctx.strokeStyle = tokens.rule;
    ctx.globalAlpha = 0.25 + 0.75 * fade;
    lines(g, true);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = tokens.ruleStrong;
    lines(major, false);
    // the axes through the origin
    ctx.strokeStyle = tokens.ink3;
    ctx.beginPath();
    const ox = Math.round(X(0)) + 0.5;
    const oy = Math.round(Y(0)) + 0.5;
    ctx.moveTo(ox, 0);
    ctx.lineTo(ox, h);
    ctx.moveTo(0, oy);
    ctx.lineTo(w, oy);
    ctx.stroke();

    // grid labels on the top and left edges, in world units
    const dec = Math.max(0, -Math.floor(Math.log10(major) + 1e-9));
    ctx.font = `10px ${tokens.mono}`;
    ctx.fillStyle = tokens.ink3;
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    for (let i = Math.ceil(wx0 / major); i <= Math.floor(wx1 / major); i++) {
      const x = Math.round(X(i * major));
      if (x > 34) ctx.fillText(num(i * major, dec), x + 3, 12);
    }
    for (let i = Math.ceil(wy0 / major); i <= Math.floor(wy1 / major); i++) {
      const y = Math.round(Y(i * major));
      if (y > 46 && y < h - 30) ctx.fillText(num(i * major, dec), 4, y - 3);
    }

    // the squares; each is labelled once it is big enough to hold its label
    let deepest = -1;
    const around: string[] = [];
    SQUARES.forEach((q, n) => {
      const sx = X(q.x);
      const sy = Y(q.y);
      const ss = q.s * k;
      if (ss < 0.75 || sx > w || sy > h || sx + ss < 0 || sy + ss < 0) return;
      ctx.strokeStyle = tokens.ink;
      ctx.lineWidth = n === 0 ? 1.5 : 1.25;
      ctx.strokeRect(sx, sy, ss, ss);
      if (ss >= 70) {
        deepest = n;
        // a square whose corner is in view is labelled there; one the view sits inside goes in the breadcrumb
        if (sx >= 0 && sy >= 14) {
          ctx.fillStyle = tokens.ink;
          ctx.fillText(`SIDE ${side(q.s)}`, sx + 6, sy + 16);
        } else if (sx < 6 && sy < 30 && sx + ss > 160 && sy + ss > 34)
          around.push(side(q.s));
      }
    });
    if (around.length) {
      const label = `INSIDE SIDE ${around.join(" · ")}`;
      ctx.fillStyle = tokens.paper2;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(2, 18, ctx.measureText(label).width + 8, 16);
      ctx.globalAlpha = 1;
      ctx.fillStyle = tokens.ink;
      ctx.fillText(label, 6, 30);
    }
    // point the way to the next square while it is still too small to read
    const next = SQUARES[deepest + 1];
    if (deepest >= 0 && next && next.s * k < 70) {
      const cx = X(next.x + next.s / 2);
      const cy = Y(next.y + next.s / 2);
      if (cx > 0 && cx < w && cy > 0 && cy < h) {
        const r = Math.max(9, (next.s * k) / 2 + 6);
        ctx.strokeStyle = tokens.mark;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = tokens.mark;
        const right = cx < w - 150;
        ctx.textAlign = right ? "left" : "right";
        ctx.fillText(
          `SIDE ${side(next.s)} · ZOOM HERE`,
          cx + (right ? r + 6 : -r - 6),
          cy + 3,
        );
        ctx.textAlign = "left";
      }
    }

    // the way back, when the drawing is entirely off screen
    const lost = lostSquare(view, w, h);
    if (lost) {
      const ex = clamp(lost.cx, 14, w - 14);
      const ey = clamp(lost.cy, 46, h - 40);
      const a = Math.atan2(lost.cy - ey, lost.cx - ex);
      const ux = Math.cos(a);
      const uy = Math.sin(a);
      ctx.strokeStyle = tokens.mark;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(ex - ux * 18, ey - uy * 18);
      ctx.lineTo(ex, ey);
      ctx.moveTo(ex - ux * 6 - uy * 4, ey - uy * 6 + ux * 4);
      ctx.lineTo(ex, ey);
      ctx.lineTo(ex - ux * 6 + uy * 4, ey - uy * 6 - ux * 4);
      ctx.stroke();
      ctx.fillStyle = tokens.mark;
      ctx.textAlign = ux > 0.5 ? "right" : ux < -0.5 ? "left" : "center";
      ctx.fillText(
        `SIDE ${side(lost.q.s)} THIS WAY`,
        ex - ux * 24,
        ey - uy * 24 + (uy < -0.5 ? 10 : uy > 0.5 ? -4 : 3),
      );
      ctx.textAlign = "left";
    }

    // the world point the last zoom held still
    if (last) {
      const wp = toWorld({ k: last.k, tx: last.t.x, ty: last.t.y }, last.p);
      const px = X(wp.x);
      const py = Y(wp.y);
      ctx.strokeStyle = tokens.mark;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px - 7, py);
      ctx.lineTo(px + 7, py);
      ctx.moveTo(px, py - 7);
      ctx.lineTo(px, py + 7);
      ctx.stroke();
      ctx.fillStyle = tokens.mark;
      ctx.fillText("w", px + 6, py - 6);
    }

    // scale bar: a 1, 2 or 5 times a power of ten that is 60 to 150 px long
    const target = 100 / k;
    const p10 = 10 ** Math.floor(Math.log10(target));
    const L = [1, 2, 5, 10]
      .map((m) => m * p10)
      .reduce((a, b) =>
        Math.abs(b * k - 100) < Math.abs(a * k - 100) ? b : a,
      );
    const bx = 12;
    const by = h - 14;
    const bl = L * k;
    ctx.fillStyle = tokens.paper2;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(bx - 6, by - 20, bl + 12, 28);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = tokens.ink;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(bx, by - 4);
    ctx.lineTo(bx, by);
    ctx.lineTo(bx + bl, by);
    ctx.lineTo(bx + bl, by - 4);
    ctx.stroke();
    ctx.fillStyle = tokens.ink;
    ctx.fillText(`${side(L)} UNITS`, bx, by - 8);
  }, [size, tokens, view, last]);

  // what the numbers say
  const d = view ? places(view.k) : 0;
  const pointerWorld = view && hover ? toWorld(view, hover) : null;
  // the arithmetic of the last zoom, or of one press of + about the centre if there has been none
  const shown: Step | null =
    last ??
    (view && size
      ? (() => {
          const p = { x: size.w / 2, y: size.h / 2 };
          const n = zoomAt(view, p, KEY_ZOOM);
          return {
            p,
            k: view.k,
            k2: n.k,
            t: { x: view.tx, y: view.ty },
            t2: { x: n.tx, y: n.ty },
            how: "Preview of one press of +",
          };
        })()
      : null);
  const sw = shown
    ? toWorld({ k: shown.k, tx: shown.t.x, ty: shown.t.y }, shown.p)
    : null;
  const sw2 = shown
    ? toWorld({ k: shown.k2, tx: shown.t2.x, ty: shown.t2.y }, shown.p)
    : null;
  const sd = shown ? places(shown.k2) : 0;
  const visible =
    view && size
      ? SQUARES.filter(
          (q) =>
            q.s * view.k >= 70 &&
            q.x * view.k + view.tx < size.w &&
            q.y * view.k + view.ty < size.h &&
            (q.x + q.s) * view.k + view.tx > 0 &&
            (q.y + q.s) * view.k + view.ty > 0,
        )
      : [];
  const describe =
    view && size
      ? `Scale ${kStr(view.k)} pixels per unit. World x from ${num(-view.tx / view.k, d)} to ${num((size.w - view.tx) / view.k, d)}, y from ${num(-view.ty / view.k, d)} to ${num((size.h - view.ty) / view.k, d)}. ${
          visible.length
            ? `Labelled squares in view: side ${visible.map((q) => side(q.s)).join(", ")}.`
            : "No square is large enough to label."
        }${(() => {
          const lost = lostSquare(view, size.w, size.h);
          return lost
            ? ` The square of side ${side(lost.q.s)} is off screen, ${lost.dir}.`
            : "";
        })()}`
      : "Measuring the canvas.";

  return (
    <div className="space-y-8">
      <figure className="border border-rule bg-paper-2">
        <div
          ref={stage}
          tabIndex={0}
          role="application"
          aria-roledescription="zoomable canvas"
          aria-label="Pan and zoom. Arrow keys pan, plus and minus zoom about the centre, 0 resets."
          aria-describedby={descId}
          onKeyDown={onKey}
          className="relative outline-offset-[-3px]"
        >
          <canvas
            ref={canvas}
            role="img"
            aria-label={describe}
            className="block h-[clamp(20rem,52vw,34rem)] w-full cursor-grab touch-none active:cursor-grabbing"
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onPointerLeave={() => setHover(null)}
          />
          <p id={descId} className="sr-only">
            {describe}
          </p>
          <p className="sr-only" aria-live="polite">
            {said}
          </p>
        </div>
        <div className="border-t border-rule px-4 py-3 sm:px-6">
          <p className="t-meta text-ink-3">Transform, screen = world × k + t</p>
          <p className="t-mono mt-1 break-all text-ink">
            {view ? (
              <>
                matrix(<span className="text-mark">{kStr(view.k)}</span>, 0, 0,{" "}
                <span className="text-mark">{kStr(view.k)}</span>,{" "}
                {num(view.tx, 1)}, {num(view.ty, 1)})
              </>
            ) : (
              "measuring"
            )}
          </p>
        </div>
        <figcaption className="t-meta border-t border-rule px-4 py-3 text-ink-3 sm:px-6">
          Sample drawing · squares of side 1000 down to 0.01 world units, each
          inside the last · y grows downward, as on screen
        </figcaption>
      </figure>

      <Controls label="View">
        <Button
          onClick={() => {
            zoom(centre(), KEY_ZOOM, "Button +");
            announce();
          }}
          label="Zoom in"
        >
          Zoom in +
        </Button>
        <Button
          onClick={() => {
            zoom(centre(), 1 / KEY_ZOOM, "Button -");
            announce();
          }}
          label="Zoom out"
        >
          Zoom out -
        </Button>
        <Button onClick={reset}>Reset view</Button>
      </Controls>

      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Readout
          label="Scale k · px per unit"
          value={view ? kStr(view.k) : "·"}
        />
        <Readout
          label="Zoom against start"
          value={view && size ? `${kStr(view.k / fit(size).k)}×` : "·"}
        />
        <Readout
          label="Pointer · screen"
          value={
            hover
              ? `${Math.round(hover.x)}, ${Math.round(hover.y)}`
              : "off the canvas"
          }
        />
        <Readout
          label="Pointer · world"
          value={
            pointerWorld
              ? `${num(pointerWorld.x, d)}, ${num(pointerWorld.y, d)}`
              : "off the canvas"
          }
        />
      </div>

      {shown && sw && sw2 ? (
        <section
          aria-label="Zoom about a point"
          className="border-t border-rule pt-5"
        >
          <h3 className="t-meta text-ink-3">
            Zoom about a point · <span className="text-ink">{shown.how}</span>
          </h3>
          <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 font-mono text-[12px] tabular-nums text-ink-2">
            <dt className="text-ink-3">p</dt>
            <dd className="min-w-0 break-words">
              ({num(shown.p.x, 1)}, {num(shown.p.y, 1)}){" "}
              <span className="text-ink-3">the focus, in screen px</span>
            </dd>
            <dt className="text-ink-3">w</dt>
            <dd className="min-w-0 break-words">
              (p - t) / k = ({num(sw.x, sd)}, {num(sw.y, sd)}){" "}
              <span className="text-ink-3">the world point under p</span>
            </dd>
            <dt className="text-ink-3">k&apos;</dt>
            <dd className="min-w-0 break-words">
              k × {kStr(shown.k2 / shown.k)} = {kStr(shown.k)} ×{" "}
              {kStr(shown.k2 / shown.k)} ={" "}
              <span className="text-mark">{kStr(shown.k2)}</span>
            </dd>
            <dt className="text-ink-3">t&apos;</dt>
            <dd className="min-w-0 break-words">
              p - w × k&apos; = ({num(shown.t2.x, 1)}, {num(shown.t2.y, 1)}){" "}
              <span className="text-ink-3">
                from ({num(shown.t.x, 1)}, {num(shown.t.y, 1)})
              </span>
            </dd>
            <dt className="text-ink-3">check</dt>
            <dd className="min-w-0 break-words">
              (p - t&apos;) / k&apos; = ({num(sw2.x, sd)}, {num(sw2.y, sd)}){" "}
              <span className="text-mark">
                {Math.abs(sw2.x - sw.x) * shown.k2 < 0.01 &&
                Math.abs(sw2.y - sw.y) * shown.k2 < 0.01
                  ? "same point"
                  : "moved"}
              </span>
            </dd>
          </dl>
        </section>
      ) : null}

      <Hint>
        Drag to pan · wheel or pinch zooms toward the pointer · keys: arrows
        pan, Shift for more, + and - zoom about the centre, 0 resets
      </Hint>
    </div>
  );
}
