// The Node globals the server's code reads, for the phone build (#11270). The switch (scripts/web-core-switch.mjs)
// injects these exports into every bundled file in place of the global of the same name, so no file changes and
// nothing is added to globalThis. The stand-ins beside this file import them from here for the same reason.
import { Buffer as PackageBuffer } from "buffer/index.js";
import type { StandsInFor } from "../shape.js";
import type * as Web from "./globals.js";

export type Shape = StandsInFor<typeof Web, typeof globalThis>;

// Buffer is the buffer package, given what it lacks and the code uses: the base64url encoding; Node's reading of hex,
// which stops at the first pair that is not hex ("1z" gives no bytes, where the package read 0x01); and Node's UTF-8
// decoding, one U+FFFD for each broken sequence where the package gave one for each byte of it.
// ponytail: Buffer.from, byteLength, isEncoding and toString learn these, the calls the code makes; write() and fill()
// keep the package's behaviour. Two answers still differ from Node's, on input nothing gives them: byteLength of
// base64, which Node estimates from the length and the package counts, and base64 text with characters past U+00FF.
// Upgrade path: wrap those calls the same way.
type Loose = {
  from(value: unknown, encodingOrOffset?: unknown, length?: unknown): Uint8Array;
  byteLength(value: unknown, encoding?: unknown): number;
  isEncoding(encoding: unknown): boolean;
  prototype: { toString(this: Uint8Array, encoding?: unknown, start?: unknown, end?: unknown): string };
};
const target = PackageBuffer as unknown as Loose;
const original = {
  from: target.from,
  byteLength: target.byteLength,
  isEncoding: target.isEncoding,
  toString: target.prototype.toString,
};
const isBase64Url = (encoding: unknown) => typeof encoding === "string" && encoding.toLowerCase() === "base64url";
const isHex = (encoding: unknown) => typeof encoding === "string" && encoding.toLowerCase() === "hex";
// The package's base64 reader already takes "-" and "_" and missing padding, as Node's base64url reader does.
const packageEncoding = (encoding: unknown) => (isBase64Url(encoding) ? "base64" : encoding);
const isUtf8 = (encoding: unknown) =>
  encoding === undefined || (typeof encoding === "string" && /^utf-?8$/iu.test(encoding));
// The web's own decoder follows the same standard as Node's. ignoreBOM keeps a leading byte order mark, as Node does.
const utf8 = new TextDecoder("utf-8", { ignoreBOM: true });

target.from = (value, encodingOrOffset, length) => {
  if (typeof value !== "string") return original.from(value, encodingOrOffset, length);
  const text = isHex(encodingOrOffset) ? /^(?:[0-9a-fA-F]{2})*/u.exec(value)![0] : value;
  return original.from(text, packageEncoding(encodingOrOffset));
};
target.byteLength = (value, encoding) => original.byteLength(value, packageEncoding(encoding));
target.isEncoding = (encoding) => isBase64Url(encoding) || original.isEncoding(encoding);
target.prototype.toString = function (encoding, start, end) {
  if (isUtf8(encoding)) {
    // The package's reading of start and end: outside the buffer they stop at its edges.
    const from = start === undefined || Number(start) < 0 ? 0 : Math.trunc(Number(start)) || 0;
    const to = end === undefined || Number(end) > this.length ? this.length : Math.trunc(Number(end)) || 0;
    return to > from ? utf8.decode(this.subarray(from, to)) : "";
  }
  if (!isBase64Url(encoding)) return original.toString.call(this, encoding, start, end);
  const base64 = original.toString.call(this, "base64", start, end);
  return base64.replace(/=+$/u, "").replace(/\+/gu, "-").replace(/\//gu, "_");
};

export const Buffer = PackageBuffer as unknown as typeof globalThis.Buffer;

// process: what the core reads of it. env is empty until the host fills it, before it starts the core.
// platform is "android" on every phone, iPhones included: each branch on it outside platform/ reads "android" as a
// phone with little memory whose local providers sit on the user's network (config/runtime-config.ts), and Node has
// no name for iOS. Phones are arm64, there is no process id or Node version, and the working folder is "/".
const started = performance.now();
export const process: Pick<
  NodeJS.Process,
  "arch" | "cwd" | "emitWarning" | "env" | "once" | "pid" | "platform" | "uptime" | "version"
> = {
  arch: "arm64",
  cwd: () => "/",
  emitWarning: () => undefined,
  env: {},
  once: () => process as NodeJS.Process,
  pid: 1,
  platform: "android",
  uptime: () => (performance.now() - started) / 1000,
  version: "",
};

// setImmediate: the code only yields to the event loop with it.
// ponytail: a browser clamps a timeout set from inside another to 4 ms after five levels, so a loop that yields this
// way slows down. Upgrade path: a MessageChannel queue, if a measurement shows such a loop.
export const setImmediate = <Args extends unknown[]>(callback: (...args: Args) => void, ...args: Args): unknown =>
  setTimeout(callback, 0, ...args);
