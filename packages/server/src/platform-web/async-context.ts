// platform/async-context.ts for the phone build (#11270): AsyncLocalStorage's getStore, run and exit with Node's meaning,
// on the frames in async-frame.ts. run() gives its value to everything started inside it, across awaits, promise
// callbacks, timers, microtasks and async iteration; exit() hides it the same way; runs never see each other's value,
// and none leaks out of run() once it returns or throws. That needs the phone bundle's lowering (see async-frame.ts).
import type * as Platform from "../platform/async-context.js";
import { frameValue, runWithFrameValue, withoutKey } from "./async-frame.js";
import type * as Web from "./async-context.js";
import type { WebVersionOf } from "./shape.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

export function createAsyncContext<T>(): Platform.AsyncContext<T> {
  const key = {};
  return {
    getStore: () => frameValue(key) as T | undefined,
    run: (store, fn) => runWithFrameValue(key, store, fn),
    exit: (fn) => runWithFrameValue(key, withoutKey, fn),
  };
}
