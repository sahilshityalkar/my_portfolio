/**
 * ReplyAI's decisions as one drawing: where a complaint comes in, what checks
 * it, what drafts the replies and who lets them out. Each part carries the
 * number of the decision it answers on the case page (1 voice, 2 safety,
 * 3 approval, 4 channels), and hovering either one marks the other
 * (globals.css, `.decisions-scope`). Drawn from the public repository, not
 * from a screenshot; deterministic, so the server renders it whole.
 */
import { CodeFocus } from "@/components/CodeFocus";

const INK = "var(--ink)";
const MARK = "var(--mark)";
const RULE = "var(--rule-strong)";
const MONO = {
  fontFamily: "var(--mono)",
  fontSize: 11,
  letterSpacing: "0.06em",
} as const;

function Callout({ n, x, y }: { n: number; x: number; y: number }) {
  return (
    <g data-callout-target={n} className="decision-callout">
      <circle cx={x} cy={y} r="12" />
      <text
        x={x}
        y={y + 4}
        textAnchor="middle"
        style={{ ...MONO, fontSize: 12, letterSpacing: 0 }}
      >
        {n}
      </text>
    </g>
  );
}

function Arrow({
  d,
  label,
  lx,
  ly,
  dashed,
  head = "decisions-head",
}: {
  d: string;
  label?: string;
  lx?: number;
  ly?: number;
  dashed?: boolean;
  /** each drawing carries its own arrowhead: a hidden one's would not draw */
  head?: string;
}) {
  return (
    <g>
      <path
        d={d}
        fill="none"
        stroke={INK}
        strokeWidth="1.25"
        markerEnd={`url(#${head})`}
        strokeDasharray={dashed ? "4 4" : undefined}
      />
      {label ? (
        <text
          x={lx}
          y={ly}
          fill={INK}
          opacity="0.65"
          style={MONO}
          textAnchor="middle"
        >
          {label}
        </text>
      ) : null}
    </g>
  );
}

const bars = (x: number, y: number, rows: number[], gap = 12) =>
  rows.map((w, i) => (
    <rect
      key={i}
      x={x}
      y={y + i * gap}
      width={w}
      height="4"
      rx="2"
      fill={INK}
      opacity="0.25"
    />
  ));

