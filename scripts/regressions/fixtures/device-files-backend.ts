// The app's storage for the phone's files (packages/server/src/platform-web/device-files.ts), kept in memory for the
// web-core regressions (#11270). Each call finishes in a later task, as real storage does, or at once with
// answerAtOnce. It refuses what the contract refuses with the code the Android app's storage answers, which
// web-core-device-files-contract.regression.ts checks with the contract's cases (mobile/scripts/device-files-cases.mjs).
// The backend records what it was asked and how many calls ran at once, and can refuse writes, part writes and copies
// as a full quota does (a part write after writing half its part) or any call as failing storage does, before it does
// anything or, as when only the last sync of a folder fails, after it made its change. fromFolder and
// toFolder move a data folder between a computer's disk and the backend, so each build can open what the other wrote.
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { DeviceFileBackend, DeviceFileEntry } from "../../../packages/server/src/platform-web/device-files.ts";

const later = () => new Promise<void>((resolve) => setImmediate(resolve));
const parentOf = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");
const named = (name: string, message: string) => Object.assign(new Error(message), { name });
/** A refusal with Node's code, as the Android app's storage answers it. */
const failure = (code: string, message: string) => Object.assign(new Error(`${code}: ${message}`), { code });
/** Positions, lengths and sizes as the contract takes them: whole numbers from 0 to Number.MAX_SAFE_INTEGER. */
const whole = (...values: number[]) => {
  for (const value of values) {
    if (!Number.isSafeInteger(value) || value < 0) throw failure("EINVAL", `${value} is not a whole number from 0`);
  }
};
const quotaUsedUp = () => named("QuotaExceededError", "The storage quota is used up");

export class MemoryBackend implements DeviceFileBackend {
  readonly files = new Map<string, Uint8Array>();
  readonly folders = new Set<string>();
  readonly times = new Map<string, number>();
  /** Every call, as "read tables/chats/a.json", in the order the backend got them. */
  readonly calls: string[] = [];
  /** Set to refuse a write, as a web view's storage does when its quota is used up. */
  refuseWrite: ((path: string) => boolean) | null = null;
  /** Set to refuse a call, named as in `calls`, as storage that fails an operation does. */
  refuse: ((call: string) => boolean) | null = null;
  /** Set to refuse a call, named as in `calls`, after it made its change, as a folder's failed sync does. */
  refuseAfter: ((call: string) => boolean) | null = null;
  /** Set to answer each call without waiting for a later task, as storage that answers at once does. */
  answerAtOnce = false;
  running = 0;
  mostAtOnce = 0;

  private async call<T>(what: string, run: () => T): Promise<T> {
    this.calls.push(what);
    this.running += 1;
    this.mostAtOnce = Math.max(this.mostAtOnce, this.running);
    try {
      if (!this.answerAtOnce) await later();
      if (this.refuse?.(what)) throw named("NoModificationAllowedError", `${what} was refused`);
      const answer = run();
      if (this.refuseAfter?.(what)) throw failure("EIO", `the sync after ${what} failed`);
      return answer;
    } finally {
      this.running -= 1;
    }
  }

  /** The code for a path with nothing at it: ENOTDIR when a folder on the way is a file, else ENOENT. */
  private missing(path: string) {
    for (let at = parentOf(path); at; at = parentOf(at)) {
      if (this.files.has(at)) return "ENOTDIR";
      if (this.folders.has(at)) return "ENOENT";
    }
    return "ENOENT";
  }

  private folderMustExist(path: string) {
    const parent = parentOf(path);
    if (parent && !this.folders.has(parent)) throw failure(this.missing(path), `${parent} is not a folder`);
  }

  /** The files read since the last call of this, in order. */
  takeReads(): string[] {
    const reads = this.calls.filter((call) => call.startsWith("read ")).map((call) => call.slice("read ".length));
    this.calls.length = 0;
    return reads;
  }

