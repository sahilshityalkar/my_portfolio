import { rng } from "@/lab/kit";

/** One year of sample data, a value per day, made from a seed so the server and the browser agree. */

export const YEAR = 2026;
const DAY = 86400000;
const start = Date.UTC(YEAR, 0, 1);
export const DAYS = Math.round((Date.UTC(YEAR + 1, 0, 1) - start) / DAY);

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** Sunday first, as Date.getUTCDay counts. */
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export type DayInfo = { i: number; month: number; date: number; weekday: number };

/** Day i of the year (0 based), worked out in UTC so no time zone moves it. */
export function day(i: number): DayInfo {
  const d = new Date(start + i * DAY);
  return { i, month: d.getUTCMonth(), date: d.getUTCDate(), weekday: d.getUTCDay() };
}
export const days: DayInfo[] = Array.from({ length: DAYS }, (_, i) => day(i));
/** The index of the first day of each month. */
export const monthStart = MONTHS.map((_, m) => Math.round((Date.UTC(YEAR, m, 1) - start) / DAY));

export const longDate = (d: DayInfo) => `${WEEKDAYS[d.weekday]} ${d.date} ${MONTHS[d.month]} ${YEAR}`;
export const shortDate = (d: DayInfo) => `${d.date} ${MONTHS[d.month]!.slice(0, 3)}`;

/** True when d falls between month m0, day d0 and month m1, day d1 (months from 0). Hoisted: the datasets below use it. */
function inRange(d: DayInfo, m0: number, d0: number, m1: number, d1: number) {
  const k = d.month * 100 + d.date;
  return k >= m0 * 100 + d0 && k <= m1 * 100 + d1;
}

export type Dataset = "tickets" | "pages";
export const datasets: Record<Dataset, { label: string; unit: string; one: string; values: number[] }> = {
  tickets: { label: "Support tickets", unit: "tickets", one: "ticket", values: tickets() },
  pages: { label: "Pages read", unit: "pages", one: "page", values: pages() },
};

/** A sample support desk: work days busy, weekends mostly quiet, two weeks closed in August, a slow end of December, a rush after each release. */
function tickets() {
  const r = rng(54);
  const base = [0.4, 5, 6, 6, 5.5, 4, 0.6]; // Sunday to Saturday
  const active = [0.12, 0.92, 0.95, 0.95, 0.93, 0.85, 0.18];
  return days.map((d) => {
    if (inRange(d, 7, 3, 7, 16)) return 0;
    let mean = base[d.weekday]!;
    if (inRange(d, 11, 21, 11, 31)) mean *= 0.3;
    if (inRange(d, 2, 16, 2, 27) || inRange(d, 9, 12, 9, 23)) mean *= 1.8;
    if (r() > active[d.weekday]!) return 0;
    return Math.max(1, Math.round(mean * (0.35 + r() * 1.3)));
  });
}

/** A reading habit: most days a little, weekends more, a week away in May, long December evenings. */
function pages() {
  const r = rng(540);
  return days.map((d) => {
    if (inRange(d, 4, 10, 4, 17)) return 0;
    const weekend = d.weekday === 0 || d.weekday === 6;
    if (r() > (weekend ? 0.88 : 0.72)) return 0;
    let mean = weekend ? 38 : 14;
    if (d.month === 11) mean *= 1.5;
    return Math.max(1, Math.round(mean * (0.4 + r() * 1.2)));
  });
}

/** Four levels above zero, split at the quartiles of the days that have any value. */
export function levels(values: number[]) {
  const nz = values.filter((v) => v > 0).sort((a, b) => a - b);
  const q = (p: number) => nz[Math.max(0, Math.ceil(p * nz.length) - 1)] ?? 0;
  const cuts = [q(0.25), q(0.5), q(0.75)] as const;
  const level = (v: number) => (v <= 0 ? 0 : v <= cuts[0] ? 1 : v <= cuts[1] ? 2 : v <= cuts[2] ? 3 : 4);
  const max = nz[nz.length - 1] ?? 0;
  const bounds = [
    [1, cuts[0]],
    [cuts[0] + 1, cuts[1]],
    [cuts[1] + 1, cuts[2]],
    [cuts[2] + 1, max],
  ] as const;
  return { level, bounds };
}

export function summary(values: number[]) {
  let total = 0;
  let active = 0;
  let streak = 0;
  let best = { len: 0, end: -1 };
  let top = 0;
  const byWeekday = Array.from({ length: 7 }, () => ({ sum: 0, n: 0 }));
  values.forEach((v, i) => {
    total += v;
    const wd = days[i]!.weekday;
    byWeekday[wd]!.sum += v;
    byWeekday[wd]!.n += 1;
    if (v > 0) {
      active++;
      streak++;
      if (streak > best.len) best = { len: streak, end: i };
    } else streak = 0;
    if (v > values[top]!) top = i;
  });
  const monthTotals = MONTHS.map((_, m) => values.slice(monthStart[m], monthStart[m + 1] ?? DAYS));
  return {
    total,
    active,
    streak: best,
    top,
    weekdayMeans: byWeekday.map((w) => w.sum / w.n),
    months: monthTotals.map((vs, m) => {
      let peak = 0;
      vs.forEach((v, k) => {
        if (v > vs[peak]!) peak = k;
      });
      return { total: vs.reduce((a, b) => a + b, 0), active: vs.filter((v) => v > 0).length, peak: monthStart[m]! + peak };
    }),
  };
}
