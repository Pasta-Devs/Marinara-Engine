// node:crypto for the phone build (#11270): the calls the server's code makes, synchronous where Node's are, so a key
// or login saved on a computer still opens on a phone. Hashes, HMAC, scrypt and AES-256-GCM come from the audited
// @noble/hashes and @noble/ciphers, random values from the web's crypto.getRandomValues. Anything else throws by name:
// another algorithm, a KeyObject, a callback form Node has and this does not, createSign and X509Certificate.
import type * as NodeCrypto from "node:crypto";
import type {
  BinaryLike,
  BinaryToTextEncoding,
  CipherGCMOptions,
  CipherGCMTypes,
  CipherKey,
  Encoding,
  HashOptions,
  KeyObject,
  ScryptOptions,
  UUID,
} from "node:crypto";
import { gcm } from "@noble/ciphers/aes.js";
import { hmac } from "@noble/hashes/hmac.js";
import { sha1 } from "@noble/hashes/legacy.js";
import { scryptAsync } from "@noble/hashes/scrypt.js";
import { sha256 } from "@noble/hashes/sha2.js";
import type { StandsInFor } from "../shape.js";
import type * as Web from "./crypto.js";
import { Buffer } from "./globals.js";

export type Shape = StandsInFor<typeof Web, typeof NodeCrypto>;

const unavailable = (what: string) => new Error(`node:crypto ${what} is not available in the phone build`);
const failure = (Kind: ErrorConstructor, code: string, message: string) => Object.assign(new Kind(message), { code });

/** The bytes of a string in `encoding` (UTF-8 unless named) or of a view, which is read where it lies. */
function bytesOf(data: BinaryLike | KeyObject, encoding?: Encoding): Uint8Array {
  if (typeof data === "string") return Buffer.from(data, encoding as BufferEncoding | undefined);
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  if (data && typeof data === "object" && "type" in data) throw unavailable("KeyObject");
  throw failure(TypeError, "ERR_INVALID_ARG_TYPE", "Expected a string, Buffer, TypedArray or DataView");
}

const encoded = (bytes: Uint8Array, encoding?: string): NonSharedBuffer | string => {
  const buffer = Buffer.from(bytes);
  return encoding ? buffer.toString(encoding as BufferEncoding) : buffer;
};

// Hashes and HMAC

const HASHES = { sha1, sha256 } as const;

function hashFunction(algorithm: string, caller: string) {
  const hash = HASHES[algorithm.toLowerCase() as keyof typeof HASHES];
  if (!hash) throw unavailable(`${caller}("${algorithm}")`);
  return hash;
}

/** What the code calls on Node's Hash and Hmac: update, then digest. */
interface Digesting {
  update(data: BinaryLike): Digesting;
  update(data: string, inputEncoding: Encoding): Digesting;
  digest(): NonSharedBuffer;
  digest(encoding: BinaryToTextEncoding): string;
}

type NobleState = { update(bytes: Uint8Array): unknown; digest(): Uint8Array };

class NobleDigest implements Digesting {
  readonly #state: NobleState;
  constructor(state: NobleState) {
    this.#state = state;
  }
  update(data: BinaryLike): this;
  update(data: string, inputEncoding: Encoding): this;
  update(data: BinaryLike, inputEncoding?: Encoding): this {
    this.#state.update(bytesOf(data, inputEncoding));
    return this;
  }
  digest(): NonSharedBuffer;
  digest(encoding: BinaryToTextEncoding): string;
  digest(encoding?: BinaryToTextEncoding): NonSharedBuffer | string {
    return encoded(this.#state.digest(), encoding);
  }
}

export function createHash(algorithm: string, options?: HashOptions): Digesting {
  if (options?.outputLength !== undefined) throw unavailable("createHash with outputLength");
  return new NobleDigest(hashFunction(algorithm, "createHash").create());
}

export function createHmac(algorithm: string, key: BinaryLike | KeyObject): Digesting {
  return new NobleDigest(hmac.create(hashFunction(algorithm, "createHmac"), bytesOf(key)));
}

// AES-256-GCM

/** What the code calls on Node's CipherGCM and DecipherGCM. */
interface GcmUpdates {
  update(data: BinaryLike): NonSharedBuffer;
  update(data: string, inputEncoding: Encoding): NonSharedBuffer;
  update(data: NodeJS.ArrayBufferView, inputEncoding: undefined, outputEncoding: Encoding): string;
  update(data: string, inputEncoding: Encoding | undefined, outputEncoding: Encoding): string;
  final(): NonSharedBuffer;
  final(outputEncoding: BufferEncoding): string;
}
interface GcmEncrypting extends GcmUpdates {
  getAuthTag(): NonSharedBuffer;
}
interface GcmDecrypting extends GcmUpdates {
  setAuthTag(buffer: NodeJS.ArrayBufferView): GcmDecrypting;
}

const TAG_BYTES = 16;

/**
 * noble's GCM seals a whole message at once, so update() keeps the input and returns nothing, and final() returns all
 * of the output. What the two return together is Node's; only the split differs, and a decryption gives no plaintext
 * before its tag is checked. Only 16-byte tags are taken, the length this cipher writes.
 */
class NobleGcm implements GcmEncrypting, GcmDecrypting {
  readonly #encrypting: boolean;
  readonly #key: Uint8Array;
  readonly #iv: Uint8Array;
  readonly #input: Uint8Array[] = [];
  #tag: Uint8Array | undefined;
  #finished = false;

