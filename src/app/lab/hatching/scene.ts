/**
 * The scene behind the hatching: a sphere and a torus standing on a ground
 * plane, found by marching rays through their signed distance functions.
 * Nothing here draws. It produces, on a grid of screen samples, what each
 * ray hit and how dark that point is under a light, then turns that tone
 * into straight pen strokes and the outline into line segments.
 */

export type V3 = [number, number, number];

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// the objects, in world units; the ground is the plane y = -1
const GROUND = -1;
const SPHERE: V3 = [-1.3, 0, 0.25];
const RING = 0.82; // torus: distance from its centre to the middle of the tube
const TUBE = 0.3; // torus: radius of the tube
const TILT = (80 * Math.PI) / 180; // the torus axis, tipped from vertical
const TURN = (-62 * Math.PI) / 180; // and turned about the vertical
// the torus stands on the ground: its lowest point is RING sin(TILT) + TUBE below its centre
const TORUS: V3 = [1.42, GROUND + RING * Math.sin(TILT) + TUBE, -0.15];
// local to world: rotate about z by TILT, then about y by TURN; the rows of the transpose take world to local
const ct = Math.cos(TILT);
const st = Math.sin(TILT);
const cy = Math.cos(TURN);
const sy = Math.sin(TURN);
// Rz(TILT): x' = ct x - st y, y' = st x + ct y; then Ry(TURN): x'' = cy x' + sy z, z'' = -sy x' + cy z
const W = [
  [cy * ct, -cy * st, sy],
  [st, ct, 0],
  [-sy * ct, sy * st, cy],
] as const;

export const LABEL = { paper: 0, sphere: 1, torus: 2 } as const;

function sdSphere(x: number, y: number, z: number) {
  return Math.hypot(x - SPHERE[0], y - SPHERE[1], z - SPHERE[2]) - 1;
}
function sdTorus(x: number, y: number, z: number) {
  const px = x - TORUS[0];
  const py = y - TORUS[1];
  const pz = z - TORUS[2];
  // world to local is the transpose of W
  const lx = W[0][0] * px + W[1][0] * py + W[2][0] * pz;
  const ly = W[0][1] * px + W[1][1] * py + W[2][1] * pz;
  const lz = W[0][2] * px + W[1][2] * py + W[2][2] * pz;
  return Math.hypot(Math.hypot(lx, lz) - RING, ly) - TUBE;
}
function torusNormal(x: number, y: number, z: number): V3 {
  const px = x - TORUS[0];
  const py = y - TORUS[1];
  const pz = z - TORUS[2];
  const lx = W[0][0] * px + W[1][0] * py + W[2][0] * pz;
  const ly = W[0][1] * px + W[1][1] * py + W[2][1] * pz;
  const lz = W[0][2] * px + W[1][2] * py + W[2][2] * pz;
  const k = Math.hypot(lx, lz) || 1e-9;
  const s = (k - RING) / k;
  const n: V3 = [lx * s, ly, lz * s];
  return norm([W[0][0] * n[0] + W[0][1] * n[1] + W[0][2] * n[2], W[1][0] * n[0] + W[1][1] * n[1] + W[1][2] * n[2], W[2][0] * n[0] + W[2][1] * n[1] + W[2][2] * n[2]]);
}

export type Camera = { eye: V3; f: V3; r: V3; u: V3; focal: number; cx: number; cy: number; w: number; h: number };

/** A camera above and in front, its focal length chosen so both objects fit the stage at any shape. */
export function camera(w: number, h: number): Camera {
  const eye: V3 = [0, 2.4, 7.4];
  const target: V3 = [0, -0.12, 0];
  const f = norm([target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]]);
  const r = norm(cross(f, [0, 1, 0]));
  const u = cross(r, f);
  const dist = Math.hypot(target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]);
  const focal = Math.min(((w / 2) * 0.9 * dist) / 2.65, ((h / 2) * 0.84 * dist) / 1.42);
  return { eye, f, r, u, focal, cx: w / 2, cy: h / 2, w, h };
}

export type Hit = { label: number; t: number; p: V3; n: V3 };

const MISS = 40;

