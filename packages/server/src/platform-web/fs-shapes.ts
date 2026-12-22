// What node/fs.ts and node/fs/promises.ts share (#11270): Node's shapes for paths, stats, folder entries and the
// bytes a write takes, over the phone's file layer (device-files.ts). The stand-ins themselves export only Node's
// names, so these live here.
import type * as NodeFs from "node:fs";
import { notInPhoneBuild, type Info } from "./device-files.js";
import { Buffer } from "./node/globals.js";
import { resolve } from "./node/path.js";
import { fileURLToPath } from "./node/url.js";

/** A path as the layer takes it: text, a file URL or bytes, resolved from "/", the phone's working folder. */
export function pathOf(path: NodeFs.PathLike): string {
  if (typeof path === "string") return resolve(path);
  if (path instanceof URL) return fileURLToPath(path);
  if (ArrayBuffer.isView(path)) return resolve(Buffer.from(path.buffer, path.byteOffset, path.byteLength).toString());
  throw Object.assign(new TypeError('The "path" argument must be of type string or an instance of Buffer or URL'), {
    code: "ERR_INVALID_ARG_TYPE",
  });
}

/** What a stat gives on the phone: Node's fields, for a file or folder private to the app. */
export type PhoneStats = Pick<
  NodeFs.Stats,
  | "isFile"
  | "isDirectory"
  | "isSymbolicLink"
  | "isSocket"
  | "isFIFO"
  | "isBlockDevice"
  | "isCharacterDevice"
  | "dev"
  | "ino"
  | "mode"
  | "nlink"
  | "uid"
  | "gid"
  | "rdev"
  | "size"
  | "blksize"
  | "blocks"
  | "atimeMs"
  | "mtimeMs"
  | "ctimeMs"
  | "birthtimeMs"
  | "atime"
  | "mtime"
  | "ctime"
  | "birthtime"
>;

const FILE_MODE = 0o100600;
const FOLDER_MODE = 0o40700;

class Stats implements PhoneStats {
  readonly dev = 0;
  readonly nlink = 1;
  readonly uid = 0;
  readonly gid = 0;
  readonly rdev = 0;
  readonly blksize = 4096;
  readonly ino: number;
  readonly mode: number;
  readonly size: number;
  readonly blocks: number;
  readonly atimeMs: number;
  readonly mtimeMs: number;
  readonly ctimeMs: number;
  readonly birthtimeMs: number;
  readonly atime: Date;
  readonly mtime: Date;
  readonly ctime: Date;
  readonly birthtime: Date;
  readonly #folder: boolean;

  constructor(info: Info) {
    this.#folder = info.folder;
    this.ino = info.ino;
    this.mode = info.folder ? FOLDER_MODE : FILE_MODE;
    this.size = info.size;
    this.blocks = Math.ceil(info.size / 512);
    this.atimeMs = this.mtimeMs = this.ctimeMs = info.mtimeMs;
    this.birthtimeMs = info.birthtimeMs;
    this.atime = new Date(info.mtimeMs);
    this.mtime = new Date(info.mtimeMs);
    this.ctime = new Date(info.mtimeMs);
    this.birthtime = new Date(info.birthtimeMs);
  }

  isFile() {
    return !this.#folder;
  }
  isDirectory() {
    return this.#folder;
  }
  isSymbolicLink() {
    return false;
  }
  isSocket() {
    return false;
  }
  isFIFO() {
    return false;
  }
  isBlockDevice() {
    return false;
  }
  isCharacterDevice() {
    return false;
  }
}

export const statsOf = (info: Info): PhoneStats => new Stats(info);

/** What a stat with bigint gives: the same, in bigints, with each time in nanoseconds too. */
export type PhoneBigIntStats = {
  [Name in Exclude<keyof PhoneStats, "atime" | "mtime" | "ctime" | "birthtime">]: NodeFs.BigIntStats[Name];
} & Pick<
  NodeFs.BigIntStats,
  "atime" | "mtime" | "ctime" | "birthtime" | "atimeNs" | "mtimeNs" | "ctimeNs" | "birthtimeNs"
>;

const NUMBERS = ["dev", "ino", "mode", "nlink", "uid", "gid", "rdev", "size", "blksize", "blocks"] as const;
const TIMES = ["atime", "mtime", "ctime", "birthtime"] as const;
const TESTS = [
  "isFile",
  "isDirectory",
  "isSymbolicLink",
  "isSocket",
  "isFIFO",
  "isBlockDevice",
  "isCharacterDevice",
] as const;

