/**
 * Sample drawings for the four tab panels: one small house drawn as a plan,
 * a section, an elevation and a floor build-up. Every dimension written on a
 * drawing is computed from the constants below, at 20 viewBox units a metre.
 */

const M = 20; // viewBox units per metre
const W = 8.4; // frontage, m
const D = 6.0; // depth, m
const EAVES = 3.0; // m above finished floor
const RIDGE = 5.4;

const m = (v: number) => `${v.toFixed(1)} M`;

const text = "fill-ink-3 font-mono text-[9px] uppercase";
const ink = "fill-none stroke-ink";
const thin = "fill-none stroke-ink-3";

/** A horizontal dimension line with end ticks and its label centred above it. */
function DimH({ x1, x2, y, label }: { x1: number; x2: number; y: number; label: string }) {
  return (
    <g>
      <line x1={x1} y1={y} x2={x2} y2={y} className={thin} strokeWidth={0.75} />
      <line x1={x1 - 3} y1={y + 3} x2={x1 + 3} y2={y - 3} className={thin} strokeWidth={0.75} />
      <line x1={x2 - 3} y1={y + 3} x2={x2 + 3} y2={y - 3} className={thin} strokeWidth={0.75} />
      <text x={(x1 + x2) / 2} y={y - 4} textAnchor="middle" className={text}>
        {label}
      </text>
    </g>
  );
}

/** A vertical dimension line; the label sits beside it. */
function DimV({ x, y1, y2, label, side = 1 }: { x: number; y1: number; y2: number; label: string; side?: 1 | -1 }) {
  return (
    <g>
      <line x1={x} y1={y1} x2={x} y2={y2} className={thin} strokeWidth={0.75} />
      <line x1={x - 3} y1={y1 + 3} x2={x + 3} y2={y1 - 3} className={thin} strokeWidth={0.75} />
      <line x1={x - 3} y1={y2 + 3} x2={x + 3} y2={y2 - 3} className={thin} strokeWidth={0.75} />
      <text x={x + side * 5} y={(y1 + y2) / 2 + 3} textAnchor={side > 0 ? "start" : "end"} className={text}>
        {label}
      </text>
    </g>
  );
}

function Plan() {
  const x0 = 150 - (W * M) / 2;
  const y0 = 18;
  const w = W * M;
  const d = D * M;
  const t = 4; // wall thickness drawn
  const door = { x: x0 + 1.4 * M, w: 0.9 * M };
  const part = x0 + 5.0 * M; // the partition, 5.0 m from the left wall
  return (
    <>
      <rect x={x0} y={y0} width={w} height={d} className={ink} strokeWidth={1.25} />
      <rect x={x0 + t} y={y0 + t} width={w - 2 * t} height={d - 2 * t} className={ink} strokeWidth={0.75} />
      {/* partition with a doorway */}
      <line x1={part} y1={y0 + t} x2={part} y2={y0 + d * 0.45} className={ink} strokeWidth={1} />
      <line x1={part} y1={y0 + d * 0.45 + 0.9 * M} x2={part} y2={y0 + d - t} className={ink} strokeWidth={1} />
      {/* the front door: an opening in the bottom wall and its swing */}
      <rect x={door.x} y={y0 + d - t - 0.5} width={door.w} height={t + 1} className="fill-paper stroke-none" />
      <line x1={door.x} y1={y0 + d - t} x2={door.x} y2={y0 + d - t - door.w} className={ink} strokeWidth={0.75} />
      <path d={`M ${door.x} ${y0 + d - t - door.w} A ${door.w} ${door.w} 0 0 1 ${door.x + door.w} ${y0 + d - t}`} className={thin} strokeWidth={0.75} strokeDasharray="2 2" />
      {/* windows: three thin lines across the wall */}
      {[x0 + 3.2 * M, x0 + 6.2 * M].map((x) => (
        <g key={x}>
          <rect x={x} y={y0 - 0.5} width={1.4 * M} height={t + 1} className="fill-paper stroke-none" />
          {[0, t / 2, t].map((o) => (
            <line key={o} x1={x} y1={y0 + o} x2={x + 1.4 * M} y2={y0 + o} className={ink} strokeWidth={0.5} />
          ))}
        </g>
      ))}
      <text x={x0 + 2.5 * M} y={y0 + d / 2} textAnchor="middle" className={text}>
        Living
      </text>
      <text x={(part + x0 + w) / 2} y={y0 + d / 2} textAnchor="middle" className={text}>
        Kitchen
      </text>
      <DimH x1={x0} x2={x0 + w} y={y0 + d + 18} label={m(W)} />
      <DimV x={x0 + w + 14} y1={y0} y2={y0 + d} label={m(D)} />
    </>
  );
}

