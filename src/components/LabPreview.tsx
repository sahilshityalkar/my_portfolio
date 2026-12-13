import type { Experiment } from "@/content/types";

/**
 * Still sketches of each lab experiment, drawn in the site's drafting
 * vocabulary. They react to the card's hover (`group`) and are computed at
 * render time, so the server ships plain SVG and no media.
 */
const INK = "var(--ink)";
const MARK = "var(--mark)";
const RULE = "var(--rule-strong)";
const MONO = { fontFamily: "var(--mono)", fontSize: 9, letterSpacing: "0.06em" } as const;

const path = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");

/** A grid seen through a lens: r → r·(1 + ½(1 − r²)), 1.5× at the centre, seamless at the rim. */
function Glass() {
  const C = { x: 150, y: 112 };
  const R = 70;
  const bend = (x: number, y: number): [number, number] => {
    const dx = (x - C.x) / R;
    const dy = (y - C.y) / R;
    const r2 = dx * dx + dy * dy;
    if (r2 >= 1) return [x, y];
    const s = 1 + 0.5 * (1 - r2);
    return [C.x + (x - C.x) * s, C.y + (y - C.y) * s];
  };
  const xs = Array.from({ length: 16 }, (_, i) => i * 20);
  const ys = Array.from({ length: 12 }, (_, i) => i * 20);
  const fine = Array.from({ length: 121 }, (_, i) => i * 2.5);
  return (
    <g>
      <g stroke={RULE} fill="none" strokeWidth="0.75" opacity="0.6">
        {xs.map((x) => <path key={`v${x}`} d={path(fine.slice(0, 91).map((y) => bend(x, y)))} />)}
        {ys.map((y) => <path key={`h${y}`} d={path(fine.map((x) => bend(x, y)))} />)}
      </g>
      <g className="origin-center transition-transform duration-1000 ease-(--ease-out) [transform-box:fill-box] group-hover:scale-110">
        <circle cx={C.x} cy={C.y} r={R} fill="none" stroke={INK} />
        <circle cx={C.x - 26} cy={C.y - 28} r="4" fill={MARK} opacity="0.85" />
      </g>
    </g>
  );
}

/** One damped spring, plotted over time: x(t) = e^(−ζωt)·cos(ωd·t). */
function Spring() {
  const pts: [number, number][] = [];
  for (let i = 0; i <= 240; i++) {
    const t = i / 240;
    const v = Math.exp(-4.2 * t) * Math.cos(t * 16);
    pts.push([30 + t * 250, 112 - v * 72]);
  }
  return (
    <g>
      <g stroke={RULE} strokeWidth="0.75">
        <line x1="30" y1="112" x2="285" y2="112" />
        <line x1="30" y1="30" x2="30" y2="195" />
        {Array.from({ length: 11 }, (_, i) => (
          <line key={i} x1={30 + i * 25} y1="112" x2={30 + i * 25} y2={i % 5 ? 116 : 120} />
        ))}
      </g>
      <path d={path(pts)} fill="none" stroke={INK} strokeWidth="1.25" pathLength={1} className="lab-draw" />
      <g style={MONO}>
        <text x="36" y="34" fill={MARK}>k 170 · c 19</text>
        <text x="285" y="128" textAnchor="end" fill={INK} opacity="0.6">t →</text>
        <text x="285" y="190" textAnchor="end" fill={INK} opacity="0.6">30 · 60 · 144 Hz</text>
      </g>
    </g>
  );
}

/** A page's construction drawing: boxes, a dimension, and type on its metrics. */
function Blueprint() {
  return (
    <g>
      <g stroke={MARK} fill="none" strokeDasharray="4 3">
        <rect x="34" y="34" width="232" height="72" />
        <rect x="34" y="122" width="108" height="70" />
        <rect x="158" y="122" width="108" height="70" />
      </g>
      <g stroke={MARK} strokeWidth="0.75" opacity="0.8">
        <line x1="34" y1="57" x2="266" y2="57" strokeDasharray="3 3" />
        <line x1="34" y1="92" x2="266" y2="92" />
      </g>
      <text x="44" y="92" fill="none" stroke={INK} strokeWidth="0.9" style={{ fontFamily: "var(--serif)", fontSize: 50, fontStyle: "italic" }}>
        Aa
      </text>
      <g fill={INK} opacity="0.2">
        {[134, 144, 154, 164].map((y, i) => (
          <rect key={y} x="44" y={y} width={i === 3 ? 48 : 86} height="3" rx="1.5" />
        ))}
        {[134, 144, 154].map((y, i) => (
          <rect key={y} x="168" y={y} width={i === 2 ? 52 : 86} height="3" rx="1.5" />
        ))}
      </g>
      {/* the gap between boxes, redlined; it extends on hover */}
      <g stroke={MARK} className="origin-center transition-transform duration-700 ease-(--ease-out) [transform-box:fill-box] group-hover:scale-y-125">
        <line x1="150" y1="107" x2="150" y2="121" />
        <line x1="146" y1="107" x2="154" y2="107" />
        <line x1="146" y1="121" x2="154" y2="121" />
      </g>
      <g style={MONO} fill={MARK}>
        <text x="158" y="118">16</text>
        <text x="266" y="30" textAnchor="end">232 × 72</text>
        <text x="200" y="89">baseline</text>
      </g>
    </g>
  );
}

