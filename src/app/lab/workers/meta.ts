import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "workers",
  index: "091",
  title: "Workers",
  summary:
    "Run the same sieve of primes on the main thread and in a Web Worker while a marker moves across the page, and see which one stops the marker and for how long.",
  blurb: "Run one prime sieve on the main thread and in a worker, and see which stalls.",
  tech: "TypeScript · Web Workers · ES module workers · requestAnimationFrame · Canvas 2D",
  category: "Browser",
  notes: [
    "The sieve of Eratosthenes keeps one byte per number and crosses off the multiples of each prime from its square upward: millions of tight loop iterations with nothing to wait for. Both buttons run the same function from the same file, `sieve.ts`. The main thread imports it directly; the worker is a module worker created with `new Worker(new URL(\"./sieve.worker.ts\", import.meta.url), { type: \"module\" })`, which the bundler follows to build the worker’s own copy.",
    "The marker is the measuring instrument. During a trial a `requestAnimationFrame` loop on the main thread places it from the clock and notes the time of every frame, for 300 ms before the sieve and 300 ms after it answers. The drawing plots those frames. On the main thread the sieve runs inside one task, so no frame can run until it returns: the record shows a single gap as long as the sieve, and the marker on screen freezes and then jumps to where the clock says it should be. In the worker the same work runs on another thread and the frames keep their usual interval.",
    "A worker does not make the work faster: it often takes about as long, and the call to answer time adds the trip through `postMessage`. What it buys is a main thread that stays free for input, painting and the rest of the page. The first worker run also pays for starting the worker, measured separately as start-up. Only a few numbers cross between the threads here (the size going in; the count, the largest prime and the worker’s own timing coming back), so the copy costs next to nothing; send the whole array back and structured cloning would cost time of its own, unless the buffer is transferred.",
  ],
  controls: ["Numbers to sieve: arrow keys step, Page Up and Page Down jump", "Run on main thread, Run in a worker: one trial each"],
  added: "2026-12-03",
};
