import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "event-loop",
  index: "087",
  title: "Event loop",
  summary:
    "Read a few lines of promises, timeouts, animation frames and microtasks, predict the order they log in, then run them in your browser and compare.",
  blurb: "Predict the order a few lines of async code log in, then run them.",
  tech: "TypeScript · Promise · queueMicrotask · setTimeout · requestAnimationFrame",
  category: "Browser",
  notes: [
    "Each snippet really runs, in this tab, when you press Run. Its log calls record a letter and a `performance.now()` time, and nothing on the page updates until the last letter arrives, so React’s own rendering does not get between them. The first snippet opens already run, with the reading order as its prediction, which is how most people first read such code.",
    "The column on the right is the loop’s rhythm, worked out from the run. JavaScript runs one task at a time: the script itself, a timer callback, an event handler. Whenever the stack empties, the microtask queue, which holds promise reactions, `queueMicrotask` callbacks and the rest of an async function after an `await`, is drained completely, including microtasks queued while draining. Only then does the loop take another task or render a frame, and frame callbacks from `requestAnimationFrame` run in that rendering step, with the microtasks drained after each one.",
    "To know which frame a callback belongs to, the page requests its own animation frame callback just before the snippet runs, and that callback requests itself again each time it runs. Callbacks in a frame run in the order they were requested, so that counter always runs first and its count is the frame number.",
    "The last snippet has no right answer. A zero millisecond timeout and a frame callback race: which wins depends on where in the screen’s refresh the click landed, so the page counts the orders seen over your runs. The others are fixed by the specification and come out the same in every browser.",
  ],
  controls: ["Letters: pick the predicted order, one by one", "Undo, Clear: change the prediction", "Run: run the snippet and compare"],
  added: "2026-12-03",
};
