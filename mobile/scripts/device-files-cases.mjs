// @ts-check
// The contract of the phone build's file backend (DeviceFileBackend in packages/server/src/platform-web/device-files.ts),
// as cases that run against any backend. Nothing here uses Node or Android: the emulator check
// (emulator-device-files.mjs) runs them in the app's own page against DeviceFilesPlugin, and
// scripts/regressions/server/web-core-device-files-contract.regression.ts runs them against the file layer's test
// backend.
//
//   const { passed, failed } = await runCases(backend, { root: "contract", breakWrites });
//
// Every case works in a folder of its own under `root`, which must not exist yet, and the last one checks that the
// list under `root` holds exactly what the cases left. A failure's code is read the way the file layer reads it (its
// own code when it is one of Node's, ENOSPC for a full quota, else EIO).

/** @typedef {import("../core/device-files.mjs").DeviceFileBackend} DeviceFileBackend */
/** @typedef {import("../core/device-files.mjs").DeviceFileEntry} DeviceFileEntry */
/**
 * @typedef {object} CaseOptions
 * @property {string} [root] the folder the cases work in, made by them ("contract" by default)
 * @property {() => Promise<() => Promise<void>>} [breakWrites] makes the backend's writes, part writes and copies fail
 *   until the function it returns is called; without it the two failed-write cases are skipped
 * @property {(folder: string) => Promise<() => Promise<void>>} [breakFolderSync] makes the sync of one folder fail,
 *   after the change the sync is for, until the function it returns is called; nothing lists the folder meanwhile
 * @property {boolean} [large] whether to run the 5 MiB and 20 MiB round trips and the 20 MiB copy (true by default)
 * @property {(line: string) => void} [log]
 */
/** @typedef {{ dir: string, backend: DeviceFileBackend, options: CaseOptions }} Context */
/** What a case leaves under its folder: a file's size, or "folder". @typedef {Map<string, number | "folder">} Left */

/** @param {[string, number | "folder"][]} entries @returns {Left} */
const leftOf = (entries) => new Map(entries);

// The codes the file layer reads (ERRORS in device-files.ts).
const NODE_CODES = [
  "EACCES",
  "EBADF",
  "EEXIST",
  "EINVAL",
  "EIO",
  "EISDIR",
  "ENOENT",
  "ENOSPC",
  "ENOSYS",
  "ENOTDIR",
  "ENOTEMPTY",
  "EPERM",
  "EROFS",
];

/** The code the file layer sees for a backend failure (backendError in device-files.ts). @param {unknown} error */
export function codeOf(error) {
  const own = /** @type {{ code?: unknown, name?: unknown } | null} */ (error) ?? {};
  if (typeof own.code === "string" && NODE_CODES.includes(own.code)) return own.code;
  if (own.name === "QuotaExceededError") return "ENOSPC";
  if (own.name === "NotFoundError") return "ENOENT";
  return "EIO";
}

/** @param {boolean} ok @param {string} message */
function check(ok, message) {
  if (!ok) throw new Error(message);
}

/** @param {Promise<unknown>} call @param {string} code @param {string} what */
async function refuses(call, code, what) {
  try {
    await call;
  } catch (error) {
    const got = codeOf(error);
    check(got === code, `${what}: expected ${code}, got ${got} (${error instanceof Error ? error.message : error})`);
    return;
  }
  throw new Error(`${what}: expected ${code}, but it succeeded`);
}

/** Bytes that differ with their position and with `seed`. @param {number} length @param {number} [seed] */
export function pattern(length, seed = 0) {
  const bytes = new Uint8Array(length);
  for (let at = 0; at < length; at++) bytes[at] = (at * 31 + seed * 7 + (at >> 13)) & 255;
  return bytes;
}

const text = (/** @type {string} */ value) => new TextEncoder().encode(value);

/**
 * A file's bytes after a part write, as pwrite leaves them: zeros fill a gap past the end, and an empty part changes
 * nothing. @param {Uint8Array} old @param {number} position @param {Uint8Array} part
 */
function withPart(old, position, part) {
  if (part.byteLength === 0) return old;
  const bytes = new Uint8Array(Math.max(old.byteLength, position + part.byteLength));
  bytes.set(old);
  bytes.set(part, position);
  return bytes;
}

/** @param {Uint8Array} got @param {Uint8Array} want @param {string} what */
function sameBytes(got, want, what) {
  check(got instanceof Uint8Array, `${what}: the answer is not a Uint8Array`);
  check(got.byteLength === want.byteLength, `${what}: ${got.byteLength} bytes, expected ${want.byteLength}`);
  for (let at = 0; at < want.length; at++) {
    if (got[at] !== want[at]) throw new Error(`${what}: byte ${at} is ${got[at]}, expected ${want[at]}`);
  }
}

/**
 * The list under a folder, by path below it: a file's size or "folder".
 * @param {DeviceFileBackend} backend @param {string} dir
 * @returns {Promise<Left>}
 */
export async function listUnder(backend, dir) {
  /** @type {Left} */
  const found = new Map();
  for (const entry of await backend.list()) {
    check(entry.path !== "", "the data folder itself is listed");
    check(!entry.path.startsWith("/") && !entry.path.endsWith("/"), `a listed path has an outer "/": ${entry.path}`);
    check(Number.isFinite(entry.mtimeMs), `${entry.path} has no time`);
    if (entry.path.startsWith(`${dir}/`))
      found.set(entry.path.slice(dir.length + 1), entry.folder ? "folder" : entry.size);
  }
  return found;
}