function Section() {
  const g = 150; // ground line
  const x0 = 150 - (D * M) / 2;
  const x1 = x0 + D * M;
  const eave = g - EAVES * M;
  const ridge = g - RIDGE * M;
  const over = 10;
  const slope = (ridge - eave) / (150 - x0);
  return (
    <>
      <line x1={44} y1={g} x2={x1 + 12} y2={g} className={ink} strokeWidth={1.25} />
      {Array.from({ length: 17 }, (_, i) => (
        <line key={i} x1={52 + i * 10} y1={g + 1} x2={46 + i * 10} y2={g + 7} className={thin} strokeWidth={0.5} />
      ))}
      <rect x={x0} y={eave} width={4} height={g - eave} className={ink} strokeWidth={1} />
      <rect x={x1 - 4} y={eave} width={4} height={g - eave} className={ink} strokeWidth={1} />
      <line x1={x0} y1={eave} x2={x1} y2={eave} className={ink} strokeWidth={0.75} />
      <polyline points={`${x0 - over},${eave - slope * over} 150,${ridge} ${x1 + over},${eave - slope * over}`} className={ink} strokeWidth={1.25} />
      {/* levels */}
      {[
        [ridge, `RIDGE +${RIDGE.toFixed(1)}`],
        [eave, `EAVES +${EAVES.toFixed(1)}`],
        [g, "FFL 0.0"],
      ].map(([y, label]) => (
        <g key={label}>
          <line x1={x1 + 16} y1={y as number} x2={x1 + 26} y2={y as number} className={thin} strokeWidth={0.75} />
          <text x={x1 + 29} y={(y as number) + 3} className={text}>
            {label}
          </text>
        </g>
      ))}
      <DimV x={x0 - 26} y1={ridge} y2={g} label={m(RIDGE)} side={-1} />
      <DimH x1={x0} x2={x1} y={g + 22} label={m(D)} />
    </>
  );
}

function Elevation() {
  const g = 142;
  const x0 = 150 - (W * M) / 2;
  const x1 = x0 + W * M;
  const eave = g - EAVES * M;
  const ridge = g - RIDGE * M;
  return (
    <>
      <line x1={20} y1={g} x2={280} y2={g} className={ink} strokeWidth={1.25} />
      <rect x={x0} y={eave} width={x1 - x0} height={g - eave} className={ink} strokeWidth={1} />
      {/* from the eaves side a gable roof reads as a band from eaves to ridge */}
      <rect x={x0 - 8} y={ridge} width={x1 - x0 + 16} height={eave - ridge} className={ink} strokeWidth={1.25} />
      {Array.from({ length: 6 }, (_, i) => (
        <line key={i} x1={x0 - 8} y1={ridge + ((i + 1) * (eave - ridge)) / 7} x2={x1 + 8} y2={ridge + ((i + 1) * (eave - ridge)) / 7} className={thin} strokeWidth={0.5} />
      ))}
      <rect x={x0 + 1.4 * M} y={g - 2.1 * M} width={0.9 * M} height={2.1 * M} className={ink} strokeWidth={0.75} />
      {[x0 + 3.2 * M, x0 + 6.2 * M].map((x) => (
        <g key={x}>
          <rect x={x} y={g - 2.2 * M} width={1.4 * M} height={1.2 * M} className={ink} strokeWidth={0.75} />
          <line x1={x + 0.7 * M} y1={g - 2.2 * M} x2={x + 0.7 * M} y2={g - 1.0 * M} className={ink} strokeWidth={0.5} />
        </g>
      ))}
      <DimH x1={x0} x2={x1} y={g + 16} label={m(W)} />
      <DimV x={x1 + 22} y1={eave} y2={g} label={m(EAVES)} />
    </>
  );
}

