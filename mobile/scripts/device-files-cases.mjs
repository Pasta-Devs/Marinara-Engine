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
 * @property {() => Promise<() => Promise<void>>} [breakWrites] makes the backend's writes fail until the function it
 *   returns is called; without it the failed-write case is skipped
 * @property {boolean} [large] whether to run the 5 MiB and 20 MiB round trips (true by default)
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
