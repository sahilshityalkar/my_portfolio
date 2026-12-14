/**
 * The snippets. Each one is written twice, on purpose: `code` is the text the
 * page shows and `run` is the same program as a function, so a minifier can
 * rename what it likes without the shown code drifting from what runs. Every
 * `log` call in `code` appears in `logs`, in reading order.
 */

/** How a log call was reached: straight from the script, or from a callback of one of these. */
export type Via = "sync" | "then" | "microtask" | "await" | "timeout" | "frame";
/** The queue that callback waited in. */
export type Kind = "sync" | "micro" | "task" | "frame";

export const kindOf: Record<Via, Kind> = {
  sync: "sync",
  then: "micro",
  microtask: "micro",
  await: "micro",
  timeout: "task",
  frame: "frame",
};

export const viaName: Record<Via, string> = {
  sync: "sync",
  then: "then",
  microtask: "microtask",
  await: "await",
  timeout: "timeout",
  frame: "rAF",
};

export type Snippet = {
  id: string;
  title: string;
  code: string;
  logs: { label: string; via: Via }[];
  run: (log: (label: string) => void) => void;
  /** True when the order depends on timing and can differ between runs. */
  varies?: boolean;
  /** What the run shows, one or two sentences. */
  lesson: string;
};

export const snippets: Snippet[] = [
  {
    id: "basics",
    title: "Sync, microtask, timeout",
    code: `log("A");
setTimeout(() => log("B"), 0);
Promise.resolve().then(() => log("C"));
queueMicrotask(() => log("D"));
log("E");`,
    logs: [
      { label: "A", via: "sync" },
      { label: "B", via: "timeout" },
      { label: "C", via: "then" },
      { label: "D", via: "microtask" },
      { label: "E", via: "sync" },
    ],
    run: (log) => {
      log("A");
      setTimeout(() => log("B"), 0);
      Promise.resolve().then(() => log("C"));
      queueMicrotask(() => log("D"));
      log("E");
    },
    lesson:
      "The script runs to its end first. Then the microtask queue is drained in order, .then callbacks and queueMicrotask callbacks alike, and only after that can the loop take the next task: the timeout, even at 0 ms.",
  },
  {
    id: "chains",
    title: "Microtasks that queue microtasks",
    code: `setTimeout(() => log("A"), 0);
Promise.resolve()
  .then(() => {
    log("B");
    queueMicrotask(() => log("C"));
  })
  .then(() => log("D"));
Promise.resolve().then(() => log("E"));
log("F");`,
    logs: [
      { label: "A", via: "timeout" },
      { label: "B", via: "then" },
      { label: "C", via: "microtask" },
      { label: "D", via: "then" },
      { label: "E", via: "then" },
      { label: "F", via: "sync" },
    ],
    run: (log) => {
      setTimeout(() => log("A"), 0);
      Promise.resolve()
        .then(() => {
          log("B");
          queueMicrotask(() => log("C"));
        })
        .then(() => log("D"));
      Promise.resolve().then(() => log("E"));
      log("F");
    },
    lesson:
      "A chained then is queued only when the one before it settles, so E, queued by the script, overtakes D. The queue is drained until it is empty, including microtasks added while draining, before the timeout gets a turn.",
  },
  {
    id: "await",
    title: "await",
    code: `async function f() {
  log("A");
  await null;
  log("B");
}
f();
Promise.resolve().then(() => log("C"));
log("D");`,
    logs: [
      { label: "A", via: "sync" },
      { label: "B", via: "await" },
      { label: "C", via: "then" },
      { label: "D", via: "sync" },
    ],
    run: (log) => {
      async function f() {
        log("A");
        await null;
        log("B");
      }
      f();
      Promise.resolve().then(() => log("C"));
      log("D");
    },
    lesson:
      "An async function runs synchronously up to its first await. The rest of it becomes a microtask, queued at the await, so it runs before C, which was queued later.",
  },
  {
    id: "thenable",
    title: "Resolved with a promise",
    code: `const p = Promise.resolve();
new Promise((r) => r(p)).then(() => log("A"));
p.then(() => log("B"))
  .then(() => log("C"))
  .then(() => log("D"));`,
    logs: [
      { label: "A", via: "then" },
      { label: "B", via: "then" },
      { label: "C", via: "then" },
      { label: "D", via: "then" },
    ],
    run: (log) => {
      const p = Promise.resolve();
      new Promise((r) => r(p)).then(() => log("A"));
      p.then(() => log("B"))
        .then(() => log("C"))
        .then(() => log("D"));
    },
    lesson:
      "Resolving a promise with another promise is not immediate: one microtask calls p.then, a second one runs that callback and resolves the outer promise, and only then is A queued. Two ticks late, it lands after C. Returning a promise from an async function or a then callback costs the same.",
  },
  {
    id: "tasks",
    title: "Microtasks between tasks",
    code: `setTimeout(() => {
  log("A");
  Promise.resolve().then(() => log("B"));
}, 0);
setTimeout(() => log("C"), 0);
Promise.resolve().then(() => {
  log("D");
  setTimeout(() => log("E"), 0);
});`,
    logs: [
      { label: "A", via: "timeout" },
      { label: "B", via: "then" },
      { label: "C", via: "timeout" },
      { label: "D", via: "then" },
      { label: "E", via: "timeout" },
    ],
    run: (log) => {
      setTimeout(() => {
        log("A");
        Promise.resolve().then(() => log("B"));
      }, 0);
      setTimeout(() => log("C"), 0);
      Promise.resolve().then(() => {
        log("D");
        setTimeout(() => log("E"), 0);
      });
    },
    lesson:
      "Each timeout is its own task, and the microtask queue is drained after every task, so B runs between A and C. E was scheduled last, from a microtask, so it waits behind both.",
  },
  {
    id: "frames",
    title: "Animation frames",
    code: `requestAnimationFrame(() => {
  log("A");
  Promise.resolve().then(() => log("B"));
  requestAnimationFrame(() => log("C"));
});
requestAnimationFrame(() => log("D"));
Promise.resolve().then(() => log("E"));`,
    logs: [
      { label: "A", via: "frame" },
      { label: "B", via: "then" },
      { label: "C", via: "frame" },
      { label: "D", via: "frame" },
      { label: "E", via: "then" },
    ],
    run: (log) => {
      requestAnimationFrame(() => {
        log("A");
        Promise.resolve().then(() => log("B"));
        requestAnimationFrame(() => log("C"));
      });
      requestAnimationFrame(() => log("D"));
      Promise.resolve().then(() => log("E"));
    },
    lesson:
      "Frame callbacks wait for the next rendering step and run there in the order they were requested, with the microtasks drained after each one, so B slips in before D. A frame callback requested during a frame waits for the frame after.",
  },
  {
    id: "race",
    title: "Timeout or frame",
    code: `setTimeout(() => log("A"), 0);
requestAnimationFrame(() => log("B"));`,
    logs: [
      { label: "A", via: "timeout" },
      { label: "B", via: "frame" },
    ],
    run: (log) => {
      setTimeout(() => log("A"), 0);
      requestAnimationFrame(() => log("B"));
    },
    varies: true,
    lesson:
      "There is no fixed answer. The timeout runs as soon as the loop picks it, the frame callback waits for the next rendering step, and how far the screen's refresh is from that moment decides which comes first. Run it several times and watch the count of orders seen.",
  },
];
