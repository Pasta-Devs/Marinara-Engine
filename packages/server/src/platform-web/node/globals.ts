// The Node globals the server's code reads, for the phone build (#11270). The switch (scripts/web-core-switch.mjs)
// injects these exports into every bundled file in place of the global of the same name, so no file changes and
// nothing is added to globalThis but Symbol.dispose, below. The stand-ins beside this file import them from here for
// the same reason.
import { Buffer as PackageBuffer } from "buffer/index.js";
import { carry } from "../async-frame.js";
import type { StandsInFor } from "../shape.js";
import type * as Web from "./globals.js";

export type Shape = StandsInFor<typeof Web, typeof globalThis>;

// Symbol.dispose, which iOS 27.3 and Android WebView 125 first have: platform/abort-listener.ts's result is removed by
// it. This is the definition TypeScript's notes give for an engine without it; one that has it keeps its own.
(Symbol as { dispose?: symbol }).dispose ??= Symbol("Symbol.dispose");

// fetch: the core's own, through the app's native HTTP, as Node's global fetch on a computer (see ../host-http.ts).
// Only the bundled core's files get it; the page's fetch, which the client and the app use, stays the web view's.
export { hostFetch as fetch } from "../host-http.js";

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
// no name for iOS. Phones are arm64, there is no process id or Node version, and the working folder is "/". A web view
// has no process events (the table store's beforeExit save among them): once, on and off listen to nothing, and the
// app flushes the store when the phone pauses it.
// A web view tells a page nothing of the memory it uses, so memoryUsage() counts 0 bytes of each kind. Its one caller,
// a profile import reading an archive's tables (platform/backup/profile-archive.ts), logs them at debug level and warns
// past 512 MiB.
// ponytail: its ceiling is that the import's debug lines read 0 MiB and its 512 MiB warning never shows on a phone;
// the upgrade path is a reading of the app's own memory that the app hands over with its settings.
const started = performance.now();
const noMemoryCounted = () => ({ rss: 0, heapTotal: 0, heapUsed: 0, external: 0, arrayBuffers: 0 });
export const process: Pick<
  NodeJS.Process,
  | "arch"
  | "cwd"
  | "emitWarning"
  | "env"
  | "memoryUsage"
  | "off"
  | "on"
  | "once"
  | "pid"
  | "platform"
  | "uptime"
  | "version"
> = {
  arch: "arm64",
  cwd: () => "/",
  emitWarning: () => undefined,
  env: {},
  memoryUsage: Object.assign(noMemoryCounted, { rss: () => 0 }),
  off: () => process as NodeJS.Process,
  on: () => process as NodeJS.Process,
  once: () => process as NodeJS.Process,
  pid: 1,
  platform: "android",
  uptime: () => (performance.now() - started) / 1000,
  version: "",
};

// The timers. Each callback runs in the async context it was set in (../async-frame.ts), and setTimeout and setInterval
// return Node's handle: unref() and ref() change nothing in a web view, which has no event loop to keep alive (they
// reach the timer underneath when it has them, as on Node in the regressions), and hasRef() reports them as Node does;
// refresh() starts the wait again, also after the callback ran, but not after clearTimeout; the handle's number clears
// it until it runs. A timeout that ran and is refreshed runs in the context refresh() was called in, as on Node. A
// callback that is not a function, or a string of code, throws as on Node, and a delay below 1 ms, past 2^31 - 1 ms or
// not a number is 1 ms.
const nativeSetTimeout = globalThis.setTimeout;
const nativeSetInterval = globalThis.setInterval;
const nativeClearTimeout = globalThis.clearTimeout;
const nativeQueueMicrotask = globalThis.queueMicrotask;
const TIMEOUT_MAX = 2 ** 31 - 1;
type Callback = (this: unknown, ...args: unknown[]) => void;
/** The part of NodeJS.Timeout the stand-in offers. */
interface TimerHandle {
  hasRef(): boolean;
  ref(): this;
  refresh(): this;
  unref(): this;
  [Symbol.toPrimitive](): number;
}

function checkCallback(callback: unknown): asserts callback is Callback {
  if (typeof callback === "function") return;
  const received = typeof callback === "string" ? `type string ('${callback}')` : `${callback}`;
  const error = new TypeError(`The "callback" argument must be of type function. Received ${received}`);
  throw Object.assign(error, { code: "ERR_INVALID_ARG_TYPE" });
}