/**
 * Three requests on a timeline: sent, applied at the server halfway, answered.
 * The middle one is refused and its change comes back out; the count above
 * already shows the other two.
 */
function Optimistic() {
  const lanes = [
    { y: 112, x0: 40, x1: 250, ok: true },
    { y: 142, x0: 62, x1: 160, ok: false },
    { y: 172, x0: 84, x1: 220, ok: true },
  ];
  return (
    <g>
      <g stroke={RULE} strokeWidth="0.75">
        <line x1="30" y1="195" x2="275" y2="195" />
        {Array.from({ length: 10 }, (_, i) => (
          <line key={i} x1={30 + i * 27} y1="195" x2={30 + i * 27} y2={i % 5 ? 198 : 201} />
        ))}
      </g>
      {lanes.map((l, i) => (
        <g key={i}>
          <path d={`M${l.x0} ${l.y} H${l.x1}`} stroke={l.ok ? INK : MARK} strokeWidth="1.25" pathLength={1} className="lab-draw" fill="none" />
          <circle cx={l.x0} cy={l.y} r="3.5" fill={INK} />
          <line x1={(l.x0 + l.x1) / 2} y1={l.y - 6} x2={(l.x0 + l.x1) / 2} y2={l.y + 6} stroke={l.ok ? INK : MARK} />
          {l.ok ? (
            <circle cx={l.x1} cy={l.y} r="3.5" fill="none" stroke={INK} strokeWidth="1.25" />
          ) : (
            <path d={`M${l.x1 - 4} ${l.y - 4} l8 8 M${l.x1 + 4} ${l.y - 4} l-8 8`} stroke={MARK} strokeWidth="1.5" />
          )}
        </g>
      ))}
      <text x="40" y="78" fill={INK} style={{ fontFamily: "var(--serif)", fontSize: 46 }}>
        5
      </text>
      <g>
        <text x="80" y="74" fill={MARK} style={{ ...MONO, fontSize: 18 }}>1 refused</text>
      </g>
    </g>
  );
}

/** An autocomplete: the input, its listbox, one option active and the count a screen reader is told. */
function Combobox() {
  const options = ["border", "border-block", "border-color", "border-radius", "border-spacing"];
  return (
    <g>
      <rect x="40" y="34" width="220" height="30" fill="none" stroke={INK} />
      <g style={{ ...MONO, fontSize: 16 }}>
        <text x="50" y="54" fill={INK}>bord</text>
        <line x1="93" y1="41" x2="93" y2="58" stroke={MARK} strokeWidth="1.25" className="animate-pulse [animation-iteration-count:3] motion-reduce:animate-none" />
      </g>
      <rect x="40" y="68" width="220" height="118" fill="none" stroke={RULE} />
      {options.map((o, i) => (
        <g key={o}>
          {i === 2 ? <rect x="41" y={70 + i * 23} width="218" height="22" fill={MARK} opacity="0.12" /> : null}
          {i === 2 ? <rect x="41" y={70 + i * 23} width="3" height="22" fill={MARK} /> : null}
          <text x="52" y={85 + i * 23} fill={INK} opacity={i === 2 ? 1 : 0.65} style={{ ...MONO, fontSize: 15 }}>
            <tspan textDecoration="underline">bord</tspan>
            {o.slice(4)}
          </text>
        </g>
      ))}

    </g>
  );
}

/** A long list seen through its viewport: only the rows in view, and a few either side, exist. */
function Virtual() {
  const rows: { y: number; h: number }[] = [];
  let y = 8;
  for (let i = 0; y < 225; i++) {
    const h = [12, 18, 12, 26, 12, 14, 20][i % 7]!;
    rows.push({ y, h });
    y += h + 4;
  }
  const top = 70;
  const bottom = 160;
  return (
    <g>
      {rows.map((r, i) => {
        const live = r.y + r.h > top - 22 && r.y < bottom + 22;
        return live ? (
          <rect key={i} x="96" y={r.y} width={i % 3 ? 120 : 96} height={r.h} fill={INK} opacity={r.y + r.h > top && r.y < bottom ? 0.4 : 0.16} />
        ) : (
          <rect key={i} x="96" y={r.y} width={i % 3 ? 120 : 96} height={r.h} fill="none" stroke={RULE} strokeDasharray="3 3" strokeWidth="1" />
        );
      })}
      <rect x="86" y={top} width="140" height={bottom - top} fill="none" stroke={MARK} strokeWidth="2" />
      <g stroke={MARK} strokeWidth="1.5">
        <line x1="236" y1={top - 22} x2="236" y2={bottom + 22} />
        <line x1="232" y1={top - 22} x2="240" y2={top - 22} />
        <line x1="232" y1={bottom + 22} x2="240" y2={bottom + 22} />
      </g>
      <g>
        <text x="76" y={top + 16} textAnchor="end" fill={MARK} style={{ ...MONO, fontSize: 18 }}>view</text>
      </g>
    </g>
  );
}

export function LabPreview({ kind }: { kind: Experiment["preview"] }) {
  return (
    <svg viewBox="0 0 300 225" className="block size-full" aria-hidden="true">
      {kind === "glass" ? (
        <Glass />
      ) : kind === "spring" ? (
        <Spring />
      ) : kind === "optimistic" ? (
        <Optimistic />
      ) : kind === "combobox" ? (
        <Combobox />
      ) : kind === "virtual" ? (
        <Virtual />
      ) : (
        <Blueprint />
      )}
    </svg>
  );
}