/** The floor build-up, top to bottom, in millimetres. */
export const LAYERS = [
  { name: "Oak boards", mm: 20 },
  { name: "Screed", mm: 65 },
  { name: "Insulation", mm: 100 },
  { name: "Concrete slab", mm: 150 },
  { name: "Sand blinding", mm: 50 },
];
const TOTAL = LAYERS.reduce((s, l) => s + l.mm, 0);

function Detail({ uid }: { uid: string }) {
  const k = 0.34; // viewBox units per mm
  const xL = 46;
  const xR = 190;
  const tops = LAYERS.map((_, i) => 12 + LAYERS.slice(0, i).reduce((s, l) => s + l.mm * k, 0));
  const bands = LAYERS.map((l, i) => ({ ...l, y: tops[i]!, h: l.mm * k }));
  const bottom = 12 + TOTAL * k;
  return (
    <>
      <defs>
        <clipPath id={`${uid}-slab`}>
          <rect x={xL} y={bands[3]!.y} width={xR - xL} height={bands[3]!.h} />
        </clipPath>
      </defs>
      {bands.map((b) => (
        <rect key={b.name} x={xL} y={b.y} width={xR - xL} height={b.h} className={ink} strokeWidth={0.75} />
      ))}
      {/* insulation: a zigzag; slab: diagonal hatch */}
      <polyline
        points={Array.from({ length: 25 }, (_, i) => `${xL + i * 6},${i % 2 ? bands[2]!.y + 3 : bands[2]!.y + bands[2]!.h - 3}`).join(" ")}
        className={thin}
        strokeWidth={0.6}
      />
      <g clipPath={`url(#${uid}-slab)`}>
        {Array.from({ length: 24 }, (_, i) => (
          <line key={i} x1={xL + i * 8 - 60} y1={bands[3]!.y + bands[3]!.h} x2={xL + i * 8} y2={bands[3]!.y} className={thin} strokeWidth={0.5} />
        ))}
      </g>
      {/* chain dimension on the left, names on the right */}
      <line x1={xL - 14} y1={bands[0]!.y} x2={xL - 14} y2={bottom} className={thin} strokeWidth={0.75} />
      {[...bands.map((b) => b.y), bottom].map((by) => (
        <line key={by} x1={xL - 17} y1={by + 3} x2={xL - 11} y2={by - 3} className={thin} strokeWidth={0.75} />
      ))}
      {bands.map((b, i) => {
        const cy = b.y + b.h / 2;
        // the thin top layer's label sits a little lower so it clears the next one
        const ty = i === 0 ? cy + 1 : cy + 3;
        return (
          <g key={b.name}>
            <text x={xL - 20} y={ty} textAnchor="end" className={text}>
              {b.mm}
            </text>
            <line x1={xR} y1={cy} x2={xR + 10} y2={cy} className={thin} strokeWidth={0.5} />
            <text x={xR + 14} y={ty} className={text}>
              {b.name}
            </text>
          </g>
        );
      })}
      <text x={xL} y={bottom + 12} className={text}>
        {`Overall ${TOTAL} mm`}
      </text>
    </>
  );
}

type Draw = (p: { uid: string }) => React.JSX.Element;

export const PANELS: readonly { name: string; short: string; caption: string; Draw: Draw }[] = [
  { name: "Plan", short: "Plan", caption: `Ground floor plan, ${W.toFixed(1)} by ${D.toFixed(1)} metres`, Draw: Plan },
  { name: "Section", short: "Sect", caption: `Cross section, eaves at ${EAVES.toFixed(1)} and ridge at ${RIDGE.toFixed(1)} metres`, Draw: Section },
  { name: "Elevation", short: "Elev", caption: `Front elevation, ${W.toFixed(1)} metres wide`, Draw: Elevation },
  { name: "Detail", short: "Det", caption: `Ground floor build-up, ${TOTAL} millimetres overall`, Draw: Detail },
];