  list(): Promise<Iterable<DeviceFileEntry>> {
    return this.call("list", () => [
      ...[...this.folders].map((path) => ({ path, folder: true, size: 0, mtimeMs: this.times.get(path) ?? 0 })),
      ...[...this.files].map(([path, bytes]) => ({
        path,
        folder: false,
        size: bytes.byteLength,
        mtimeMs: this.times.get(path) ?? 0,
      })),
    ]);
  }

  /** A file's bytes as held, refusing what read refuses. */
  private fileAt(path: string): Uint8Array {
    const bytes = this.files.get(path);
    if (bytes) return bytes;
    if (this.folders.has(path)) throw failure("EISDIR", `${path} is a folder`);
    throw failure(this.missing(path), `${path} is not there`);
  }

  /** Where a file may be made or replaced: refuses a missing folder and a folder at the path. */
  private writable(path: string) {
    this.folderMustExist(path);
    if (this.folders.has(path)) throw failure("EISDIR", `${path} is a folder`);
  }

  read(path: string): Promise<Uint8Array> {
    return this.call(`read ${path}`, () => this.fileAt(path).slice());
  }

  readPart(path: string, position: number, length: number): Promise<Uint8Array> {
    return this.call(`readPart ${path}`, () => {
      whole(position, length);
      return this.fileAt(path).slice(position, position + length);
    });
  }

  write(path: string, bytes: Uint8Array): Promise<void> {
    return this.call(`write ${path}`, () => {
      this.writable(path);
      if (this.refuseWrite?.(path)) throw quotaUsedUp();
      this.files.set(path, bytes.slice());
      this.times.set(path, Date.now());
    });
  }

  /**
   * A refused part write writes the first half of its part, then fails, as a disk that fills up part-way does.
   * A file part writes grow is a view of a buffer the backend owns and grows by doubling, so a large file written in
   * many parts costs no copy per part. Part writes change that buffer in place: copy a file got from `files` to keep
   * its bytes.
   */
  writePart(path: string, position: number, bytes: Uint8Array): Promise<void> {
    return this.call(`writePart ${path}`, () => {
      whole(position, position + bytes.byteLength);
      this.writable(path);
      const refused = this.refuseWrite?.(path) ?? false;
      const part = refused ? bytes.subarray(0, bytes.byteLength >> 1) : bytes;
      const old = this.files.get(path) ?? new Uint8Array(0);
      // As pwrite: an empty part changes no size.
      const size = part.byteLength ? Math.max(old.byteLength, position + part.byteLength) : old.byteLength;
      let owned = this.owned.get(old);
      if (!owned || owned.byteLength < size) {
        // A file's first part write gives it a buffer of its size; one that grows again doubles, so a file written in
        // many parts is copied a few times in all. Bytes past a file's size in its buffer stay zero: only part writes
        // write there, and they grow the size.
        const grown = new Uint8Array(owned ? Math.max(size, Math.min(size * 2, size + 256 * 1024 * 1024)) : size);
        grown.set(old);
        owned = grown;
      }
      const next = owned.subarray(0, size);
      this.owned.set(next, owned);
      if (part.byteLength) next.set(part, position);
      this.files.set(path, next);
      this.times.set(path, Date.now());
      if (refused) throw quotaUsedUp();
    });
  }

  /** The buffer each file part writes grew is a view of. Only these are changed in place. */
  private readonly owned = new WeakMap<Uint8Array, Uint8Array>();

  setSize(path: string, size: number): Promise<void> {
    return this.call(`setSize ${path}`, () => {
      whole(size);
      const old = this.fileAt(path);
      const next = new Uint8Array(size);
      next.set(old.subarray(0, size));
      this.files.set(path, next);
      this.times.set(path, Date.now());
    });
  }

  /** Every call takes effect in memory at once, so a sync only refuses what setSize refuses. */
  sync(path: string): Promise<void> {
    return this.call(`sync ${path}`, () => {
      this.fileAt(path);
    });
  }

  copy(from: string, to: string): Promise<void> {
    return this.call(`copy ${from} ${to}`, () => {
      const bytes = this.fileAt(from);
      this.writable(to);
      if (this.refuseWrite?.(to)) throw quotaUsedUp();
      this.files.set(to, bytes.slice());
      this.times.set(to, Date.now());
    });
  }

