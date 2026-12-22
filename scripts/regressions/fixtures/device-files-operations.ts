// One table of file operations for scripts/regressions/server/web-core-device-files.regression.ts (#11270): every
// node:fs and node:fs/promises call the phone build's table store and plain file modules make, with the errors their
// callers read. The regression runs it twice, on Node's own modules in a temporary folder and on the phone's
// stand-ins (platform-web/node/fs.ts and fs/promises.ts) over an in-memory backend, and compares the outcomes.
// The steps run in order in one folder, each on what the steps before it left.
import type * as NodeFs from "node:fs";
import type * as NodeFsPromises from "node:fs/promises";

export type FileModules = { fs: typeof NodeFs; fsp: typeof NodeFsPromises };
export type Outcome = { value: unknown } | { code: string; syscall?: string; message: string };

type Step = {
  name: string;
  /** Files a synchronous read in the step reads, which the phone makes readable first. */
  reads?: string[];
  /** Why the step's outcome differs on Windows, where it is skipped. */
  posixOnly?: string;
  run: (modules: FileModules, at: (path: string) => string) => unknown;
};

const S_IFMT = 0o170000;
const stats = (value: NodeFs.Stats | undefined) =>
  value && {
    isFile: value.isFile(),
    isDirectory: value.isDirectory(),
    isSymbolicLink: value.isSymbolicLink(),
    size: value.isFile() ? value.size : "folder",
    type: (value.mode & S_IFMT).toString(8),
    mtimeIsNumber: Number.isFinite(value.mtimeMs),
  };
/** What the identity checks read from a bigint stat: the same entry gives the same numbers, and each is a bigint. */
const bigStats = (value: NodeFs.BigIntStats | undefined, again?: NodeFs.BigIntStats) =>
  value && {
    isFile: value.isFile(),
    isDirectory: value.isDirectory(),
    size: value.isFile() ? Number(value.size) : "folder",
    bigints: [value.dev, value.ino, value.size, value.mtimeNs, value.ctimeNs, value.birthtimeNs].map((n) => typeof n),
    ...(again && {
      sameEntry: [value.dev === again.dev, value.ino === again.ino, value.birthtimeNs === again.birthtimeNs],
    }),
  };
const entries = (value: NodeFs.Dirent[]) =>
  value.map((entry) => `${entry.name} ${entry.isFile() ? "file" : entry.isDirectory() ? "folder" : "other"}`).sort();
const names = (value: string[]) => [...value].sort();
const text = (value: Uint8Array) => `bytes ${Buffer.from(value).toString("hex")}`;
async function* chunks() {
  yield "streamed ";
  yield Buffer.from("bytes");
}