/** @param {Left} got @param {Left} want @param {string} what */
function sameList(got, want, what) {
  const show = (/** @type {Left} */ list) => JSON.stringify([...list].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  check(show(got) === show(want), `${what}: the list is ${show(got)}, expected ${show(want)}`);
}

/** @param {Context} context @param {Left} want @param {string} what */
async function listed(context, want, what) {
  sameList(await listUnder(context.backend, context.dir), want, what);
}

/** @type {[string, (context: Context) => Promise<Left | "skipped">][]} */
const CASES = [
  [
    "makeFolder, write, read and list",
    async (context) => {
      const { backend, dir } = context;
      const bytes = text('{"hello":"world"}');
      await backend.makeFolder(`${dir}/tables`);
      await backend.write(`${dir}/tables/a.json`, bytes);
      sameBytes(await backend.read(`${dir}/tables/a.json`), bytes, "read after write");
      const entry = [...(await backend.list())].find((item) => item.path === `${dir}/tables/a.json`);
      check(entry !== undefined && !entry.folder && entry.size === bytes.length, "the file is listed with its size");
      const age = Math.abs(Date.now() - /** @type {DeviceFileEntry} */ (entry).mtimeMs);
      check(age < 10 * 60_000, `the file's time is ${age} ms from now`);
      const left = leftOf([
        ["tables", "folder"],
        ["tables/a.json", bytes.length],
      ]);
      await listed(context, left, "after makeFolder and write");
      return left;
    },
  ],
  [
    "a write replaces all of a file's bytes",
    async ({ backend, dir }) => {
      await backend.write(`${dir}/f.txt`, pattern(5000, 1));
      await backend.write(`${dir}/f.txt`, text("short"));
      sameBytes(await backend.read(`${dir}/f.txt`), text("short"), "read after the shorter write");
      await backend.write(`${dir}/f.txt`, pattern(9000, 2));
      sameBytes(await backend.read(`${dir}/f.txt`), pattern(9000, 2), "read after the longer write");
      return leftOf([["f.txt", 9000]]);
    },
  ],
  [
    "an empty file",
    async ({ backend, dir }) => {
      await backend.write(`${dir}/empty`, new Uint8Array(0));
      sameBytes(await backend.read(`${dir}/empty`), new Uint8Array(0), "read of an empty file");
      await backend.write(`${dir}/emptied`, pattern(100));
      await backend.write(`${dir}/emptied`, new Uint8Array(0));
      sameBytes(await backend.read(`${dir}/emptied`), new Uint8Array(0), "read of a file written empty");
      return leftOf([
        ["empty", 0],
        ["emptied", 0],
      ]);
    },
  ],
  [
    "bytes come back as they were written: 1 byte, 100 KiB, 5 MiB, 20 MiB",
    async ({ backend, dir, options }) => {
      const sizes = options.large === false ? [1, 102_400] : [1, 102_400, 5 * 2 ** 20, 20 * 2 ** 20];
      /** @type {Left} */
      const left = new Map();
      for (const size of sizes) {
        const bytes = pattern(size, size);
        await backend.write(`${dir}/${size}.bin`, bytes);
        sameBytes(await backend.read(`${dir}/${size}.bin`), bytes, `${size} bytes`);
        left.set(`${size}.bin`, size);
      }
      // Bytes from the middle of a larger buffer, as a pooled Buffer hands them over.
      const pool = pattern(4096, 9);
      await backend.write(`${dir}/view.bin`, pool.subarray(100, 300));
      sameBytes(await backend.read(`${dir}/view.bin`), pool.slice(100, 300), "a view into a larger buffer");
      left.set("view.bin", 200);
      return left;
    },
  ],
  [
    "a failed write leaves the old file as it was",
    async ({ backend, dir, options }) => {
      if (!options.breakWrites) return "skipped";
      const old = pattern(300_000, 3);
      await backend.write(`${dir}/kept.bin`, old);
      const restore = await options.breakWrites();
      let failure = null;
      try {
        await backend.write(`${dir}/kept.bin`, pattern(400_000, 4));
      } catch (error) {
        failure = error;
      } finally {
        await restore();
      }
      check(failure !== null, "the write succeeded while writes were broken");
      sameBytes(await backend.read(`${dir}/kept.bin`), old, "the file after the failed write");
      // A failed write of a new file leaves no file.
      const restoreAgain = await options.breakWrites();
      try {
        await backend.write(`${dir}/never.bin`, pattern(10)).catch(() => {});
      } finally {
        await restoreAgain();
      }
      await refuses(backend.read(`${dir}/never.bin`), "ENOENT", "read of a new file whose write failed");
      return leftOf([["kept.bin", old.length]]);
    },
  ],
  [
    "remove takes a file, or a folder with everything in it",
    async (context) => {
      const { backend, dir } = context;
      await backend.write(`${dir}/file.txt`, text("x"));
      await backend.makeFolder(`${dir}/tree`);
      await backend.makeFolder(`${dir}/tree/inner`);
      await backend.makeFolder(`${dir}/tree/inner/deeper`);
      await backend.write(`${dir}/tree/a.txt`, text("a"));
      await backend.write(`${dir}/tree/inner/b.txt`, text("bb"));
      await backend.write(`${dir}/tree/inner/deeper/c.txt`, text("ccc"));
      await backend.makeFolder(`${dir}/tree/empty`);
      await backend.makeFolder(`${dir}/lone`);
      await backend.remove(`${dir}/file.txt`);
      await backend.remove(`${dir}/tree`);
      await backend.remove(`${dir}/lone`);
      await listed(context, new Map(), "after the removes");
      await refuses(backend.read(`${dir}/tree/inner/b.txt`), "ENOENT", "read of a file in a removed folder");
      await backend.makeFolder(`${dir}/tree`);
      await listed(context, leftOf([["tree", "folder"]]), "a folder made again where a removed one was");
      return leftOf([["tree", "folder"]]);
    },
  ],
  [
    "rename moves a file, and a folder with what it holds",
    async (context) => {
      const { backend, dir } = context;
      await backend.makeFolder(`${dir}/from`);
      await backend.makeFolder(`${dir}/from/sub`);
      await backend.write(`${dir}/from/sub/x.json`, text("x"));
      await backend.write(`${dir}/one.txt`, text("one"));
      await backend.rename(`${dir}/one.txt`, `${dir}/from/two.txt`);
      await backend.rename(`${dir}/from`, `${dir}/to`);
      sameBytes(await backend.read(`${dir}/to/two.txt`), text("one"), "a moved file in a moved folder");
      sameBytes(await backend.read(`${dir}/to/sub/x.json`), text("x"), "a file deeper in a moved folder");
      await refuses(backend.read(`${dir}/one.txt`), "ENOENT", "read of a file's old name");
      const left = leftOf([
        ["to", "folder"],
        ["to/sub", "folder"],
        ["to/sub/x.json", 1],
        ["to/two.txt", 3],
      ]);
      await listed(context, left, "after the renames");
      return left;
    },
  ],
  [
    "rename replaces a file, and an empty folder, and refuses a folder with contents",
    async (context) => {
      const { backend, dir } = context;
      await backend.write(`${dir}/new.txt`, text("new"));
      await backend.write(`${dir}/old.txt`, text("old file"));
      await backend.rename(`${dir}/new.txt`, `${dir}/old.txt`);
      sameBytes(await backend.read(`${dir}/old.txt`), text("new"), "a file renamed over another");
      await backend.makeFolder(`${dir}/moving`);
      await backend.write(`${dir}/moving/in.txt`, text("in"));
      await backend.makeFolder(`${dir}/empty`);
      await backend.rename(`${dir}/moving`, `${dir}/empty`);
      sameBytes(await backend.read(`${dir}/empty/in.txt`), text("in"), "a folder renamed over an empty one");
      await backend.makeFolder(`${dir}/full`);
      await backend.write(`${dir}/full/keep.txt`, text("keep"));
      await backend.makeFolder(`${dir}/other`);
      await backend.write(`${dir}/other/o.txt`, text("o"));
      await refuses(backend.rename(`${dir}/other`, `${dir}/full`), "ENOTEMPTY", "rename over a folder with contents");
      const left = leftOf([
        ["old.txt", 3],
        ["empty", "folder"],
        ["empty/in.txt", 2],
        ["full", "folder"],
        ["full/keep.txt", 4],
        ["other", "folder"],
        ["other/o.txt", 1],
      ]);
      await listed(context, left, "after a refused rename, both folders as they were");
      return left;
    },
  ],
  [
    "makeFolder twice keeps the folder and what it holds",
    async (context) => {
      const { backend, dir } = context;
      await backend.makeFolder(`${dir}/twice`);
      await backend.write(`${dir}/twice/inside.txt`, text("inside"));
      await backend.makeFolder(`${dir}/twice`);
      sameBytes(await backend.read(`${dir}/twice/inside.txt`), text("inside"), "a file in a folder made twice");
      return leftOf([
        ["twice", "folder"],
        ["twice/inside.txt", 6],
      ]);
    },
  ],
  [
    "each refusal answers Node's code and changes nothing",
    async (context) => {
      const { backend, dir } = context;
      await backend.makeFolder(`${dir}/folder`);
      await backend.makeFolder(`${dir}/folder/inner`);
      await backend.write(`${dir}/file.txt`, text("file"));
      /** @type {Left} */
      const left = leftOf([
        ["folder", "folder"],
        ["folder/inner", "folder"],
        ["file.txt", 4],
      ]);
      /** @type {[string, () => Promise<unknown>, string][]} */
      const refusals = [
        ["read of a missing file", () => backend.read(`${dir}/missing`), "ENOENT"],
        ["read of a folder", () => backend.read(`${dir}/folder`), "EISDIR"],
        ["read under a file", () => backend.read(`${dir}/file.txt/x`), "ENOTDIR"],
        ["write into a missing folder", () => backend.write(`${dir}/nowhere/x`, text("x")), "ENOENT"],
        ["write over a folder", () => backend.write(`${dir}/folder`, text("x")), "EISDIR"],
        ["write under a file", () => backend.write(`${dir}/file.txt/x`, text("x")), "ENOTDIR"],
        ["remove of a missing path", () => backend.remove(`${dir}/missing`), "ENOENT"],
        ["remove under a file", () => backend.remove(`${dir}/file.txt/x`), "ENOTDIR"],
        ["rename of a missing path", () => backend.rename(`${dir}/missing`, `${dir}/elsewhere`), "ENOENT"],
        ["rename into a missing folder", () => backend.rename(`${dir}/file.txt`, `${dir}/nowhere/x`), "ENOENT"],
        ["rename of a path under a file", () => backend.rename(`${dir}/file.txt/x`, `${dir}/elsewhere`), "ENOTDIR"],
        ["rename into a path under a file", () => backend.rename(`${dir}/folder`, `${dir}/file.txt/x`), "ENOTDIR"],
        ["rename of a file over a folder", () => backend.rename(`${dir}/file.txt`, `${dir}/folder`), "EISDIR"],
        [
          "rename of a file over an empty folder",
          () => backend.rename(`${dir}/file.txt`, `${dir}/folder/inner`),
          "EISDIR",
        ],
        ["rename of a folder over a file", () => backend.rename(`${dir}/folder`, `${dir}/file.txt`), "ENOTDIR"],
        ["rename of a folder into itself", () => backend.rename(`${dir}/folder`, `${dir}/folder/inner/x`), "EINVAL"],
        ["makeFolder in a missing folder", () => backend.makeFolder(`${dir}/nowhere/x`), "ENOENT"],
        ["makeFolder over a file", () => backend.makeFolder(`${dir}/file.txt`), "EEXIST"],
        ["makeFolder under a file", () => backend.makeFolder(`${dir}/file.txt/x`), "ENOTDIR"],
      ];
      for (const [what, call, code] of refusals) {
        await refuses(call(), code, what);
        await listed(context, left, `after the ${what}`);
      }
      sameBytes(await backend.read(`${dir}/file.txt`), text("file"), "the file after the refusals");
      return left;
    },
  ],
  [
    "names with spaces, Unicode, a tab, a newline, quotes, percent signs and 200 characters",
    async (context) => {
      const { backend, dir } = context;
      const names = [
        "with space.json",
        "café ünïcödé 日本語 🍅.json",
        "tab\there",
        "new\nline",
        `quotes "double" and 'single'`,
        "percent %20 %41 100%",
        `${"x".repeat(196)}.txt`,
        "back\\slash #hash ?query &amp; <angle> |pipe| *star*",
        ".hidden",
        "...",
        " leading and trailing ",
      ];
      check(names[6].length === 200, "the long name has 200 characters");
      /** @type {Left} */
      const left = new Map();
      await backend.makeFolder(`${dir}/odd\tfolder\n名前`);
      left.set("odd\tfolder\n名前", "folder");
      for (const [index, name] of names.entries()) {
        const bytes = text(`file ${index}: ${name}`);
        for (const path of [name, `odd\tfolder\n名前/${name}`]) {
          await backend.write(`${dir}/${path}`, bytes);
          sameBytes(await backend.read(`${dir}/${path}`), bytes, `read of ${JSON.stringify(path)}`);
          left.set(path, bytes.length);
        }
      }
      await backend.rename(`${dir}/tab\there`, `${dir}/renamed\ttab "quoted" %25`);
      left.delete("tab\there");
      left.set(`renamed\ttab "quoted" %25`, text(`file 2: tab\there`).length);
      await listed(context, left, "the odd names");
      return left;
    },
  ],
  [
    "calls in flight take effect in the order they were made",
    async (context) => {
      const { backend, dir } = context;
      await backend.makeFolder(`${dir}/q`);
      const calls = [
        backend.write(`${dir}/q/x`, text("v1")),
        backend.write(`${dir}/q/x`, text("v2")),
        backend.rename(`${dir}/q/x`, `${dir}/q/y`),
        backend.write(`${dir}/q/x`, text("v3!")),
        backend.read(`${dir}/q/y`),
        backend.read(`${dir}/q/x`),
        backend.makeFolder(`${dir}/q/z`),
        backend.write(`${dir}/q/z/w`, text("w")),
        backend.remove(`${dir}/q/y`),
        backend.read(`${dir}/q/y`).then(
          () => "read",
          (error) => codeOf(error),
        ),
        backend.list(),
      ];
      const done = await Promise.all(calls);
      sameBytes(/** @type {Uint8Array} */ (done[4]), text("v2"), "y read after the rename");
      sameBytes(/** @type {Uint8Array} */ (done[5]), text("v3!"), "x read after its third write");
      check(done[9] === "ENOENT", `y read after its remove answered ${done[9]}`);
      /** @type {Left} */
      const listedThen = new Map();
      for (const entry of /** @type {Iterable<DeviceFileEntry>} */ (done[10])) {
        if (entry.path.startsWith(`${dir}/`))
          listedThen.set(entry.path.slice(dir.length + 1), entry.folder ? "folder" : entry.size);
      }
      const left = leftOf([
        ["q", "folder"],
        ["q/x", 3],
        ["q/z", "folder"],
        ["q/z/w", 1],
      ]);
      sameList(listedThen, left, "the list made last in the batch");
      // Twenty writes of one file at once: the last one stays.
      await Promise.all(Array.from({ length: 20 }, (_, index) => backend.write(`${dir}/q/x`, text(`v${index}`))));
      sameBytes(await backend.read(`${dir}/q/x`), text("v19"), "the file after twenty writes at once");
      left.set("q/x", 3);
      return left;
    },
  ],
  [
    "readPart: at the start, in the middle, across the end, at the end and past it, and an empty part",
    async ({ backend, dir }) => {
      const bytes = pattern(10_000, 11);
      await backend.write(`${dir}/r.bin`, bytes);
      await backend.write(`${dir}/empty`, new Uint8Array(0));
      /** @type {[string, number, number][]} */
      const parts = [
        ["r.bin", 0, 100],
        ["r.bin", 4000, 1000],
        ["r.bin", 9500, 1000],
        ["r.bin", 9999, 1],
        ["r.bin", 10_000, 10],
        ["r.bin", 12_000, 10],
        ["r.bin", 5000, 0],
        ["r.bin", 10_000, 0],
        ["r.bin", 0, 10_000],
        ["r.bin", 0, Number.MAX_SAFE_INTEGER],
        ["r.bin", Number.MAX_SAFE_INTEGER, 10],
        ["empty", 0, 10],
        ["empty", 5, 10],
      ];
      for (const [name, position, length] of parts) {
        const want = (name === "empty" ? new Uint8Array(0) : bytes).slice(position, position + length);
        sameBytes(
          await backend.readPart(`${dir}/${name}`, position, length),
          want,
          `${name} at ${position}, ${length}`,
        );
      }
      sameBytes(await backend.read(`${dir}/r.bin`), bytes, "the file after the part reads");
      return leftOf([
        ["r.bin", 10_000],
        ["empty", 0],
      ]);
    },
  ],
  [
    "writePart: at the start, in the middle, across the end, at the end, past it with zeros, an empty part, new files, then sync",
    async ({ backend, dir }) => {
      const path = `${dir}/w.bin`;
      /** @type {Uint8Array} */
      let want = pattern(10_000, 12);
      await backend.write(path, want);
      const pool = pattern(4096, 13);
      /** @type {[number, Uint8Array, string][]} */
      const steps = [
        [0, pattern(100, 1), "at the start"],
        [4000, pattern(1000, 2), "in the middle"],
        [6000, pool.subarray(100, 300), "a view into a larger buffer"],
        [9500, pattern(1000, 3), "across the end"],
        [10_500, pattern(500, 4), "at the end"],
        [20_000, pattern(300, 5), "past the end"],
        [5000, new Uint8Array(0), "an empty part"],
        [30_000, new Uint8Array(0), "an empty part past the end"],
      ];
      for (const [position, part, what] of steps) {
        await backend.writePart(path, position, part);
        want = withPart(want, position, part);
        sameBytes(await backend.read(path), want, `the file after a part ${what}`);
      }
      sameBytes(await backend.readPart(path, 11_000, 9000), new Uint8Array(9000), "the gap a part past the end left");
      await backend.writePart(`${dir}/new.bin`, 0, text("made"));
      sameBytes(await backend.read(`${dir}/new.bin`), text("made"), "a part write into a new file");
      await backend.writePart(`${dir}/gap.bin`, 5, text("x"));
      sameBytes(await backend.read(`${dir}/gap.bin`), text("\0\0\0\0\0x"), "a new file's part past its start");
      await backend.writePart(`${dir}/none.bin`, 7, new Uint8Array(0));
      sameBytes(await backend.read(`${dir}/none.bin`), new Uint8Array(0), "an empty part makes an empty file");
      for (const name of ["w.bin", "new.bin", "gap.bin", "none.bin"]) await backend.sync(`${dir}/${name}`);
      sameBytes(await backend.read(path), want, "the file after a sync");
      return leftOf([
        ["w.bin", 20_300],
        ["new.bin", 4],
        ["gap.bin", 6],
        ["none.bin", 0],
      ]);
    },
  ],
  [
    "setSize: shorter, longer with zeros, to zero and to the same, then sync",
    async ({ backend, dir }) => {
      const path = `${dir}/s.bin`;
      const bytes = pattern(5000, 14);
      await backend.write(path, bytes);
      await backend.setSize(path, 5000);
      sameBytes(await backend.read(path), bytes, "the same size");
      await backend.setSize(path, 3000);
      sameBytes(await backend.read(path), bytes.slice(0, 3000), "shorter");
      await backend.setSize(path, 8000);
      sameBytes(await backend.read(path), withPart(new Uint8Array(8000), 0, bytes.slice(0, 3000)), "longer: zeros");
      await backend.setSize(path, 0);
      sameBytes(await backend.read(path), new Uint8Array(0), "to zero");
      await backend.setSize(path, 100);
      sameBytes(await backend.read(path), new Uint8Array(100), "from zero");
      await backend.sync(path);
      sameBytes(await backend.read(path), new Uint8Array(100), "after a sync");
      return leftOf([["s.bin", 100]]);
    },
  ],
  [
    "copy: over nothing, over a file, of an empty file, onto itself, and 20 MiB",
    async ({ backend, dir, options }) => {
      const bytes = pattern(70_000, 15);
      await backend.write(`${dir}/a.bin`, bytes);
      await backend.makeFolder(`${dir}/sub`);
      await backend.copy(`${dir}/a.bin`, `${dir}/sub/b.bin`);
      sameBytes(await backend.read(`${dir}/sub/b.bin`), bytes, "a copy over nothing");
      await backend.write(`${dir}/longer.bin`, pattern(90_000, 16));
      await backend.copy(`${dir}/a.bin`, `${dir}/longer.bin`);
      sameBytes(await backend.read(`${dir}/longer.bin`), bytes, "a copy over a longer file");
      await backend.write(`${dir}/empty`, new Uint8Array(0));
      await backend.copy(`${dir}/empty`, `${dir}/empty-copy`);
      sameBytes(await backend.read(`${dir}/empty-copy`), new Uint8Array(0), "a copy of an empty file");
      await backend.write(`${dir}/emptied`, text("not for long"));
      await backend.copy(`${dir}/empty`, `${dir}/emptied`);
      sameBytes(await backend.read(`${dir}/emptied`), new Uint8Array(0), "an empty file copied over a file");
      await backend.copy(`${dir}/a.bin`, `${dir}/a.bin`);
      sameBytes(await backend.read(`${dir}/a.bin`), bytes, "a copy onto itself");
      // The copy is a file of its own: a change to it leaves its source alone.
      await backend.writePart(`${dir}/sub/b.bin`, 0, text("changed"));
      sameBytes(await backend.read(`${dir}/a.bin`), bytes, "the source after its copy changed");
      /** @type {Left} */
      const left = leftOf([
        ["a.bin", 70_000],
        ["sub", "folder"],
        ["sub/b.bin", 70_000],
        ["longer.bin", 70_000],
        ["empty", 0],
        ["empty-copy", 0],
        ["emptied", 0],
      ]);
      if (options.large !== false) {
        const large = pattern(20 * 2 ** 20, 17);
        await backend.write(`${dir}/large.bin`, large);
        await backend.copy(`${dir}/large.bin`, `${dir}/large-copy.bin`);
        sameBytes(await backend.read(`${dir}/large-copy.bin`), large, "a copy of 20 MiB");
        const middle = 7 * 2 ** 20 + 3;
        sameBytes(
          await backend.readPart(`${dir}/large-copy.bin`, middle, 65_536),
          large.slice(middle, middle + 65_536),
          "a part from the middle of the 20 MiB copy",
        );
        left.set("large.bin", large.length);
        left.set("large-copy.bin", large.length);
      }
      return left;
    },
  ],
  [
    "each refusal of a part call or a copy answers Node's code and changes nothing",
    async (context) => {
      const { backend, dir } = context;
      await backend.makeFolder(`${dir}/folder`);
      await backend.makeFolder(`${dir}/folder/inner`);
      await backend.write(`${dir}/file.txt`, text("file"));
      /** @type {Left} */
      const left = leftOf([
        ["folder", "folder"],
        ["folder/inner", "folder"],
        ["file.txt", 4],
      ]);
      const file = `${dir}/file.txt`;
      const x = text("x");
      const any = /** @param {unknown} value @returns {number} */ (value) => /** @type {any} */ (value);
      /** @type {[string, () => Promise<unknown>, string][]} */
      const refusals = [
        ["readPart of a missing file", () => backend.readPart(`${dir}/missing`, 0, 1), "ENOENT"],
        ["readPart of a folder", () => backend.readPart(`${dir}/folder`, 0, 1), "EISDIR"],
        ["readPart under a file", () => backend.readPart(`${file}/x`, 0, 1), "ENOTDIR"],
        ["writePart into a missing folder", () => backend.writePart(`${dir}/nowhere/x`, 0, x), "ENOENT"],
        ["writePart over a folder", () => backend.writePart(`${dir}/folder`, 0, x), "EISDIR"],
        ["writePart under a file", () => backend.writePart(`${file}/x`, 0, x), "ENOTDIR"],
        ["setSize of a missing file", () => backend.setSize(`${dir}/missing`, 1), "ENOENT"],
        ["setSize of a folder", () => backend.setSize(`${dir}/folder`, 1), "EISDIR"],
        ["setSize under a file", () => backend.setSize(`${file}/x`, 1), "ENOTDIR"],
        ["sync of a missing file", () => backend.sync(`${dir}/missing`), "ENOENT"],
        ["sync of a folder", () => backend.sync(`${dir}/folder`), "EISDIR"],
        ["sync under a file", () => backend.sync(`${file}/x`), "ENOTDIR"],
        ["copy of a missing file", () => backend.copy(`${dir}/missing`, `${dir}/copied`), "ENOENT"],
        ["copy of a folder", () => backend.copy(`${dir}/folder`, `${dir}/copied`), "EISDIR"],
        ["copy of a path under a file", () => backend.copy(`${file}/x`, `${dir}/copied`), "ENOTDIR"],
        ["copy into a missing folder", () => backend.copy(file, `${dir}/nowhere/x`), "ENOENT"],
        ["copy into a path under a file", () => backend.copy(file, `${file}/x`), "ENOTDIR"],
        ["copy onto a folder", () => backend.copy(file, `${dir}/folder`), "EISDIR"],
        ["copy onto an empty folder", () => backend.copy(file, `${dir}/folder/inner`), "EISDIR"],
        ["readPart at a negative position", () => backend.readPart(file, -1, 1), "EINVAL"],
        ["readPart at 1.5", () => backend.readPart(file, 1.5, 1), "EINVAL"],
        ["readPart at 2^53", () => backend.readPart(file, 2 ** 53, 1), "EINVAL"],
        ["readPart at a position given as text", () => backend.readPart(file, any("0"), 1), "EINVAL"],
        ["readPart of a negative length", () => backend.readPart(file, 0, -1), "EINVAL"],
        ["readPart of NaN bytes", () => backend.readPart(file, 0, NaN), "EINVAL"],
        ["readPart of Infinity bytes", () => backend.readPart(file, 0, Infinity), "EINVAL"],
        ["writePart at a negative position", () => backend.writePart(file, -1, x), "EINVAL"],
        ["writePart at 0.5", () => backend.writePart(file, 0.5, x), "EINVAL"],
        ["writePart ending past 2^53 - 1", () => backend.writePart(file, Number.MAX_SAFE_INTEGER, x), "EINVAL"],
        ["setSize to a negative size", () => backend.setSize(file, -1), "EINVAL"],
        ["setSize to 1.5", () => backend.setSize(file, 1.5), "EINVAL"],
        ["setSize to Infinity", () => backend.setSize(file, Infinity), "EINVAL"],
        ["readPart of a missing file at -1: numbers first", () => backend.readPart(`${dir}/missing`, -1, 1), "EINVAL"],
        ["writePart into a missing folder at -1", () => backend.writePart(`${dir}/nowhere/x`, -1, x), "EINVAL"],
      ];
      for (const [what, call, code] of refusals) {
        await refuses(call(), code, what);
        await listed(context, left, `after the ${what}`);
      }
      sameBytes(await backend.read(file), text("file"), "the file after the refusals");
      return left;
    },
  ],
  [
    "part calls and whole calls in flight take effect in the order they were made",
    async (context) => {
      const { backend, dir } = context;
      await backend.makeFolder(`${dir}/q`);
      await backend.write(`${dir}/q/a`, text("0123456789"));
      const calls = [
        backend.writePart(`${dir}/q/a`, 2, text("AB")),
        backend.readPart(`${dir}/q/a`, 0, 10),
        backend.write(`${dir}/q/a`, text("xyz")),
        backend.writePart(`${dir}/q/a`, 5, text("!")),
        backend.readPart(`${dir}/q/a`, 0, 100),
        backend.copy(`${dir}/q/a`, `${dir}/q/b`),
        backend.setSize(`${dir}/q/a`, 2),
        backend.readPart(`${dir}/q/b`, 3, 3),
        backend.read(`${dir}/q/a`),
        backend.writePart(`${dir}/q/c`, 0, text("new")),
        backend.rename(`${dir}/q/c`, `${dir}/q/d`),
        backend.readPart(`${dir}/q/d`, 1, 5),
        backend.copy(`${dir}/q/d`, `${dir}/q/a`),
        backend.writePart(`${dir}/q/a`, 3, text("+")),
        backend.readPart(`${dir}/q/c`, 0, 1).then(
          () => "read",
          (error) => codeOf(error),
        ),
        backend.sync(`${dir}/q/a`),
        backend.list(),
      ];
      const done = await Promise.all(calls);
      const bytesAt = (/** @type {number} */ index) => /** @type {Uint8Array} */ (done[index]);
      sameBytes(bytesAt(1), text("01AB456789"), "a part read after a part write");
      sameBytes(bytesAt(4), text("xyz\0\0!"), "a part read after a whole write and a part past its end");
      sameBytes(bytesAt(7), text("\0\0!"), "a part of the copy made before the size was set");
      sameBytes(bytesAt(8), text("xy"), "a read after the size was set");
      sameBytes(bytesAt(11), text("ew"), "a part of a file a part write made and a rename moved");
      check(done[14] === "ENOENT", `a part read of the renamed file's old name answered ${done[14]}`);
      /** @type {Left} */
      const listedThen = new Map();
      for (const entry of /** @type {Iterable<DeviceFileEntry>} */ (done[16])) {
        if (entry.path.startsWith(`${dir}/`))
          listedThen.set(entry.path.slice(dir.length + 1), entry.folder ? "folder" : entry.size);
      }
      const left = leftOf([
        ["q", "folder"],
        ["q/a", 4],
        ["q/b", 6],
        ["q/d", 3],
      ]);
      sameList(listedThen, left, "the list made last in the batch");
      sameBytes(await backend.read(`${dir}/q/a`), text("new+"), "a copy, then a part write past its end");
      return left;
    },
  ],
  [
    "a failed part write changes no byte outside its part, and a failed copy leaves its target as it was",
    async ({ backend, dir, options }) => {
      if (!options.breakWrites) return "skipped";
      const old = pattern(300_000, 18);
      const part = pattern(50_000, 19);
      const fresh = pattern(1000, 20);
      await backend.write(`${dir}/kept.bin`, old);
      await backend.write(`${dir}/target.txt`, text("the target"));
      const restore = await options.breakWrites();
      /** @type {unknown[]} */
      let failures;
      try {
        failures = [
          await backend.writePart(`${dir}/kept.bin`, 100_000, part).then(
            () => null,
            (error) => error,
          ),
          await backend.writePart(`${dir}/new.bin`, 10, fresh).then(
            () => null,
            (error) => error,
          ),
          await backend.copy(`${dir}/kept.bin`, `${dir}/target.txt`).then(
            () => null,
            (error) => error,
          ),
        ];
      } finally {
        await restore();
      }
      check(failures[0] !== null, "the part write succeeded while writes were broken");
      check(failures[1] !== null, "the part write into a new file succeeded while writes were broken");
      check(failures[2] !== null, "the copy succeeded while writes were broken");
      const after = await backend.read(`${dir}/kept.bin`);
      check(after.byteLength === old.byteLength, `the file is ${after.byteLength} bytes, expected ${old.byteLength}`);
      for (let at = 0; at < old.length; at++) {
        const inPart = at >= 100_000 && at < 150_000;
        if (after[at] === old[at] || (inPart && after[at] === part[at - 100_000])) continue;
        throw new Error(`byte ${at} is ${after[at]}, which neither the file nor the part held there`);
      }
      sameBytes(await backend.read(`${dir}/target.txt`), text("the target"), "the target after the failed copy");
      /** @type {Left} */
      const left = leftOf([
        ["kept.bin", old.length],
        ["target.txt", 10],
      ]);
      // A failed part write into a new file may leave the file, with zeros before the part and some of the part.
      const made = (await listUnder(backend, dir)).get("new.bin");
      if (made !== undefined) {
        const bytes = await backend.read(`${dir}/new.bin`);
        check(bytes.byteLength <= 1010, `the new file is ${bytes.byteLength} bytes, past the part's end`);
        for (let at = 0; at < bytes.length; at++) {
          if (bytes[at] !== (at < 10 ? 0 : fresh[at - 10]))
            throw new Error(`the new file's byte ${at} is ${bytes[at]}`);
        }
        left.set("new.bin", bytes.byteLength);
      }
      return left;
    },
  ],
  [
    "a refused rename, write, copy, remove or makeFolder changed nothing or was made whole",
    async ({ backend, dir, options }) => {
      const { breakWrites, breakFolderSync } = options;
      /** @type {Left} */
      const left = new Map();
      /** @type {[string, ((folder: string) => Promise<() => Promise<void>>) | undefined][]} */
      const ways = [
        ["writes", breakWrites],
        ["sync", breakFolderSync],
      ];
      for (const [way, breakStorage] of ways) {
        const [from, to] = [`${dir}/${way}-from`, `${dir}/${way}-to`];
        const [moved, old] = [pattern(70_000, 21), pattern(60_000, 22)];
        // Every call changes `to`, whose sync fails, or takes something out of it.
        for (const folder of [from, `${from}/folder`, to, `${to}/removed`]) await backend.makeFolder(folder);
        for (const path of [`${from}/file`, `${from}/folder/in`, `${from}/source`, `${to}/out`]) {
          await backend.write(path, moved);
        }
        for (const name of ["replaced", "written", "copied", "gone", "removed/in"]) {
          await backend.write(`${to}/${name}`, old);
        }
        /**
         * Each call, with what its paths hold before it and once it is made: bytes, "folder", or null for nothing.
         * @type {[string, () => Promise<void>, Record<string, [Uint8Array | "folder" | null, Uint8Array | "folder" | null]>][]}
         */
        const calls = [
          [
            "rename of a file over another",
            () => backend.rename(`${from}/file`, `${to}/replaced`),
            { [`${from}/file`]: [moved, null], [`${to}/replaced`]: [old, moved] },
          ],
          [
            "rename of a folder",
            () => backend.rename(`${from}/folder`, `${to}/folder`),
            {
              [`${from}/folder`]: ["folder", null],
              [`${from}/folder/in`]: [moved, null],
              [`${to}/folder`]: [null, "folder"],
              [`${to}/folder/in`]: [null, moved],
            },
          ],
          [
            "rename of a file out of the folder",
            () => backend.rename(`${to}/out`, `${from}/out`),
            { [`${to}/out`]: [moved, null], [`${from}/out`]: [null, moved] },
          ],
          ["write over a file", () => backend.write(`${to}/written`, moved), { [`${to}/written`]: [old, moved] }],
          ["write of a new file", () => backend.write(`${to}/new`, moved), { [`${to}/new`]: [null, moved] }],
          [
            "copy over a file",
            () => backend.copy(`${from}/source`, `${to}/copied`),
            { [`${to}/copied`]: [old, moved], [`${from}/source`]: [moved, moved] },
          ],
          ["remove of a file", () => backend.remove(`${to}/gone`), { [`${to}/gone`]: [old, null] }],
          [
            "remove of a folder",
            () => backend.remove(`${to}/removed`),
            { [`${to}/removed`]: ["folder", null], [`${to}/removed/in`]: [old, null] },
          ],
          ["makeFolder", () => backend.makeFolder(`${to}/made`), { [`${to}/made`]: [null, "folder"] }],
        ];
        /** @type {boolean[]} */
        const refused = [];
        const restore = await breakStorage?.(to);
        try {
          for (const [, call] of calls) {
            refused.push(
              await call().then(
                () => false,
                () => true,
              ),
            );
          }
        } finally {
          await restore?.();
        }
        const list = await listUnder(backend, dir);
        /** @type {string[]} */
        const answers = [];
        for (const [index, [what, , paths]] of calls.entries()) {
          /** Whether every path of the call holds what it held before the call (0), or what the call makes of it (1). */
          const holds = async (/** @type {0 | 1} */ state) => {
            for (const [path, states] of Object.entries(paths)) {
              const want = states[state];
              const there = list.get(path.slice(dir.length + 1));
              if (want === null || want === "folder") {
                if (there !== (want ?? undefined)) return false;
              } else if (there !== want.byteLength) return false;
              else sameBytes(await backend.read(path), want, `${path} after the ${what} with broken ${way}`);
            }
            return true;
          };
          const made = await holds(1);
          check(made || refused[index], `the ${what} with broken ${way} answered, but was not made`);
          check(made || (await holds(0)), `the refused ${what} with broken ${way} was made in part`);
          if (way === "sync" && breakStorage) check(refused[index], `the ${what} succeeded while the sync was broken`);
          if (refused[index]) answers.push(`${what} ${made ? "made" : "not made"}`);
        }
        if (breakStorage) options.log?.(`  refused with broken ${way}: ${answers.join(", ")}`);
        for (const [path, value] of list) if (path.startsWith(way)) left.set(path, value);
      }
      return left;
    },
  ],
];

/**
 * Runs every case in its own folder under `options.root`, then checks the list under it against what they left.
 * @param {DeviceFileBackend} backend @param {CaseOptions} [options]
 */
export async function runCases(backend, options = {}) {
  const root = options.root ?? "contract";
  const log = options.log ?? (() => {});
  /** @type {string[]} */
  const passed = [];
  /** @type {string[]} */
  const skipped = [];
  /** @type {{ name: string, message: string }[]} */
  const failed = [];
  /** @type {Left} */
  const everything = new Map();
  await backend.makeFolder(root);
  for (const [index, [name, run]] of CASES.entries()) {
    const folder = `case-${index + 1}`;
    const dir = `${root}/${folder}`;
    const started = Date.now();
    try {
      await backend.makeFolder(dir);
      everything.set(folder, "folder");
      const left = await run({ dir, backend, options });
      if (left === "skipped") {
        skipped.push(name);
        log(`skipped: ${name}`);
        continue;
      }
      for (const [path, value] of left) everything.set(`${folder}/${path}`, value);
      passed.push(name);
      log(`passed: ${name} (${Date.now() - started} ms)`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failed.push({ name, message });
      log(`FAILED: ${name}: ${message}`);
    }
  }
  if (failed.length === 0) {
    const name = "the list after all of it holds exactly what the cases left";
    try {
      sameList(await listUnder(backend, root), everything, name);
      passed.push(name);
      log(`passed: ${name}`);
    } catch (error) {
      failed.push({ name, message: error instanceof Error ? error.message : String(error) });
      log(`FAILED: ${name}`);
    }
  }
  return { passed, skipped, failed };
}
