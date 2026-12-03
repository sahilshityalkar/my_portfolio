import { run, type Job, type Reply } from "./match";

// a dedicated worker's global scope, typed by hand: the project compiles with the DOM library only
const scope = self as unknown as {
  postMessage(m: Reply): void;
  onmessage: ((e: MessageEvent<Job>) => void) | null;
};

scope.onmessage = (e) => scope.postMessage(run(e.data));
scope.postMessage({ type: "ready" });
