export type Pt = { x: number; y: number };

/** The plane the points live in, in data units. Drawn at one scale on both axes, so a square is square. */
export const XMAX = 12;
export const YMAX = 8;

/** The sample: a rising trend with some scatter and one point well off it. */
export const START: Pt[] = [
  { x: 1.0, y: 1.6 },
  { x: 2.0, y: 2.9 },
  { x: 3.0, y: 2.2 },
  { x: 4.2, y: 3.4 },
  { x: 5.0, y: 4.1 },
  { x: 6.1, y: 3.6 },
  { x: 7.0, y: 5.0 },
  { x: 8.0, y: 4.8 },
  { x: 9.0, y: 5.9 },
  { x: 10.0, y: 2.7 },
  { x: 11.0, y: 6.7 },
];

export type Fit = { slope: number; intercept: number; mx: number; my: number; sse: number; sst: number; r2: number };

/**
 * Ordinary least squares, y on x, in closed form: the slope is the covariance
 * of x and y over the variance of x, and the line passes through the mean
 * point. Null when there are fewer than two points or every x is the same.
 */
export function fit(pts: Pt[]): Fit | null {
  const n = pts.length;
  if (n < 2) return null;
  let mx = 0;
  let my = 0;
  for (const p of pts) {
    mx += p.x;
    my += p.y;
  }
  mx /= n;
  my /= n;
  let sxx = 0;
  let sxy = 0;
  let sst = 0;
  for (const p of pts) {
    sxx += (p.x - mx) ** 2;
    sxy += (p.x - mx) * (p.y - my);
    sst += (p.y - my) ** 2;
  }
  if (sxx < 1e-9) return null;
  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  const sse = sumSquares(pts, slope, intercept);
  return { slope, intercept, mx, my, sse, sst, r2: sst > 0 ? 1 - sse / sst : 1 };
}

export function sumSquares(pts: Pt[], slope: number, intercept: number) {
  let s = 0;
  for (const p of pts) s += (p.y - (slope * p.x + intercept)) ** 2;
  return s;
}

export const round1 = (v: number) => Math.round(v * 10) / 10;
