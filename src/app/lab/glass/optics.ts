/**
 * The optics of one thin lens held above a page and seen from far above.
 * Pure numbers, no drawing: the stage, the section and the readouts all read
 * the same values from here, so what the picture does and what the numbers
 * say cannot drift apart.
 */

/** The lens's height above the page, in millimetres. */
export const HEIGHT_MM = 50;

/** The three wavelengths the colour channels stand for (the Fraunhofer C, d and F lines). */
export const LINES = [
  { name: "C", nm: 656, channel: "red" },
  { name: "d", nm: 588, channel: "green" },
  { name: "F", nm: 486, channel: "blue" },
] as const;

/** A few real materials and their Abbe numbers, for the readout. */
const MATERIALS = [
  { name: "crown glass", v: 64 },
  { name: "acrylic", v: 57 },
  { name: "flint glass", v: 36 },
  { name: "polycarbonate", v: 30 },
  { name: "dense flint", v: 26 },
] as const;

export type Optics = {
  /** Power at the d line, dioptres (1/m). */
  power: number;
  /** 1/V: the spread of power across the visible, as a fraction of the power. */
  dispersion: number;
  /** Abbe number, Infinity for no dispersion. */
  abbe: number;
  /** Focal length at the d line, mm (Infinity at zero power). */
  focal: number;
  /** Lateral magnification of the virtual image for C, d, F. */
  mag: [number, number, number];
  /** Distance of the virtual image below the lens for C, d, F, mm. */
  image: [number, number, number];
};

/**
 * Power per wavelength from the Abbe number V = (n_d - 1) / (n_F - n_C): the
 * power of a thin lens is proportional to n - 1, so P_F - P_C = P_d / V, split
 * evenly either side of the d line.
 */
export function optics(power: number, dispersion: number): Optics {
  const h = HEIGHT_MM / 1000; // m
  const powers = [power * (1 - dispersion / 2), power, power * (1 + dispersion / 2)];
  // an object at h inside the focal length: virtual image, M = f / (f - h) = 1 / (1 - hP)
  const mag = powers.map((p) => 1 / (1 - h * p)) as Optics["mag"];
  const image = mag.map((m) => HEIGHT_MM * m) as Optics["image"];
  return {
    power,
    dispersion,
    abbe: dispersion > 0 ? 1 / dispersion : Infinity,
    focal: power > 0 ? 1000 / power : Infinity,
    mag,
    image,
  };
}

/**
 * How far the red and blue images of the same point sit apart at screen
 * radius r: the blue image of a page point at r / M_F lands at r, its red
 * image at r * M_C / M_F.
 */
export const fringeAt = (o: Optics, r: number) => r * (1 - o.mag[0] / o.mag[2]);

/** The nearest real material to an Abbe number, or null when far from all of them. */
export function material(abbe: number) {
  if (!Number.isFinite(abbe)) return null;
  let best: (typeof MATERIALS)[number] = MATERIALS[0];
  for (const m of MATERIALS) if (Math.abs(m.v - abbe) < Math.abs(best.v - abbe)) best = m;
  return Math.abs(best.v - abbe) <= 3 ? best : null;
}
