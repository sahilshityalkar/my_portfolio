/**
 * The toast queue as plain data, so the stage, the drawing and the live
 * regions all read one model. Time is the stage clock in milliseconds: it
 * only advances on animation frames, so a hidden tab or an off-screen stage
 * stops it, and no toast can expire while nobody could see it.
 */

export type Kind = "saved" | "deleted" | "failed" | "export" | "uploaded" | "restored";
export type Reason = "timer" | "escape" | "close" | "action" | "cleared";
/** Why the timers are stopped, if they are. */
export type PausedBy = "pointer" | "focus" | null;

export type Toast = {
  id: number;
  kind: Kind;
  title: string;
  body: string;
  action: string | null;
  /** Announced with role="alert" and never times out. */
  urgent: boolean;
  raised: number;
  shown: number | null;
  /** Time counted on screen while not paused. */
  elapsed: number;
  pauses: [number, number | null][];
  ended: number | null;
  reason: Reason | null;
};

export type Said = { n: number; text: string; urgent: boolean };

export type Model = {
  clock: number;
  next: number;
  toasts: Toast[];
  said: Said[];
  /** Most toasts on screen at once. */
  max: number;
  /** Milliseconds a timed toast stays on screen, counted while not paused. */
  duration: number;
  pausedBy: PausedBy;
  /** Counters that vary the sample messages. */
  rev: number;
  layer: number;
  sheet: number;
};

const LAYERS = ["Dimensions", "Hatching", "Grid", "Notes", "Section marks"];
const SHEETS = ["A3", "A4", "A5", "A1"];

export const live = (t: Toast) => t.shown !== null && t.ended === null;
export const waiting = (t: Toast) => t.shown === null && t.ended === null;
export const onScreen = (m: Model) => m.toasts.filter(live).sort((a, b) => b.id - a.id);
export const queued = (m: Model) => m.toasts.filter(waiting).sort((a, b) => a.id - b.id);
/** Timed toasts on screen: the ones whose clocks run. */
export const counting = (m: Model) => m.toasts.some((t) => live(t) && !t.urgent);
export const left = (m: Model, t: Toast) => Math.max(0, m.duration - t.elapsed);
export const pausedTotal = (t: Toast, now: number) => t.pauses.reduce((s, [a, b]) => s + ((b ?? now) - a), 0);

function make(m: Model, kind: Kind): Model {
  const id = m.next;
  let { rev, layer, sheet } = m;
  let title = "";
  let body = "";
  let action: string | null = null;
  let urgent = false;
  switch (kind) {
    case "saved":
      title = "Drawing saved";
      body = `Sheet A2, revision ${rev++}`;
      break;
    case "deleted":
      title = "Layer deleted";
      body = `${LAYERS[layer++ % LAYERS.length]} on sheet A2`;
      action = "Undo";
      break;
    case "failed":
      title = "Upload failed";
      body = `Sheet ${SHEETS[sheet++ % SHEETS.length]}, connection lost`;
      action = "Retry";
      urgent = true;
      break;
    case "export":
      title = "Export ready";
      body = "Sheet set as PDF, 6 sheets";
      break;
    case "uploaded":
      title = "Sheet uploaded";
      body = "On the second try";
      break;
    case "restored":
      title = "Layer restored";
      body = "Undo put it back";
      break;
  }
  const t: Toast = { id, kind, title, body, action, urgent, raised: m.clock, shown: null, elapsed: 0, pauses: [], ended: null, reason: null };
  return { ...m, next: id + 1, rev, layer, sheet, toasts: [...m.toasts, t] };
}

/** Bring queued toasts on screen while there is room; each is announced as it appears, not when it was raised. */
function promote(m: Model): Model {
  let room = m.max - m.toasts.filter(live).length;
  if (room <= 0 || !m.toasts.some(waiting)) return m;
  const said = [...m.said];
  const toasts = m.toasts.map((t) => {
    if (room <= 0 || !waiting(t)) return t;
    room--;
    const n = (said[said.length - 1]?.n ?? 0) + 1;
    said.push({ n, urgent: t.urgent, text: `${t.urgent ? "Error: " : ""}${t.title}. ${t.body}.${t.action ? ` ${t.action} available.` : ""}` });
    const pauses: Toast["pauses"] = m.pausedBy && !t.urgent ? [[m.clock, null]] : [];
    return { ...t, shown: m.clock, pauses };
  });
  return { ...m, toasts, said: said.slice(-40) };
}

/** Drop history that no longer fits the drawing. */
function prune(m: Model): Model {
  if (m.toasts.length <= 24) return m;
  const ended = m.toasts.filter((t) => t.ended !== null);
  const drop = new Set(ended.slice(0, m.toasts.length - 24).map((t) => t.id));
  return { ...m, toasts: m.toasts.filter((t) => !drop.has(t.id)) };
}

export function raise(m: Model, ...kinds: Kind[]): Model {
  let out = m;
  for (const k of kinds) out = make(out, k);
  return prune(promote(out));
}

export function dismiss(m: Model, id: number, reason: Reason): Model {
  const t = m.toasts.find((x) => x.id === id);
  if (!t || t.ended !== null) return m;
  let out: Model = {
    ...m,
    toasts: m.toasts.map((x) =>
      x.id === id ? { ...x, ended: m.clock, reason, pauses: x.pauses.map(([a, b]): [number, number | null] => [a, b ?? m.clock]) } : x,
    ),
  };
  if (reason === "action") out = make(out, t.kind === "failed" ? "uploaded" : "restored");
  return prune(promote(out));
}

export function clearAll(m: Model): Model {
  let out = m;
  for (const t of m.toasts) if (t.ended === null) out = dismiss(out, t.id, "cleared");
  return out;
}

/** Open or close the pause span on every timed toast on screen. */
function setPaused(m: Model, by: PausedBy): Model {
  if (by === m.pausedBy) return m;
  const toasts = m.toasts.map((t) => {
    if (!live(t) || t.urgent) return t;
    if (by && !m.pausedBy) return { ...t, pauses: [...t.pauses, [m.clock, null] as [number, number | null]] };
    if (!by && m.pausedBy) return { ...t, pauses: t.pauses.map(([a, b]): [number, number | null] => [a, b ?? m.clock]) };
    return t;
  });
  return { ...m, toasts, pausedBy: by };
}

/** Advance the clock by dt milliseconds: unpaused timed toasts count down, expired ones leave, queued ones enter. */
export function tick(m: Model, dt: number, by: PausedBy): Model {
  let out = setPaused(m, by);
  const clock = out.clock + dt;
  const toasts = out.toasts.map((t) => {
    if (!live(t) || t.urgent || out.pausedBy) return t;
    const elapsed = t.elapsed + dt;
    if (elapsed < out.duration) return { ...t, elapsed };
    // it ran out part way through this frame: end it at the exact moment
    const at = out.clock + (out.duration - t.elapsed);
    return { ...t, elapsed: out.duration, ended: at, reason: "timer" as const };
  });
  out = { ...out, clock, toasts };
  return prune(promote(out));
}

export function setMax(m: Model, max: number): Model {
  return promote({ ...m, max });
}

export function setDuration(m: Model, duration: number): Model {
  return { ...m, duration };
}

/** Sample data: a burst of five raised at once into a stack of three. */
export function sample(): Model {
  const m: Model = { clock: 0, next: 1, toasts: [], said: [], max: 3, duration: 6000, pausedBy: null, rev: 14, layer: 0, sheet: 0 };
  return raise(m, "saved", "deleted", "failed", "export", "saved");
}
