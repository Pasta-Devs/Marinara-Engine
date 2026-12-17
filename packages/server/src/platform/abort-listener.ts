// Node's addAbortListener (#10605). It runs its listener once when the signal aborts, also when another listener on
// the same signal calls stopImmediatePropagation(), which would stop a plain addEventListener("abort") listener.
// Dispose its result to stop listening.
export { addAbortListener } from "node:events";