/** March one ray through the scene from the screen point (x, y). */
export function trace(cam: Camera, x: number, y: number): Hit {
  const { eye, f, r, u, focal } = cam;
  const dx = x - cam.cx;
  const dy = y - cam.cy;
  const d = norm([f[0] * focal + r[0] * dx - u[0] * dy, f[1] * focal + r[1] * dx - u[1] * dy, f[2] * focal + r[2] * dx - u[2] * dy]);
  const tg = d[1] < 0 ? (GROUND - eye[1]) / d[1] : Infinity;
  const end = Math.min(tg, MISS);
  let t = 4;
  // a ray that grazes a surface takes many short steps; one still within a hair of it when the steps run out has hit it
  let near = Infinity;
  let which = 0;
  for (let i = 0; i < 400 && t < end; i++) {
    const px = eye[0] + d[0] * t;
    const py = eye[1] + d[1] * t;
    const pz = eye[2] + d[2] * t;
    const a = sdSphere(px, py, pz);
    const b = sdTorus(px, py, pz);
    const s = Math.min(a, b);
    near = s;
    which = a < b ? LABEL.sphere : LABEL.torus;
    if (s < 2e-4 * t) break;
    t += s;
  }
  if (near < 2e-3 && t < end) {
    const p: V3 = [eye[0] + d[0] * t, eye[1] + d[1] * t, eye[2] + d[2] * t];
    if (which === LABEL.sphere) return { label: LABEL.sphere, t, p, n: norm([p[0] - SPHERE[0], p[1] - SPHERE[1], p[2] - SPHERE[2]]) };
    return { label: LABEL.torus, t, p, n: torusNormal(p[0], p[1], p[2]) };
  }
  if (tg < MISS) return { label: LABEL.paper, t: tg, p: [eye[0] + d[0] * tg, GROUND, eye[2] + d[2] * tg], n: [0, 1, 0] };
  return { label: LABEL.paper, t: Infinity, p: [0, 0, 0], n: [0, 0, 0] };
}

/** Distance along the ray o + t d (d a unit vector) to where it enters a ball, or Infinity if it misses it. */
function enter(o: V3, d: V3, c: V3, radius: number) {
  const ox = o[0] - c[0];
  const oy = o[1] - c[1];
  const oz = o[2] - c[2];
  const b = ox * d[0] + oy * d[1] + oz * d[2];
  const q = ox * ox + oy * oy + oz * oz - radius * radius;
  const disc = b * b - q;
  if (disc < 0) return Infinity;
  const far = -b + Math.sqrt(disc);
  if (far <= 0) return Infinity;
  return Math.max(0, -b - Math.sqrt(disc));
}

/**
 * True when the straight path from p toward the light meets an object. The
 * sphere is tested exactly; the torus is marched only if the path enters
 * the ball that bounds it, which most paths from the ground never do.
 */
function shadowed(p: V3, n: V3, l: V3) {
  const o: V3 = [p[0] + n[0] * 0.004, p[1] + n[1] * 0.004, p[2] + n[2] * 0.004];
  if (enter(o, l, SPHERE, 1) < Infinity) return true;
  let t = enter(o, l, TORUS, RING + TUBE + 0.01);
  if (t === Infinity) return false;
  t = Math.max(t, 0.01);
  for (let i = 0; i < 96 && t < 12; i++) {
    const s = sdTorus(o[0] + l[0] * t, o[1] + l[1] * t, o[2] + l[2] * t);
    if (s < 1e-3) return true;
    t += s;
  }
  return false;
}

/** Every ray on a grid of `g` CSS pixels: what it hit, how far, which way the surface faces. */
export type Geometry = {
  cam: Camera;
  g: number;
  nx: number;
  ny: number;
  hits: Hit[];
};

export function geometry(w: number, h: number, g: number): Geometry {
  const job = geometryInBands(w, h, g);
  job.step(Infinity);
  return job.geo;
}

/**
 * The same rays traced a band of rows at a time: `step(rows)` traces the
 * next band and returns true once every row is done, so a page can spread
 * the work over several tasks instead of blocking for one long one.
 */