export function bigIntStatsOf(info: Info): PhoneBigIntStats {
  const stats = new Stats(info);
  const big: Record<string, unknown> = {};
  for (const name of NUMBERS) big[name] = BigInt(stats[name]);
  for (const time of TIMES) {
    const ms = stats[`${time}Ms`];
    const whole = Math.trunc(ms);
    big[time] = stats[time];
    big[`${time}Ms`] = BigInt(whole);
    // The fraction of a millisecond too, as Node's nanosecond fields keep it.
    big[`${time}Ns`] = BigInt(whole) * 1_000_000n + BigInt(Math.round((ms - whole) * 1_000_000));
  }
  for (const test of TESTS) big[test] = () => stats[test]();
  return big as PhoneBigIntStats;
}

/** A folder entry as readdir gives it with file types. */
export type PhoneDirent = Pick<
  NodeFs.Dirent,
  | "name"
  | "parentPath"
  | "isFile"
  | "isDirectory"
  | "isSymbolicLink"
  | "isSocket"
  | "isFIFO"
  | "isBlockDevice"
  | "isCharacterDevice"
>;

export function direntOf(name: string, folder: boolean, parentPath: string): PhoneDirent {
  return {
    name,
    parentPath,
    isFile: () => !folder,
    isDirectory: () => folder,
    isSymbolicLink: () => false,
    isSocket: () => false,
    isFIFO: () => false,
    isBlockDevice: () => false,
    isCharacterDevice: () => false,
  };
}

export type ReaddirOptions =
  | BufferEncoding
  | { encoding?: BufferEncoding | null; withFileTypes?: boolean; recursive?: boolean }
  | null
  | undefined;

/** A folder's entries as readdir gives them: names, or entries with file types. Not recursive, UTF-8 only. */
export function folderEntries(path: string, options: ReaddirOptions, names: Array<{ name: string; folder: boolean }>) {
  const settings = typeof options === "object" && options !== null ? options : {};
  const encoding = typeof options === "string" ? options : settings.encoding;
  if (settings.recursive) throw notInPhoneBuild("readdir with recursive");
  if (encoding && encoding !== "utf8" && encoding !== "utf-8") throw notInPhoneBuild(`readdir in ${encoding}`);
  return settings.withFileTypes
    ? names.map(({ name, folder }) => direntOf(name, folder, path))
    : names.map(({ name }) => name);
}

export type Encoding = BufferEncoding | null | undefined;
export type FileOptions = Encoding | { encoding?: Encoding; mode?: NodeFs.Mode; flag?: NodeFs.OpenMode };

export const encodingOf = (options: FileOptions): Encoding =>
  typeof options === "string" || options == null ? options : options.encoding;

export const flagOf = (options: FileOptions, fallback: string): string =>
  typeof options === "object" && options !== null && options.flag !== undefined ? String(options.flag) : fallback;

/** The bytes Node's write calls take: text in an encoding (UTF-8 unless named), or a copy of a view's bytes. */
export function bytesOf(data: unknown, encoding?: Encoding): Uint8Array {
  if (typeof data === "string") return Buffer.from(data, encoding ?? "utf8");
  if (ArrayBuffer.isView(data)) return Uint8Array.from(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
  throw Object.assign(
    new TypeError('The "data" argument must be of type string or an instance of Buffer, TypedArray, or DataView'),
    { code: "ERR_INVALID_ARG_TYPE" },
  );
}

/** Read bytes as Node gives them: text in the encoding, or a Buffer of their own. */
export function decoded(bytes: Uint8Array, encoding: Encoding): string | NonSharedBuffer {
  if (encoding) return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString(encoding);
  return Buffer.from(bytes) as NonSharedBuffer;
}

/** The two flags a whole-file write takes here: "w" (create or replace) and "wx" (create only). */
export function exclusiveFlag(flag: string, call: string): boolean {
  if (flag === "w") return false;
  if (flag === "wx" || flag === "xw") return true;
  throw notInPhoneBuild(`${call} with the "${flag}" flag`);
}

/** Linux's O_NOFOLLOW, which changes nothing where there are no links. */
const O_NOFOLLOW = 0o400000;

/**
 * Whether `flags` is an open() this layer serves: for reading, as "r" or O_RDONLY (with O_NOFOLLOW or without), or
 * "r+", which durable-file.ts opens only to fsync a file it wrote. Writing through a file handle is not served.
 */
export function opensForReading(flags: NodeFs.OpenMode | undefined): boolean {
  if (flags === undefined || flags === "r" || flags === "r+") return true;
  return typeof flags === "number" && (flags & ~O_NOFOLLOW) === 0;
}