export const STEPS: Step[] = [
  { name: "mkdirSync a folder", run: ({ fs }, at) => fs.mkdirSync(at("ops")) },
  { name: "mkdirSync an existing folder", run: ({ fs }, at) => fs.mkdirSync(at("ops")) },
  {
    name: "mkdirSync recursive gives the first folder made",
    run: ({ fs }, at) => fs.mkdirSync(at("ops/a/b"), { recursive: true }),
  },
  {
    name: "mkdirSync recursive on an existing folder",
    run: ({ fs }, at) => fs.mkdirSync(at("ops/a/b"), { recursive: true }),
  },
  { name: "mkdirSync without its parent", run: ({ fs }, at) => fs.mkdirSync(at("ops/x/y")) },
  { name: "writeFileSync text", run: ({ fs }, at) => fs.writeFileSync(at("ops/a/one.txt"), "one", "utf8") },
  {
    name: "writeFileSync wx over a file",
    run: ({ fs }, at) => fs.writeFileSync(at("ops/a/one.txt"), "x", { flag: "wx" }),
  },
  {
    name: "writeFileSync wx a new file",
    run: ({ fs }, at) => fs.writeFileSync(at("ops/a/new.txt"), "new", { flag: "wx" }),
  },
  { name: "writeFileSync without its folder", run: ({ fs }, at) => fs.writeFileSync(at("ops/none/f.txt"), "x") },
  { name: "writeFileSync onto a folder", run: ({ fs }, at) => fs.writeFileSync(at("ops/a"), "x") },
  {
    name: "writeFileSync below a file",
    posixOnly: "Windows reports ENOENT where POSIX reports ENOTDIR",
    run: ({ fs }, at) => fs.writeFileSync(at("ops/a/one.txt/f"), "x"),
  },
  {
    name: "existsSync",
    run: ({ fs }, at) => [
      fs.existsSync(at("ops/a/one.txt")),
      fs.existsSync(at("ops/a")),
      fs.existsSync(at("ops/none")),
      fs.existsSync(at("ops/a/one.txt/x")),
    ],
  },
  { name: "statSync a file", run: ({ fs }, at) => stats(fs.statSync(at("ops/a/one.txt"))) },
  { name: "statSync a folder", run: ({ fs }, at) => stats(fs.statSync(at("ops/a"))) },
  { name: "statSync nothing", run: ({ fs }, at) => fs.statSync(at("ops/none")) },
  {
    name: "statSync nothing without throwing",
    run: ({ fs }, at) => fs.statSync(at("ops/none"), { throwIfNoEntry: false }) ?? "undefined",
  },
  {
    name: "statSync below a file",
    posixOnly: "Windows reports ENOENT where POSIX reports ENOTDIR",
    run: ({ fs }, at) => fs.statSync(at("ops/a/one.txt/x")),
  },
  { name: "lstatSync a file", run: ({ fs }, at) => stats(fs.lstatSync(at("ops/a/one.txt"))) },
  {
    name: "lstatSync nothing without throwing",
    run: ({ fs }, at) => fs.lstatSync(at("ops/none"), { throwIfNoEntry: false }) ?? "undefined",
  },
  {
    name: "lstatSync with bigint, twice, as game-asset-folder.ts tells folders apart",
    run: ({ fs }, at) => [
      bigStats(fs.lstatSync(at("ops/a"), { bigint: true }), fs.statSync(at("ops/a"), { bigint: true })),
      fs.lstatSync(at("ops/none"), { bigint: true, throwIfNoEntry: false }) ?? "undefined",
    ],
  },
  { name: "readdirSync names", run: ({ fs }, at) => names(fs.readdirSync(at("ops/a"))) },
  {
    name: "readdirSync with file types",
    run: ({ fs }, at) => entries(fs.readdirSync(at("ops/a"), { withFileTypes: true })),
  },
  { name: "readdirSync nothing", run: ({ fs }, at) => fs.readdirSync(at("ops/none")) },
  { name: "readdirSync a file", run: ({ fs }, at) => fs.readdirSync(at("ops/a/one.txt")) },
  {
    name: "readFileSync text",
    reads: ["ops/a/one.txt"],
    run: ({ fs }, at) => fs.readFileSync(at("ops/a/one.txt"), "utf8"),
  },
  {
    name: "readFileSync bytes",
    reads: ["ops/a/one.txt"],
    run: ({ fs }, at) => text(fs.readFileSync(at("ops/a/one.txt"))),
  },
  {
    name: "readFileSync an empty file",
    run: ({ fs }, at) => (fs.writeFileSync(at("ops/empty"), ""), fs.readFileSync(at("ops/empty"), "utf8")),
  },
  { name: "readFileSync a folder", run: ({ fs }, at) => fs.readFileSync(at("ops/a")) },
  { name: "readFileSync nothing", run: ({ fs }, at) => fs.readFileSync(at("ops/none")) },
  {
    name: "openSync, readSync and closeSync read the first byte",
    reads: ["ops/a/one.txt"],
    run: ({ fs }, at) => {
      const fd = fs.openSync(at("ops/a/one.txt"), "r");
      try {
        const buffer = Buffer.alloc(1);
        const read = fs.readSync(fd, buffer, 0, 1, 0);
        return [read, buffer.toString("utf8")];
      } finally {
        fs.closeSync(fd);
      }
    },
  },
  {
    name: "readSync of an empty file reads nothing",
    run: ({ fs }, at) => {
      const fd = fs.openSync(at("ops/empty"), "r");
      try {
        return fs.readSync(fd, Buffer.alloc(1), 0, 1, 0);
      } finally {
        fs.closeSync(fd);
      }
    },
  },
  { name: "openSync nothing", run: ({ fs }, at) => fs.openSync(at("ops/none"), "r") },
  {
    name: "copyFileSync",
    reads: ["ops/a/one.txt", "ops/a/two.txt"],
    run: ({ fs }, at) => (
      fs.copyFileSync(at("ops/a/one.txt"), at("ops/a/two.txt")),
      fs.readFileSync(at("ops/a/two.txt"), "utf8")
    ),
  },
  {
    name: "copyFileSync COPYFILE_EXCL over a file",
    reads: ["ops/a/one.txt"],
    run: ({ fs }, at) => fs.copyFileSync(at("ops/a/one.txt"), at("ops/a/two.txt"), fs.constants.COPYFILE_EXCL),
  },
  { name: "copyFileSync nothing", run: ({ fs }, at) => fs.copyFileSync(at("ops/none"), at("ops/a/x.txt")) },
  { name: "renameSync a file", run: ({ fs }, at) => fs.renameSync(at("ops/a/two.txt"), at("ops/a/three.txt")) },
  { name: "renameSync over a file", run: ({ fs }, at) => fs.renameSync(at("ops/a/new.txt"), at("ops/a/three.txt")) },
  {
    name: "renameSync keeps the bytes",
    reads: ["ops/a/three.txt"],
    run: ({ fs }, at) => fs.readFileSync(at("ops/a/three.txt"), "utf8"),
  },
  { name: "renameSync nothing", run: ({ fs }, at) => fs.renameSync(at("ops/none"), at("ops/a/x")) },
  {
    name: "renameSync a file over a folder",
    posixOnly: "Windows reports EPERM where POSIX reports EISDIR",
    run: ({ fs }, at) => fs.renameSync(at("ops/a/three.txt"), at("ops/a/b")),
  },
  {
    name: "renameSync a folder over a file",
    posixOnly: "Windows reports EPERM where POSIX reports ENOTDIR",
    run: ({ fs }, at) => fs.renameSync(at("ops/a/b"), at("ops/a/three.txt")),
  },
  {
    name: "renameSync a folder into itself",
    posixOnly: "Windows reports EPERM where POSIX reports EINVAL",
    run: ({ fs }, at) => fs.renameSync(at("ops/a"), at("ops/a/b/c")),
  },
  {
    name: "renameSync a folder over a folder that holds files",
    posixOnly: "Windows reports EPERM where POSIX reports ENOTEMPTY",
    run: ({ fs }, at) => (fs.mkdirSync(at("ops/c")), fs.renameSync(at("ops/c"), at("ops/a"))),
  },
  {
    name: "renameSync a folder with its files over an empty folder",
    posixOnly: "Windows refuses to rename over a folder (EPERM)",
    run: ({ fs }, at) => {
      fs.mkdirSync(at("ops/d"));
      fs.writeFileSync(at("ops/c/in-c.txt"), "c");
      fs.renameSync(at("ops/c"), at("ops/d"));
      return names(fs.readdirSync(at("ops/d")));
    },
  },
  { name: "chmodSync", run: ({ fs }, at) => fs.chmodSync(at("ops/a/one.txt"), 0o600) },
  { name: "chmodSync nothing", run: ({ fs }, at) => fs.chmodSync(at("ops/none"), 0o600) },
  {
    name: "realpathSync",
    run: ({ fs }, at) => [fs.realpathSync(at("ops/a/one.txt")), fs.realpathSync.native(at("ops/a"))],
  },
  { name: "realpathSync nothing", run: ({ fs }, at) => fs.realpathSync(at("ops/none")) },
  {
    name: "unlinkSync",
    run: ({ fs }, at) => (fs.unlinkSync(at("ops/a/three.txt")), fs.existsSync(at("ops/a/three.txt"))),
  },
  { name: "unlinkSync nothing", run: ({ fs }, at) => fs.unlinkSync(at("ops/none")) },
  { name: "rmSync a folder without recursive", run: ({ fs }, at) => fs.rmSync(at("ops/a/b")) },
  { name: "rmSync nothing", run: ({ fs }, at) => fs.rmSync(at("ops/none")) },
  { name: "rmSync nothing with force", run: ({ fs }, at) => fs.rmSync(at("ops/none"), { force: true }) },
  { name: "rmSync a file", run: ({ fs }, at) => (fs.rmSync(at("ops/empty")), fs.existsSync(at("ops/empty"))) },
  {
    name: "rmSync a folder and its files",
    run: ({ fs }, at) => (fs.rmSync(at("ops/d"), { recursive: true, force: true }), fs.existsSync(at("ops/d"))),
  },

  { name: "writeFile text", run: ({ fsp }, at) => fsp.writeFile(at("ops/p.txt"), "promised", "utf8") },
  { name: "writeFile bytes", run: ({ fsp }, at) => fsp.writeFile(at("ops/q.bin"), new Uint8Array([0, 1, 255])) },
  {
    name: "writeFile the slices of an iterable",
    run: ({ fsp }, at) => fsp.writeFile(at("ops/r.txt"), ["sliced ", "text"][Symbol.iterator]()),
  },
  { name: "writeFile a stream", run: ({ fsp }, at) => fsp.writeFile(at("ops/s.txt"), chunks()) },
  { name: "writeFile wx over a file", run: ({ fsp }, at) => fsp.writeFile(at("ops/p.txt"), "x", { flag: "wx" }) },
  { name: "writeFile without its folder", run: ({ fsp }, at) => fsp.writeFile(at("ops/none/f"), "x") },
  {
    name: "readFile what was written",
    run: async ({ fsp }, at) => [
      await fsp.readFile(at("ops/p.txt"), "utf8"),
      text(await fsp.readFile(at("ops/q.bin"))),
      await fsp.readFile(at("ops/r.txt"), "utf8"),
      await fsp.readFile(at("ops/s.txt"), "utf8"),
    ],
  },
  { name: "readFile a folder", run: ({ fsp }, at) => fsp.readFile(at("ops/a")) },
  { name: "readFile nothing", run: ({ fsp }, at) => fsp.readFile(at("ops/none")) },
  {
    name: "appendFile to a new file and to it again",
    run: async ({ fsp }, at) => {
      await fsp.appendFile(at("ops/log.txt"), "first ", "utf8");
      await fsp.appendFile(at("ops/log.txt"), "second", "utf8");
      return fsp.readFile(at("ops/log.txt"), "utf8");
    },
  },
  {
    name: "mkdir recursive gives the first folder made",
    run: ({ fsp }, at) => fsp.mkdir(at("ops/m/n"), { recursive: true }),
  },
  { name: "mkdir an existing folder", run: ({ fsp }, at) => fsp.mkdir(at("ops/m")) },
  { name: "readdir names", run: async ({ fsp }, at) => names(await fsp.readdir(at("ops"))) },
  {
    name: "readdir with file types",
    run: async ({ fsp }, at) => entries(await fsp.readdir(at("ops"), { withFileTypes: true })),
  },
  { name: "readdir nothing", run: ({ fsp }, at) => fsp.readdir(at("ops/none")) },
  {
    name: "stat",
    run: async ({ fsp }, at) => [stats(await fsp.stat(at("ops/p.txt"))), stats(await fsp.stat(at("ops/m")))],
  },
  { name: "lstat", run: async ({ fsp }, at) => stats(await fsp.lstat(at("ops/p.txt"))) },
  { name: "stat nothing", run: ({ fsp }, at) => fsp.stat(at("ops/none")) },
  {
    name: "lstat with bigint and a file handle's stat with bigint, as lorebook-image-files.ts checks one file",
    run: async ({ fsp }, at) => {
      const handle = await fsp.open(at("ops/p.txt"), "r");
      try {
        return bigStats(await fsp.lstat(at("ops/p.txt"), { bigint: true }), await handle.stat({ bigint: true }));
      } finally {
        await handle.close();
      }
    },
  },
  {
    name: "rename",
    run: async ({ fsp }, at) => (
      await fsp.rename(at("ops/r.txt"), at("ops/m/r.txt")),
      fsp.readFile(at("ops/m/r.txt"), "utf8")
    ),
  },
  { name: "rename nothing", run: ({ fsp }, at) => fsp.rename(at("ops/none"), at("ops/x")) },
  {
    name: "copyFile",
    run: async ({ fsp }, at) => (
      await fsp.copyFile(at("ops/p.txt"), at("ops/p2.txt")),
      fsp.readFile(at("ops/p2.txt"), "utf8")
    ),
  },
  {
    name: "copyFile COPYFILE_EXCL over a file",
    run: ({ fs, fsp }, at) => fsp.copyFile(at("ops/p.txt"), at("ops/p2.txt"), fs.constants.COPYFILE_EXCL),
  },
  { name: "copyFile nothing", run: ({ fsp }, at) => fsp.copyFile(at("ops/none"), at("ops/x")) },
  { name: "unlink", run: ({ fsp }, at) => fsp.unlink(at("ops/p2.txt")) },
  { name: "unlink nothing", run: ({ fsp }, at) => fsp.unlink(at("ops/p2.txt")) },
  { name: "rm nothing with force", run: ({ fsp }, at) => fsp.rm(at("ops/none"), { force: true }) },
  { name: "rm a folder without recursive", run: ({ fsp }, at) => fsp.rm(at("ops/m")) },
  { name: "rmdir a folder that holds files", run: ({ fsp }, at) => fsp.rmdir(at("ops/m")) },
  { name: "rmdir a file", run: ({ fsp }, at) => fsp.rmdir(at("ops/p.txt")) },
  {
    name: "rmdir an empty folder",
    run: async ({ fsp }, at) => (await fsp.rmdir(at("ops/m/n")), fsp.readdir(at("ops/m"))),
  },
  {
    name: "rm a folder and its files, with retries",
    run: async ({ fs, fsp }, at) => (
      await fsp.rm(at("ops/m"), { recursive: true, force: true, maxRetries: 3, retryDelay: 1 }),
      fs.existsSync(at("ops/m"))
    ),
  },
  { name: "chmod", run: ({ fsp }, at) => fsp.chmod(at("ops/p.txt"), 0o600) },
  { name: "chmod nothing", run: ({ fsp }, at) => fsp.chmod(at("ops/none"), 0o600) },
  { name: "realpath", run: ({ fsp }, at) => fsp.realpath(at("ops/p.txt")) },
  {
    name: "open for reading: read at a position, stat, close",
    run: async ({ fsp }, at) => {
      const handle = await fsp.open(at("ops/p.txt"), "r");
      try {
        const buffer = Buffer.alloc(4);
        const { bytesRead } = await handle.read(buffer, 0, 4, 2);
        return [bytesRead, buffer.toString("utf8"), stats(await handle.stat())];
      } finally {
        await handle.close();
      }
    },
  },
  {
    name: "open r+ and fsync a written file, as durable-file.ts does",
    run: async ({ fsp }, at) => {
      const handle = await fsp.open(at("ops/p.txt"), "r+");
      try {
        return await handle.sync();
      } finally {
        await handle.close();
      }
    },
  },
  {
    name: "open and fsync a folder",
    posixOnly: "Windows cannot open a folder (durable-file.ts skips this there)",
    run: async ({ fsp }, at) => {
      const handle = await fsp.open(at("ops"), "r");
      try {
        return await handle.sync();
      } finally {
        await handle.close();
      }
    },
  },
  { name: "open nothing", run: ({ fsp }, at) => fsp.open(at("ops/none"), "r") },
];

