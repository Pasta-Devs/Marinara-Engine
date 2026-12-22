// node:fs for the phone build (#11270): the synchronous calls the server's code makes, and file streams
// (../file-handles.ts), over the phone's file layer (../device-files.ts). Names and sizes are answered from the file list at once. A file's bytes are there only while
// the file was made readable; otherwise readFileSync throws FileNotReadyError, never old bytes. A change applies to the
// list at once and reaches the app's storage through the layer's queue. Every entry is a file or a folder: no links,
// modes read as private to the app (0600, 0700) and chmod changes nothing, free space cannot be read (ENOSYS), as on
// a file system without them. What nothing in the phone build calls yet throws by name.
import type * as NodeFs from "node:fs";
import {
  changeMode,
  copyPath,
  findInfo,
  fsError,
  infoOf,
  makeFolder,
  namesIn,
  notInPhoneBuild,
  readRangeSync,
  readSync as readFileBytes,
  removePath,
  renamePath,
  writeBytes,
} from "../device-files.js";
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
  type FileOptions,
  type PhoneDirent,
  type PhoneBigIntStats,
  type PhoneStats,
  type ReaddirOptions,
} from "../fs-shapes.js";
import type { StandsInFor } from "../shape.js";
import { createFileReadStream, createFileWriteStream } from "../file-handles.js";
import type * as Web from "./fs.js";

export type Shape = StandsInFor<typeof Web, typeof NodeFs>;

// Android's values, which Node on Linux gives.
export const constants = {
  F_OK: 0,
  R_OK: 4,
  W_OK: 2,
  X_OK: 1,
  COPYFILE_EXCL: 1,
  COPYFILE_FICLONE: 2,
  COPYFILE_FICLONE_FORCE: 4,
  O_RDONLY: 0,
  O_WRONLY: 1,
  O_RDWR: 2,
  O_CREAT: 64,
  O_EXCL: 128,
  O_NOCTTY: 256,
  O_TRUNC: 512,
  O_APPEND: 1024,
  O_DIRECTORY: 65536,
  O_NOFOLLOW: 131072,
  O_SYNC: 1052672,
  O_DSYNC: 4096,
  O_NONBLOCK: 2048,
  S_IFMT: 0o170000,
  S_IFREG: 0o100000,
  S_IFDIR: 0o40000,
  S_IFCHR: 0o20000,
  S_IFBLK: 0o60000,
  S_IFIFO: 0o10000,
  S_IFLNK: 0o120000,
  S_IFSOCK: 0o140000,
  S_IRWXU: 0o700,
  S_IRUSR: 0o400,
  S_IWUSR: 0o200,
  S_IXUSR: 0o100,
  S_IRWXG: 0o70,
  S_IRGRP: 0o40,
  S_IWGRP: 0o20,
  S_IXGRP: 0o10,
  S_IRWXO: 0o7,
  S_IROTH: 0o4,
  S_IWOTH: 0o2,
  S_IXOTH: 0o1,
};

export function existsSync(path: NodeFs.PathLike): boolean {
  let absolute: string;
  try {
    absolute = pathOf(path);
  } catch {
    return false;
  }
  return findInfo(absolute) !== undefined;
}

export function statSync(path: NodeFs.PathLike, options?: undefined): PhoneStats;
export function statSync(
  path: NodeFs.PathLike,
  options: NodeFs.StatSyncOptions & { bigint?: false; throwIfNoEntry: false },
): PhoneStats | undefined;
export function statSync(
  path: NodeFs.PathLike,
  options: NodeFs.StatSyncOptions & { bigint: true; throwIfNoEntry: false },
): PhoneBigIntStats | undefined;
export function statSync(path: NodeFs.PathLike, options: NodeFs.StatSyncOptions & { bigint: true }): PhoneBigIntStats;
export function statSync(
  path: NodeFs.PathLike,
  options?: NodeFs.StatSyncOptions,
): PhoneStats | PhoneBigIntStats | undefined {
  return statOf(path, options, "stat");
}

