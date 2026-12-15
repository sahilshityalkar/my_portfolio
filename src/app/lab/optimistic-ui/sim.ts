/**
 * A simulated server and three ways a client can show what it holds. Each
 * request reaches the server halfway through its latency, where it is
 * applied or rejected, and the answer comes back at the end. Time is the
 * stage clock in milliseconds; it runs only while a request is in flight.
 *
 * - confirmed: what the client has been told; the waiting UI shows this.
 * - optimistic: confirmed plus every change still in flight, replayed on top,
 *   so a failure removes exactly its own change.
 * - snapshot: the common shortcut, which remembers the value before each
 *   change and restores it if that change fails.
 */

export const ROWS = [
  { code: "A1", name: "Site plan" },
  { code: "A2", name: "Floor plans" },
  { code: "A3", name: "Sections" },
  { code: "A4", name: "Elevations" },
] as const;

export type Req = {
  id: number;
  row: number;
  delta: 1 | -1;
  sent: number;
  latency: number;
  /** Decided by the simulated server when the request is made (or on arrival, if it would go below zero), revealed when it arrives. */
  fails: boolean;
  arrived: boolean;
  done: number | null;
  /** The snapshot strategy's value before this change. */
  snap: number;
};

export type Said = { n: number; text: string };

export type Model = {
  clock: number;
  next: number;
  server: number[];
  confirmed: number[];
  snapshot: number[];
  reqs: Req[];
  rollbacks: number;
  said: Said[];
};

export const arrival = (r: Req) => r.sent + r.latency / 2;
export const answer = (r: Req) => r.sent + r.latency;
export const pending = (r: Req) => r.done === null;

/** Confirmed plus every change still in flight, replayed in order
 * under the server's own rule: never below zero. */
const replay = (confirmed: number, reqs: Iterable<Req>, row: number) => {
  let v = confirmed;
  for (const r of reqs) if (r.row === row && pending(r)) v = Math.max(0, v + r.delta);
  return v;
};
export const optimistic = (m: Model, row: number) => replay(m.confirmed[row]!, m.reqs, row);
export const inFlight = (m: Model, row?: number) => m.reqs.filter((r) => pending(r) && (row === undefined || r.row === row)).length;

export function initial(): Model {
  const start = [2, 3, 1, 0];
  return { clock: 0, next: 1, server: [...start], confirmed: [...start], snapshot: [...start], reqs: [], rollbacks: 0, said: [] };
}

export function send(m: Model, row: number, delta: 1 | -1, latency: number, fails: boolean): Model {
  const snap = m.snapshot[row]!;
  const snapshot = [...m.snapshot];
  snapshot[row] = snap + delta;
  const r: Req = { id: m.next, row, delta, sent: m.clock, latency, fails, arrived: false, done: null, snap };
  // keep the drawing's history bounded: settled requests beyond the last 40 are forgotten
  const reqs = [...m.reqs, r];
  const keep = reqs.length > 40 ? reqs.filter((x, i) => pending(x) || i >= reqs.length - 40) : reqs;
  return { ...m, next: m.next + 1, snapshot, reqs: keep };
}

/** Advance the clock, handling every arrival and answer that falls inside the step in time order. */
export function tick(m: Model, dt: number): Model {
  const until = m.clock + dt;
  type Ev = { t: number; kind: "arrive" | "answer"; id: number };
  const evs: Ev[] = [];
  for (const r of m.reqs) {
    if (!r.arrived && arrival(r) <= until) evs.push({ t: arrival(r), kind: "arrive", id: r.id });
    if (r.done === null && answer(r) <= until) evs.push({ t: answer(r), kind: "answer", id: r.id });
  }
  if (!evs.length) return { ...m, clock: until };
  evs.sort((a, b) => a.t - b.t || (a.kind === "arrive" ? -1 : 1));

  const server = [...m.server];
  const confirmed = [...m.confirmed];
  const snapshot = [...m.snapshot];
  const said = [...m.said];
  let rollbacks = m.rollbacks;
  const byId = new Map(m.reqs.map((r) => [r.id, { ...r }]));
  for (const e of evs) {
    const r = byId.get(e.id)!;
    if (e.kind === "arrive") {
      r.arrived = true;
      // the server also refuses a change that would take a count below zero
      if (!r.fails && server[r.row]! + r.delta < 0) r.fails = true;
      if (!r.fails) server[r.row] = server[r.row]! + r.delta;
      continue;
    }
    r.done = e.t;
    if (!r.fails) {
      confirmed[r.row] = confirmed[r.row]! + r.delta;
    } else {
      // the snapshot shortcut puts back the value it saw before this change
      snapshot[r.row] = r.snap;
      rollbacks++;
      const row = ROWS[r.row]!;
      const now = replay(confirmed[r.row]!, byId.values(), r.row);
      said.push({
        n: (said[said.length - 1]?.n ?? 0) + 1,
        text: `Could not save ${r.delta > 0 ? "plus" : "minus"} one on ${row.code} ${row.name}. Showing ${now} ${now === 1 ? "copy" : "copies"}.`,
      });
    }
  }
  const reqs = m.reqs.map((r) => byId.get(r.id)!);
  return { ...m, clock: until, server, confirmed, snapshot, rollbacks, said: said.slice(-6), reqs };
}

/**
 * Sample data: three quick clicks on A2 where the middle one fails and the
 * first answers last, and one on A1 in between. It is played through on load,
 * so the page opens on its settled result.
 */
export function sample(): Model {
  let m = initial();
  m = send(m, 1, 1, 1400, false);
  m = tick(m, 100);
  m = send(m, 0, 1, 500, false);
  m = tick(m, 100);
  m = send(m, 1, 1, 600, true);
  m = tick(m, 200);
  m = send(m, 1, 1, 900, false);
  m = tick(m, 1300);
  return m;
}
