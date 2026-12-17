// A value that follows one async call path and no other, from Node's AsyncLocalStorage. The table store keeps an open
// transaction's rollback state in one, so writes that other requests make are never captured by its rollback.
import { AsyncLocalStorage } from "node:async_hooks";

/** The part of AsyncLocalStorage the table store uses. */
export type AsyncContext<T> = {
  getStore(): T | undefined;
  run<R>(store: T, fn: () => R): R;
  exit<R>(fn: () => R): R;
};

export function createAsyncContext<T>(): AsyncContext<T> {
  return new AsyncLocalStorage<T>();
}
