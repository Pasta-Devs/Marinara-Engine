// A value that follows one async call path and no other, from Node's AsyncLocalStorage. The table store keeps an open
// transaction's rollback state in one, so writes that other requests make are never captured by its rollback; request
// timeouts, fallback notices, shared GPU turns and OpenCode sessions keep their per-request values in one too.
import { AsyncLocalStorage } from "node:async_hooks";

/** The part of AsyncLocalStorage the server uses. */
export type AsyncContext<T> = {
  getStore(): T | undefined;
  run<R>(store: T, fn: () => R): R;
  exit<R>(fn: () => R): R;
};

export function createAsyncContext<T>(): AsyncContext<T> {
  return new AsyncLocalStorage<T>();
}
