import { sieve, type SieveReply, type SieveRequest } from "./sieve";

// a dedicated worker's global scope, typed by hand: the project compiles with the DOM library only
const scope = self as unknown as {
  postMessage(m: SieveReply): void;
  onmessage: ((e: MessageEvent<SieveRequest>) => void) | null;
};

scope.onmessage = (e) => {
  const t = performance.now();
  const r = sieve(e.data.n);
  scope.postMessage({ type: "done", id: e.data.id, ...r, ms: performance.now() - t });
};
scope.postMessage({ type: "ready" });