/** No entry is a link, so lstat gives what stat gives. */
export const lstatSync: typeof statSync = ((path: NodeFs.PathLike, options?: NodeFs.StatSyncOptions) =>
  statOf(path, options, "lstat")) as typeof statSync;

function statOf(path: NodeFs.PathLike, options: NodeFs.StatSyncOptions | undefined, syscall: string) {
  const absolute = pathOf(path);
  const shape = options?.bigint ? bigIntStatsOf : statsOf;
  if (options?.throwIfNoEntry === false) {
    const info = findInfo(absolute);
    return info ? shape(info) : undefined;
  }
  return shape(infoOf(absolute, syscall));
}

export function readdirSync(
  path: NodeFs.PathLike,
  options?: BufferEncoding | { encoding: BufferEncoding | null; withFileTypes?: false; recursive?: false } | null,
): string[];
export function readdirSync(
  path: NodeFs.PathLike,
  options: { encoding?: BufferEncoding | null; withFileTypes: true; recursive?: false },
): PhoneDirent[];
export function readdirSync(path: NodeFs.PathLike, options?: ReaddirOptions): string[] | PhoneDirent[] {
  const absolute = pathOf(path);
  return folderEntries(absolute, options, namesIn(absolute)) as string[] | PhoneDirent[];
}

export function readFileSync(
  path: NodeFs.PathOrFileDescriptor,
  options?: { encoding?: null; flag?: string } | null,
): NonSharedBuffer;
export function readFileSync(
  path: NodeFs.PathOrFileDescriptor,
  options: { encoding: BufferEncoding; flag?: string } | BufferEncoding,
): string;
export function readFileSync(path: NodeFs.PathOrFileDescriptor, options?: FileOptions): string | NonSharedBuffer {
  if (typeof path === "number") throw notInPhoneBuild("readFileSync of a file descriptor");
  const flag = flagOf(options ?? null, "r");
  if (flag !== "r") throw notInPhoneBuild(`readFileSync with the "${flag}" flag`);
  return decoded(readFileBytes(pathOf(path)), encodingOf(options ?? null));
}

export function writeFileSync(
  path: NodeFs.PathOrFileDescriptor,
  data: string | NodeJS.ArrayBufferView,
  options?: NodeFs.WriteFileOptions,
): void {
  if (typeof path === "number") throw notInPhoneBuild("writeFileSync to a file descriptor");
  const settings = options as FileOptions;
  const exclusive = exclusiveFlag(flagOf(settings ?? null, "w"), "writeFileSync");
  void writeBytes(pathOf(path), bytesOf(data, encodingOf(settings ?? null)), { exclusive }, true);
}

export function mkdirSync(
  path: NodeFs.PathLike,
  options: NodeFs.MakeDirectoryOptions & { recursive: true },
): string | undefined;
export function mkdirSync(
  path: NodeFs.PathLike,
  options?: NodeFs.Mode | (NodeFs.MakeDirectoryOptions & { recursive?: false }) | null,
): void;
export function mkdirSync(
  path: NodeFs.PathLike,
  options?: NodeFs.Mode | NodeFs.MakeDirectoryOptions | null,
): string | undefined {
  const recursive = typeof options === "object" && options !== null && options.recursive === true;
  return makeFolder(pathOf(path), recursive, true).first;
}

export function rmSync(path: NodeFs.PathLike, options?: NodeFs.RmOptions): void {
  void removePath(
    pathOf(path),
    { kind: "any", recursive: options?.recursive, force: options?.force, syscall: "rm" },
    true,
  );
}

export function rmdirSync(path: NodeFs.PathLike, options?: NodeFs.RmDirOptions): void {
  if ((options as { recursive?: boolean } | undefined)?.recursive) throw notInPhoneBuild("rmdirSync with recursive");
  void removePath(pathOf(path), { kind: "folder", syscall: "rmdir" }, true);
}

export function unlinkSync(path: NodeFs.PathLike): void {
  void removePath(pathOf(path), { kind: "file", syscall: "unlink" }, true);
}

