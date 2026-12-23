// node:async_hooks for package server code in the phone build (#11270): AsyncLocalStorage's run, exit and getStore with
// Node's meaning, on the same frames as the Engine's own contexts (../async-context.ts). The Engine itself asks
// platform/async-context.ts for one, so nothing in its bundle imports this but the loader of package code
// (../capability-runtime-snapshots.ts). A value follows the call path only through code built for a phone, which has no
// await of the browser's own (../async-frame.ts).
import type * as NodeAsyncHooks from "node:async_hooks";
import { frameValue, runWithFrameValue, withoutKey } from "../async-frame.js";
import type { StandsInFor } from "../shape.js";
import type * as Web from "./async_hooks.js";

export type Shape = StandsInFor<typeof Web, typeof NodeAsyncHooks>;

const lacks = (what: string): never => {
  throw new TypeError(
    `node:async_hooks AsyncLocalStorage has no ${what} in the phone build, only run, exit and getStore`,
  );
};

// ponytail: what is left out needs a frame changed after the code in it started (enterWith, disable), or a function
// that keeps the frame outside every run too (bind and snapshot; carry() leaves a callback made there as it is, so it
// would run in its caller's). Nothing that reaches a phone calls them. Upgrade path: the platform's own AsyncContext,
// as in async-frame.ts.
export class AsyncLocalStorage<T> {
  constructor(options?: NodeAsyncHooks.AsyncLocalStorageOptions) {
    if (options?.defaultValue !== undefined) lacks("defaultValue");
  }

  getStore(): T | undefined {
    return frameValue(this) as T | undefined;
  }

  run<R, TArgs extends unknown[]>(store: T, callback: (...args: TArgs) => R, ...args: TArgs): R {
    return runWithFrameValue(this, store, () => callback(...args));
  }

  exit<R, TArgs extends unknown[]>(callback: (...args: TArgs) => R, ...args: TArgs): R {
    return runWithFrameValue(this, withoutKey, () => callback(...args));
  }

  enterWith(_store: T): void {
    lacks("enterWith()");
  }

  disable(): void {
    lacks("disable()");
  }

  static bind<Func extends (...args: never[]) => unknown>(_fn: Func): Func {
    return lacks("static bind()");
  }

  static snapshot(): <R, TArgs extends unknown[]>(fn: (...args: TArgs) => R, ...args: TArgs) => R {
    return lacks("static snapshot()");
  }
}
