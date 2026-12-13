/**
 * Cron, the classic five fields (minute, hour, day of month, month, day of
 * week) as Vixie cron reads them: parsed into sets, described in words, and
 * searched for the next runs on the wall clock of any IANA time zone.
 */

export type FieldName = "minute" | "hour" | "dom" | "month" | "dow";

export type Part = { from: number; to: number; step: number; star: boolean };

export type Field = {
  name: FieldName;
  text: string;
  parts: Part[];
  /** Sorted values the field allows. */
  values: number[];
  /** The field's text starts with *: what Vixie cron checks for the day rule. */
  star: boolean;
};

export type Cron = { fields: Record<FieldName, Field>; macro: string | null };
export type CronError = { field: FieldName | null; message: string };

export const ORDER: FieldName[] = ["minute", "hour", "dom", "month", "dow"];

export const RANGE: Record<FieldName, [number, number]> = {
  minute: [0, 59],
  hour: [0, 23],
  dom: [1, 31],
  month: [1, 12],
  dow: [0, 6],
};

export const LABEL: Record<FieldName, string> = {
  minute: "Minute",
  hour: "Hour",
  dom: "Day of month",
  month: "Month",
  dow: "Day of week",
};

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MON3 = MONTHS.map((m) => m.slice(0, 3).toUpperCase());
const DAY3 = DAYS.map((d) => d.slice(0, 3).toUpperCase());

const MACROS: Record<string, string> = {
  "@yearly": "0 0 1 1 *",
  "@annually": "0 0 1 1 *",
  "@monthly": "0 0 1 * *",
  "@weekly": "0 0 * * 0",
  "@daily": "0 0 * * *",
  "@midnight": "0 0 * * *",
  "@hourly": "0 * * * *",
};

class Bad extends Error {
  field: FieldName | null;
  constructor(field: FieldName | null, message: string) {
    super(message);
    this.field = field;
  }
}

