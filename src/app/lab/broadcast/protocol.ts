/**
 * The marker's protocol over BroadcastChannel. The channel itself only
 * delivers: no presence, no acknowledgement, no ordering between senders.
 * Everything else, who is listening and who holds the marker, is built
 * from these few messages.
 */

export const CHANNEL = "lab-broadcast";

/** The one shared thing. `v` counts changes of holder; `seq` counts moves within one holding. */
export type Marker = { owner: string; x: number; y: number; v: number; seq: number };

export type Msg =
  | { t: "hello"; from: string; sent: number }
  | { t: "here"; from: string; sent: number; marker: Marker | null }
  | { t: "state"; from: string; sent: number; marker: Marker; why: "create" | "move" | "take" | "pass" | "adopt" }
  | { t: "bye"; from: string; sent: number; marker: Marker | null };

/**
 * Should `next` replace `cur`? A later holding (higher v) always wins. Two
 * tabs that take the marker at the same moment both produce the same v; the
 * lower tab id wins, and since every tab applies the same rule they all end
 * up agreeing without another round of messages. Within one holding, a
 * later move (higher seq) wins, so a late, reordered move is dropped.
 */
export function wins(next: Marker, cur: Marker | null): boolean {
  if (!cur) return true;
  if (next.v !== cur.v) return next.v > cur.v;
  if (next.owner !== cur.owner) return next.owner < cur.owner;
  return next.seq > cur.seq;
}

/** A short id for this tab, four characters that are easy to tell apart. */
export function tabId(): string {
  const abc = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => abc[b % abc.length]).join("");
}

/** A wall-clock time in ms that two tabs of one browser can compare. */
export const stamp = () => performance.timeOrigin + performance.now();

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
