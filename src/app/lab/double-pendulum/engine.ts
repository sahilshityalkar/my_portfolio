/**
 * A double pendulum of two equal point masses on two equal massless rods.
 * The state is [θ1, θ2, ω1, ω2]: angles from straight down, positive to the
 * right, and their rates. The accelerations are the standard Lagrangian result; the two
 * integrators below advance the same state by one step of h seconds.
 */
export const G = 9.81;
export const M = 1; // kg, each bob
export const LEN = 1; // m, each rod

export type State = [number, number, number, number];

export function deriv([a, b, wa, wb]: State): State {
  const m1 = M;
  const m2 = M;
  const d = a - b;
  const den = 2 * m1 + m2 - m2 * Math.cos(2 * a - 2 * b);
  const aa =
    (-G * (2 * m1 + m2) * Math.sin(a) - m2 * G * Math.sin(a - 2 * b) - 2 * Math.sin(d) * m2 * (wb * wb * LEN + wa * wa * LEN * Math.cos(d))) / (LEN * den);
  const ab = (2 * Math.sin(d) * (wa * wa * LEN * (m1 + m2) + G * (m1 + m2) * Math.cos(a) + wb * wb * LEN * m2 * Math.cos(d))) / (LEN * den);
  return [wa, wb, aa, ab];
}

const add = (s: State, k: State, f: number): State => [s[0] + k[0] * f, s[1] + k[1] * f, s[2] + k[2] * f, s[3] + k[3] * f];

/** Forward Euler: one slope, taken at the start of the step. */
export function euler(s: State, h: number): State {
  return add(s, deriv(s), h);
}

/** Classic fourth-order Runge and Kutta: four slopes across the step, weighted 1, 2, 2, 1. */
export function rk4(s: State, h: number): State {
  const k1 = deriv(s);
  const k2 = deriv(add(s, k1, h / 2));
  const k3 = deriv(add(s, k2, h / 2));
  const k4 = deriv(add(s, k3, h));
  return [
    s[0] + (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
    s[1] + (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]),
    s[2] + (h / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]),
    s[3] + (h / 6) * (k1[3] + 2 * k2[3] + 2 * k3[3] + k4[3]),
  ];
}

/**
 * Total energy measured from the resting state (both bobs hanging straight
 * down), so it is zero at rest and positive otherwise: kinetic plus potential.
 */
export function energy([a, b, wa, wb]: State) {
  const t = 0.5 * M * LEN * LEN * wa * wa + 0.5 * M * (LEN * LEN * wa * wa + LEN * LEN * wb * wb + 2 * LEN * LEN * wa * wb * Math.cos(a - b));
  const v = -2 * M * G * LEN * Math.cos(a) - M * G * LEN * Math.cos(b);
  const rest = -2 * M * G * LEN - M * G * LEN;
  return t + v - rest;
}

/** The two bobs in metres, x to the right and y down from the pivot. */
export function bobs([a, b]: State) {
  const x1 = LEN * Math.sin(a);
  const y1 = LEN * Math.cos(a);
  return { x1, y1, x2: x1 + LEN * Math.sin(b), y2: y1 + LEN * Math.cos(b) };
}