export function renameSync(oldPath: NodeFs.PathLike, newPath: NodeFs.PathLike): void {
  void renamePath(pathOf(oldPath), pathOf(newPath), true);
}

export function copyFileSync(src: NodeFs.PathLike, dest: NodeFs.PathLike, mode?: number): void {
  void copyPath(pathOf(src), pathOf(dest), ((mode ?? 0) & constants.COPYFILE_EXCL) !== 0, true);
}

/** Modes are fixed on the phone: the entry must exist, and nothing changes. A shipped file is read-only (EROFS). */
export function chmodSync(path: NodeFs.PathLike, _mode: NodeFs.Mode): void {
  changeMode(pathOf(path));
}

/** There are no links, so the real path is the path, once it exists. Node's own walk reports lstat, native realpath. */
const realpathSyncOf = (syscall: string) => (path: NodeFs.PathLike) => {
  const absolute = pathOf(path);
  infoOf(absolute, syscall);
  return absolute;
};
export const realpathSync = Object.assign(realpathSyncOf("lstat"), {
  native: realpathSyncOf("realpath"),
}) as unknown as {
  (path: NodeFs.PathLike, options?: NodeFs.EncodingOption): string;
  native(path: NodeFs.PathLike, options?: NodeFs.EncodingOption): string;
};

/** The app's storage tells no free space synchronously: ENOSYS, which callers take as "cannot be read". */
export function statfsSync(
  path: NodeFs.PathLike,
  _options?: NodeFs.StatFsOptions & { bigint?: false },
): NodeFs.StatsFs {
  throw fsError("ENOSYS", "statfs", pathOf(path));
}

// File descriptors: reading only, for the calls that read a file's first bytes.

const openFiles = new Map<number, { path: string; position: number }>();
let nextDescriptor = 3;

export function openSync(path: NodeFs.PathLike, flags: NodeFs.OpenMode, _mode?: NodeFs.Mode | null): number {
  if (!opensForReading(flags) || flags === "r+") throw notInPhoneBuild(`openSync with the "${flags}" flag`);
  const absolute = pathOf(path);
  infoOf(absolute, "open");
  const descriptor = nextDescriptor++;
  openFiles.set(descriptor, { path: absolute, position: 0 });
  return descriptor;
}

function openFile(fd: number, syscall: string) {
  const file = openFiles.get(fd);
  if (!file) throw Object.assign(fsError("EBADF", syscall, ""), { message: `EBADF: bad file descriptor, ${syscall}` });
  return file;
}

/** Reads what the layer has of the file: all of it while it is readable, or its first byte once the layer saw it. */
export function readSync(
  fd: number,
  buffer: NodeJS.ArrayBufferView,
  offset: number,
  length: number,
  position: NodeFs.ReadPosition | null,
): number {
  const file = openFile(fd, "read");
  const at = position === null || position === undefined || Number(position) < 0 ? file.position : Number(position);
  const bytes = readRangeSync(file.path, at, length);
  new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength).set(bytes, offset);
  if (position === null || position === undefined || Number(position) < 0) file.position += bytes.byteLength;
  return bytes.byteLength;
}

export function closeSync(fd: number): void {
  openFile(fd, "close");
  openFiles.delete(fd);
}

/** A stream of a file's bytes from `start` to `end`, inclusive, read from storage a part at a time. */
export const createReadStream = createFileReadStream;

/** A stream that writes a new or emptied file, in parts, and syncs it before 'finish'. */
export const createWriteStream = createFileWriteStream;

const offered = {
  chmodSync,
  closeSync,
  constants,
  copyFileSync,
  createReadStream,
  createWriteStream,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  realpathSync,
  renameSync,
  rmdirSync,
  rmSync,
  statfsSync,
  statSync,
  unlinkSync,
  writeFileSync,
};

/** `import fs from "node:fs"`: the same functions, and an error that names any other one asked for. */
export default new Proxy(offered, {
  get(target, name, receiver) {
    if (typeof name === "symbol" || name in target) return Reflect.get(target, name, receiver);
    throw notInPhoneBuild(`node:fs ${name}`);
  },
});
