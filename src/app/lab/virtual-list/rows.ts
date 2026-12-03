import { rng } from "@/lab/kit";

/**
 * Sample data: 100,000 log lines that exist only as a function of their row
 * number. Nothing is stored; a row is made when it is drawn and thrown away
 * when it scrolls out, and the same number always makes the same line.
 */

export const ROWS = 100_000;

export type Level = "INFO" | "WARN" | "ERROR";
export type Row = { n: number; time: string; level: Level; service: string; text: string };

const services = ["auth", "billing", "search", "cache", "mailer", "gateway", "images", "queue"];
const methods = ["GET", "POST", "PUT", "DELETE"];
const paths = ["/api/orders", "/api/users", "/api/search", "/api/cart", "/health", "/api/invoices", "/static/app.js"];
const keys = ["region", "shard", "attempt", "latency_ms", "bytes", "user", "trace", "retry_after", "pool", "queue_depth", "node", "build", "status", "worker"];
const regions = ["eu-west", "us-east", "ap-south", "sa-east"];

const pad = (v: number, n = 2) => String(v).padStart(n, "0");
const hex = (r: () => number, n: number) => Array.from({ length: n }, () => Math.floor(r() * 16).toString(16)).join("");

export function row(n: number): Row {
  const r = rng(n * 2654435761 + 12345);
  const pick = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)]!;
  const int = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));

  // about 0.4 s between lines, so the log covers some eleven hours
  const t = n * 0.4 + r() * 0.35;
  const time = `${pad(Math.floor(t / 3600) % 24)}:${pad(Math.floor(t / 60) % 60)}:${pad(Math.floor(t) % 60)}.${pad(Math.floor((t % 1) * 1000), 3)}`;

  const roll = r();
  const level: Level = roll < 0.05 ? "ERROR" : roll < 0.2 ? "WARN" : "INFO";
  const service = pick(services);

  const kind = int(0, 4);
  let text =
    kind === 0
      ? `${pick(methods)} ${pick(paths)} returned ${level === "ERROR" ? pick([500, 502, 503]) : pick([200, 201, 204, 304])} in ${int(2, 900)} ms`
      : kind === 1
        ? `cache ${r() < 0.5 ? "miss" : "hit"} for key ${service}:${hex(r, 8)}`
        : kind === 2
          ? `session ${hex(r, 12)} renewed`
          : kind === 3
            ? `job ${int(1000, 9999)} finished: ${int(1, 5000)} items processed, ${int(0, 40)} failed`
            : `connection pool ${pick(regions)} at ${int(10, 100)} percent`;

  // some lines carry context, and a few carry a lot: this is what makes the heights vary
  const extra = r();
  const pairs = extra < 0.55 ? 0 : extra < 0.85 ? int(2, 5) : extra < 0.97 ? int(6, 12) : int(14, 28);
  if (pairs) {
    const ctx: string[] = [];
    for (let i = 0; i < pairs; i++) ctx.push(`${pick(keys)}=${r() < 0.5 ? int(0, 99999) : hex(r, int(4, 10))}`);
    text += ` · ${ctx.join(" ")}`;
  }
  return { n, time, level, service, text };
}