function value(name: FieldName, tok: string): number {
  const up = tok.toUpperCase();
  if (name === "month" && MON3.includes(up)) return MON3.indexOf(up) + 1;
  if (name === "dow" && DAY3.includes(up)) return DAY3.indexOf(up);
  if (!/^\d+$/.test(tok)) {
    if (/^\d*[LW]$|#|^L/i.test(tok) && (name === "dom" || name === "dow"))
      throw new Bad(name, `${tok}: L, W and # are Quartz extensions, not standard cron`);
    if (/^[A-Za-z]+$/.test(tok)) {
      if (name === "month") throw new Bad(name, `${tok} is not a month: use 1 to 12 or JAN to DEC`);
      if (name === "dow") throw new Bad(name, `${tok} is not a day: use 0 to 7 or SUN to SAT`);
      throw new Bad(name, `${tok} is not a number: use ${RANGE[name][0]} to ${RANGE[name][1]}`);
    }
    throw new Bad(name, `${tok} is not a number`);
  }
  const v = Number(tok);
  const [lo, hi] = RANGE[name];
  // 7 is Sunday too
  if (name === "dow" && v === 7) return 7;
  if (v < lo || v > hi) throw new Bad(name, `${v} is outside ${LABEL[name].toLowerCase()} ${lo} to ${name === "dow" ? 7 : hi}`);
  return v;
}

function field(name: FieldName, text: string): Field {
  const [lo, hi] = RANGE[name];
  const parts: Part[] = [];
  const set = new Set<number>();
  for (const item of text.split(",")) {
    if (item === "") throw new Bad(name, "An empty item in a list: two commas in a row, or one at an end");
    const [range, stepText, extra] = item.split("/");
    if (extra !== undefined) throw new Bad(name, `${item} has two steps`);
    let step = 1;
    if (stepText !== undefined) {
      if (!/^\d+$/.test(stepText) || Number(stepText) === 0) throw new Bad(name, `The step in ${item} must be a whole number from 1`);
      step = Number(stepText);
    }
    let from: number;
    let to: number;
    let star = false;
    if (range === "*" || range === "?") {
      if (range === "?" && name !== "dom" && name !== "dow") throw new Bad(name, "? is Quartz shorthand for any day, allowed only in the day fields");
      from = lo;
      to = hi;
      star = true;
    } else if (range!.includes("-")) {
      const [a, b, c] = range!.split("-");
      if (c !== undefined || !a || !b) throw new Bad(name, `${range} is not a range: write it as 1-5`);
      from = value(name, a);
      to = value(name, b);
      if (from > to) throw new Bad(name, `The range ${range} runs backwards: cron ranges do not wrap around`);
    } else {
      from = value(name, range!);
      // a/step means from a to the end, stepping
      to = stepText !== undefined ? hi : from;
    }
    parts.push({ from, to, step, star });
    for (let v = from; v <= to; v += step) set.add(name === "dow" && v === 7 ? 0 : v);
  }
  return { name, text, parts, values: [...set].sort((a, b) => a - b), star: text.startsWith("*") || text.startsWith("?") };
}

export function parseCron(input: string): { ok: true; cron: Cron } | { ok: false; error: CronError } {
  try {
    let text = input.trim().replace(/\s+/g, " ");
    let macro: string | null = null;
    if (text.startsWith("@")) {
      const m = text.toLowerCase();
      if (m === "@reboot") throw new Bad(null, "@reboot runs once when the cron daemon starts: it has no schedule to list");
      if (!(m in MACROS)) throw new Bad(null, `${text} is not a cron macro: try @hourly, @daily, @weekly, @monthly or @yearly`);
      macro = m;
      text = MACROS[m]!;
    }
    if (!text) throw new Bad(null, "Empty: a cron expression has five fields");
    const toks = text.split(" ");
    if (toks.length === 6)
      throw new Bad(null, "Six fields: a seconds field (Quartz, Spring) or a year is not standard cron, which has five");
    if (toks.length === 7) throw new Bad(null, "Seven fields: that is Quartz, with seconds and a year; standard cron has five");
    if (toks.length !== 5) throw new Bad(null, `${toks.length} ${toks.length === 1 ? "field" : "fields"}: a cron expression has five, minute hour day month weekday`);
    const fields = Object.fromEntries(ORDER.map((n, i) => [n, field(n, toks[i]!)])) as Record<FieldName, Field>;
    return { ok: true, cron: { fields, macro } };
  } catch (e) {
    if (!(e instanceof Bad)) throw e;
    return { ok: false, error: { field: e.field, message: e.message } };
  }
}

/** Why an expression that parses can still never run: a day no chosen month has. */
export function never(c: Cron): string | null {
  const { dom, month } = c.fields;
  if (dom.star) return null;
  const longest = Math.max(...month.values.map((m) => [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]!));
  if (dom.values.some((d) => d <= longest)) return null;
  if (dayRule(c) === "or") return null;
  return `no month chosen has a day ${list(dom.values.map(String), "or")}`;
}

/** Vixie cron: if either day field starts with *, a day must match both; otherwise either. */
export const dayRule = (c: Cron) => (c.fields.dom.star || c.fields.dow.star ? "and" : "or");

export function dayMatch(c: Cron, dom: number, dow: number) {
  const a = c.fields.dom.values.includes(dom);
  const b = c.fields.dow.values.includes(dow);
  return { dom: a, dow: b, ok: dayRule(c) === "and" ? a && b : a || b };
}

// ---------------------------------------------------------------- words

const ordinal = (n: number) => {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${s}`;
};
export function list(items: string[], last = "and") {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} ${last} ${items[items.length - 1]}`;
}
const pad = (n: number) => String(n).padStart(2, "0");
const isAll = (f: Field) => f.parts.length === 1 && f.parts[0]!.star && f.parts[0]!.step === 1;
const singles = (f: Field) => f.parts.every((p) => p.from === p.to);

function name(f: FieldName, v: number) {
  if (f === "month") return MONTHS[v - 1]!;
  if (f === "dow") return DAYS[v % 7]!;
  return String(v);
}

/** One part of a field in words, as a phrase that follows "at", "on" or "in". */
function partWords(f: FieldName, p: Part, unit: string) {
  const [lo, hi] = RANGE[f];
  const n = (v: number) => name(f, v);
  if (p.from === p.to) return n(p.from);
  if ((f === "dow" || f === "month") && p.step > 1) {
    // every 2nd day of the week or month reads better as the names themselves
    const names: string[] = [];
    for (let v = p.from; v <= p.to; v += p.step) if (!names.includes(n(v))) names.push(n(v));
    return list(names, f === "dow" ? "or" : "and");
  }
  const whole = p.from === lo && (p.to === hi || (f === "dow" && p.to === 7));
  if (p.step === 1) {
    if (whole) return `every ${unit}`;
    return f === "minute" || f === "hour" ? `every ${unit} from ${n(p.from)} through ${n(p.to)}` : `${n(p.from)} through ${n(p.to)}`;
  }
  const every = `every ${ordinal(p.step)} ${unit}`;
  return whole ? every : `${every} from ${n(p.from)} through ${n(p.to)}`;
}

export function describe(c: Cron): string {
  const { minute, hour, dom, month, dow } = c.fields;
  let time: string;
  if (singles(minute) && singles(hour) && minute.values.length * hour.values.length <= 6) {
    const times = hour.values.flatMap((h) => minute.values.map((m) => `${pad(h)}:${pad(m)}`));
    time = `At ${list(times)}`;
  } else if (minute.parts.length === 1 && minute.parts[0]!.star && hour.parts.length === 1 && hour.parts[0]!.step === 1 && !isAll(hour)) {
    // a stepped or every-minute field inside one block of hours reads best as clock times
    const st = minute.parts[0]!.step;
    const h = hour.parts[0]!;
    const first = `${pad(h.from)}:${pad(minute.values[0]!)}`;
    const last = `${pad(h.to)}:${pad(minute.values[minute.values.length - 1]!)}`;
    time = `${st === 1 ? "Every minute" : `Every ${st} minutes`} from ${first} through ${last}`;
  } else if (singles(minute) && isAll(hour)) {
    time = `At minute${minute.values.length > 1 ? "s" : ""} ${list(minute.values.map(String))} of every hour`;
  } else {
    // lists and plain ranges of minutes read as "At minutes 0 and 30", "At minutes 1 through 5"
    const plain = minute.parts.every((p) => p.step === 1 && !p.star);
    const m = isAll(minute)
      ? "Every minute"
      : minute.parts.length === 1 && minute.parts[0]!.star
        ? `Every ${minute.parts[0]!.step} minutes`
        : plain
          ? `At minute${minute.values.length > 1 ? "s" : ""} ${list(minute.parts.map((p) => (p.from === p.to ? String(p.from) : `${p.from} through ${p.to}`)))}`
          : `At minute ${list(minute.parts.map((p) => partWords("minute", p, "minute")))}`.replace("At minute every", "Every");
    const h = isAll(hour)
      ? plain
        ? " of every hour"
        : ""
      : singles(hour)
        ? ` past hour ${list(hour.values.map(String))}`
        : ` past ${list(hour.parts.map((p) => (p.from === p.to ? `hour ${p.from}` : partWords("hour", p, "hour"))))}`;
    time = m + h;
  }
  const domW = list(dom.parts.map((p) => partWords("dom", p, "day of the month")));
  const dowW = list(dow.parts.map((p) => partWords("dow", p, "day of the week")), "or");
  const domP = domW.startsWith("every") ? domW : `day${dom.values.length > 1 ? "s" : ""} ${domW} of the month`;
  let day = "";
  const domAll = isAll(dom);
  const dowAll = isAll(dow);
  if (dayRule(c) === "or") day = ` on ${domP}, or on any ${dowW}`;
  else if (!domAll && dowAll) day = ` on ${domP}`;
  else if (domAll && !dowAll) day = ` on ${dowW}`;
  // both restricted, but one starts with *: Vixie cron then requires both
  else if (!domAll && !dowAll) day = ` on ${domP}, but only if it is also ${dowW.startsWith("every") ? dowW : `a ${dowW}`}`;
  const mon = isAll(month) ? "" : ` in ${list(month.parts.map((p) => partWords("month", p, "month")))}`;
  return `${time}${day}${mon}.`;
}

// ---------------------------------------------------------------- time zones

type Wall = { y: number; mo: number; d: number; h: number; mi: number };

const fmts = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string) {
  let f = fmts.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
    });
    fmts.set(tz, f);
  }
  return f;
}

