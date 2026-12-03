import type { Tokens } from "@/lab/kit";
import { toStage, type Diagram, type Poly, type Pt } from "./geometry";

export type Scene = {
  seeds: Pt[];
  d: Diagram;
  sel: number;
  /** Clips applied to the selected cell so far (0 to its tested count). */
  step: number;
  delaunay: boolean;
};

const path = (ctx: CanvasRenderingContext2D, p: Pt[]) => {
  ctx.beginPath();
  p.forEach((v, k) => (k ? ctx.lineTo(v.x, v.y) : ctx.moveTo(v.x, v.y)));
  ctx.closePath();
};

/** A label with a paper ground under it, kept inside the stage. */
function tag(ctx: CanvasRenderingContext2D, t: Tokens, text: string, x: number, y: number, w: number, h: number, color: string) {
  const tw = ctx.measureText(text).width;
  const lx = Math.max(4, Math.min(w - tw - 4, x));
  const ly = Math.max(12, Math.min(h - 4, y));
  ctx.fillStyle = t.paper2;
  ctx.fillRect(lx - 3, ly - 10, tw + 6, 14);
  ctx.fillStyle = color;
  ctx.fillText(text, lx, ly);
}

export function drawVoronoi(ctx: CanvasRenderingContext2D, w: number, h: number, t: Tokens, s: Scene) {
  const { seeds, d, sel } = s;
  const cell = d.cells[sel];
  const me = seeds[sel];
  ctx.lineWidth = 1;
  ctx.font = `10px ${t.mono}`;
  ctx.textBaseline = "alphabetic";

  // the selected cell as it stands after `step` clips
  let partial: Poly | null = null;
  if (cell && me) {
    const full = s.step >= cell.tested;
    partial = full ? cell.poly : s.step === 0 ? null : cell.steps[s.step - 1]!.poly;
    const shown = partial ? toStage(partial, w, h) : toStage([{ x: 0, y: 0, tag: -2 }, { x: w, y: 0, tag: -2 }, { x: w, y: h, tag: -2 }, { x: 0, y: h, tag: -2 }], w, h);
    if (shown.length) {
      ctx.fillStyle = t.markSoft;
      path(ctx, shown);
      ctx.fill();
    }
  }

  // every Voronoi edge (each is drawn from both of its cells, onto the same pixels)
  ctx.strokeStyle = t.ink;
  ctx.beginPath();
  for (const c of d.cells) {
    const p = toStage(c.poly, w, h);
    p.forEach((v, k) => {
      if (v.tag < 0) return;
      const n = p[(k + 1) % p.length]!;
      ctx.moveTo(v.x, v.y);
      ctx.lineTo(n.x, n.y);
    });
  }
  ctx.stroke();

  // the dual: one Delaunay edge for every pair of cells that share an edge
  if (s.delaunay) {
    ctx.strokeStyle = t.ink2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    for (const [a, b] of d.edges) {
      ctx.moveTo(seeds[a]!.x, seeds[a]!.y);
      ctx.lineTo(seeds[b]!.x, seeds[b]!.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (cell && me) {
    const full = s.step >= cell.tested;
    // the outline of the cell under construction
    if (partial) {
      const p = toStage(partial, w, h);
      ctx.strokeStyle = t.mark;
      ctx.lineWidth = 1.5;
      path(ctx, p);
      ctx.stroke();
      ctx.lineWidth = 1;
    }

    if (full && s.delaunay) {
      // each corner of the cell is the centre of a circle through three seeds, with no seed inside
      ctx.strokeStyle = t.mark;
      ctx.setLineDash([2, 3]);
      const p = cell.poly;
      p.forEach((v, k) => {
        const prev = p[(k + p.length - 1) % p.length]!;
        if (v.tag < 0 || prev.tag < 0) return;
        const r = Math.hypot(v.x - me.x, v.y - me.y);
        ctx.beginPath();
        ctx.arc(v.x, v.y, r, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.setLineDash([]);
      ctx.fillStyle = t.mark;
      p.forEach((v, k) => {
        const prev = p[(k + p.length - 1) % p.length]!;
        if (v.tag < 0 || prev.tag < 0) return;
        ctx.fillRect(v.x - 2, v.y - 2, 4, 4);
      });
    } else if (full) {
      // the stopping rule: R is the farthest corner; no seed beyond 2R can cut the cell
      const far = cell.poly.reduce((b, v) => (Math.hypot(v.x - me.x, v.y - me.y) > Math.hypot(b.x - me.x, b.y - me.y) ? v : b), cell.poly[0]!);
      const r2 = 2 * cell.reach;
      if (r2 < 4 * Math.max(w, h)) {
        ctx.strokeStyle = t.ink3;
        ctx.beginPath();
        ctx.moveTo(me.x, me.y);
        ctx.lineTo(far.x, far.y);
        ctx.stroke();
        ctx.setLineDash([2, 4]);
        ctx.beginPath();
        ctx.arc(me.x, me.y, r2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.textAlign = "left";
        tag(ctx, t, "R", (me.x + far.x) / 2 + 4, (me.y + far.y) / 2 - 4, w, h, t.ink2);
        // label the circle where it crosses the stage, trying the top first
        const label = "2R: NO SEED BEYOND CAN CUT";
        const lw = ctx.measureText(label).width;
        for (const a of [-90, 90, 180, 0, -135, -45, 135, 45]) {
          const x = me.x + r2 * Math.cos((a * Math.PI) / 180);
          const y = me.y + r2 * Math.sin((a * Math.PI) / 180);
          if (x < 8 || x > w - 8 || y < 16 || y > h - 8) continue;
          const lx = a === 180 ? x + 6 : a === 0 ? x - lw - 6 : x - lw / 2;
          tag(ctx, t, label, lx, a === 90 ? y - 6 : y + 14, w, h, t.ink2);
          break;
        }
      }
    } else if (s.step > 0) {
      // the latest bisector: the pair it separates, its midpoint, the line itself
      const st = cell.steps[s.step - 1]!;
      const o = seeds[st.j]!;
      const m = { x: (me.x + o.x) / 2, y: (me.y + o.y) / 2 };
      const dx = o.x - me.x;
      const dy = o.y - me.y;
      const len = Math.hypot(dx, dy) || 1;
      const ux = -dy / len;
      const uy = dx / len;
      const far = Math.hypot(w, h) * 2;
      ctx.strokeStyle = t.ink3;
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(me.x, me.y);
      ctx.lineTo(o.x, o.y);
      ctx.stroke();
      ctx.strokeStyle = t.mark;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(m.x - ux * far, m.y - uy * far);
      ctx.lineTo(m.x + ux * far, m.y + uy * far);
      ctx.stroke();
      ctx.setLineDash([]);
      // the right angle at the midpoint
      const q = 7;
      const ax = dx / len;
      const ay = dy / len;
      ctx.beginPath();
      ctx.moveTo(m.x + ux * q, m.y + uy * q);
      ctx.lineTo(m.x + ux * q - ax * q, m.y + uy * q - ay * q);
      ctx.lineTo(m.x - ax * q, m.y - ay * q);
      ctx.stroke();
      ctx.textAlign = "left";
      tag(ctx, t, `CLIP ${s.step}: BISECTOR OF ${sel + 1} AND ${st.j + 1}${st.cut ? "" : ", MISSES"}`, m.x + 10, m.y + 16, w, h, t.mark);
    }
  }

  // the seeds, numbered
  ctx.textAlign = "left";
  seeds.forEach((p, i) => {
    const on = i === sel;
    ctx.fillStyle = on ? t.mark : t.ink;
    ctx.beginPath();
    ctx.arc(p.x, p.y, on ? 4 : 2.75, 0, Math.PI * 2);
    ctx.fill();
    if (on) {
      ctx.strokeStyle = t.mark;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = on ? t.mark : t.ink3;
    ctx.fillText(String(i + 1), p.x + (on ? 10 : 5), p.y - (on ? 6 : 5));
  });
}
