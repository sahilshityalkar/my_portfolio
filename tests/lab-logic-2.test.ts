import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import {
  dayMatch,
  dayRule,
  describe as describeCron,
  instantsOf,
  list,
  never,
  nextClockChange,
  nextRuns,
  offsetAt,
  offsetText,
  parseCron,
  type Cron,
  type FieldName,
} from "../src/app/lab/cron/cron.ts";
import {
  apply,
  cancels,
  describe as describeCmd,
  fits,
  freeSpot,
  invert,
  letter,
  redo,
  run,
  sample,
  scrub,
  undo,
  type Cmd,
  type Shape,
  type State,
} from "../src/app/lab/undo/history.ts";
import { jqPath, jsPath, lineCol, parse, pointerOf, utf8, type JNode } from "../src/app/lab/json-explorer/parse.ts";
import { fringeAt, material, optics } from "../src/app/lab/glass/optics.ts";

// the rate limiter imports "@/lab/kit", an alias type stripping cannot resolve:
// map "@/x" to src/x.ts for this process, then load it
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) return nextResolve(new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href, context);
    return nextResolve(specifier, context);
  },
});
const { fixedWindow, slidingWindow, SPAN, stream, tokenBucket, worst } = await import("../src/app/lab/rate-limiting/engine.ts");

