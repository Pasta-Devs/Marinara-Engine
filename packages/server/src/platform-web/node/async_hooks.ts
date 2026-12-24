// node:async_hooks for package server code in the phone build (#11270): AsyncLocalStorage's run, exit and getStore and
// AsyncResource's runInAsyncScope and bind, with Node's meaning, on the same frames as the Engine's own contexts
// (../async-context.ts). The Engine itself asks platform/async-context.ts for one, so nothing in its bundle imports this
// but the loader of package code (../capability-runtime-snapshots.ts). A value follows the call path only through code
// built for a phone, which has no await of the browser's own (../async-frame.ts).
import type * as NodeAsyncHooks from "node:async_hooks";
import { frameValue, keepFrame, runWithFrameValue, withoutKey } from "../async-frame.js";
import { invalidArgType } from "../out-of-range.js";
import type { StandsInFor } from "../shape.js";
import type * as Web from "./async_hooks.js";

export type Shape = StandsInFor<typeof Web, typeof NodeAsyncHooks>;

const refusal =
  (name: string, only: string) =>
  (what: string): never => {
    throw new TypeError(`node:async_hooks ${name} has no ${what} in the phone build, only ${only}`);
  };
const lacks = refusal("AsyncLocalStorage", "run, exit and getStore");
const resourceLacks = refusal("AsyncResource", "runInAsyncScope and bind");

// ponytail: enterWith and disable need a frame changed after the code in it started. The static bind and snapshot are
// AsyncResource's below under another name. Nothing that reaches a phone calls any of them. Upgrade path: the
// platform's own AsyncContext, as in async-frame.ts.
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

/** Runs a function in the frame its resource was made in. Not a private field, which Node's own class could not match. */
const scopes = new WeakMap<AsyncResource, ReturnType<typeof keepFrame>>();

/**
 * Keeps the values of the call path it is made in, outside every run() included, and gives them to what it runs, as
 * Node's does: a queue's job runs with the values of the caller that queued it, whoever starts it. The options are
 * about asynchronous ids and garbage collection, which a phone has no hooks for, so they change nothing.
 */
export class AsyncResource {
  constructor(type: string, _options?: number | NodeAsyncHooks.AsyncResourceOptions) {
    if (typeof type !== "string") throw invalidArgType("type", "of type string", type);
    scopes.set(this, keepFrame());
  }

  runInAsyncScope<This, Result>(
    fn: (this: This, ...args: any[]) => Result,
    thisArg?: This,
    ...args: unknown[]
  ): Result {
    return scopes.get(this)!(() => fn.apply(thisArg as This, args));
  }

  /** Without `thisArg`, `fn` gets the `this` its bound form is called with. */
  bind<Func extends (...args: any[]) => any>(fn: Func, thisArg?: unknown): Func {
    if (typeof fn !== "function") throw invalidArgType("fn", "of type function", fn);
    const scope = scopes.get(this)!;
    const bound = function (this: unknown, ...args: unknown[]) {
      return scope(() => fn.apply(thisArg === undefined ? this : thisArg, args));
    };
    return Object.defineProperty(bound, "length", { value: fn.length }) as unknown as Func;
  }

  static bind<Func extends (this: ThisArg, ...args: any[]) => any, ThisArg>(
    fn: Func,
    type?: string,
    thisArg?: ThisArg,
  ): Func {
    return new AsyncResource(type || fn.name || "bound-anonymous-fn").bind(fn, thisArg);
  }

  asyncId(): number {
    return resourceLacks("asyncId()");
  }

  triggerAsyncId(): number {
    return resourceLacks("triggerAsyncId()");
  }

  emitDestroy(): this {
    return resourceLacks("emitDestroy()");
  }
}
