// node:fs/promises for the phone build (#11270): the asynchronous calls the server's code makes, over the phone's
// file layer (../../device-files.ts). Each change applies to the file list when it is called and resolves once the
// app's storage has it, after every call made before it; a refusal from the storage rejects with Node's code (ENOSPC
// for a full quota). Reads come from the bytes the layer holds or from the storage. A file handle reads, stats and
// fsyncs; nothing in the phone build writes through one yet. Hard links are refused with EPERM and free space cannot
// be read (ENOSYS), as on a file system without them. What nothing in the phone build calls yet throws by name.
import type * as NodeFsPromises from "node:fs/promises";
import type { Mode, OpenMode, PathLike, RmDirOptions, RmOptions, StatFsOptions, StatOptions, StatsFs } from "node:fs";
import {
  copyPath,
  findInfo,
  fsError,
  infoOf,
  makeFolder,
  makeReadable,
  namesIn,
  notInPhoneBuild,
  readAsync,
  readSync,
  removePath,
  renamePath,
  settled,
  writeBytes,
} from "../../device-files.js";
import {
  bytesOf,
  decoded,
  encodingOf,
  exclusiveFlag,
  flagOf,
  folderEntries,
  opensForReading,
  pathOf,
  bigIntStatsOf,
  statsOf,
  type Encoding,
  type FileOptions,
  type PhoneDirent,
  type PhoneBigIntStats,
  type PhoneStats,
  type ReaddirOptions,
} from "../../fs-shapes.js";
import type { StandsInFor } from "../../shape.js";
import { constants } from "../fs.js";
import type * as Web from "./promises.js";

export type Shape = StandsInFor<typeof Web, typeof NodeFsPromises>;

/**
 * Runs a call now, so its change reaches the file list and the backend's queue in the order the calls were made, and
 * turns a refusal into a rejected promise, as Node's calls give it.
 */
function now<T>(call: () => T | Promise<T>): Promise<T> {
  try {
    return Promise.resolve(call());
  } catch (error) {
    return Promise.reject(error);
  }
}

export function readFile(
  path: PathLike | NodeFsPromises.FileHandle,
  options?: { encoding?: null; flag?: OpenMode } | null,
): Promise<NonSharedBuffer>;
export function readFile(
  path: PathLike | NodeFsPromises.FileHandle,
  options: { encoding: BufferEncoding; flag?: OpenMode } | BufferEncoding,
): Promise<string>;
export function readFile(path: PathLike | NodeFsPromises.FileHandle, options?: FileOptions) {
  return now(async () => {
    if (typeof path === "object" && path !== null && "fd" in path) throw notInPhoneBuild("readFile of a file handle");
    const flag = flagOf(options ?? null, "r");
    if (flag !== "r") throw notInPhoneBuild(`readFile with the "${flag}" flag`);
    return decoded(await readAsync(pathOf(path)), encodingOf(options ?? null));
  });
}

type WriteData =
  | string
  | NodeJS.ArrayBufferView
  | Iterable<string | NodeJS.ArrayBufferView>
  | AsyncIterable<string | NodeJS.ArrayBufferView>;

function joined(pieces: Uint8Array[]): Uint8Array {
  const joined = new Uint8Array(pieces.reduce((sum, piece) => sum + piece.byteLength, 0));
  let at = 0;
  for (const piece of pieces) {
    joined.set(piece, at);
    at += piece.byteLength;
  }
  return joined;
}

/**
 * The whole of what writeFile was given: text, bytes, or the pieces of an iterable, in order, at once; the pieces of a
 * stream once it ends.
 */
function allBytes(data: WriteData, encoding: Encoding): Uint8Array | Promise<Uint8Array> {
  if (typeof data === "string" || ArrayBuffer.isView(data)) return bytesOf(data, encoding);
  if (Symbol.asyncIterator in data) {
    return (async () => {
      const pieces: Uint8Array[] = [];
      for await (const piece of data) pieces.push(bytesOf(piece, encoding));
      return joined(pieces);
    })();
  }
  return joined([...data].map((piece) => bytesOf(piece, encoding)));
}