const close = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} is not close to ${b}`);
const iso = (t: number) => new Date(t).toISOString();

// ---------------------------------------------------------------- cron

function cron(text: string): Cron {
  const r = parseCron(text);
  if (!r.ok) throw new Error(`${text}: ${r.error.message}`);
  return r.cron;
}

test("cron: steps, ranges, lists and names expand to the values each field allows", () => {
  const cases: [string, FieldName, number[]][] = [
    ["*/15 * * * *", "minute", [0, 15, 30, 45]],
    ["5/20 * * * *", "minute", [5, 25, 45]],
    ["1-5,30,58-59 * * * *", "minute", [1, 2, 3, 4, 5, 30, 58, 59]],
    ["* 0-6/2 * * *", "hour", [0, 2, 4, 6]],
    ["* 9-17/4 * * *", "hour", [9, 13, 17]],
    ["* * 1,15 * *", "dom", [1, 15]],
    ["* * * JAN-MAR *", "month", [1, 2, 3]],
    ["* * * */3 *", "month", [1, 4, 7, 10]],
    ["* * * * mon-fri", "dow", [1, 2, 3, 4, 5]],
    ["* * * * 5-7", "dow", [0, 5, 6]], // 7 is Sunday too
    ["* * * * 0,7", "dow", [0]],
    ["* * * * *", "dow", [0, 1, 2, 3, 4, 5, 6]],
  ];
  for (const [text, name, values] of cases) assert.deepEqual(cron(text).fields[name].values, values, text);
});

test("cron: whitespace is normalised and macros expand to their five fields", () => {
  assert.deepEqual(cron("  0   0 *\t* * ").fields.minute.values, [0]);
  for (const [macro, five] of [
    ["@yearly", "0 0 1 1 *"],
    ["@annually", "0 0 1 1 *"],
    ["@monthly", "0 0 1 * *"],
    ["@weekly", "0 0 * * 0"],
    ["@DAILY", "0 0 * * *"],
    ["@hourly", "0 * * * *"],
  ]) {
    const c = cron(macro!);
    assert.equal(c.macro, macro!.toLowerCase());
    assert.deepEqual(c.fields, cron(five!).fields, macro);
  }
});

test("cron: malformed expressions are refused, naming the field at fault", () => {
  const cases: [string, FieldName | null][] = [
    ["", null],
    ["* * * *", null],
    ["0 * * * * *", null],
    ["0 0 * * * * 2026", null],
    ["@reboot", null],
    ["@every5m", null],
    ["60 * * * *", "minute"],
    ["* 24 * * *", "hour"],
    ["* * 0 * *", "dom"],
    ["* * * 13 *", "month"],
    ["* * * * 8", "dow"],
    ["5-1 * * * *", "minute"], // ranges do not wrap
    ["*/0 * * * *", "minute"],
    ["1/2/3 * * * *", "minute"],
    ["1,,2 * * * *", "minute"],
    ["? * * * *", "minute"],
    ["* * * FOO *", "month"],
    ["* * L * *", "dom"], // Quartz
    ["* * 15W * *", "dom"],
    ["* * * * MON#2", "dow"],
  ];
  for (const [text, field] of cases) {
    const r = parseCron(text);
    assert.equal(r.ok, false, text);
    if (!r.ok) {
      assert.equal(r.error.field, field, text);
      assert.ok(r.error.message.length > 0);
    }
  }
});

test("cron: a day no chosen month has parses, but never runs", () => {
  for (const text of ["0 0 31 2 *", "0 0 30 2 *", "0 0 31 4,6,9,11 *"]) {
    const c = cron(text);
    assert.match(never(c) ?? "", /no month chosen has a day/, text);
    assert.deepEqual(nextRuns(c, "UTC", Date.UTC(2026, 11, 13), 3).runs, [], text);
  }
  assert.equal(never(cron("0 0 31 2 *"))!, "no month chosen has a day 31");
  // the 29th of February exists in leap years
  assert.equal(never(cron("0 0 29 2 *")), null);
  // with a weekday too, either day may match, so it runs on February Mondays
  assert.equal(never(cron("0 0 31 2 1")), null);
});

test("cron: the 29th of February runs only in leap years", () => {
  const { runs } = nextRuns(cron("0 0 29 2 *"), "UTC", Date.UTC(2026, 11, 13), 2);
  assert.deepEqual(runs.map((r) => iso(r.t)), ["2028-02-29T00:00:00.000Z", "2032-02-29T00:00:00.000Z"]);
});

test("cron: Vixie's day rule, either day when both are restricted, both when one starts with *", () => {
  const either = cron("0 0 1 * MON");
  assert.equal(dayRule(either), "or");
  // [dom, dow, ok]
  for (const [d, w, ok] of [[1, 3, true], [2, 1, true], [2, 2, false]] as const) assert.equal(dayMatch(either, d, w).ok, ok, `${d}/${w}`);

  const both = cron("0 0 */2 * MON");
  assert.equal(dayRule(both), "and");
  for (const [d, w, ok] of [[3, 1, true], [2, 1, false], [3, 2, false]] as const) assert.equal(dayMatch(both, d, w).ok, ok, `${d}/${w}`);
  assert.deepEqual(dayMatch(both, 2, 1), { dom: false, dow: true, ok: false });
});

test("cron: next runs walk forward in UTC, strictly after now, with the matching day field", () => {
  // 13 December 2026 is a Sunday
  const { runs, skips } = nextRuns(cron("0 12 1 * MON"), "UTC", Date.UTC(2026, 11, 13), 5);
  assert.deepEqual(runs.map((r) => iso(r.t)), [
    "2026-12-14T12:00:00.000Z",
    "2026-12-21T12:00:00.000Z",
    "2026-12-28T12:00:00.000Z",
    "2027-01-01T12:00:00.000Z",
    "2027-01-04T12:00:00.000Z",
  ]);
  assert.deepEqual(runs[3]!.why, { dom: true, dow: false });
  assert.deepEqual(runs[4]!.why, { dom: false, dow: true });
  assert.deepEqual(skips, []);

  // a run due exactly now is not "next"
  const at = nextRuns(cron("0 12 * * *"), "UTC", Date.UTC(2026, 11, 14, 12), 1).runs;
  assert.equal(iso(at[0]!.t), "2026-12-15T12:00:00.000Z");
});

test("cron: spring forward in New York skips 02:30 and reports it apart", () => {
  const { runs, skips } = nextRuns(cron("30 2 * * *"), "America/New_York", Date.UTC(2026, 2, 7, 12), 2);
  assert.deepEqual(skips, [{ wall: { y: 2026, mo: 3, d: 8, h: 2, mi: 30 }, after: 0 }]);
  assert.deepEqual(runs.map((r) => iso(r.t)), ["2026-03-09T06:30:00.000Z", "2026-03-10T06:30:00.000Z"]);
  assert.deepEqual(runs.map((r) => r.offset), [-240, -240]);
  assert.deepEqual(instantsOf({ y: 2026, mo: 3, d: 8, h: 2, mi: 30 }, "America/New_York"), []);

  // Santiago moves its clocks at midnight: that day has no 00:00 at all
  const midnight = nextRuns(cron("0 0 * * *"), "America/Santiago", Date.UTC(2026, 8, 4, 12), 2);
  assert.deepEqual(midnight.runs.map((r) => iso(r.t)), ["2026-09-05T04:00:00.000Z", "2026-09-07T03:00:00.000Z"]);
  assert.deepEqual(midnight.skips, [{ wall: { y: 2026, mo: 9, d: 6, h: 0, mi: 0 }, after: 1 }]);
});

test("cron: fall back in New York runs 01:30 twice, marking the first and second pass", () => {
  const { runs } = nextRuns(cron("30 1 * * *"), "America/New_York", Date.UTC(2026, 9, 31, 12), 3);
  assert.deepEqual(runs.map((r) => iso(r.t)), ["2026-11-01T05:30:00.000Z", "2026-11-01T06:30:00.000Z", "2026-11-02T06:30:00.000Z"]);
  assert.deepEqual(runs.map((r) => r.offset), [-240, -300, -300]);
  assert.deepEqual(runs.map((r) => r.repeat), [1, 2, undefined]);
  // between the two passes (01:00 EST), only the second is still to come
  const later = nextRuns(cron("30 1 * * *"), "America/New_York", Date.UTC(2026, 10, 1, 6), 1).runs;
  assert.equal(iso(later[0]!.t), "2026-11-01T06:30:00.000Z");
  assert.equal(later[0]!.repeat, 2);
});

test("cron: in the repeated hour, runs come out in time order, not wall-clock order", () => {
  // 01:10 EDT on the night the clock goes back: 01:30 EDT comes before 01:00 EST
  const now = Date.UTC(2026, 10, 1, 5, 10);
  const { runs } = nextRuns(cron("0,30 1 * * *"), "America/New_York", now, 3);
  assert.deepEqual(runs.map((r) => iso(r.t)), ["2026-11-01T05:30:00.000Z", "2026-11-01T06:00:00.000Z", "2026-11-01T06:30:00.000Z"]);
  const every = nextRuns(cron("*/30 * * * *"), "America/New_York", now, 6).runs.map((r) => r.t);
  assert.deepEqual(every, [...every].sort((a, b) => a - b));
  assert.equal(new Set(every).size, every.length);
});

test("cron: offsets and the next clock change, north and south of the equator", () => {
  assert.equal(offsetAt(Date.UTC(2026, 0, 15), "America/New_York"), -300);
  assert.equal(offsetAt(Date.UTC(2026, 6, 15), "America/New_York"), -240);
  assert.equal(offsetAt(Date.UTC(2026, 6, 15), "Asia/Kolkata"), 330);
  const cases: [string, number, string, number, number][] = [
    ["America/New_York", Date.UTC(2026, 0, 1), "2026-03-08T07:00:00.000Z", -300, -240],
    ["Europe/London", Date.UTC(2026, 3, 1), "2026-10-25T01:00:00.000Z", 60, 0],
    ["Australia/Sydney", Date.UTC(2026, 0, 1), "2026-04-04T16:00:00.000Z", 660, 600],
  ];
  for (const [tz, from, at, before, after] of cases) {
    const c = nextClockChange(tz, from)!;
    assert.deepEqual({ at: iso(c.at), before: c.before, after: c.after }, { at, before, after }, tz);
  }
  assert.equal(nextClockChange("UTC", Date.UTC(2026, 0, 1)), null);
});

test("cron: offsetText and list read as words", () => {
  for (const [m, text] of [[0, "UTC"], [60, "UTC+1"], [-300, "UTC-5"], [330, "UTC+5:30"], [-570, "UTC-9:30"], [345, "UTC+5:45"]] as const)
    assert.equal(offsetText(m), text);
  assert.equal(list([]), "");
  assert.equal(list(["a"]), "a");
  assert.equal(list(["a", "b"]), "a and b");
  assert.equal(list(["a", "b", "c"], "or"), "a, b or c");
});

test("cron: describe reads common schedules in words", () => {
  const cases: [string, string][] = [
    ["0 9 * * 1-5", "At 09:00 on Monday through Friday."],
    ["*/15 * * * *", "Every 15 minutes."],
    ["@yearly", "At 00:00 on day 1 of the month in January."],
    ["0 0 1 * MON", "At 00:00 on day 1 of the month, or on any Monday."],
    ["*/10 9-17 * * *", "Every 10 minutes from 09:00 through 17:50."],
  ];
  for (const [text, words] of cases) assert.equal(describeCron(cron(text)), words, text);
});

// ---------------------------------------------------------------- undo

const A: Shape = { id: "A", kind: "block", x: 1, y: 1, w: 4, h: 3, hatch: false };

test("undo: every command followed by its inverse leaves the document as it was", () => {
  const doc = sample().doc;
  const C = doc.find((s) => s.id === "C")!;
  const cmds: Cmd[] = [
    { type: "add", shape: { ...A, id: "Z", x: 0, y: 0 }, index: 1, via: "click", n: 1 },
    { type: "delete", shape: C, index: 2, via: "keys", n: 1 },
    { type: "move", id: "A", dx: 3, dy: -2, via: "drag", n: 9 },
    { type: "resize", id: "B", dw: -1, dh: 2, via: "keys", n: 3 },
    { type: "hatch", id: "C", via: "keys", n: 1 },
  ];
  for (const c of cmds) {
    assert.notDeepEqual(apply(doc, c), doc, c.type);
    assert.deepEqual(apply(apply(doc, c), invert(c)), doc, c.type);
    assert.deepEqual(invert(invert(c)), c, c.type);
  }
});

test("undo: the sample has six commands applied and two to redo", () => {
  const s = sample();
  assert.equal(s.cursor, 6);
  assert.equal(s.history.length, 8);
  assert.deepEqual(s.doc.map((sh) => [sh.id, sh.x, sh.y, sh.w, sh.h, sh.hatch]), [
    ["A", 1, 5, 4, 3, false],
    ["B", 7, 1, 3, 5, true],
    ["C", 12, 2, 3, 4, false],
  ]);
});

test("undo: undo, redo and scrub move the cursor, clamped at either end", () => {
  const s = sample();
  const u = undo(s, 2);
  assert.equal(u.cursor, 4);
  assert.deepEqual(u.last, { steps: 2, dir: "undo" });
  assert.equal(u.doc.find((sh) => sh.id === "B")!.hatch, false);
  assert.equal(u.doc.find((sh) => sh.id === "C")!.w, 2);

  const all = undo(s, 100);
  assert.equal(all.cursor, 0);
  assert.deepEqual(all.doc, []);
  assert.deepEqual(all.last, { steps: 6, dir: "undo" });
  assert.equal(undo(all), all); // nothing left: the same state back

  const r = redo(s, 100);
  assert.equal(r.cursor, 8);
  assert.deepEqual(r.last, { steps: 2, dir: "redo" });
  assert.deepEqual(r.doc.map((sh) => sh.id), ["A", "B", "D"]);
  assert.equal(redo(r), r);

  assert.deepEqual(scrub(s, 3), undo(s, 3));
  assert.deepEqual(scrub(s, 8), redo(s, 2));
  assert.deepEqual(scrub(undo(s, 6), 6).doc, s.doc);
});

test("undo: a new command after an undo drops the redo branch and keeps it aside", () => {
  const s = run(sample(), { type: "hatch", id: "A", via: "keys", n: 1 });
  assert.equal(s.history.length, 7);
  assert.equal(s.cursor, 7);
  assert.equal(s.last, null);
  assert.equal(s.dropped!.at, 6);
  assert.deepEqual(s.dropped!.cmds.map((c) => c.type), ["add", "delete"]);
  assert.equal(s.made, 4);
  const added = run(s, { type: "add", shape: { ...A, id: "E", x: 0, y: 7, w: 2, h: 2 }, index: 3, via: "click", n: 1 });
  assert.equal(added.made, 5);
});

test("undo: merged nudges fold into one command, and nudges that cancel leave none", () => {
  const nudge = (dx: number, dy: number, via: Cmd["via"] = "keys"): Cmd => ({ type: "move", id: "A", dx, dy, via, n: 1 });
  const s0 = run(sample(), nudge(1, 0));
  const s1 = run(s0, nudge(2, -1), true);
  assert.equal(s1.history.length, 7);
  assert.deepEqual(s1.history[6], { ...nudge(3, -1), n: 2 });
  assert.deepEqual([s1.doc[0]!.x, s1.doc[0]!.y], [4, 4]);

  assert.equal(cancels(s1, nudge(-3, 1)), true);
  assert.equal(cancels(s1, nudge(-3, 0)), false);
  const s2 = run(s1, nudge(-3, 1), true);
  assert.equal(s2.history.length, 6);
  assert.equal(s2.cursor, 6);
  assert.deepEqual([s2.doc[0]!.x, s2.doc[0]!.y], [1, 5]);

  // a different input method, or no merge flag, starts a new command
  assert.equal(run(s0, nudge(1, 0, "drag"), true).history.length, 8);
  assert.equal(run(s0, nudge(1, 0)).history.length, 8);
  // with commands still to redo, nothing folds into the one before the cursor
  assert.equal(cancels(sample(), { type: "resize", id: "C", dw: -1, dh: -2, via: "keys", n: 1 }), false);
});

test("undo: history keeps the last forty commands; the document keeps the effect of older ones", () => {
  let s: State = { doc: [A], history: [], cursor: 0, dropped: null, last: null, made: 1 };
  for (let i = 0; i < 45; i++) s = run(s, { type: "hatch", id: "A", via: "keys", n: 1 });
  assert.equal(s.history.length, 40);
  assert.equal(s.cursor, 40);
  assert.equal(s.doc[0]!.hatch, true);
  // undoing everything that is left still leaves the first five toggles applied
  const back = undo(s, 100);
  assert.equal(back.cursor, 0);
  assert.equal(back.doc[0]!.hatch, true);
});

test("undo: commands in words, letters for new shapes", () => {
  const cases: [Cmd, string][] = [
    [{ type: "add", shape: A, index: 0, via: "click", n: 1 }, "Add block A, 4 × 3 at 1, 1"],
    [{ type: "delete", shape: { ...A, kind: "round" }, index: 0, via: "keys", n: 1 }, "Delete round A"],
    [{ type: "move", id: "A", dx: -2, dy: 0, via: "keys", n: 1 }, "Move A by −2, 0"],
    [{ type: "resize", id: "B", dw: 1, dh: -3, via: "keys", n: 1 }, "Resize B by +1, −3"],
    [{ type: "hatch", id: "C", via: "keys", n: 1 }, "Toggle hatching on C"],
  ];
  for (const [c, words] of cases) assert.equal(describeCmd(c), words);
  for (const [i, l] of [[0, "A"], [25, "Z"], [26, "A1"], [27, "B1"], [52, "A2"]] as const) assert.equal(letter(i), l);
});

test("undo: fits and freeSpot respect the grid and the other shapes", () => {
  const sh = (x: number, y: number, w: number, h: number): Shape => ({ id: "N", kind: "block", x, y, w, h, hatch: false });
  const cases: [Shape, boolean][] = [
    [sh(5, 1, 2, 2), true], // touching A's right edge is fine
    [sh(4, 1, 2, 2), false], // overlapping A
    [sh(14, 0, 2, 9), true], // the far corner, exactly
    [sh(15, 0, 2, 1), false], // past the right edge
    [sh(0, 8, 1, 2), false], // past the bottom
    [sh(-1, 0, 1, 1), false],
    [sh(0, 0, 0, 1), false], // empty
  ];
  for (const [s, ok] of cases) assert.equal(fits([A], s), ok, JSON.stringify(s));
  assert.equal(fits([A], { ...A, x: 2 }), true); // a shape never collides with itself

  assert.deepEqual(freeSpot([], 3, 2), { x: 0, y: 0 });
  assert.deepEqual(freeSpot([A], 2, 2), { x: 5, y: 0 });
  assert.equal(freeSpot([sh(0, 0, 16, 9)], 1, 1), null);
});

// ---------------------------------------------------------------- rate limiting

test("rate limiting: a token bucket starts full, spends a token a request, and refills to its burst", () => {
  const cfg = { limit: 2, window: 1, burst: 3 }; // 2 tokens a second, 3 at most
  const r = tokenBucket([0, 0, 0, 0, 0.5, 0.5, 2], cfg);
  assert.deepEqual(r.ok, [true, true, true, false, true, false, true]);
  assert.deepEqual(r.acc, [0, 0, 0, 0.5, 2]);
  close(r.level(-1), 3);
  close(r.level(0.25), 0.5);
  close(r.level(0.5), 0);
  close(r.level(10), 3);
});

test("rate limiting: a fixed window counts per window, and resets at the edge", () => {
  const r = fixedWindow([0, 0.2, 0.9, 1.0, 1.1, 1.5, 2.99], { limit: 2, window: 1, burst: 2 });
  assert.deepEqual(r.ok, [true, true, false, true, true, false, true]);
  assert.equal(r.level(0.95), 2);
  assert.equal(r.level(1.05), 1);
  assert.equal(r.level(1.2), 2);
  assert.equal(r.level(2.5), 0);
});

test("rate limiting: a sliding window looks back exactly one window from each request", () => {
  const r = slidingWindow([0, 0.2, 0.9, 1.0, 1.1, 1.5, 2.99], { limit: 2, window: 1, burst: 2 });
  // at 1.0 the request at 0 has just left the window; at 1.1 the one at 0.2 has not
  assert.deepEqual(r.ok, [true, true, false, true, false, true, true]);
  assert.deepEqual(r.acc, [0, 0.2, 1.0, 1.5, 2.99]);
  assert.equal(r.level(1.5), 2);
  assert.equal(r.level(2.6), 0);
});

test("rate limiting: worst finds the densest span shorter than a window", () => {
  const cases: [number[], number, { n: number; from: number; to: number }][] = [
    [[], 5, { n: 0, from: 0, to: 0 }],
    [[3], 5, { n: 1, from: 3, to: 3 }],
    [[0, 1, 2, 3], 2, { n: 2, from: 0, to: 1 }],
    [[0, 0.5, 0.9, 5], 1, { n: 3, from: 0, to: 0.9 }],
    [[0, 4, 4.5, 4.9, 5.2], 1, { n: 3, from: 4, to: 4.9 }],
  ];
  for (const [acc, w, best] of cases) assert.deepEqual(worst(acc, w), best, JSON.stringify(acc));
});

test("rate limiting: across a window edge a fixed window admits twice its limit; a sliding window never does", () => {
  const cfg = { limit: 5, window: 6, burst: 5 };
  const edge = stream("edge");
  assert.deepEqual(worst(fixedWindow(edge, cfg).acc, cfg.window), { n: 10, from: 10.8, to: 13 });
  for (const p of ["edge", "steady", "random"] as const) {
    const times = stream(p, 3);
    assert.ok(worst(slidingWindow(times, cfg).acc, cfg.window).n <= cfg.limit, p);
    for (const r of [tokenBucket(times, cfg), fixedWindow(times, cfg), slidingWindow(times, cfg)]) {
      assert.equal(r.ok.length, times.length);
      assert.equal(r.acc.length, r.ok.filter(Boolean).length);
    }
  }
});

test("rate limiting: sample streams are sorted, inside the timeline, and reproducible", () => {
  assert.equal(stream("edge").length, 26);
  assert.equal(stream("steady").length, 34);
  for (const p of ["edge", "steady", "random"] as const) {
    const s = stream(p, 4);
    assert.ok(s.every((t, i) => t >= 0 && t < SPAN && (i === 0 || s[i - 1]! <= t)), p);
    assert.ok(s.every((t) => Math.round(t * 100) / 100 === t), p);
  }
  assert.deepEqual(stream("random", 2), stream("random", 2));
  assert.notDeepEqual(stream("random", 2), stream("random", 3));
});

// ---------------------------------------------------------------- json explorer

function root(text: string): JNode {
  const r = parse(text);
  if (!r.ok) throw new Error(`${text}: ${r.error.message}`);
  return r.root;
}
const find = (n: JNode, pointer: string): JNode | undefined =>
  n.pointer === pointer ? n : n.children?.map((c) => find(c, pointer)).find(Boolean);

test("json: utf8 counts bytes as UTF-8 encodes them, and lineCol counts from 1", () => {
  // lone surrogate halves encode as U+FFFD (three bytes) and swallow nothing
  for (const s of ["", "a", "é", "€", "😀", "a😀é€", "\uD800é", "x\uDC00", "\uD800"]) assert.equal(utf8(s), Buffer.byteLength(s, "utf8"), s);
  assert.equal(utf8("a😀é", 1, 3), 4);
  const cases: [string, number, number, number][] = [
    ["ab\ncd", 0, 1, 1],
    ["ab\ncd", 2, 1, 3],
    ["ab\ncd", 4, 2, 2],
    ["\n\n", 2, 3, 1],
  ];
  for (const [text, pos, line, col] of cases) assert.deepEqual(lineCol(text, pos), { line, col }, `${JSON.stringify(text)} @ ${pos}`);
});

test("json: a parsed tree keeps kinds, values, source spans, pointers and counts", () => {
  const text = '{"a":[1,true,null],"b":{"c":"x"},"a/b~c":-2.5e3}';
  const r = root(text);
  assert.equal(r.kind, "object");
  assert.equal(r.count, 8);
  assert.equal(r.bytes, utf8(text));
  assert.deepEqual([r.start, r.end], [0, text.length]);
  const c = find(r, "/b/c")!;
  assert.deepEqual([c.kind, c.value, c.depth, c.key], ["string", "x", 2, "c"]);
  assert.deepEqual(c.path, ["b", "c"]);
  assert.equal(text.slice(c.start, c.end), '"x"');
  assert.equal(find(r, "/a/1")!.value, true);
  assert.equal(find(r, "/a/2")!.kind, "null");
  // a number keeps its source text; / and ~ are escaped in the pointer
  const odd = find(r, "/a~1b~0c")!;
  assert.deepEqual([odd.kind, odd.value, odd.key], ["number", "-2.5e3", "a/b~c"]);
  // whitespace between tokens does not count towards bytes
  assert.equal(root(' { "a" : [ 1 , 2 ] }\n').bytes, '{"a":[1,2]}'.length);
  assert.equal(root('"\\u00e9\\n\\/"').value, "é\n/");
});

test("json: repeated names are marked shadowed, and numbers JavaScript cannot hold are marked lossy", () => {
  const dup = root('{"a":1,"b":2,"a":3}');
  assert.deepEqual(dup.children!.map((c) => c.shadowed), [true, undefined, undefined]);
  const cases: [string, string | undefined][] = [
    ["9007199254740993", "9007199254740992"],
    ["9007199254740992", undefined],
    ["1e400", "Infinity"],
    ["-1e400", "-Infinity"],
    ["1e-400", "0"],
    ["0.1", undefined],
    ["-0", undefined],
    ["0e5", undefined],
  ];
  for (const [text, lossy] of cases) assert.equal(root(text).lossy, lossy, text);
});

test("json: errors point at the first character that breaks the text", () => {
  const cases: [string, number, number, number, RegExp][] = [
    ["", 0, 1, 1, /Empty/],
    ["[1,2,]", 4, 1, 5, /trailing comma before \]/],
    ['{"a":1,}', 6, 1, 7, /trailing comma before \}/],
    ["{'a':1}", 1, 1, 2, /double quotes/],
    ["{a:1}", 1, 1, 2, /must be in double quotes/],
    ['{"a" 1}', 5, 1, 6, /Expected : after the property name, found 1/],
    ['{"a":1 "b":2}', 7, 1, 8, /Missing comma/],
    ["[1 2]", 3, 1, 4, /Expected , or \] after an array item, found 2/],
    ["[1,,2]", 3, 1, 4, /empty slot/],
    ["[01]", 1, 1, 2, /leading zero/],
    ["0x1F", 0, 1, 1, /hexadecimal/],
    ["1.", 2, 1, 3, /decimal point must be followed/],
    ["-", 1, 1, 2, /minus sign/],
    ["+1", 0, 1, 1, /cannot start with \+/],
    ["tru", 0, 1, 1, /Unexpected word tru/],
    ["NaN", 0, 1, 1, /JavaScript, not JSON/],
    ["True", 0, 1, 1, /lower case/],
    ['"abc', 4, 1, 5, /line 1, column 1 is never closed/],
    ['"\\x"', 1, 1, 2, /not an escape/],
    ['"\\u12"', 1, 1, 2, /four hex digits/],
    ['"a\tb"', 2, 1, 3, /raw tab/],
    ["[1,\n  x]", 6, 2, 3, /Unexpected word x/],
    ["{} {}", 3, 1, 4, /More text after the value/],
    ["// hi\n1", 0, 1, 1, /no comments/],
    ["﻿1", 0, 1, 1, /byte order mark/],
  ];
  for (const [text, pos, line, col, message] of cases) {
    const r = parse(text);
    assert.equal(r.ok, false, text);
    if (r.ok) continue;
    assert.deepEqual({ pos: r.error.pos, line: r.error.line, col: r.error.col }, { pos, line, col }, JSON.stringify(text));
    assert.match(r.error.message, message, JSON.stringify(text));
  }
});

test("json: it accepts exactly what JSON.parse accepts, up to its depth limit of 500", () => {
  const texts = [
    "  1  ", "\t[]\r\n", "{}", "1e5", "-0.0e-0", "1E+2", '"\\ud83d"', '"a\u0001"', "[1,]", "01", "1.e3", ".5",
    "[true, false, null]", "nul", "truex", '{"a":{"b":[{}]}}', "[[]]]", '" "', " 1", "1 2",
  ];
  for (const t of texts) {
    let native = true;
    try {
      JSON.parse(t);
    } catch {
      native = false;
    }
    assert.equal(parse(t).ok, native, JSON.stringify(t));
  }
  const nest = (n: number) => "[".repeat(n) + "]".repeat(n);
  assert.equal(parse(nest(501)).ok, true);
  const deep = parse(nest(502));
  assert.equal(deep.ok, false);
  if (!deep.ok) assert.match(deep.error.message, /deeper than 500/);
});

test("json: paths in JavaScript, jq and JSON Pointer form", () => {
  const cases: [(string | number)[], string, string, string][] = [
    [[], "data", ".", ""],
    [[0], "data[0]", ".[0]", "/0"],
    [["a", 0, "b c", "$x"], 'data.a[0]["b c"].$x', '.a[0]."b c"."$x"', "/a/0/b c/$x"],
    [["a/b", "~"], 'data["a/b"]["~"]', '."a/b"."~"', "/a~1b/~0"],
  ];
  for (const [path, js, jq, ptr] of cases) {
    assert.equal(jsPath(path), js);
    assert.equal(jqPath(path), jq);
    assert.equal(pointerOf(path), ptr);
  }
});

// ---------------------------------------------------------------- glass (lens optics)

test("glass: a thin lens at 50 mm magnifies by 1 / (1 - hP), with no fringe without dispersion", () => {
  const cases: [number, number, number][] = [
    // power (D), magnification, focal length (mm)
    [0, 1, Infinity],
    [10, 2, 100],
    [16, 1 / (1 - 0.8), 62.5],
  ];
  for (const [power, mag, focal] of cases) {
    const o = optics(power, 0);
    for (const m of o.mag) close(m, mag);
    for (const d of o.image) close(d, 50 * mag);
    assert.equal(o.focal, focal);
    assert.equal(o.abbe, Infinity);
    close(fringeAt(o, 100), 0);
  }
});

test("glass: dispersion spreads the powers either side of the d line, so blue magnifies more than red", () => {
  const o = optics(10, 1 / 50);
  close(o.abbe, 50);
  close(o.mag[0], 1 / (1 - 0.05 * 9.9));
  assert.equal(o.mag[1], 2);
  close(o.mag[2], 1 / (1 - 0.05 * 10.1));
  assert.ok(o.mag[0] < o.mag[1] && o.mag[1] < o.mag[2]);
  // r (1 - M_C / M_F) = 100 (1 - 0.495 / 0.505)
  close(fringeAt(o, 100), 100 * (0.01 / 0.505));
  close(fringeAt(o, 0), 0);
});

test("glass: material names the nearest real glass within 3 of its Abbe number", () => {
  const cases: [number, string | null][] = [
    [64, "crown glass"],
    [60, "acrylic"],
    [36, "flint glass"],
    [28, "polycarbonate"], // a tie with dense flint keeps the first listed
    [26, "dense flint"],
    [45, null],
    [Infinity, null],
  ];
  for (const [abbe, name] of cases) assert.equal(material(abbe)?.name ?? null, name, String(abbe));
});
