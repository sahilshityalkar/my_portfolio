import type { Tokens } from "@/lab/kit";
import { INTERVAL, LANES, STEPS, stepSeconds, swingDelay, type Note, type Pattern } from "./engine";

export type View = {
  playing: boolean;
  /** The audio clock now, and where the bar it is in began. Both 0 while stopped. */
  now: number;
  barStart: number;
  tempo: number;
  swing: number;
  lookahead: number;
  pattern: Pattern;
  queue: Note[];
  wakes: number[];
  stalls: { from: number; to: number }[];
  /** Reduced motion: the playhead moves a step at a time instead of gliding. */
  reduced: boolean;
};

/** Rows of the drawing for a canvas `h` CSS pixels tall: the lanes take whatever height is spare. */
function layout(h: number) {
  const timerH = 16;
  const timerTop = h - timerH - 8;
  const lanesTop = 40;
  const lanesBottom = timerTop - 22;
  return { titleY: 14, labelY: 31, lanesTop, laneH: (lanesBottom - lanesTop) / LANES.length, beatY: timerTop - 7, timerTop, timerH };
}

const ms = (s: number) => Math.round(s * 1000);

/** One bar on the audio clock: the notes where they will sound, the playhead, the lookahead window and the timer's wakes. */
export function drawTimeline(ctx: CanvasRenderingContext2D, w: number, h: number, t: Tokens, v: View) {
  const L = layout(h);
  const pad = { l: w < 420 ? 46 : 52, r: 12 };
  const pw = w - pad.l - pad.r;
  const sixteenth = stepSeconds(v.tempo);
  const bar = STEPS * sixteenth;
  const delay = swingDelay(v.tempo, v.swing);
  const stepW = pw / STEPS;
  const X = (sec: number) => pad.l + (sec / bar) * pw;
  const lanesBottom = L.lanesTop + LANES.length * L.laneH;
  const bottom = L.timerTop + L.timerH;
  const offset = (s: number) => s * sixteenth + (s % 2 ? delay : 0);

  ctx.font = `10px ${t.mono}`;
  ctx.lineWidth = 1;
  ctx.textBaseline = "alphabetic";

  // title
  ctx.fillStyle = t.ink;
  ctx.textAlign = "left";
  ctx.fillText(w < 360 ? "ONE BAR, AUDIO CLOCK" : "ONE BAR ON THE AUDIO CLOCK", pad.l, L.titleY);
  ctx.fillStyle = t.ink3;
  ctx.textAlign = "right";
  ctx.fillText(`${v.tempo} BPM · ${(bar).toFixed(3)} S`, w - pad.r, L.titleY);

  // where in the bar the audio clock is
  let phase = v.playing ? Math.min(bar, Math.max(0, v.now - v.barStart)) : 0;
  if (v.reduced && v.playing) {
    let s = STEPS - 1;
    while (s > 0 && offset(s) > phase) s--;
    phase = offset(s);
  }

  // the lookahead window, wrapped into the start of the bar when it runs past the end
  const win = Math.min(v.lookahead, bar);
  ctx.fillStyle = t.markSoft;
  const a = phase;
  const b = phase + win;
  ctx.fillRect(X(a), L.lanesTop, X(Math.min(b, bar)) - X(a), bottom - L.lanesTop);
  if (b > bar) ctx.fillRect(X(0), L.lanesTop, X(b - bar) - X(0), bottom - L.lanesTop);

  // the straight grid: sixteenths in hairline, beats stronger
  for (let i = 0; i <= STEPS; i++) {
    const x = Math.round(X(i * sixteenth)) + 0.5;
    ctx.strokeStyle = i % 4 === 0 ? t.ruleStrong : t.rule;
    ctx.beginPath();
    ctx.moveTo(x, L.lanesTop);
    ctx.lineTo(x, lanesBottom);
    ctx.stroke();
  }
  // lanes
  ctx.strokeStyle = t.rule;
  for (let i = 0; i <= LANES.length; i++) {
    const y = L.lanesTop + i * L.laneH + 0.5;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(pad.l + pw, y);
    ctx.stroke();
  }
  ctx.textAlign = "right";
  ctx.fillStyle = t.ink3;
  LANES.forEach((name, i) => ctx.fillText(name.toUpperCase(), pad.l - 8, L.lanesTop + i * L.laneH + L.laneH / 2 + 3.5));

  // the latest note handed over for each step, if it belongs to this bar or the next
  const latest = new Map<number, Note>();
  for (const n of v.queue) if (n.straight >= v.barStart - 1e-6) latest.set(n.step, n);

  const q = Math.max(5, Math.floor(Math.min(12, stepW * 0.6, L.laneH * 0.5)));
  for (let s = 0; s < STEPS; s++) {
    const e = v.playing ? latest.get(s) : undefined;
    const x = Math.round(X(offset(s)));
    for (let lane = 0; lane < LANES.length; lane++) {
      const y = Math.round(L.lanesTop + lane * L.laneH + (L.laneH - q) / 2);
      if (e && e.lanes.includes(lane)) {
        const sounded = e.at <= v.now;
        ctx.fillStyle = sounded && e.straight < v.barStart + bar ? t.ink : t.mark;
        ctx.fillRect(x, y, q, q);
        if (e.late > 0 && e.straight < v.barStart + bar) {
          // a late note: drawn where it was due, with a tail to where it really started
          const x2 = Math.round(X(offset(s) + e.late));
          ctx.strokeStyle = t.mark;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(x + q, y + q / 2);
          ctx.lineTo(x2 + q, y + q / 2);
          ctx.moveTo(x2 + q, y);
          ctx.lineTo(x2 + q, y + q);
          ctx.stroke();
          ctx.lineWidth = 1;
        }
      } else if (v.pattern[lane]?.[s]) {
        ctx.strokeStyle = t.ink2;
        ctx.strokeRect(x + 0.5, y + 0.5, q - 1, q - 1);
      }
    }
  }

  // the bar line and the swing: each odd sixteenth pushed back from its place on the grid
  ctx.strokeStyle = t.ruleStrong;
  ctx.beginPath();
  ctx.moveTo(pad.l, lanesBottom + 0.5);
  ctx.lineTo(pad.l + pw, lanesBottom + 0.5);
  ctx.stroke();
  if (delay > 0.0005) {
    ctx.strokeStyle = t.mark;
    ctx.lineWidth = 1.5;
    for (let s = 1; s < STEPS; s += 2) {
      const x1 = X(s * sixteenth);
      const x2 = X(s * sixteenth + delay);
      const y = lanesBottom + 5;
      ctx.beginPath();
      ctx.moveTo(x1, y);
      ctx.lineTo(x2, y);
      ctx.moveTo(x1, y - 3);
      ctx.lineTo(x1, y + 3);
      ctx.moveTo(x2, y - 3);
      ctx.lineTo(x2, y + 3);
      ctx.stroke();
    }
    ctx.lineWidth = 1;
  }
  ctx.textAlign = "left";
  ctx.fillStyle = t.ink3;
  for (let beat = 0; beat < 4; beat++) ctx.fillText(String(beat + 1), X(beat * 4 * sixteenth) + 3, L.beatY);
  const swingLabel = delay > 0.0005 ? `SWING +${ms(delay)} MS` : "STRAIGHT";
  ctx.fillStyle = t.mark;
  const sx = X(sixteenth) + 12;
  if (sx + ctx.measureText(swingLabel).width < X(4 * sixteenth) - 4) ctx.fillText(swingLabel, sx, L.beatY);

  // the timer's wakes in this bar
  ctx.fillStyle = t.ink3;
  ctx.textAlign = "right";
  ctx.fillText("TIMER", pad.l - 8, L.timerTop + L.timerH / 2 + 3.5);
  ctx.strokeStyle = t.rule;
  ctx.beginPath();
  ctx.moveTo(pad.l, bottom + 0.5);
  ctx.lineTo(pad.l + pw, bottom + 0.5);
  ctx.stroke();
  if (v.playing) {
    // with reduced motion the lane fills in a step at a time, with the playhead
    const until = v.reduced ? v.barStart + phase : v.now;
    ctx.strokeStyle = t.ink2;
    ctx.beginPath();
    for (const wk of v.wakes) {
      if (wk < v.barStart || wk > until) continue;
      const x = Math.round(X(wk - v.barStart)) + 0.5;
      ctx.moveTo(x, L.timerTop + 3);
      ctx.lineTo(x, bottom);
    }
    ctx.stroke();
    // stalls: the main thread was busy, so no wake could happen
    for (const st of v.stalls) {
      if (st.to < v.barStart || st.from > until) continue;
      const x1 = Math.round(X(Math.max(0, st.from - v.barStart)));
      const x2 = Math.round(X(Math.min(bar, st.to - v.barStart)));
      ctx.strokeStyle = t.mark;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x1, L.timerTop + 8);
      ctx.lineTo(x2, L.timerTop + 8);
      ctx.moveTo(x1, L.timerTop + 4);
      ctx.lineTo(x1, L.timerTop + 12);
      ctx.moveTo(x2, L.timerTop + 4);
      ctx.lineTo(x2, L.timerTop + 12);
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.textAlign = "left";
      const label = `STALL ${ms(st.to - st.from)} MS`;
      const lw = ctx.measureText(label).width;
      const lx = Math.min(x2 + 4, w - pad.r - lw - 2);
      // a paper ground, so the label reads over the wake ticks
      ctx.fillStyle = t.paper2;
      ctx.fillRect(lx - 2, L.timerTop + 2, lw + 4, 12);
      ctx.fillStyle = t.mark;
      ctx.fillText(label, lx, L.timerTop + 11.5);
    }
  } else {
    ctx.textAlign = "left";
    ctx.fillText(`WAKES EVERY ${ms(INTERVAL)} MS WHILE PLAYING`, pad.l + 4, L.timerTop + L.timerH / 2 + 3.5);
  }

  // the playhead, and the window's size
  const px = Math.round(X(phase)) + 0.5;
  ctx.strokeStyle = t.mark;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(px, L.lanesTop - 4);
  ctx.lineTo(px, bottom);
  ctx.stroke();
  ctx.lineWidth = 1;
  const label = `LOOKAHEAD ${ms(v.lookahead)} MS`;
  ctx.fillStyle = t.mark;
  ctx.textAlign = "left";
  const lw = ctx.measureText(label).width;
  ctx.fillText(label, Math.min(px + 4, w - pad.r - lw), L.labelY);
}