  constructor(encrypting: boolean, algorithm: string, key: CipherKey, iv: BinaryLike, options?: CipherGCMOptions) {
    const caller = encrypting ? "createCipheriv" : "createDecipheriv";
    if (algorithm.toLowerCase() !== "aes-256-gcm") throw unavailable(`${caller}("${algorithm}")`);
    if (options?.authTagLength !== undefined && options.authTagLength !== TAG_BYTES) {
      throw unavailable(`${caller} with a ${options.authTagLength}-byte tag`);
    }
    this.#encrypting = encrypting;
    this.#key = bytesOf(key).slice();
    if (this.#key.length !== 32) throw failure(RangeError, "ERR_CRYPTO_INVALID_KEYLEN", "Invalid key length");
    this.#iv = bytesOf(iv).slice();
  }

  #check(operation: string, allowed: boolean) {
    if (!allowed) throw failure(Error, "ERR_CRYPTO_INVALID_STATE", `Invalid state for operation ${operation}`);
  }

  update(data: BinaryLike): NonSharedBuffer;
  update(data: string, inputEncoding: Encoding): NonSharedBuffer;
  update(data: NodeJS.ArrayBufferView, inputEncoding: undefined, outputEncoding: Encoding): string;
  update(data: string, inputEncoding: Encoding | undefined, outputEncoding: Encoding): string;
  update(data: BinaryLike, inputEncoding?: Encoding, outputEncoding?: Encoding): NonSharedBuffer | string {
    this.#check("update", !this.#finished);
    this.#input.push(bytesOf(data, inputEncoding).slice());
    return encoded(new Uint8Array(0), outputEncoding);
  }