/** Timers whose number was asked for, by that number, until they run or are cleared. */
const timersByNumber = new Map<number, Timer>();

class Timer implements TimerHandle {
  #native: unknown;
  #number: number | undefined;
  #referenced = true;
  #cleared = false;
  #ran = false;
  #run: Callback;
  readonly #callback: Callback;
  readonly #fire: () => void;
  readonly #delay: number;
  readonly #repeat: boolean;

  constructor(callback: unknown, delay: unknown, args: unknown[], repeat: boolean) {
    checkCallback(callback);
    this.#callback = callback;
    this.#run = carry(callback);
    const after = Number(delay);
    this.#delay = after >= 1 && after <= TIMEOUT_MAX ? after : 1;
    this.#repeat = repeat;
    this.#fire = () => {
      const armed = this.#native;
      if (!repeat && this.#number !== undefined) timersByNumber.delete(this.#number);
      try {
        this.#run.apply(this, args);
      } finally {
        // A timeout is done once it ran, unless its callback refreshed it.
        this.#ran = !repeat && this.#native === armed;
      }
    };
    this.#arm();
  }

  #arm() {
    this.#native = (this.#repeat ? nativeSetInterval : nativeSetTimeout)(this.#fire, this.#delay);
    if (!this.#referenced) this.#passReference();
  }

  #passReference() {
    const native = this.#native as { ref?: () => void; unref?: () => void } | undefined;
    if (this.#referenced) native?.ref?.();
    else native?.unref?.();
  }