  remove(path: string): Promise<void> {
    return this.call(`remove ${path}`, () => {
      if (this.files.delete(path)) return;
      if (!this.folders.has(path)) throw failure(this.missing(path), `${path} is not there`);
      for (const folder of [...this.folders]) {
        if (folder === path || folder.startsWith(`${path}/`)) this.folders.delete(folder);
      }
      for (const file of [...this.files.keys()]) if (file.startsWith(`${path}/`)) this.files.delete(file);
    });
  }

  rename(from: string, to: string): Promise<void> {
    return this.call(`rename ${from} ${to}`, () => {
      // As rename(2) answers, which the Android app's storage calls: a file replaces only a file, a folder only an
      // empty folder, and a folder never moves into itself.
      this.folderMustExist(from);
      this.folderMustExist(to);
      const file = this.files.get(from);
      if (file) {
        if (this.folders.has(to)) throw failure("EISDIR", `${to} is a folder`);
        this.files.delete(from);
        this.files.set(to, file);
        this.times.set(to, Date.now());
        return;
      }
      if (!this.folders.has(from)) throw failure("ENOENT", `${from} is not there`);
      if (to.startsWith(`${from}/`)) throw failure("EINVAL", `${to} is inside ${from}`);
      if (this.files.has(to)) throw failure("ENOTDIR", `${to} is a file`);
      const inside = (path: string) => path.startsWith(`${to}/`);
      if ([...this.folders].some(inside) || [...this.files.keys()].some(inside)) {
        throw failure("ENOTEMPTY", `${to} is not empty`);
      }
      const moved = (path: string) => to + path.slice(from.length);
      for (const folder of [...this.folders]) {
        if (folder === from || folder.startsWith(`${from}/`)) {
          this.folders.delete(folder);
          this.folders.add(moved(folder));
        }
      }
      for (const [path, bytes] of [...this.files]) {
        if (path.startsWith(`${from}/`)) {
          this.files.delete(path);
          this.files.set(moved(path), bytes);
        }
      }
    });
  }

  makeFolder(path: string): Promise<void> {
    return this.call(`makeFolder ${path}`, () => {
      this.folderMustExist(path);
      if (this.folders.has(path)) return;
      if (this.files.has(path)) throw failure("EEXIST", `${path} is a file`);
      this.folders.add(path);
      this.times.set(path, Date.now());
    });
  }

  /** A backend holding the files and folders under `dir` on this computer's disk. */
  static fromFolder(dir: string): MemoryBackend {
    const backend = new MemoryBackend();
    const walk = (folder: string, prefix: string) => {
      for (const entry of readdirSync(folder, { withFileTypes: true })) {
        const path = prefix ? `${prefix}/${entry.name}` : entry.name;
        const absolute = join(folder, entry.name);
        if (entry.isDirectory()) {
          backend.folders.add(path);
          walk(absolute, path);
        } else {
          backend.files.set(path, new Uint8Array(readFileSync(absolute)));
          backend.times.set(path, statSync(absolute).mtimeMs);
        }
      }
    };
    walk(dir, "");
    return backend;
  }

  /** Writes the backend's files and folders under `dir` on this computer's disk. */
  toFolder(dir: string) {
    mkdirSync(dir, { recursive: true });
    for (const folder of [...this.folders].sort()) mkdirSync(join(dir, ...folder.split("/")), { recursive: true });
    for (const [path, bytes] of this.files) writeFileSync(join(dir, ...path.split("/")), bytes);
  }

  /** The files under `prefix` ("" for all), by their path below it. */
  filesUnder(prefix: string): Map<string, Uint8Array> {
    const below = new Map<string, Uint8Array>();
    for (const [path, bytes] of this.files) {
      if (prefix === "") below.set(path, bytes);
      else if (path.startsWith(`${prefix}/`)) below.set(path.slice(prefix.length + 1), bytes);
    }
    return below;
  }
}

/** The files under `dir` on this computer's disk, by their "/" path below it. */
export function filesInFolder(dir: string): Map<string, Uint8Array> {
  return MemoryBackend.fromFolder(dir).files;
}