  final(): NonSharedBuffer;
  final(outputEncoding: BufferEncoding): string;
  final(outputEncoding?: BufferEncoding): NonSharedBuffer | string {
    this.#check("final", !this.#finished);
    this.#finished = true;
    const input = Buffer.concat(this.#input);
    const cipher = gcm(this.#key, this.#iv);
    if (this.#encrypting) {
      const sealed = cipher.encrypt(input);
      this.#tag = sealed.subarray(sealed.length - TAG_BYTES);
      return encoded(sealed.subarray(0, sealed.length - TAG_BYTES), outputEncoding);
    }
    const refused = () => new Error("Unsupported state or unable to authenticate data");
    if (!this.#tag) throw refused();
    try {
      return encoded(cipher.decrypt(Buffer.concat([input, this.#tag])), outputEncoding);
    } catch {
      throw refused();
    }
  }

  getAuthTag(): NonSharedBuffer {
    this.#check("getAuthTag", this.#encrypting && this.#finished);
    return Buffer.from(this.#tag!);
  }

  setAuthTag(buffer: NodeJS.ArrayBufferView): this {
    this.#check("setAuthTag", !this.#encrypting && !this.#finished && !this.#tag);
    const tag = bytesOf(buffer).slice();
    if (tag.length !== TAG_BYTES)
      throw failure(TypeError, "ERR_CRYPTO_INVALID_AUTH_TAG", `Invalid authentication tag length: ${tag.length}`);
    this.#tag = tag;
    return this;
  }
}

export function createCipheriv(
  algorithm: CipherGCMTypes,
  key: CipherKey,
  iv: BinaryLike,
  options?: CipherGCMOptions,
): GcmEncrypting {
  return new NobleGcm(true, algorithm, key, iv, options);
}

export function createDecipheriv(
  algorithm: CipherGCMTypes,
  key: CipherKey,
  iv: BinaryLike,
  options?: CipherGCMOptions,
): GcmDecrypting {
  return new NobleGcm(false, algorithm, key, iv, options);
}

// Random values

function fillRandom(bytes: Uint8Array) {
  // getRandomValues fills at most 65,536 bytes a call.
  for (let at = 0; at < bytes.length; at += 65_536) {
    globalThis.crypto.getRandomValues(bytes.subarray(at, Math.min(bytes.length, at + 65_536)));
  }
  return bytes;
}

/** Node's checks: a number from 0 to 2 ** 31 - 1, with a fraction dropped. */
export function randomBytes(size: number): NonSharedBuffer {
  if (arguments.length > 1) throw unavailable("randomBytes with a callback");
  if (typeof size !== "number") {
    throw failure(TypeError, "ERR_INVALID_ARG_TYPE", 'The "size" argument must be of type number');
  }
  if (!(size >= 0 && size <= 2 ** 31 - 1)) {
    throw failure(RangeError, "ERR_OUT_OF_RANGE", `The value of "size" is out of range. Received ${size}`);
  }
  return fillRandom(Buffer.alloc(Math.trunc(size))) as NonSharedBuffer;
}

// Node draws 48 bits and throws away draws past the last whole multiple of the range, so every value is as likely.
const RANDOM_INT_LIMIT = 2 ** 48 - 1;

export function randomInt(max: number): number;
export function randomInt(min: number, max: number): number;
export function randomInt(minOrMax: number, maybeMax?: number): number {
  if (arguments.length > 2 || typeof maybeMax === "function") throw unavailable("randomInt with a callback");
  const [min, max] = maybeMax === undefined ? [0, minOrMax] : [minOrMax, maybeMax];
  for (const [name, value] of [
    ["min", min],
    ["max", max],
  ] as const) {
    if (!Number.isSafeInteger(value)) {
      throw failure(TypeError, "ERR_INVALID_ARG_TYPE", `The "${name}" argument must be a safe integer`);
    }
  }
  if (max <= min) {
    throw failure(RangeError, "ERR_OUT_OF_RANGE", `The value of "max" is out of range. It must be greater than ${min}`);
  }
  const range = max - min;
  if (range > RANDOM_INT_LIMIT) {
    throw failure(RangeError, "ERR_OUT_OF_RANGE", `The value of "max - min" is out of range. Received ${range}`);
  }
  const limit = RANDOM_INT_LIMIT - (RANDOM_INT_LIMIT % range);
  const draw = new Uint8Array(6);
  for (;;) {
    fillRandom(draw);
    const value = draw.reduce((sum, byte) => sum * 256 + byte, 0);
    if (value < limit) return min + (value % range);
  }
}

export function randomUUID(): UUID {
  const bytes = fillRandom(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = encoded(bytes, "hex") as string;
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// Comparing secrets and deriving keys

/** Compares every byte whatever it finds, as Node does; buffers of different lengths throw, as Node's do. */
export function timingSafeEqual(a: NodeJS.ArrayBufferView, b: NodeJS.ArrayBufferView): boolean {
  if (!ArrayBuffer.isView(a) || !ArrayBuffer.isView(b)) {
    throw failure(TypeError, "ERR_INVALID_ARG_TYPE", "Expected a Buffer, TypedArray or DataView");
  }
  const left = bytesOf(a);
  const right = bytesOf(b);
  if (left.length !== right.length) {
    throw failure(RangeError, "ERR_CRYPTO_TIMING_SAFE_EQUAL_LENGTH", "Input buffers must have the same byte length");
  }
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) difference |= left[index]! ^ right[index]!;
  return difference === 0;
}

type ScryptCallback = (err: Error | null, derivedKey: NonSharedBuffer) => void;

/**
 * Node's defaults and options, and its callback, which is always called later. Invalid parameters reach the callback
 * as an error where Node throws them; every caller wraps the call in a promise, which rejects either way.
 */
export function scrypt(password: BinaryLike, salt: BinaryLike, keylen: number, callback: ScryptCallback): void;
export function scrypt(
  password: BinaryLike,
  salt: BinaryLike,
  keylen: number,
  options: ScryptOptions,
  callback: ScryptCallback,
): void;
export function scrypt(
  password: BinaryLike,
  salt: BinaryLike,
  keylen: number,
  optionsOrCallback: ScryptOptions | ScryptCallback,
  maybeCallback?: ScryptCallback,
): void {
  const callback = typeof optionsOrCallback === "function" ? optionsOrCallback : maybeCallback;
  const options = typeof optionsOrCallback === "function" ? {} : optionsOrCallback;
  if (typeof callback !== "function") {
    throw failure(TypeError, "ERR_INVALID_ARG_TYPE", 'The "callback" argument must be of type function');
  }
  const settings = {
    N: options.N ?? options.cost ?? 16_384,
    r: options.r ?? options.blockSize ?? 8,
    p: options.p ?? options.parallelization ?? 1,
    dkLen: keylen,
    // Node's limit on the work's memory, 32 MiB unless named; noble measures the work the same way.
    maxmem: options.maxmem ?? 32 * 1024 * 1024,
  };
  scryptAsync(bytesOf(password), bytesOf(salt), settings).then(
    (key) => callback(null, encoded(key) as NonSharedBuffer),
    (error: Error) => (callback as (err: Error) => void)(error),
  );
}

// What the phone build does not offer

export function createSign(..._args: Parameters<typeof NodeCrypto.createSign>): NodeCrypto.Sign {
  throw unavailable("createSign");
}

export class X509Certificate {
  constructor(..._args: ConstructorParameters<typeof NodeCrypto.X509Certificate>) {
    throw unavailable("X509Certificate");
  }
}

const offered = {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  createSign,
  randomBytes,
  randomInt,
  randomUUID,
  scrypt,
  timingSafeEqual,
  X509Certificate,
};

/** `import crypto from "node:crypto"`: the same functions, and an error that names any other one asked for. */
export default new Proxy(offered, {
  get(target, name, receiver) {
    if (typeof name === "symbol" || name in target) return Reflect.get(target, name, receiver);
    throw unavailable(name);
  },
});