export function DecisionsPlate({ caption }: { caption: string }) {
  return (
    <>
      <figure className="relative border border-rule bg-paper-2">
        <figcaption className="t-meta flex flex-wrap justify-between gap-x-4 border-b border-rule px-3 py-2 text-ink-2 sm:absolute sm:left-3 sm:top-3 sm:border-0 sm:p-0">
          <span>{caption}</span>
        </figcaption>
        {/* below 700px the same flow is drawn top to bottom, so every step
            and the send arrow fit the screen at a readable size */}
        <Vertical />
        <div
          className="decisions-scroll hidden overflow-x-auto min-[700px]:block"
          tabIndex={0}
          role="region"
          aria-label="The decisions drawing"
          data-label="The decisions drawing"
        >
          <svg
            viewBox="0 0 760 400"
            className="block h-auto w-full min-w-[620px]"
            role="img"
            aria-label="ReplyAI's flow: email and WhatsApp complaints arrive through authenticated webhooks (4), a safety check sends risky ones to a person (2), the rest get three drafts in the brand's voice, drawing on the business's own data (1), and an approval inbox lets a person send them (3)."
          >
            <defs>
              <marker
                id="decisions-head"
                viewBox="0 0 8 8"
                refX="7"
                refY="4"
                markerWidth="8"
                markerHeight="8"
                orient="auto-start-reverse"
              >
                <path d="M0 0 L8 4 L0 8 z" fill={INK} />
              </marker>
            </defs>
            <g stroke={RULE} strokeWidth="1" opacity="0.3">
              {Array.from({ length: 20 }, (_, i) => (
                <line key={`v${i}`} x1={i * 40} y1="0" x2={i * 40} y2="400" />
              ))}
              {Array.from({ length: 11 }, (_, i) => (
                <line key={`h${i}`} x1="0" y1={i * 40} x2="760" y2={i * 40} />
              ))}
            </g>

            {/* 4: where support happens */}
            <g data-callout-target={4} className="decision-part">
              <rect
                x="28"
                y="120"
                width="128"
                height="104"
                fill="var(--paper)"
                stroke={INK}
              />
              <text x="40" y="112" fill={INK} style={MONO}>
                CHANNELS
              </text>
              <text x="42" y="156" fill={INK} style={MONO}>
                EMAIL
              </text>
              <text x="42" y="196" fill={INK} style={MONO}>
                WHATSAPP
              </text>
              <text
                x="28"
                y="246"
                fill={INK}
                opacity="0.65"
                style={{ ...MONO, fontSize: 10 }}
              >
                AUTHENTICATED WEBHOOKS
              </text>
            </g>
            <Arrow d="M156 172 H200" />

            {/* 2: say nothing it shouldn't */}
            <g data-callout-target={2} className="decision-part">
              <path
                d="M250 124 L298 172 L250 220 L202 172 Z"
                fill="var(--paper)"
                stroke={INK}
              />
              <text x="250" y="176" textAnchor="middle" fill={INK} style={MONO}>
                SAFETY
              </text>
              <rect
                x="196"
                y="304"
                width="108"
                height="40"
                fill="none"
                stroke={MARK}
                strokeWidth="1.5"
              />
              <text
                x="250"
                y="328"
                textAnchor="middle"
                fill={MARK}
                style={MONO}
              >
                A PERSON
              </text>
            </g>
            <Arrow d="M250 220 V298" label="RISKY" lx={282} ly={264} />
            <Arrow d="M298 172 H346" label="SAFE" lx={322} ly={162} />

            {/* 1: sound like the business */}
            <g data-callout-target={1} className="decision-part">
              <rect
                x="350"
                y="112"
                width="168"
                height="120"
                fill="var(--paper)"
                stroke={INK}
              />
              <text x="362" y="104" fill={INK} style={MONO}>
                BRAND VOICE
              </text>
              <text x="362" y="138" fill={INK} style={MONO}>
                DRAFTS × 3
              </text>
              {[0, 1, 2].map((k) => (
                <g key={k}>
                  <rect
                    x="362"
                    y={152 + k * 24}
                    width="144"
                    height="18"
                    fill="none"
                    stroke={RULE}
                  />
                  {bars(368, 159 + k * 24, [k === 1 ? 96 : 120], 0)}
                </g>
              ))}
              <rect
                x="366"
                y="304"
                width="136"
                height="40"
                fill="none"
                stroke={INK}
                strokeDasharray="4 4"
              />
              <text x="434" y="328" textAnchor="middle" fill={INK} style={MONO}>
                BUSINESS DATA
              </text>
            </g>
            <Arrow d="M434 304 V238" dashed />

            <Arrow d="M518 172 H566" />

            {/* 3: a person approves first */}
            <g data-callout-target={3} className="decision-part">
              <rect
                x="570"
                y="120"
                width="132"
                height="104"
                fill="var(--paper)"
                stroke={INK}
              />
              <text x="582" y="112" fill={INK} style={MONO}>
                APPROVAL
              </text>
              {[0, 1, 2].map((k) => (
                <g key={k}>
                  <rect
                    x="582"
                    y={138 + k * 26}
                    width="12"
                    height="12"
                    fill={k === 0 ? MARK : "none"}
                    stroke={k === 0 ? MARK : INK}
                  />
                  {bars(602, 142 + k * 26, [k === 2 ? 60 : 86], 0)}
                </g>
              ))}
            </g>
            <Arrow d="M702 172 H744" label="SEND" lx={722} ly={162} />

            <Callout n={4} x={28} y={120} />
            <Callout n={2} x={250} y={124} />
            <Callout n={1} x={350} y={112} />
            <Callout n={3} x={570} y={120} />

            <g stroke={MARK} strokeWidth="1" opacity="0.8">
              {Array.from({ length: 51 }, (_, i) => (
                <line
                  key={i}
                  x1={i * 15}
                  y1="400"
                  x2={i * 15}
                  y2={i % 4 ? 395 : 388}
                />
              ))}
            </g>
          </svg>
        </div>
      </figure>
      {/* the scroller is a tab stop only while it scrolls */}
      <CodeFocus selector=".decisions-scroll" />
    </>
  );
}

const V = "decisions-head-v";

