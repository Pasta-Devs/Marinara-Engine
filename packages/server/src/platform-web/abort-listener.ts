// platform/abort-listener.ts for the phone build (#11270): Node's addAbortListener over the signal's own event. The
// listener runs once when the signal aborts, or soon after this call when it already has. A page cannot run it after
// another listener on the same signal called stopImmediatePropagation(), as Node's does; no caller in the core does that.
import type * as Platform from "../platform/abort-listener.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./abort-listener.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

export const addAbortListener: typeof Platform.addAbortListener = (signal, listener) => {
  const onAbort = (event: Event) => listener(event);
  if (signal.aborted) queueMicrotask(() => listener(new Event("abort")));
  else signal.addEventListener("abort", onAbort, { once: true });
  return { [Symbol.dispose]: () => signal.removeEventListener("abort", onAbort) };
};