/** The wall clock in `tz` at instant t. */
export function wallAt(t: number, tz: string): Wall {
  const o: Record<string, number> = {};
  for (const p of fmt(tz).formatToParts(t)) if (p.type !== "literal") o[p.type] = Number(p.value);
  return { y: o.year!, mo: o.month!, d: o.day!, h: o.hour! % 24, mi: o.minute! };
}

/** Minutes the zone is ahead of UTC at instant t. */
export function offsetAt(t: number, tz: string) {
  const w = wallAt(t, tz);
  const asUtc = Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi);
  return Math.round((asUtc - Math.floor(t / 60000) * 60000) / 60000);
}

const same = (a: Wall, b: Wall) => a.y === b.y && a.mo === b.mo && a.d === b.d && a.h === b.h && a.mi === b.mi;

/** Every instant at which the clock in `tz` reads this wall time: none in a gap, two in a repeated hour. */
export function instantsOf(w: Wall, tz: string) {
  const W = Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi);
  const offs = new Set([offsetAt(W - 86400000, tz), offsetAt(W, tz), offsetAt(W + 86400000, tz)]);
  const out: number[] = [];
  for (const o of offs) {
    const t = W - o * 60000;
    if (same(wallAt(t, tz), w) && !out.includes(t)) out.push(t);
  }
  return out.sort((a, b) => a - b);
}