  clear() {
    this.#cleared = true;
    nativeClearTimeout(this.#native as never);
    if (this.#number !== undefined) timersByNumber.delete(this.#number);
  }

  hasRef() {
    return this.#referenced;
  }

  ref() {
    this.#referenced = true;
    this.#passReference();
    return this;
  }

  unref() {
    this.#referenced = false;
    this.#passReference();
    return this;
  }

  refresh() {
    if (!this.#cleared) {
      if (this.#ran) this.#run = carry(this.#callback);
      this.#ran = false;
      nativeClearTimeout(this.#native as never);
      this.#arm();
    }
    return this;
  }

  [Symbol.toPrimitive]() {
    if (this.#number === undefined) {
      // The page's own number for the timer, which it never gives to another; on Node, its Timeout's number.
      this.#number = Number(this.#native);
      timersByNumber.set(this.#number, this);
    }
    return this.#number;
  }
}

export const setTimeout: <Args extends unknown[]>(
  callback: (...args: Args) => void,
  delay?: number,
  ...args: Args
) => TimerHandle = (callback, delay, ...args) => new Timer(callback, delay, args, false);

export const setInterval: <Args extends unknown[]>(
  callback: (...args: Args) => void,
  delay?: number,
  ...args: Args
) => TimerHandle = (callback, delay, ...args) => new Timer(callback, delay, args, true);

/** Takes a handle, its number, or a number the page gave (a package that calls globalThis.setTimeout itself). */
export const clearTimeout: (timeout: NodeJS.Timeout | string | number | undefined) => void = (timeout) => {
  const timer =
    timeout instanceof Timer
      ? timeout
      : typeof timeout === "number" || typeof timeout === "string"
        ? timersByNumber.get(Number(timeout))
        : undefined;
  if (timer) timer.clear();
  else nativeClearTimeout(timeout as never);
};
export const clearInterval: typeof clearTimeout = clearTimeout;

// setImmediate: the code yields to the event loop with it. A browser holds a timeout set from inside another to 4 ms
// after five levels, so a loop that yields with setTimeout(0) crawls (#11332's streamed reply: 7 s in Chromium, 12 to
// 14 s in WebKit, for 0.12 s on Node). Each callback runs on a message of a channel of its own instead, which a web
// view delivers at once: in the order they were set, one per task, after the microtasks of the task that set them, as
// on Node. Other messages take their turn between them. Timers do too in Chromium and on WebKit's main thread, but a
// WebKit worker runs its timers only when no message waits, so there a chain of immediates that set immediates held a
// timer due 20 ms in until all 10,000 had run. So a timeout of 0 goes beside the messages, and when it has not run for
// TIMERS_TURN_MS the next immediates wait for it: the timers that are due run first, as Node runs timers between
// immediates that set immediates. unref() leaves Node's event loop free to end while only unreferenced ones wait, as on
// Node in the regressions; a web view has no event loop to keep alive.
// ponytail: in a WebKit worker a due timer still waits up to TIMERS_TURN_MS and one callback, and where an engine
// slows the worker's timers (a page it hides, say), a long chain of immediates slows with them. Upgrade path:
// scheduler.postTask() where the engine has it, which orders tasks with timers itself.
/** The part of NodeJS.Immediate the stand-in offers. */
interface ImmediateHandle {
  hasRef(): boolean;
  ref(): this;
  unref(): this;
}
/** The immediates set and not run yet, in order; each has its message on the way. */
const immediates: Immediate[] = [];
/** How many of them are referenced, which on Node keep the channel and so the event loop alive. */
let referencedImmediates = 0;
let immediateChannel: InstanceType<typeof MessageChannel> | undefined;
/** How long immediates may run while a timeout of 0 waits, before they wait for it. */
const TIMERS_TURN_MS = 4;
/** The timeout of 0 that says the timers had their turn, while it waits, and when it was set. */
let timersTurn: ReturnType<typeof nativeSetTimeout> | undefined;
let timersTurnAskedAt = 0;
/** Messages of immediates that wait for it. */
let waitingForTimers = 0;

class Immediate implements ImmediateHandle {
  #referenced = true;
  #waiting = true;
  readonly #run: () => void;

  constructor(run: () => void) {
    this.#run = run;
    referencedImmediates += 1;
    passImmediateReference();
  }

  /** Runs it, unless it was cleared; called once, by its message. */
  fire() {
    if (!this.#waiting) return;
    this.#settle();
    this.#run();
  }

  clear() {
    if (this.#waiting) this.#settle();
  }

  #settle() {
    this.#waiting = false;
    if (this.#referenced) {
      referencedImmediates -= 1;
      passImmediateReference();
    }
  }

  hasRef() {
    return this.#referenced;
  }

  ref() {
    if (!this.#referenced && this.#waiting) referencedImmediates += 1;
    this.#referenced = true;
    passImmediateReference();
    return this;
  }

  unref() {
    if (this.#referenced && this.#waiting) referencedImmediates -= 1;
    this.#referenced = false;
    passImmediateReference();
    return this;
  }
}

/** Sends an immediate's message, or holds it until the timers had their turn. */
function postImmediate(channel: NonNullable<typeof immediateChannel>) {
  const now = performance.now();
  if (timersTurn === undefined) {
    timersTurnAskedAt = now;
    timersTurn = nativeSetTimeout(() => {
      timersTurn = undefined;
      const held = waitingForTimers;
      waitingForTimers = 0;
      for (let index = 0; index < held; index += 1) channel.port2.postMessage(null);
    }, 0);
    // On Node only the referenced immediates keep the event loop alive, through the channel's port, until it runs.
    (timersTurn as { unref?: () => void }).unref?.();
  } else if (waitingForTimers > 0 || now - timersTurnAskedAt > TIMERS_TURN_MS) {
    waitingForTimers += 1;
    return;
  }
  channel.port2.postMessage(null);
}

/** On Node, a port keeps the event loop alive; a web view's has no ref() or unref(). */
function passImmediateReference() {
  const port = immediateChannel?.port1 as { ref?: () => void; unref?: () => void } | undefined;
  if (referencedImmediates > 0) port?.ref?.();
  else port?.unref?.();
}

export const setImmediate = <Args extends unknown[]>(
  callback: (...args: Args) => void,
  ...args: Args
): ImmediateHandle => {
  checkCallback(callback);
  const run = carry(callback);
  if (!immediateChannel) {
    immediateChannel = new MessageChannel();
    // One message for each immediate, in the order they were set: each runs the next one waiting.
    immediateChannel.port1.addEventListener("message", () => immediates.shift()?.fire());
    immediateChannel.port1.start();
  }
  const immediate: Immediate = new Immediate(() => run.apply(immediate, args));
  immediates.push(immediate);
  postImmediate(immediateChannel);
  return immediate;
};

/** Takes the handle setImmediate gave; anything else is ignored, as on Node. */
export const clearImmediate: (immediate: NodeJS.Immediate | undefined) => void = (immediate) => {
  if (immediate instanceof Immediate) immediate.clear();
};

export const queueMicrotask = (callback: () => void): void => {
  checkCallback(callback);
  nativeQueueMicrotask(carry(callback));
};
