/**
 * The sieve of Eratosthenes, the one copy both sides run: the main thread
 * imports it directly and the worker imports it into its own module graph.
 * One byte per number, crossed off from each prime's square upward.
 */
export function sieve(n: number): { count: number; last: number } {
  const crossed = new Uint8Array(n + 1);
  let count = 0;
  let last = 0;
  for (let i = 2; i <= n; i++) {
    if (crossed[i]) continue;
    count++;
    last = i;
    for (let j = i * i; j <= n; j += i) crossed[j] = 1;
  }
  return { count, last };
}

export type SieveRequest = { id: number; n: number };
export type SieveReply = { type: "ready" } | { type: "done"; id: number; count: number; last: number; ms: number };
