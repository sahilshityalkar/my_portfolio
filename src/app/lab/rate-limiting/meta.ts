import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "rate-limiting",
  index: "100",
  title: "Rate limiting",
  summary:
    "Run one sample stream of requests through a token bucket, a fixed window and a sliding window set to the same limit, and see which requests each admits and how many it lets through in its busiest stretch.",
  blurb: "One stream of requests through three limiters set to the same limit.",
  tech: "TypeScript · Canvas 2D",
  category: "Algorithms",
  notes: [
    "All three limiters are given the same rule, at most a given number of requests per window, and the same requests. The token bucket starts full, refills at limit divided by window tokens a second up to its size, and spends one token per request. The fixed window cuts the clock into windows that each admit the first requests to arrive. The sliding window keeps a log of admitted times and lets a request through only if fewer than the limit were admitted in the window before it.",
    "The shaded span in each lane is the most requests that limiter admitted inside one window’s length, wherever that window falls. In the opening stream the fixed window admits 10 requests in 2.2 seconds against a limit of 5 per 6, twice the limit: the burst just before 12 s fills one window and the burst just after fills the next. That boundary burst is the price of a counter that is one integer per client.",
    "The token bucket is not strict either: a full bucket can be spent at once and refills while it is being spent, so a window’s length can see the bucket’s size plus what refilled meanwhile (9 in the opening stream). In exchange it smooths a steady overload into an even trickle, where the fixed window admits a clump at the start of each window and then refuses everything. Only the sliding log holds the limit over every span, and it pays with a timestamp per admitted request.",
    "Here refused requests are not written to the log, so a client that keeps retrying is not punished for it; some implementations count every attempt instead. The bucket’s size follows the limit until you set it apart.",
  ],
  controls: [
    "Point at the timeline: read every limiter at that moment",
    "Click the request row: add or remove a request",
    "Timeline focused: arrows move the cursor, Shift for seconds, Enter adds or removes",
  ],
  added: "2026-12-03",
};