/** The flow top to bottom, for a phone: the same parts, numbers and words. */
function Vertical() {
  return (
    <svg
      viewBox="0 0 360 600"
      className="block h-auto w-full min-[700px]:hidden"
      role="img"
      aria-label="ReplyAI's flow: email and WhatsApp complaints arrive through authenticated webhooks (4), a safety check sends risky ones to a person (2), the rest get three drafts in the brand's voice, drawing on the business's own data (1), and an approval inbox lets a person send them (3)."
    >
      <defs>
        <marker id={V} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path d="M0 0 L8 4 L0 8 z" fill={INK} />
        </marker>
      </defs>
      <g stroke={RULE} strokeWidth="1" opacity="0.3">
        {Array.from({ length: 10 }, (_, i) => (
          <line key={`v${i}`} x1={i * 40} y1="0" x2={i * 40} y2="600" />
        ))}
        {Array.from({ length: 16 }, (_, i) => (
          <line key={`h${i}`} x1="0" y1={i * 40} x2="360" y2={i * 40} />
        ))}
      </g>

      {/* 4: where support happens */}
      <g data-callout-target={4} className="decision-part">
        <rect x="40" y="40" width="150" height="76" fill="var(--paper)" stroke={INK} />
        <text x="58" y="34" fill={INK} style={MONO}>
          CHANNELS
        </text>
        <text x="54" y="72" fill={INK} style={MONO}>
          EMAIL
        </text>
        <text x="54" y="100" fill={INK} style={MONO}>
          WHATSAPP
        </text>
        <text x="126" y="144" fill={INK} opacity="0.65" style={{ ...MONO, fontSize: 10 }}>
          AUTHENTICATED WEBHOOKS
        </text>
      </g>
      <Arrow head={V} d="M115 116 V158" />

      {/* 2: say nothing it shouldn't */}
      <g data-callout-target={2} className="decision-part">
        <path d="M115 164 L163 212 L115 260 L67 212 Z" fill="var(--paper)" stroke={INK} />
        <text x="115" y="216" textAnchor="middle" fill={INK} style={MONO}>
          SAFETY
        </text>
        <rect x="236" y="192" width="104" height="40" fill="none" stroke={MARK} strokeWidth="1.5" />
        <text x="288" y="216" textAnchor="middle" fill={MARK} style={MONO}>
          A PERSON
        </text>
      </g>
      <Arrow head={V} d="M163 212 H230" label="RISKY" lx={198} ly={202} />
      <Arrow head={V} d="M115 260 V306" label="SAFE" lx={142} ly={288} />

      {/* 1: sound like the business */}
      <g data-callout-target={1} className="decision-part">
        <rect x="40" y="312" width="168" height="112" fill="var(--paper)" stroke={INK} />
        <text x="58" y="336" fill={INK} style={MONO}>
          BRAND VOICE
        </text>
        <text x="196" y="336" textAnchor="end" fill={INK} opacity="0.65" style={{ ...MONO, fontSize: 10 }}>
          × 3
        </text>
        {[0, 1, 2].map((k) => (
          <g key={k}>
            <rect x="52" y={348 + k * 24} width="144" height="18" fill="none" stroke={RULE} />
            {bars(58, 355 + k * 24, [k === 1 ? 96 : 120], 0)}
          </g>
        ))}
        <rect x="236" y="344" width="104" height="48" fill="none" stroke={INK} strokeDasharray="4 4" />
        <text x="288" y="364" textAnchor="middle" fill={INK} style={{ ...MONO, fontSize: 10 }}>
          BUSINESS
        </text>
        <text x="288" y="380" textAnchor="middle" fill={INK} style={{ ...MONO, fontSize: 10 }}>
          DATA
        </text>
      </g>
      <Arrow head={V} d="M236 368 H214" dashed />
      <Arrow head={V} d="M124 424 V470" />

      {/* 3: a person approves first */}
      <g data-callout-target={3} className="decision-part">
        <rect x="40" y="476" width="168" height="96" fill="var(--paper)" stroke={INK} />
        <text x="58" y="500" fill={INK} style={MONO}>
          APPROVAL
        </text>
        {[0, 1, 2].map((k) => (
          <g key={k}>
            <rect x="52" y={512 + k * 18} width="12" height="12" fill={k === 0 ? MARK : "none"} stroke={k === 0 ? MARK : INK} />
            {bars(72, 516 + k * 18, [k === 2 ? 70 : 110], 0)}
          </g>
        ))}
      </g>
      <Arrow head={V} d="M208 524 H264" label="SEND" lx={236} ly={514} />

      <Callout n={4} x={40} y={40} />
      <Callout n={2} x={67} y={212} />
      <Callout n={1} x={40} y={312} />
      <Callout n={3} x={40} y={476} />
    </svg>
  );
}