export function geometryInBands(w: number, h: number, g: number) {
  const cam = camera(w, h);
  const nx = Math.ceil(w / g) + 1;
  const ny = Math.ceil(h / g) + 1;
  const hits: Hit[] = new Array(nx * ny);
  const geo: Geometry = { cam, g, nx, ny, hits };
  let j = 0;
  const step = (rows: number) => {
    const end = Math.min(ny, j + rows);
    for (; j < end; j++) for (let i = 0; i < nx; i++) hits[j * nx + i] = trace(cam, i * g, j * g);
    return j >= ny;
  };
  return { geo, step };
}

/** The direction toward the light from azimuth (0 toward the viewer, positive to the right) and elevation, in degrees. */
export function lightDir(az: number, el: number): V3 {
  const a = (az * Math.PI) / 180;
  const e = (el * Math.PI) / 180;
  return [Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)];
}

/** Bare paper on the ground, except in a cast shadow, which is given this tone. */
export const GROUND_SHADOW = 0.5;
/** At night the pen draws light: the lit ground near the objects gets this much, its shadows none. */
export const GROUND_LIT = 0.3;
/** That patch of lit ground: an ellipse around the objects, its half widths across and in depth, in world units. */
const PATCH_X = 3.7;
const PATCH_Z = 2.3;

export type Shading = {
  /** Darkness 0 (paper) to 1, per sample: what a dark pen on light paper hatches. */
  tone: Float32Array;
  /** Light 0 to 1, per sample: what a light pen on dark paper hatches. */
  glow: Float32Array;
  /** Share of the visible surface of the two objects that the light reaches. */
  lit: number;
  /** Share of the visible surface that is in a cast shadow (lit side, but blocked). */
  cast: number;
};

/** Lambert's cosine law, times 0 where another object blocks the light. */
export function shade(geo: Geometry, l: V3): Shading {
  const tone = new Float32Array(geo.hits.length);
  const glow = new Float32Array(geo.hits.length);
  let seen = 0;
  let lit = 0;
  let cast = 0;
  geo.hits.forEach((hit, k) => {
    if (hit.label === LABEL.paper) {
      if (hit.t === Infinity || hit.t >= 24) return;
      const dark = shadowed(hit.p, hit.n, l);
      if (dark) tone[k] = GROUND_SHADOW;
      else if (l[1] > 0 && Math.hypot(hit.p[0] / PATCH_X, hit.p[2] / PATCH_Z) < 1) glow[k] = GROUND_LIT;
      return;
    }
    seen++;
    const lambert = Math.max(0, dot(hit.n, l));
    const blocked = lambert > 0 && shadowed(hit.p, hit.n, l);
    if (blocked) cast++;
    const light = blocked ? 0 : lambert;
    if (light > 0) lit++;
    tone[k] = 1 - light;
    glow[k] = light;
  });
  return { tone, glow, lit: seen ? lit / seen : 0, cast: seen ? cast / seen : 0 };
}

/** The hatch layers: angle in degrees, the darkness above which it is drawn, and an offset in spacings. */
export const LAYERS = [
  { angle: 45, from: 0.15, phase: 0 },
  { angle: -45, from: 0.42, phase: 0 },
  { angle: 0, from: 0.64, phase: 0.5 },
  { angle: 45, from: 0.84, phase: 0.5 },
] as const;

export type Strokes = { segs: Float32Array; count: number; length: number; perLayer: number[] };

/**
 * Lay each layer's parallel lines across a w by h field and keep the parts
 * where the tone is darker than the layer's threshold. A stroke also ends
 * where the surface under it changes, so no stroke runs across an outline.
 */
