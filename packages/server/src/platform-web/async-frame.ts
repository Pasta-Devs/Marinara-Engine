// What carries a value along one async call path in the phone build (#11270), where a web view has no
// AsyncLocalStorage. async-context.ts keeps each context's value in the current frame, a map from context to value
// that run() and exit() swap in while their callback runs. A callback that runs later runs in the frame that was
// current when it was handed over:
// - FramePromise wraps the callbacks given to then() (catch() and finally() call then()), and a thenable it is
//   resolved with is bound to the frame it was resolved in, as on Node, where the job that calls the thenable's then()
//   keeps the context. The table store's queries are thenables;
// - the switch (scripts/web-core-switch.mjs) builds the phone bundle with every async function, async generator and
//   for await lowered to generators, so an await is a then() on FramePromise, and FramePromise takes the place of
//   Promise in the whole bundle, esbuild's own helpers included (see __webCoreAsyncContext below);
// - a then(), catch() or finally() called on a promise the browser made (fetch, streams, Blob) goes through promiseOf,
//   which the switch puts around the receiver of every such call;
// - the timers in node/globals.ts carry the frame too.
// The page's own globals do not change: the client keeps the page's Promise and timers.
// ponytail: callbacks the browser itself calls run with no value: a stream source's pull(), events the browser
// dispatches (AbortSignal.timeout() among them), and code made at run time with new Function, which is not lowered.
// Node gives some of these the value of the call path that made the resource. A then() reached without a call on a
// member (`const { then } = promise`) is not seen either. Upgrade path: the platform's own AsyncContext (TC39), once
// web views ship it.

type Frame = ReadonlyMap<object, unknown>;
type AnyFunction = (this: unknown, ...args: unknown[]) => unknown;

/** The frame outside every run(): nothing to carry, so callbacks handed over in it stay as they are. */
const ROOT: Frame = new Map();
let current: Frame = ROOT;

/** The value `key` has in the current frame. */
export function frameValue(key: object): unknown {
  return current.get(key);
}

export const withoutKey: unique symbol = Symbol("without key");

function runInFrame<R>(frame: Frame, fn: () => R): R {
  const previous = current;
  current = frame;
  try {
    return fn();
  } finally {
    current = previous;
  }
}

/** Runs `fn` in the current frame with `key` set to `value`, or without `key` when `value` is `withoutKey`. */
export function runWithFrameValue<R>(key: object, value: unknown, fn: () => R): R {
  const next = new Map(current);
  if (value === withoutKey) next.delete(key);
  else next.set(key, value);
  return runInFrame(next, fn);
}

/** What runs a function in the frame that is current now, also when that is the frame outside every run(). */
export function keepFrame(): <R>(fn: () => R) => R {
  const frame = current;
  return (fn) => runInFrame(frame, fn);
}

/** Runs `fn` outside every run(), where a request that comes in over a socket starts on Node. */
export const runOutsideFrames = <R>(fn: () => R): R => runInFrame(ROOT, fn);

const NativePromise = globalThis.Promise;
const nativeThen = NativePromise.prototype.then;
const nativeFinally = NativePromise.prototype.finally;
const isPromise = (value: object) => Object.prototype.isPrototypeOf.call(NativePromise.prototype, value);

/**
 * A thenable `value` that calls its then() in `frame`. The engine calls a thenable's then() in a job of its own, where
 * the frame is the root; Node keeps the context of the code that resolved with it. A promise's own then() runs no
 * code of the caller's, so promises stay as they are. Reads `then` once, as resolving does; it throws what that throws.
 */
function carriedThenable(value: unknown, frame: Frame): unknown {
  if (frame === ROOT || value === null || (typeof value !== "object" && typeof value !== "function")) return value;
  if (isPromise(value)) return value;
  const then = (value as { then?: unknown }).then;
  if (typeof then !== "function") return value;
  return {
    then(onFulfilled: unknown, onRejected: unknown) {
      const previous = current;
      current = frame;
      try {
        return then.call(value, onFulfilled, onRejected);
      } finally {
        current = previous;
      }
    },
  };
}

/**
 * `callback`, made to run in the frame that is current now. With `thenable`, a thenable it returns is bound to that
 * frame too: a then() callback's result resolves the next promise.
 */
export function carry<F>(callback: F, thenable = false): F {
  const frame = current;
  if (frame === ROOT || typeof callback !== "function") return callback;
  const fn = callback as AnyFunction;
  return function (this: unknown, ...args: unknown[]) {
    const previous = current;
    current = frame;
    try {
      const result = fn.apply(this, args);
      return thenable ? carriedThenable(result, frame) : result;
    } finally {
      current = previous;
    }
  } as F;
}

type Executor<T> = (resolve: (value: T | PromiseLike<T>) => void, reject: (reason?: unknown) => void) => void;

/** The bundle's Promise. Its then() and the resolve function it hands out carry the frame; see the top of the file. */
export class FramePromise<T> extends NativePromise<T> {
  constructor(executor: Executor<T>) {
    super(
      // A non-function is refused by the native constructor, with its own error.
      typeof executor !== "function"
        ? executor
        : (resolve, reject) => {
            let settled = false;
            executor(
              (value) => {
                if (settled) return;
                settled = true;
                let carried: unknown;
                try {
                  carried = carriedThenable(value, current);
                } catch (error) {
                  reject(error);
                  return;
                }
                resolve(carried as T);
              },
              (reason) => {
                if (settled) return;
                settled = true;
                reject(reason);
              },
            );
          },
    );
  }

  override then<TResult1 = T, TResult2 = never>(
    onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return nativeThen.call(this, carry(onfulfilled, true), carry(onrejected, true)) as Promise<TResult1 | TResult2>;
  }

  /** `value instanceof Promise` stays true for the promises the browser makes. */
  static [Symbol.hasInstance](value: unknown): boolean {
    if (this !== FramePromise) return Function.prototype[Symbol.hasInstance].call(this, value);
    return typeof value === "object" && value !== null && isPromise(value);
  }
}
// Some code tells a promise by its constructor's name.
Object.defineProperty(FramePromise, "name", { value: "Promise" });

/**
 * The receiver of a then(), catch() or finally() call. A promise the browser made has the native then(), which would
 * run the callbacks in the root frame, so it is answered by an object whose three methods carry the frame. Anything
 * else is returned as it is.
 */
export function promiseOf<T>(value: T): T {
  if (current === ROOT || typeof value !== "object" || value === null || !isPromise(value)) return value;
  // Not instanceof, which FramePromise answers for every promise.
  if (Object.prototype.isPrototypeOf.call(FramePromise.prototype, value)) return value;
  const promise = value as unknown as Promise<unknown>;
  return {
    then: (onFulfilled: unknown, onRejected: unknown) =>
      nativeThen.call(promise, carry(onFulfilled, true) as never, carry(onRejected, true) as never),
    catch: (onRejected: unknown) => nativeThen.call(promise, undefined, carry(onRejected, true) as never),
    finally: (onFinally: unknown) => nativeFinally.call(promise, carry(onFinally, true) as never),
  } as T;
}

// The switch's banner declares the bundle's own Promise binding and this setter; outside that bundle neither exists.
declare const __webCoreAsyncContext: ((own: PromiseConstructor, receiver: typeof promiseOf) => void) | undefined;
if (typeof __webCoreAsyncContext === "function") {
  __webCoreAsyncContext(FramePromise as unknown as PromiseConstructor, promiseOf);
}
