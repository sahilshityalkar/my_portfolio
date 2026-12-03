/**
 * The scene and the camera, in plain numbers that both the shader (as
 * constants written into its source) and the 2D labels read, so a label
 * always lands on the object the GPU drew.
 */

export type V3 = [number, number, number];

export const PLATE = { r: 2.9, t: 0.12 };
export const SPHERE = { c: [-1.25, 0.75, 0.35] as V3, r: 0.75 };
export const BOX = { c: [1.0, 0.55, -0.55] as V3, b: [0.55, 0.55, 0.55] as V3, round: 0.06, turn: 0.55 };
export const TORUS = { c: [0.45, 0.22, 1.35] as V3, R: 0.62, r: 0.22 };
export const LIGHT: V3 = norm([-0.55, 0.78, 0.35]);
export const TARGET: V3 = [0, 0.35, 0.2];
export const DISTANCE = 8.4;
export const MAX_STEPS = 128;
export const MAX_SHADOW = 64;
export const FAR = 24;
/** The step count drawn as full ink in the step views. */
export const KEY_MAX = 48;

export function norm(v: V3): V3 {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/**
 * `focal` scales the view (one unit of uv is half the stage's height) and
 * `shift` moves it, in uv, so the scene sits in the middle of the stage.
 */
export type Camera = { pos: V3; fwd: V3; right: V3; up: V3; focal: number; shift: [number, number] };

/** The narrowest view allowed, about 14 degrees of height, so a very wide stage does not magnify without end. */
const MAX_FOCAL = 8;
/** How much of the stage's half width and half height the scene may fill; the rest is room for the labels. */
const FILL = 0.8;
/**
 * Rings round the vertical axis that hold everything in the scene: the
 * plate's rim, then narrower rings at the box's top and the sphere's. Being
 * round, they frame the scene the same way from every azimuth.
 */
const BOUNDS: [number, number][] = [
  [PLATE.r, -PLATE.t],
  [PLATE.r, 0],
  [2.1, BOX.c[1] + BOX.b[1]],
  [1.4, SPHERE.c[1] + SPHERE.r],
];

/**
 * An orbit camera: azimuth and elevation in degrees about TARGET, framed
 * for a stage `aspect` wide per unit of height. The field of view narrows
 * or widens with the elevation so the plate always fills the stage: seen
 * from low it is a thin ellipse and can be drawn large; from high it is
 * nearly a circle and must be drawn smaller.
 */
export function orbit(az: number, el: number, aspect = 16 / 9): Camera {
  const a = (az * Math.PI) / 180;
  const e = (el * Math.PI) / 180;
  const pos: V3 = [TARGET[0] + DISTANCE * Math.cos(e) * Math.sin(a), TARGET[1] + DISTANCE * Math.sin(e), TARGET[2] + DISTANCE * Math.cos(e) * Math.cos(a)];
  const fwd = norm(sub(TARGET, pos));
  const right = norm(cross(fwd, [0, 1, 0]));
  const up = cross(right, fwd);
  let u0 = Infinity;
  let u1 = -Infinity;
  let v0 = Infinity;
  let v1 = -Infinity;
  for (const [r, y] of BOUNDS)
    for (let k = 0; k < 64; k++) {
      const t = (k / 64) * 2 * Math.PI;
      const d = sub([r * Math.cos(t), y, r * Math.sin(t)], pos);
      const z = dot(d, fwd);
      const u = dot(d, right) / z;
      const v = dot(d, up) / z;
      u0 = Math.min(u0, u);
      u1 = Math.max(u1, u);
      v0 = Math.min(v0, v);
      v1 = Math.max(v1, v);
    }
  const focal = Math.min((2 * FILL * aspect) / (u1 - u0), (2 * FILL) / (v1 - v0), MAX_FOCAL);
  return { pos, fwd, right, up, focal, shift: [(focal * (u0 + u1)) / 2, (focal * (v0 + v1)) / 2] };
}

/**
 * Where a world point lands on a stage w by h CSS px, with the shader's
 * convention: the vertical half height spans one unit at focal distance.
 */
export function project(cam: Camera, p: V3, w: number, h: number) {
  const d = sub(p, cam.pos);
  const z = dot(d, cam.fwd);
  if (z <= 0.01) return null;
  const u = (cam.focal * dot(d, cam.right)) / z - cam.shift[0];
  const v = (cam.focal * dot(d, cam.up)) / z - cam.shift[1];
  return { x: w / 2 + (u * h) / 2, y: h / 2 - (v * h) / 2, z };
}

/** The labelled parts: an anchor on top of each, its distance function as written in the shader, and a box round it. */
const hb = Math.hypot(BOX.b[0], BOX.b[2]);
export const parts: { name: string; sdf: string; anchor: V3; lo: V3; hi: V3 }[] = [
  {
    name: "SPHERE",
    sdf: "|p| − r",
    anchor: [SPHERE.c[0], SPHERE.c[1] + SPHERE.r, SPHERE.c[2]],
    lo: [SPHERE.c[0] - SPHERE.r, SPHERE.c[1] - SPHERE.r, SPHERE.c[2] - SPHERE.r],
    hi: [SPHERE.c[0] + SPHERE.r, SPHERE.c[1] + SPHERE.r, SPHERE.c[2] + SPHERE.r],
  },
  {
    name: "ROUNDED BOX",
    sdf: "|max(q, 0)| − r",
    anchor: [BOX.c[0], BOX.c[1] + BOX.b[1], BOX.c[2]],
    lo: [BOX.c[0] - hb, BOX.c[1] - BOX.b[1], BOX.c[2] - hb],
    hi: [BOX.c[0] + hb, BOX.c[1] + BOX.b[1], BOX.c[2] + hb],
  },
  {
    name: "TORUS",
    sdf: "|(|p.xz| − R, p.y)| − r",
    anchor: [TORUS.c[0] + TORUS.R + TORUS.r * 0.5, TORUS.c[1] + TORUS.r * 0.8, TORUS.c[2]],
    lo: [TORUS.c[0] - TORUS.R - TORUS.r, TORUS.c[1] - TORUS.r, TORUS.c[2] - TORUS.R - TORUS.r],
    hi: [TORUS.c[0] + TORUS.R + TORUS.r, TORUS.c[1] + TORUS.r, TORUS.c[2] + TORUS.R + TORUS.r],
  },
];