export type Run = {
  t: number;
  wall: Wall;
  offset: number;
  why: { dom: boolean; dow: boolean };
  /** The hour this run falls in happens twice today: this is its first or second pass. */
  repeat?: 1 | 2;
};
export type Skip = { wall: Wall; after: number };

/**
 * The next `count` runs after `now`, by walking local dates forward and
 * trying each allowed hour and minute, for up to `years` years. Wall times
 * that a clock change skips are reported apart.
 */
export const YEARS = 40;

export function nextRuns(c: Cron, tz: string, now: number, count = 10, years = YEARS) {
  const runs: Run[] = [];
  const skips: Skip[] = [];
  const start = wallAt(now, tz);
  const { minute, hour, month } = c.fields;
  const day = Date.UTC(start.y, start.mo - 1, start.d);
  for (let k = 0; k < years * 366 && runs.length < count; k++) {
    const date = new Date(day + k * 86400000);
    const y = date.getUTCFullYear();
    const mo = date.getUTCMonth() + 1;
    const d = date.getUTCDate();
    if (!month.values.includes(mo)) continue;
    const why = dayMatch(c, d, date.getUTCDay());
    if (!why.ok) continue;
    // a day's runs are gathered, then put in time order: when the clock goes
    // back, a later wall time's first pass comes before an earlier one's second
    const today: Run[] = [];
    const gaps: Skip["wall"][] = [];
    for (const h of hour.values) {
      for (const mi of minute.values) {
        const wall = { y, mo, d, h, mi };
        // on the first day, a wall time at or before the clock now is past, except
        // near a clock going back, where it can come round again: the instants decide
        const past = k === 0 && (h < start.h || (h === start.h && mi <= start.mi));
        if (past && (start.h - h) * 60 + start.mi - mi > 180) continue;
        const all = instantsOf(wall, tz);
        if (!all.length) {
          if (!past) gaps.push(wall);
          continue;
        }
        all.forEach((t, i) => {
          if (t > now) today.push({ t, wall, offset: offsetAt(t, tz), why: { dom: why.dom, dow: why.dow }, repeat: all.length > 1 ? ((i + 1) as 1 | 2) : undefined });
        });
      }
      // enough runs, and two clear hours past the last one needed: nothing
      // later in the day can come before it
      const need = count - runs.length;
      if (today.length >= need) {
        today.sort((a, b) => a.t - b.t);
        if (h >= today[need - 1]!.wall.h + 2) break;
      }
    }
    today.sort((a, b) => a.t - b.t);
    const before = runs.length;
    // a skipped time sits among the day's runs by wall clock (a day with a gap
    // has no repeats, so wall order is time order there)
    const mins = (w: Skip["wall"]) => w.h * 60 + w.mi;
    for (const wall of gaps) {
      const after = before + today.filter((r) => mins(r.wall) < mins(wall)).length;
      if (after < count) skips.push({ wall, after });
    }
    runs.push(...today.slice(0, count - before));
  }
  return { runs, skips };
}

/** The next change of UTC offset in `tz` after `from`, to the minute, within a year and a half. */
export function nextClockChange(tz: string, from: number) {
  const step = 6 * 3600000;
  let t = from;
  const o0 = offsetAt(t, tz);
  for (let i = 0; i < (550 * 24) / 6; i++, t += step) {
    if (offsetAt(t + step, tz) !== o0) {
      let lo = t;
      let hi = t + step;
      while (hi - lo > 60000) {
        const mid = Math.floor((lo + hi) / 2 / 60000) * 60000;
        if (offsetAt(mid, tz) === o0) lo = mid;
        else hi = mid;
      }
      return { at: hi, before: o0, after: offsetAt(hi, tz) };
    }
  }
  return null;
}

export const offsetText = (m: number) => (m === 0 ? "UTC" : `UTC${m > 0 ? "+" : "-"}${Math.floor(Math.abs(m) / 60)}${Math.abs(m) % 60 ? `:${pad(Math.abs(m) % 60)}` : ""}`);