export function writeFile(
  file: PathLike | NodeFsPromises.FileHandle,
  data: WriteData,
  options?: FileOptions,
): Promise<void> {
  return now(() => {
    if (typeof file === "object" && file !== null && "fd" in file) throw notInPhoneBuild("writeFile to a file handle");
    const path = pathOf(file);
    const exclusive = exclusiveFlag(flagOf(options ?? null, "w"), "writeFile");
    const bytes = allBytes(data, encodingOf(options ?? null));
    if (bytes instanceof Uint8Array) return writeBytes(path, bytes, { exclusive }, false);
    return bytes.then((whole) => writeBytes(path, whole, { exclusive }, false));
  });
}

/**
 * Adds to the end of the file, creating it when missing: the layer writes the whole file. The file is readable from
 * its turn in the queue, and a write keeps a readable file's bytes, so the bytes it adds to hold every change made
 * before them, another append's too.
 */
export function appendFile(
  path: PathLike | NodeFsPromises.FileHandle,
  data: string | Uint8Array,
  options?: FileOptions,
) {
  return now(async () => {
    if (typeof path === "object" && path !== null && "fd" in path) throw notInPhoneBuild("appendFile to a file handle");
    const absolute = pathOf(path);
    const added = bytesOf(data, encodingOf(options ?? null));
    const lease = await makeReadable([absolute]);
    try {
      const before = findInfo(absolute) ? readSync(absolute) : new Uint8Array(0);
      const whole = new Uint8Array(before.byteLength + added.byteLength);
      whole.set(before, 0);
      whole.set(added, before.byteLength);
      await writeBytes(absolute, whole, { syscall: "open" }, false);
    } finally {
      lease.release();
    }
  });
}

export function mkdir(path: PathLike, options: { recursive: true; mode?: Mode }): Promise<string | undefined>;
export function mkdir(path: PathLike, options?: Mode | { recursive?: false; mode?: Mode } | null): Promise<void>;
export function mkdir(
  path: PathLike,
  options?: Mode | { recursive?: boolean; mode?: Mode } | null,
): Promise<string | undefined | void> {
  return now(() => {
    const recursive = typeof options === "object" && options !== null && options.recursive === true;
    const { first, done } = makeFolder(pathOf(path), recursive, false);
    return done.then(() => first);
  });
}

export function readdir(
  path: PathLike,
  options?: BufferEncoding | { encoding: BufferEncoding | null; withFileTypes?: false; recursive?: false } | null,
): Promise<string[]>;
export function readdir(
  path: PathLike,
  options: { encoding?: BufferEncoding | null; withFileTypes: true; recursive?: false },
): Promise<PhoneDirent[]>;
export function readdir(path: PathLike, options?: ReaddirOptions) {
  return now(() => {
    const absolute = pathOf(path);
    return folderEntries(absolute, options, namesIn(absolute)) as string[] | PhoneDirent[];
  });
}

export function stat(path: PathLike, options?: StatOptions & { bigint?: false }): Promise<PhoneStats>;
export function stat(path: PathLike, options: StatOptions & { bigint: true }): Promise<PhoneBigIntStats>;
export function stat(path: PathLike, options?: StatOptions) {
  return now(() => (options?.bigint ? bigIntStatsOf : statsOf)(infoOf(pathOf(path), "stat")));
}

/** No entry is a link, so lstat gives what stat gives. */
export function lstat(path: PathLike, options?: StatOptions & { bigint?: false }): Promise<PhoneStats>;
export function lstat(path: PathLike, options: StatOptions & { bigint: true }): Promise<PhoneBigIntStats>;
export function lstat(path: PathLike, options?: StatOptions) {
  return now(() => (options?.bigint ? bigIntStatsOf : statsOf)(infoOf(pathOf(path), "lstat")));
}

export function rename(oldPath: PathLike, newPath: PathLike): Promise<void> {
  return now(() => renamePath(pathOf(oldPath), pathOf(newPath), false));
}

export function copyFile(src: PathLike, dest: PathLike, mode?: number): Promise<void> {
  return now(() => copyPath(pathOf(src), pathOf(dest), ((mode ?? 0) & constants.COPYFILE_EXCL) !== 0, false));
}

export function unlink(path: PathLike): Promise<void> {
  return now(() => removePath(pathOf(path), { kind: "file", syscall: "unlink" }, false));
}

/** rm's retries are for a file another program holds open, which no other program can on the phone's storage. */
export function rm(path: PathLike, options?: RmOptions): Promise<void> {
  return now(() =>
    removePath(
      pathOf(path),
      { kind: "any", recursive: options?.recursive, force: options?.force, syscall: "rm" },
      false,
    ),
  );
}