export function hatchField(
  w: number,
  h: number,
  toneAt: (x: number, y: number) => number,
  labelAt: (x: number, y: number) => number,
  spacing: number,
): Strokes {
  const out: number[] = [];
  let length = 0;
  const perLayer: number[] = [];
  const step = 1.25;
  for (const layer of LAYERS) {
    const before = out.length;
    // angles counterclockwise as drawn on screen, where y runs down
    const a = (layer.angle * Math.PI) / 180;
    const dx = Math.cos(a);
    const dy = -Math.sin(a);
    // lines are c + n o + d s, n the unit normal; o runs over offsets, s along the line
    const nxv = -dy;
    const nyv = dx;
    const half = Math.hypot(w, h) / 2;
    const first = Math.ceil(-half / spacing - layer.phase);
    for (let m = first; (m + layer.phase) * spacing <= half; m++) {
      const o = (m + layer.phase) * spacing;
      const ox = w / 2 + nxv * o;
      const oy = h / 2 + nyv * o;
      // clip the line to the field
      let s0 = -half;
      let s1 = half;
      if (Math.abs(dx) > 1e-9) {
        const a0 = -ox / dx;
        const a1 = (w - ox) / dx;
        s0 = Math.max(s0, Math.min(a0, a1));
        s1 = Math.min(s1, Math.max(a0, a1));
      } else if (ox < 0 || ox > w) continue;
      if (Math.abs(dy) > 1e-9) {
        const b0 = -oy / dy;
        const b1 = (h - oy) / dy;
        s0 = Math.max(s0, Math.min(b0, b1));
        s1 = Math.min(s1, Math.max(b0, b1));
      } else if (oy < 0 || oy > h) continue;
      if (s1 <= s0) continue;
      let start: number | null = null;
      let lab = -1;
      const flush = (end: number) => {
        if (start !== null && end - start > 3) {
          out.push(ox + dx * start, oy + dy * start, ox + dx * end, oy + dy * end);
          length += end - start;
        }
        start = null;
      };
      for (let s = s0; s <= s1; s += step) {
        const x = ox + dx * s;
        const y = oy + dy * s;
        const l = labelAt(x, y);
        const on = l >= 0 && toneAt(x, y) > layer.from;
        if (start !== null && (!on || l !== lab)) flush(s - step / 2);
        if (on && start === null) {
          start = s;
          lab = l;
        }
      }
      flush(s1);
    }
    perLayer.push((out.length - before) / 4);
  }
  return { segs: Float32Array.from(out), count: out.length / 4, length, perLayer };
}

/** The scene's strokes: the tone sampled between grid rays, the surface label from the nearest ray. */
export function hatch(geo: Geometry, tone: Float32Array, spacing: number): Strokes {
  const { cam, g, nx, ny, hits } = geo;
  const toneAt = (x: number, y: number) => {
    const fx = Math.min(nx - 1.001, Math.max(0, x / g));
    const fy = Math.min(ny - 1.001, Math.max(0, y / g));
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    const ax = fx - i;
    const ay = fy - j;
    const k = j * nx + i;
    return (tone[k]! * (1 - ax) + tone[k + 1]! * ax) * (1 - ay) + (tone[k + nx]! * (1 - ax) + tone[k + nx + 1]! * ax) * ay;
  };
  // the surface under a point, or -1 where the four rays around it disagree: strokes stop short of an outline rather than cross it
  const labelAt = (x: number, y: number) => {
    const i = Math.min(nx - 2, Math.max(0, Math.floor(x / g)));
    const j = Math.min(ny - 2, Math.max(0, Math.floor(y / g)));
    const k = j * nx + i;
    const a = hits[k]!.label;
    return hits[k + 1]!.label === a && hits[k + nx]!.label === a && hits[k + nx + 1]!.label === a ? a : -1;
  };
  return hatchField(cam.w, cam.h, toneAt, labelAt, spacing);
}

/**
 * The outline: every place where neighbouring rays hit different things, or
 * the same object at very different depths (one part of the torus passing in
 * front of another). Each crossing is found on the grid, then pinned down by
 * bisecting between the two rays, and joined across each grid cell as in
 * marching squares.
 */
