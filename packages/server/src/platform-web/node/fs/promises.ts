// node:fs/promises for the phone build (#11270): the asynchronous calls the server's code makes, over the phone's
// file layer (../../device-files.ts). Each change applies to the file list when it is called and resolves once the
// app's storage has it, after every call made before it; a refusal from the storage rejects with Node's code (ENOSPC
// for a full quota). Reads come from the bytes the layer holds or from the storage. File handles read and write parts
// of a file (../../file-handles.ts); cp copies file by file in storage, and mkdtemp makes a folder in node:os's
// tmpdir(), the layer's own. Hard links and setting a file's times are refused with EPERM and free space cannot be read
// (ENOSYS), as on a file system without them. What nothing in the phone build calls yet throws by name.
import type * as NodeFsPromises from "node:fs/promises";
import type {
  Mode,
  OpenMode,
  PathLike,
  RmDirOptions,
  RmOptions,
  StatFsOptions,
  StatOptions,
  StatsFs,
  TimeLike,
} from "node:fs";
import {
  appendBytes,
  changeMode,
  copyPath,
  findInfo,
  fsError,
  infoOf,
  makeFolder,
  namesIn,
  notInPhoneBuild,
  placeOf,
  readAsync,
  removePath,
  renamePath,
  writeBytes,
  type FsError,
} from "../../device-files.js";
import { openFileHandle } from "../../file-handles.js";
import { dirname, resolve } from "../path.js";
import {
  bytesOf,
  decoded,
  encodingOf,
  exclusiveFlag,
  flagOf,
  folderEntries,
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
 * Adds to the end of the file, creating it when missing. Node opens the file before it writes, so an append lands
 * after the caller's synchronous calls: the stand-in waits one microtask, then the layer adds the bytes to what the
 * file holds when the append's turn in the queue comes.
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
    await Promise.resolve();
    return appendBytes(absolute, added);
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

/** Modes are fixed on the phone: the entry must exist, and nothing changes. A shipped file is read-only (EROFS). */
export function chmod(path: PathLike, _mode: Mode): Promise<void> {
  return now(() => changeMode(pathOf(path)));
}

/** There are no links, so the real path is the path, once it exists. */
export function realpath(path: PathLike, _options?: BufferEncoding | { encoding?: BufferEncoding | null } | null) {
  return now(() => {
    const absolute = pathOf(path);
    infoOf(absolute, "realpath");
    return absolute;
  });
}

/**
 * The phone's storage has no hard links: EPERM, which Linux gives where a file system cannot make one, after the
 * checks it makes first: the file must be there, and the new name's folder too (ENOTDIR when it is a file, the linked
 * file itself included), with nothing at the name (EEXIST). Each error names both paths, as Node's does.
 */
export function link(existingPath: PathLike, newPath: PathLike): Promise<void> {
  return now(() => {
    const from = pathOf(existingPath);
    const to = pathOf(newPath);
    const refused = (code: string) => fsError(code, "link", from, to);
    const infoAt = (path: string) => {
      try {
        return infoOf(path, "link");
      } catch (error) {
        throw refused((error as FsError).code);
      }
    };
    infoAt(from);
    if (!infoAt(dirname(to)).folder) throw refused("ENOTDIR");
    throw refused(findInfo(to) ? "EEXIST" : "EPERM");
  });
}

/**
 * The phone's storage sets each file's time itself and has no call to set it: EPERM, which Linux gives when a file's
 * times cannot be set (utimensat), as link() above answers for a hard link. A shipped file is read-only (EROFS). Only
 * Date times are taken, the one kind the phone build passes.
 * ponytail: its ceiling is that a package's adoptLegacyFolder fails on a phone at its first file, leaving the old
 * folder, the copy's folder and the adoption record as they were; only a package's server code calls it, and a phone
 * runs none. The upgrade path is a call that sets a file's times in the phone's file backend, and an exclusive copy in
 * place of the hard link that publishes a restored file.
 */
export function utimes(path: PathLike, atime: TimeLike, mtime: TimeLike): Promise<void> {
  return now(() => {
    const absolute = pathOf(path);
    if (!(atime instanceof Date) || !(mtime instanceof Date))
      throw notInPhoneBuild("utimes with a time that is no Date");
    infoOf(absolute, "utime");
    throw fsError("shipped" in placeOf(absolute) ? "EROFS" : "EPERM", "utime", absolute);
  });
}

/** The app's storage tells no free space here: ENOSYS, which callers take as "cannot be read". */
export function statfs(path: PathLike, _options?: StatFsOptions & { bigint?: false }): Promise<StatsFs> {
  return now(() => {
    throw fsError("ENOSYS", "statfs", pathOf(path));
  });
}

/** Opens a file or folder as a file handle (../../file-handles.ts says what it offers). */
export function open(path: PathLike, flags?: OpenMode, mode?: Mode) {
  return now(() => openFileHandle(path, flags, mode));
}

const NAME_CHARACTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

/**
 * Six random letters or digits, each as likely as any other: a byte's low six bits pick one, and the two values past
 * the last letter are drawn again.
 */
function randomName(): string {
  let name = "";
  while (name.length < 6) {
    for (const byte of crypto.getRandomValues(new Uint8Array(8))) {
      const index = byte & 63;
      if (index < NAME_CHARACTERS.length && name.length < 6) name += NAME_CHARACTERS[index];
    }
  }
  return name;
}

/**
 * Makes a new folder named `prefix` and six random letters or digits, as mkdtemp does, trying other letters when the
 * name is taken. Node's errors name the mkdtemp call and the name tried.
 */
export function mkdtemp(prefix: string, options?: BufferEncoding | { encoding?: BufferEncoding | null } | null) {
  return now(async () => {
    const encoding = typeof options === "object" && options !== null ? options.encoding : options;
    if (encoding && encoding !== "utf8" && encoding !== "utf-8") throw notInPhoneBuild(`mkdtemp in ${encoding}`);
    for (let tries = 1; ; tries += 1) {
      const name = `${prefix}${randomName()}`;
      try {
        await makeFolder(pathOf(name), false, false).done;
        return name;
      } catch (error) {
        const { code } = error as FsError;
        if (code === "EEXIST" && tries < 100) continue;
        throw typeof code === "string" ? fsError(code, "mkdtemp", name, undefined, error) : error;
      }
    }
  });
}

/** Node's SystemError from cp: `kind` is its code, `reason` what it says between the parentheses. */
function cpError(kind: string, code: string, errno: number, what: string, reason: string, path: string) {
  return Object.assign(new Error(`${what}: cp returned ${code} (${reason}) ${path}`), {
    name: "SystemError",
    code: kind,
    errno,
    syscall: "cp",
    path,
  });
}

/**
 * Copies a file or, with recursive, a folder and what is in it, as cp does: `filter` is asked for every entry, a
 * folder it refuses is skipped with what is in it, folders are made as needed and files are copied by storage, file by
 * file, so the bytes never pass through the page. Any other option is refused by name.
 */
export function cp(
  source: string | URL,
  destination: string | URL,
  options?: { recursive?: boolean; filter?: (source: string, destination: string) => boolean | Promise<boolean> },
): Promise<void> {
  return now(async () => {
    const { recursive = false, filter, ...rest } = options ?? {};
    const other = Object.keys(rest).find((name) => (rest as Record<string, unknown>)[name] !== undefined);
    if (other) throw notInPhoneBuild(`cp with the ${other} option`);
    const from = pathOf(source);
    const to = pathOf(destination);
    // Compared as whole names, as Node compares them: a trailing "/" names the same folder, and every path is inside "/".
    const [fromAt, toAt] = [resolve(from), resolve(to)];
    if (fromAt === toAt)
      throw cpError("ERR_FS_CP_EINVAL", "EINVAL", 22, "Invalid src or dest", "src and dest cannot be the same", from);
    if (fromAt === "/" || toAt.startsWith(`${fromAt}/`)) {
      throw cpError(
        "ERR_FS_CP_EINVAL",
        "EINVAL",
        22,
        "Invalid src or dest",
        `cannot copy ${from} to a subdirectory of self ${to}`,
        to,
      );
    }
    const copy = async (at: string, into: string) => {
      if (filter && !(await filter(at, into))) return;
      const info = infoOf(at, "lstat");
      const there = findInfo(into);
      if (!info.folder) {
        if (there?.folder) {
          throw cpError(
            "ERR_FS_CP_NON_DIR_TO_DIR",
            "ENOTDIR",
            20,
            "Cannot overwrite directory with non-directory",
            `cannot overwrite directory ${into} with non-directory ${at}`,
            into,
          );
        }
        await makeFolder(dirname(into), true, false).done;
        await copyPath(at, into, false, false);
        return;
      }
      if (!recursive) {
        throw cpError("ERR_FS_EISDIR", "EISDIR", 21, "Path is a directory", `${at} is a directory (not copied)`, at);
      }
      if (there && !there.folder) {
        throw cpError(
          "ERR_FS_CP_DIR_TO_NON_DIR",
          "EISDIR",
          21,
          "Cannot overwrite non-directory with directory",
          `cannot overwrite non-directory ${into} with directory ${at}`,
          into,
        );
      }
      if (!there) await makeFolder(into, true, false).done;
      for (const { name } of namesIn(at)) await copy(`${at}/${name}`, `${into}/${name}`);
    };
    await copy(from, to);
  });
}

const offered = {
  appendFile,
  chmod,
  copyFile,
  cp,
  link,
  lstat,
  mkdir,
  mkdtemp,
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
  utimes,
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
