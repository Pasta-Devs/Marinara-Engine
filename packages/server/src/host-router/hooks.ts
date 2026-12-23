// Hook runners ported from Fastify (lib/hooks.js), callback for callback, so hooks and handlers run in the same order
// and the same async context as they do on Fastify. A hook either calls `done` or returns a promise; a reply sent from
// a hook ends the chain.
// Ported code: fastify (see scripts/ported-sources.json)
import { errors } from "./errors.js";
import type { ParserTable } from "./body.js";

/** The request lifecycle hooks the router runs. Fastify's others (onResponse, onError, ...) are refused. */
export const LIFECYCLE_HOOKS = [
  "onRequest",
  "preParsing",
  "preValidation",
  "preHandler",
  "onSend",
  "onRequestAbort",
] as const;
export type LifecycleHook = (typeof LIFECYCLE_HOOKS)[number];
export type HookFn = (...args: never[]) => unknown;
export type HookSet = Record<LifecycleHook | "onRoute", HookFn[]>;

export type ErrorHandlerNode = {
  func: ((error: unknown, request: never, reply: never) => unknown) | null;
  parent: ErrorHandlerNode | null;
};

/** One route as a request reaches it: Fastify's route context. */
export interface RouteContext {
  /** The instance the route was registered on: request.server, and `this` in its handler and hooks. */
  server: object;
  /** The route's method; undefined for the not-found answer. */
  method: string | undefined;
  /** The route's path; undefined for the not-found answer. */
  url: string | undefined;
  config: Record<string, unknown>;
  handler: (request: never, reply: never) => unknown;
  bodyLimit: number | undefined;
  logLevel: string | undefined;
  exposeHeadRoute: boolean;
  prefixTrailingSlash: string;
  /** A HEAD request answered by its GET route. */
  head: boolean;
  hooks(name: LifecycleHook): HookFn[];
  errorHandler(): ErrorHandlerNode;
  parsers(): ParserTable;
}

type Sendable = { readonly sent: boolean };
type Next = (error?: unknown) => void;

function settle(result: unknown, next: Next, fail: (error: unknown) => void) {
  if (result && typeof (result as PromiseLike<unknown>).then === "function") {
    (result as PromiseLike<unknown>).then(
      () => next(),
      (error) => fail(error || errors.sendUndefinedError()),
    );
  }
}

/** onRequest, preValidation and preHandler: (request, reply, done). */
export function runHooks(
  server: object,
  hooks: HookFn[],
  request: unknown,
  reply: Sendable,
  done: (error: unknown) => void,
) {
  let index = 0;
  const next: Next = (error) => {
    if (error || index === hooks.length) return done(error ?? null);
    if (reply.sent) return;
    let result: unknown;
    try {
      result = (hooks[index++] as (...args: unknown[]) => unknown).call(server, request, reply, next);
    } catch (thrown) {
      return done(thrown);
    }
    settle(result, next, done);
  };
  next();
}

/** onSend and preParsing: (request, reply, payload, done(error, newPayload)); a new payload replaces the old one. */
export function runPayloadHooks<P>(
  server: object,
  hooks: HookFn[],
  request: unknown,
  reply: Sendable,
  payload: P,
  done: (error: unknown, payload: P) => void,
  stopWhenSent = false,
) {
  let index = 0;
  const next = (error?: unknown, replacement?: P) => {
    if (stopWhenSent && reply.sent) return;
    if (replacement !== undefined) payload = replacement;
    if (error || index === hooks.length) return done(error ?? null, payload);
    let result: unknown;
    try {
      result = (hooks[index++] as (...args: unknown[]) => unknown).call(server, request, reply, payload, next);
    } catch (thrown) {
      return done(thrown, payload);
    }
    if (result && typeof (result as PromiseLike<unknown>).then === "function") {
      (result as PromiseLike<P>).then(
        (value) => {
          if (stopWhenSent) return next(null, value);
          // onSend: what fails while the answer is written (its head already sent) goes to the error handlers.
          try {
            next(null, value);
          } catch (thrown) {
            done(thrown, payload);
          }
        },
        (thrown) => done(thrown || errors.sendUndefinedError(), payload),
      );
    }
  };
  next();
}

/** onRequestAbort: (request, done). */
export function runAbortHooks(server: object, hooks: HookFn[], request: unknown, done: (error: unknown) => void) {
  let index = 0;
  const next: Next = (error) => {
    if (error || index === hooks.length) return done(error ?? null);
    let result: unknown;
    try {
      result = (hooks[index++] as (...args: unknown[]) => unknown).call(server, request, next);
    } catch (thrown) {
      return done(thrown);
    }
    settle(result, next, done);
  };
  next();
}