/**
 * The steps whose outcome on the phone differs from Node's by design: the phone's storage has no hard links and no
 * free-space figure, which it answers as a file system without them does. Each maps to the phone's outcome.
 */
export const PHONE_DIFFERS: Array<Step & { phone: Outcome }> = [
  {
    name: "link: the phone's storage has no hard links",
    run: ({ fsp }, at) => fsp.link(at("ops/p.txt"), at("ops/linked.txt")),
    phone: {
      code: "EPERM",
      syscall: "link",
      message: "EPERM: operation not permitted, link '<root>/ops/p.txt' -> '<root>/ops/linked.txt'",
    },
  },
  {
    name: "statfs: the phone's storage tells no free space",
    run: async ({ fsp }, at) => typeof (await fsp.statfs(at("ops"))).bavail,
    phone: { code: "ENOSYS", syscall: "statfs", message: "ENOSYS: function not implemented, statfs '<root>/ops'" },
  },
  {
    name: "statfsSync: the phone's storage tells no free space",
    run: ({ fs }, at) => typeof fs.statfsSync(at("ops")).bavail,
    phone: { code: "ENOSYS", syscall: "statfs", message: "ENOSYS: function not implemented, statfs '<root>/ops'" },
  },
  {
    name: "unlinkSync a folder: EPERM as POSIX, macOS and Windows say (Linux says EISDIR)",
    run: ({ fs }, at) => fs.unlinkSync(at("ops/a")),
    phone: { code: "EPERM", syscall: "unlink", message: "EPERM: operation not permitted, unlink '<root>/ops/a'" },
  },
];

