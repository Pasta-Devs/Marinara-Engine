// node:util for the phone build (#11270): isDeepStrictEqual for the JSON-like values the code compares, and promisify.
import type * as NodeUtil from "node:util";
import type { StandsInFor } from "../shape.js";
import type * as Web from "./util.js";

export type Shape = StandsInFor<typeof Web, typeof NodeUtil>;

const unavailable = (what: string) => new TypeError(`node:util isDeepStrictEqual ${what} in the phone build`);
const tagOf = (value: object) => Object.prototype.toString.call(value);
const enumerableSymbols = (value: object) =>
  Object.getOwnPropertySymbols(value).filter((symbol) => Object.prototype.propertyIsEnumerable.call(value, symbol));

/**
 * Node's strict deep equality for primitives, arrays and objects: primitives by Object.is, objects by prototype and by
 * their own enumerable keys, symbols included. Every caller compares stored or parsed values, which hold nothing else,
 * so a Map, Set, Date or other built-in object, or a value that contains itself, throws by name instead of getting an
 * answer Node might not give.
 */
export function isDeepStrictEqual(val1: unknown, val2: unknown, options?: NodeUtil.IsDeepStrictEqualOptions): boolean {
  if (options?.skipPrototype) throw unavailable("does not take skipPrototype");
  // The objects being compared on each side, outermost first. An object can be outer on one side and inner on the
  // other without containing itself, so each side keeps its own.
  const openA = new Set<object>();
  const openB = new Set<object>();
  const equal = (a: unknown, b: unknown): boolean => {
    if (Object.is(a, b)) return true;
    if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
    if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b) || tagOf(a) !== tagOf(b)) return false;
    if (tagOf(a) !== "[object Object]" && tagOf(a) !== "[object Array]") {
      throw unavailable(`does not compare ${tagOf(a).slice(8, -1)} values`);
    }
    if (openA.has(a) || openB.has(b)) throw unavailable("does not compare a value that contains itself");
    const keys = Object.keys(a);
    const symbols = enumerableSymbols(a);
    if (keys.length !== Object.keys(b).length || symbols.length !== enumerableSymbols(b).length) return false;
    if (Array.isArray(a) && a.length !== (b as unknown[]).length) return false;
    const record = (value: object) => value as Record<PropertyKey, unknown>;
    const names = [...keys, ...symbols];
    if (!names.every((name) => Object.prototype.propertyIsEnumerable.call(b, name))) return false;
    openA.add(a);
    openB.add(b);
    const same = names.every((name) => equal(record(a)[name], record(b)[name]));
    openA.delete(a);
    openB.delete(b);
    return same;
  };
  return equal(val1, val2);
}

const custom = Symbol.for("nodejs.util.promisify.custom");
type Callback = (error: unknown, value?: unknown) => void;
// As Node does, what promisify returns is its own promisify.custom version, so promisifying it again gives it back
// instead of adding a second callback.
const ownVersion = (promisified: object) =>
  Object.defineProperty(promisified, custom, { value: promisified, configurable: true });

function promisifyFunction(original: (...args: unknown[]) => void) {
  const own = (original as unknown as Record<symbol, unknown>)[custom];
  if (typeof own === "function") return ownVersion(own);
  return ownVersion(function (this: unknown, ...args: unknown[]) {
    return new Promise((resolve, reject) => {
      const callback: Callback = (error, value) => (error ? reject(error) : resolve(value));
      original.call(this, ...args, callback);
    });
  });
}
promisifyFunction.custom = custom;

/** Node's promisify: the function's own promisify.custom version, or one that adds a callback and settles from it. */
export const promisify = promisifyFunction as unknown as typeof NodeUtil.promisify;