export function rmdir(path: PathLike, options?: RmDirOptions): Promise<void> {
  return now(() => {
    if ((options as { recursive?: boolean } | undefined)?.recursive) throw notInPhoneBuild("rmdir with recursive");
    return removePath(pathOf(path), { kind: "folder", syscall: "rmdir" }, false);
  });
}

/** Modes are fixed on the phone: the entry must exist, and nothing changes. */
export function chmod(path: PathLike, _mode: Mode): Promise<void> {
  return now(() => {
    infoOf(pathOf(path), "chmod");
  });
}

/** There are no links, so the real path is the path, once it exists. */
export function realpath(path: PathLike, _options?: BufferEncoding | { encoding?: BufferEncoding | null } | null) {
  return now(() => {
    const absolute = pathOf(path);
    infoOf(absolute, "realpath");
    return absolute;
  });
}

/** The phone's storage has no hard links: EPERM, which Node gives where a file system cannot make one. */
export function link(existingPath: PathLike, newPath: PathLike): Promise<void> {
  return now(() => {
    const from = pathOf(existingPath);
    const to = pathOf(newPath);
    infoOf(from, "link");
    throw fsError("EPERM", "link", from, to);
  });
}

/** The app's storage tells no free space here: ENOSYS, which callers take as "cannot be read". */
export function statfs(path: PathLike, _options?: StatFsOptions & { bigint?: false }): Promise<StatsFs> {
  return now(() => {
    throw fsError("ENOSYS", "statfs", pathOf(path));
  });
}

/** What a file handle offers on the phone: read at a position, stat, fsync and close. */
export type PhoneFileHandle = Pick<NodeFsPromises.FileHandle, "fd" | "close" | "sync" | "datasync"> & {
  read<T extends NodeJS.ArrayBufferView>(
    buffer: T,
    offset?: number | null,
    length?: number | null,
    position?: number | null,
  ): Promise<{ bytesRead: number; buffer: T }>;
  stat(options?: StatOptions & { bigint?: false }): Promise<PhoneStats>;
  stat(options: StatOptions & { bigint: true }): Promise<PhoneBigIntStats>;
};

let nextHandle = 1000;

/**
 * Opens a file for reading, or a folder, as durable-file.ts does to fsync it. fsync waits for every backend call made
 * before it, since each is durable when it resolves.
 */
export function open(path: PathLike, flags?: OpenMode, _mode?: Mode): Promise<PhoneFileHandle> {
  return now(() => {
    if (!opensForReading(flags)) throw notInPhoneBuild(`open with the "${flags}" flag`);
    const absolute = pathOf(path);
    infoOf(absolute, "open");
    let closed = false;
    let position = 0;
    const live = (syscall: string) => {
      if (closed) throw fsError("EBADF", syscall, absolute);
    };
    const handle: PhoneFileHandle = {
      fd: nextHandle++,
      async read(buffer, offset, length, at) {
        live("read");
        const bytes = await readAsync(absolute);
        const target = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
        const start = at === null || at === undefined || at < 0 ? position : at;
        const from = offset ?? 0;
        const count = Math.max(0, Math.min(length ?? target.byteLength - from, bytes.byteLength - start));
        target.set(bytes.subarray(start, start + count), from);
        if (at === null || at === undefined || at < 0) position += count;
        return { bytesRead: count, buffer };
      },
      stat: (async (options?: StatOptions) => {
        live("fstat");
        return (options?.bigint ? bigIntStatsOf : statsOf)(infoOf(absolute, "fstat"));
      }) as PhoneFileHandle["stat"],
      async sync() {
        live("fsync");
        await settled();
      },
      async datasync() {
        live("fdatasync");
        await settled();
      },
      async close() {
        live("close");
        closed = true;
      },
    };
    return handle;
  });
}

const offered = {
  appendFile,
  chmod,
  copyFile,
  link,
  lstat,
  mkdir,
  open,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  rmdir,
  stat,
  statfs,
  unlink,
  writeFile,
  constants,
};

/** `import fs from "node:fs/promises"`: the same functions, and an error that names any other one asked for. */
export default new Proxy(offered, {
  get(target, name, receiver) {
    if (typeof name === "symbol" || name in target) return Reflect.get(target, name, receiver);
    throw notInPhoneBuild(`node:fs/promises ${name}`);
  },
});