/** A step's outcome: its value, or the code, syscall and message of what it threw, with `root` written as <root>. */
async function outcomeOf(run: () => unknown, root: string): Promise<Outcome> {
  const clean = (value: unknown): unknown =>
    typeof value === "string"
      ? value.split(root).join("<root>").split("\\").join("/")
      : Array.isArray(value)
        ? value.map(clean)
        : value === undefined
          ? "undefined"
          : value;
  try {
    return { value: clean(await run()) };
  } catch (error) {
    const { code, syscall, message } = error as { code?: string; syscall?: string; message: string };
    return { code: code ?? (error as Error).name, ...(syscall ? { syscall } : {}), message: clean(message) as string };
  }
}

/**
 * Runs the steps in order under `root` with `modules`. `ready(paths)` runs before a step that reads files
 * synchronously and gives back what to call after it: on the phone it makes the files readable for the step.
 */
export async function runSteps(
  steps: Step[],
  modules: FileModules,
  root: string,
  ready: (paths: string[]) => Promise<() => void>,
): Promise<Record<string, Outcome | "skipped">> {
  const at = (path: string) => `${root}/${path}`;
  const outcomes: Record<string, Outcome | "skipped"> = {};
  for (const step of steps) {
    if (step.posixOnly && process.platform === "win32") {
      outcomes[step.name] = "skipped";
      continue;
    }
    const done = await ready((step.reads ?? []).map(at));
    try {
      outcomes[step.name] = await outcomeOf(() => step.run(modules, at), root);
    } finally {
      done();
    }
  }
  return outcomes;
}
