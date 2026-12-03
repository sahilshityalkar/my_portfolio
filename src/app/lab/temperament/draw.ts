import type { Tokens } from "@/lab/kit";
import type { Beat, Tuning, Voice } from "./tuning";

/** Seconds of beating drawn: one on a narrow stage, where two would crowd the fast rows. */
export const windowFor = (w: number) => (w < 560 ? 1 : 2);
/** Cents either side of equal temperament on the gauges. */
const RANGE = 20;

const TOP = 22;
const GAUGE_ROW = 30;
const GAP = 44;
const BEAT_ROW = 76;
const FOOT = 30;

/** Canvas height for a chord, so the stage fits its rows exactly. */
export const heightFor = (voices: number, beats: number) => TOP + 18 + voices * GAUGE_ROW + GAP + beats * BEAT_ROW + FOOT;

const px = (v: number) => Math.round(v) + 0.5;
const MINUS = "−";
const cents = (c: number) => `${Math.abs(c) < 0.05 ? "" : c < 0 ? MINUS : "+"}${Math.abs(c).toFixed(1)}¢`;

export function draw(ctx: CanvasRenderingContext2D, tk: Tokens, w: number, voices: Voice[], beats: Beat[], tuning: Tuning, now: number | null) {
  const narrow = w < 560;
  const WINDOW = windowFor(w);
  const l = narrow ? 12 : 18;
  const x1 = w - (narrow ? 12 : 18);
  const labelW = narrow ? 70 : 150;
  const valueW = narrow ? 50 : 64;
  ctx.font = `10px ${tk.mono}`;
  ctx.lineWidth = 1;
  ctx.textBaseline = "alphabetic";

  // gauges: each note's just pitch against its equal-tempered one
  ctx.fillStyle = tk.ink;
  ctx.textAlign = "left";
  ctx.fillText(narrow ? "JUST AGAINST EQUAL, CENTS" : "JUST INTONATION AGAINST EQUAL TEMPERAMENT, CENTS", l, 16);
  const g0 = l + labelW;
  const g1 = x1 - valueW;
  const G = (c: number) => g0 + ((c + RANGE) / (2 * RANGE)) * (g1 - g0);
  let y = TOP + 18;
  ctx.fillStyle = tk.ink3;
  ctx.textAlign = "center";
  for (let c = -RANGE; c <= RANGE; c += 10) ctx.fillText(c === 0 ? "0" : `${c < 0 ? MINUS : "+"}${Math.abs(c)}`, G(c), y - 4);
  voices.forEach((v, i) => {
    const cy = y + i * GAUGE_ROW + GAUGE_ROW / 2;
    ctx.fillStyle = tk.ink2;
    ctx.textAlign = "left";
    ctx.fillText(narrow ? `${v.name} ${v.ratio.join(":")}` : `${v.name} · ${v.ratio.join(":")} · ${v.equal.toFixed(1)} HZ`, l, cy + 3.5);
    ctx.strokeStyle = tk.ruleStrong;
    ctx.beginPath();
    ctx.moveTo(g0, px(cy));
    ctx.lineTo(g1, px(cy));
    ctx.stroke();
    for (let c = -RANGE; c <= RANGE; c += 5) {
      ctx.strokeStyle = c % 10 ? tk.rule : tk.ruleStrong;
      ctx.beginPath();
      ctx.moveTo(px(G(c)), cy - (c % 10 ? 3 : 5));
      ctx.lineTo(px(G(c)), cy + (c % 10 ? 3 : 5));
      ctx.stroke();
    }
    // equal temperament sits at 0 by definition; just at its offset, dimensioned
    const ej = G(v.cents);
    const sel = (t: Tuning) => t === tuning;
    ctx.strokeStyle = tk.ink;
    ctx.fillStyle = sel("equal") ? tk.ink : tk.paper2;
    ctx.beginPath();
    ctx.rect(G(0) - 3.5, cy - 7, 7, 14);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = tk.mark;
    ctx.fillStyle = sel("just") ? tk.mark : tk.paper2;
    ctx.beginPath();
    ctx.moveTo(ej, cy - 7);
    ctx.lineTo(ej + 5, cy);
    ctx.lineTo(ej, cy + 7);
    ctx.lineTo(ej - 5, cy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = Math.abs(v.cents) < 0.05 ? tk.ink3 : tk.mark;
    ctx.textAlign = "right";
    ctx.fillText(cents(v.cents), x1, cy + 3.5);
  });
  y += voices.length * GAUGE_ROW + GAP;

  // beats: the two partials that nearly meet, summed, over WINDOW seconds
  ctx.fillStyle = tk.ink;
  ctx.textAlign = "left";
  ctx.fillText(narrow ? `BEATS OVER ${WINDOW} SECOND` : `BEATS: THE TWO NEAREST PARTIALS SUMMED, OVER ${WINDOW} SECONDS`, l, y - 16);
  const b0 = l;
  const b1 = x1;
  const T = (t: number) => b0 + (t / WINDOW) * (b1 - b0);
  // while playing, the window pages through the seconds since the chord began,
  // so the envelope drawn is the one sounding (every partial starts in phase)
  const page = now === null ? 0 : Math.floor(now / WINDOW) * WINDOW;
  beats.forEach((b, i) => {
    const top = y + i * BEAT_ROW;
    const lo = voices[b.lo]!;
    const hi = voices[b.hi]!;
    ctx.fillStyle = tk.ink2;
    ctx.textAlign = "left";
    const head = narrow
      ? `${lo.name} + ${hi.name} · PARTIALS ${b.kLo}, ${b.kHi}`
      : `${lo.name} + ${hi.name} · PARTIAL ${b.kLo} OF ${lo.name} AND ${b.kHi} OF ${hi.name}: ${b[tuning].fLo.toFixed(1)} AND ${b[tuning].fHi.toFixed(1)} HZ IN ${tuning.toUpperCase()}`;
    ctx.fillText(head, b0, top + 10);
    ctx.textAlign = "right";
    ctx.fillStyle = tuning === "equal" ? tk.ink : tk.mark;
    ctx.fillText(`${(tuning === "equal" ? b.equal.rate : b.just.rate).toFixed(2)} /S`, b1, top + 10);

    const mid = top + 16 + (BEAT_ROW - 30) / 2;
    const amp = (BEAT_ROW - 30) / 2;
    const a1 = 1 / b.kLo;
    const a2 = 1 / b.kHi;
    const env = (rate: number, t: number) => Math.sqrt(a1 * a1 + a2 * a2 + 2 * a1 * a2 * Math.cos(2 * Math.PI * rate * t)) / (a1 + a2);
    ctx.strokeStyle = tk.rule;
    ctx.beginPath();
    ctx.moveTo(b0, px(mid));
    ctx.lineTo(b1, px(mid));
    ctx.stroke();
    // the tuning you hear: hatched between its envelopes, like the wave inside them
    const rate = tuning === "equal" ? b.equal.rate : b.just.rate;
    const other = tuning === "equal" ? b.just.rate : b.equal.rate;
    ctx.strokeStyle = tuning === "equal" ? tk.ink3 : tk.mark;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    for (let x = b0; x <= b1; x += 2) {
      const e = env(rate, page + ((x - b0) / (b1 - b0)) * WINDOW) * amp;
      ctx.moveTo(px(x), mid - e);
      ctx.lineTo(px(x), mid + e);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    const outline = (r: number, color: string, dash: number[], width: number) => {
      ctx.strokeStyle = color;
      ctx.setLineDash(dash);
      ctx.lineWidth = width;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        for (let x = b0; x <= b1; x += 1) {
          const yy = mid + s * env(r, page + ((x - b0) / (b1 - b0)) * WINDOW) * amp;
          if (x === b0) ctx.moveTo(x, yy);
          else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.lineWidth = 1;
    };
    outline(other, tk.ink3, [3, 3], 1);
    outline(rate, tuning === "equal" ? tk.ink : tk.mark, [], 1.5);
  });

  // time axis
  const axisY = y + beats.length * BEAT_ROW - 6;
  ctx.strokeStyle = tk.ruleStrong;
  ctx.beginPath();
  ctx.moveTo(b0, px(axisY));
  ctx.lineTo(b1, px(axisY));
  ctx.stroke();
  ctx.fillStyle = tk.ink3;
  for (let t = 0; t <= WINDOW + 1e-9; t += 0.25) {
    const x = px(T(t));
    const major = Math.abs(t - Math.round(t * 2) / 2) < 1e-9;
    ctx.strokeStyle = tk.ruleStrong;
    ctx.beginPath();
    ctx.moveTo(x, axisY);
    ctx.lineTo(x, axisY + (major ? 5 : 3));
    ctx.stroke();
    if (major) {
      ctx.textAlign = t === 0 ? "left" : t === WINDOW ? "right" : "center";
      ctx.fillText(t === WINDOW ? `${t + page} S` : String(t + page), x, axisY + 17);
    }
  }

  // while the chord sounds, where in the window the ear is
  if (now !== null) {
    const x = px(T(now - page));
    ctx.strokeStyle = tk.mark;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, axisY);
    ctx.stroke();
  }
}