export function outline(geo: Geometry): Float32Array {
  const { cam, g, nx, ny, hits } = geo;
  const JUMP = 0.35;
  const differs = (a: Hit, b: Hit) => a.label !== b.label || (a.label !== LABEL.paper && Math.abs(a.t - b.t) > JUMP);
  const refine = (ax: number, ay: number, bx: number, by: number, A: Hit, B: Hit): [number, number] => {
    let x0 = ax;
    let y0 = ay;
    let x1 = bx;
    let y1 = by;
    for (let k = 0; k < 7; k++) {
      const mx = (x0 + x1) / 2;
      const my = (y0 + y1) / 2;
      const M = trace(cam, mx, my);
      let towardA: boolean;
      if (M.label === A.label && M.label !== B.label) towardA = true;
      else if (M.label === B.label && M.label !== A.label) towardA = false;
      else if (M.label === A.label) towardA = Math.abs(M.t - A.t) < Math.abs(M.t - B.t);
      else break;
      if (towardA) {
        x0 = mx;
        y0 = my;
      } else {
        x1 = mx;
        y1 = my;
      }
    }
    return [(x0 + x1) / 2, (y0 + y1) / 2];
  };
  // crossings on horizontal edges (i,j)-(i+1,j) and vertical edges (i,j)-(i,j+1)
  const hx: ([number, number] | null)[] = new Array(nx * ny).fill(null);
  const vx: ([number, number] | null)[] = new Array(nx * ny).fill(null);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      const A = hits[k]!;
      if (i + 1 < nx && differs(A, hits[k + 1]!)) hx[k] = refine(i * g, j * g, (i + 1) * g, j * g, A, hits[k + 1]!);
      if (j + 1 < ny && differs(A, hits[k + nx]!)) vx[k] = refine(i * g, j * g, i * g, (j + 1) * g, A, hits[k + nx]!);
    }
  const out: number[] = [];
  const seg = (a: [number, number], b: [number, number]) => out.push(a[0], a[1], b[0], b[1]);
  const d2 = (a: [number, number], b: [number, number]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
  for (let j = 0; j + 1 < ny; j++)
    for (let i = 0; i + 1 < nx; i++) {
      const k = j * nx + i;
      // top, right, bottom, left
      const e = [hx[k], vx[k + 1], hx[k + nx], vx[k]] as const;
      const pts = e.filter((p): p is [number, number] => p !== null);
      if (pts.length === 2) seg(pts[0]!, pts[1]!);
      else if (pts.length === 3) {
        // a junction (an outline meeting another): join each crossing to their centroid
        const c: [number, number] = [(pts[0]![0] + pts[1]![0] + pts[2]![0]) / 3, (pts[0]![1] + pts[1]![1] + pts[2]![1]) / 3];
        for (const p of pts) seg(p, c);
      } else if (pts.length === 4) {
        const [t, r, b, l] = e as unknown as [number, number][];
        if (d2(t!, l!) + d2(b!, r!) < d2(t!, r!) + d2(b!, l!)) {
          seg(t!, l!);
          seg(b!, r!);
        } else {
          seg(t!, r!);
          seg(b!, l!);
        }
      }
    }
  return Float32Array.from(out);
}

/** Where the light is drawn: the light's direction seen from the camera, on a circle of radius R around the stage centre. */
export function lightOnStage(cam: Camera, l: V3, R: number) {
  const vx = dot(l, cam.r);
  const vy = dot(l, cam.u);
  const vz = -dot(l, cam.f);
  if (vz >= 0) return { x: cam.cx + R * vx, y: cam.cy - R * vy, behind: false };
  const m = Math.hypot(vx, vy) || 1;
  return { x: cam.cx + (R * vx) / m, y: cam.cy - (R * vy) / m, behind: true };
}

/** The inverse, as a trackball: a point on the stage is a direction on the half of the sky facing the viewer. */
export function lightFromStage(cam: Camera, x: number, y: number, R: number) {
  let vx = (x - cam.cx) / R;
  let vy = -(y - cam.cy) / R;
  const m = Math.hypot(vx, vy);
  if (m > 1) {
    vx /= m;
    vy /= m;
  }
  const vz = Math.sqrt(Math.max(0, 1 - vx * vx - vy * vy));
  const { r, u, f } = cam;
  const l = norm([r[0] * vx + u[0] * vy - f[0] * vz, r[1] * vx + u[1] * vy - f[1] * vz, r[2] * vx + u[2] * vy - f[2] * vz]);
  const el = (Math.asin(Math.max(-1, Math.min(1, l[1]))) * 180) / Math.PI;
  const az = (Math.atan2(l[0], l[2]) * 180) / Math.PI;
  return { az, el };
}
