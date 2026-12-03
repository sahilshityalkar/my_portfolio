import { BOX, FAR, LIGHT, MAX_SHADOW, MAX_STEPS, PLATE, SPHERE, TORUS, type Camera, type V3 } from "./scene";

/**
 * The shader's march, line for line, in JavaScript: the readouts count the
 * steps here, on a sparse grid of the same rays, rather than read the GPU's
 * counts back (a readPixels makes the page wait for the GPU to finish).
 */

const cb = Math.cos(BOX.turn);
const sb = Math.sin(BOX.turn);

function map(x: number, y: number, z: number) {
  // plate
  let dx = Math.hypot(x, z) - PLATE.r;
  let dy = Math.abs(y + PLATE.t / 2) - PLATE.t / 2;
  let d = Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  // sphere
  d = Math.min(d, Math.hypot(x - SPHERE.c[0], y - SPHERE.c[1], z - SPHERE.c[2]) - SPHERE.r);
  // rounded box, turned about y (GLSL's mat2(c, -s, s, c) is column major)
  const px = x - BOX.c[0];
  const py = y - BOX.c[1];
  const pz = z - BOX.c[2];
  const rx = cb * px + sb * pz;
  const rz = -sb * px + cb * pz;
  const qx = Math.abs(rx) - BOX.b[0] + BOX.round;
  const qy = Math.abs(py) - BOX.b[1] + BOX.round;
  const qz = Math.abs(rz) - BOX.b[2] + BOX.round;
  d = Math.min(d, Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - BOX.round);
  // torus
  dx = Math.hypot(x - TORUS.c[0], z - TORUS.c[2]) - TORUS.R;
  dy = y - TORUS.c[1];
  return Math.min(d, Math.hypot(dx, dy) - TORUS.r);
}

function normal(x: number, y: number, z: number): V3 {
  const e = 0.0008;
  const a = map(x + e, y - e, z - e);
  const b = map(x - e, y - e, z + e);
  const c = map(x - e, y + e, z - e);
  const d = map(x + e, y + e, z + e);
  const n: V3 = [a - b - c + d, -a - b + c + d, -a + b - c + d];
  const l = Math.hypot(...n) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
}

export type Stats = { mean: number; max: number; capped: number; hit: number; shadowMean: number; rays: number };

/**
 * March a `cols` by `rows` grid of the camera's rays (aspect w / h) exactly
 * as the shader does. The whole grid takes tens of milliseconds, so it runs
 * in slices: each call to `step` marches rows until `budget` ms have passed
 * and returns the totals once the last row is done, null until then.
 */
export function sampler(cam: Camera, w: number, h: number, shadows: boolean, cols: number) {
  const rows = Math.max(1, Math.round((cols * h) / w));
  let sum = 0;
  let max = 0;
  let capped = 0;
  let hits = 0;
  let shadowSum = 0;
  let lit = 0;
  let j = 0;
  const step = (budget: number): Stats | null => {
    const t0 = performance.now();
    for (; j < rows && performance.now() - t0 < budget; j++)
      for (let i = 0; i < cols; i++) {
        const u = ((2 * (i + 0.5)) / cols - 1) * (w / h) + cam.shift[0];
        const v = (2 * (j + 0.5)) / rows - 1 + cam.shift[1];
        let dx = cam.fwd[0] * cam.focal + cam.right[0] * u + cam.up[0] * v;
        let dy = cam.fwd[1] * cam.focal + cam.right[1] * u + cam.up[1] * v;
        let dz = cam.fwd[2] * cam.focal + cam.right[2] * u + cam.up[2] * v;
        const l = Math.hypot(dx, dy, dz);
        dx /= l;
        dy /= l;
        dz /= l;
        let t = 0;
        let steps = 0;
        let hit = false;
        for (let k = 0; k < MAX_STEPS; k++) {
          steps = k + 1;
          const d = map(cam.pos[0] + dx * t, cam.pos[1] + dy * t, cam.pos[2] + dz * t);
          if (d < 0.0005 * t) {
            hit = true;
            break;
          }
          t += d;
          if (t > FAR) break;
        }
        sum += steps;
        max = Math.max(max, steps);
        if (!hit && t <= FAR) capped++;
        if (!hit) continue;
        hits++;
        if (!shadows) continue;
        const px = cam.pos[0] + dx * t;
        const py = cam.pos[1] + dy * t;
        const pz = cam.pos[2] + dz * t;
        const n = normal(px, py, pz);
        if (n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2] <= 0) continue;
        const ox = px + n[0] * 0.004;
        const oy = py + n[1] * 0.004;
        const oz = pz + n[2] * 0.004;
        let res = 1;
        let s = 0.03;
        let sn = 0;
        for (let k = 0; k < MAX_SHADOW; k++) {
          sn = k + 1;
          const hh = map(ox + LIGHT[0] * s, oy + LIGHT[1] * s, oz + LIGHT[2] * s);
          res = Math.min(res, (10 * hh) / s);
          if (res < 0.002 || s > 9) break;
          s += Math.min(0.5, Math.max(0.01, hh));
        }
        shadowSum += sn;
        lit++;
      }
    if (j < rows) return null;
    const rays = cols * rows;
    return { mean: sum / rays, max, capped: capped / rays, hit: hits / rays, shadowMean: lit ? shadowSum / lit : 0, rays };
  };
  return { step };
}
