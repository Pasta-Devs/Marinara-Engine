// Random file calls for scripts/regressions/server/web-core-device-files.regression.ts (#11322). A sequence is a few
// calls on a handful of names, synchronous and asynchronous, with files made readable and let go, made up as it runs
// on Node's own fs in a folder, each asynchronous call awaited before the next. It then runs on the phone's stand-ins
// over the in-memory backend twice, its asynchronous calls overlapping: once as made, where every call must answer
// as on Node and the files must be Node's after every call; and once with the backend refusing calls at random, some of
// them after it made their change, as when only the last sync of a folder fails. It refuses its list too, which says
// what a refused change left when a read does not. There, after every flush, the names, sizes and readable bytes the
// layer shows must be what the backend holds. A failure names its seed; DEVICE_FILES_SEEDS=from-to (or one number) runs
// other seeds.
//
// Only calls whose answer is the same on Linux and macOS are made (no copy onto or from a folder, no rename of a file
// onto a folder or the other way round): the fs step table in device-files-operations.ts pins the error codes.
import assert from "node:assert/strict";
import type * as NodeFs from "node:fs";
import type * as NodeFsPromises from "node:fs/promises";
import { join } from "node:path";
import type { MemoryBackend } from "./device-files-backend.ts";

type DeviceFiles = typeof import("../../../packages/server/src/platform-web/device-files.ts");
export type PhoneFiles = { deviceFiles: DeviceFiles; fs: typeof NodeFs; fsp: typeof NodeFsPromises };
type FileModules = { fs: typeof NodeFs; fsp: typeof NodeFsPromises };

const NAMES = ["a", "b", "c", "d", "d/a", "d/b", "e", "e/a"];

type Step =
  | { kind: "write"; path: string; text: string; sync: boolean }
  | { kind: "append"; path: string; text: string }
  | { kind: "rename" | "copy"; from: string; to: string; sync: boolean }
  | { kind: "rm"; path: string; recursive: boolean; force: boolean; sync: boolean }
  | { kind: "mkdir"; path: string; recursive: boolean; sync: boolean }
  | { kind: "read"; path: string; sync: boolean }
  | { kind: "list"; path: string }
  | { kind: "lease"; paths: string[] }
  | { kind: "release" }
  | { kind: "settle" }
  | { kind: "flush" };

type Outcome = { value: unknown } | { code: string; syscall?: string } | "not ready" | "pending";
/** A folder's files and folders below it: a file's size, or "folder". */
type Tree = Record<string, number | "folder">;

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const parentOf = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");
const ticks = async (count: number) => {
  for (let tick = 0; tick < count; tick += 1) await null;
};

/** The files and folders under `dir`, as fs shows them. */
function treeOf(fs: typeof NodeFs, dir: string): Tree {
  const tree: Tree = {};
  const walk = (folder: string, prefix: string) => {
    for (const name of fs.readdirSync(folder)) {
      const path = prefix ? `${prefix}/${name}` : name;
      const stats = fs.statSync(`${folder}/${name}`);
      if (stats.isDirectory()) {
        tree[path] = "folder";
        walk(`${folder}/${name}`, path);
      } else tree[path] = stats.size;
    }
  };
  walk(dir, "");
  return tree;
}

/** The files and folders the backend holds under `prefix`. */
function storedTree(backend: MemoryBackend, prefix: string): Tree {
  const tree: Tree = {};
  for (const folder of backend.folders)
    if (folder.startsWith(`${prefix}/`)) tree[folder.slice(prefix.length + 1)] = "folder";
  for (const [path, bytes] of backend.files)
    if (path.startsWith(`${prefix}/`)) tree[path.slice(prefix.length + 1)] = bytes.byteLength;
  return tree;
}

const sorted = (tree: Tree) =>
  Object.fromEntries(Object.entries(tree).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));

/** What a call gave: its value, or the code and syscall of what it threw. A phone read of a file not readable yet is "not ready". */
function outcomeOf(value: unknown, root: string): Outcome {
  if (value === undefined) return { value: "undefined" };
  if (typeof value === "string") return { value: value.split(root).join("<root>") };
  if (value instanceof Uint8Array) return { value: Buffer.from(value).toString("utf8") };
  return { value };
}

function errorOutcome(error: unknown): Outcome {
  const { code, syscall, name } = (error ?? {}) as { code?: unknown; syscall?: unknown; name?: unknown };
  if (name === "FileNotReadyError") return "not ready";
  if (typeof code !== "string" || !/^(E[A-Z]+|ERR_FS_EISDIR)$/u.test(code)) {
    throw new Error(`a call threw something that is not a file error: ${String((error as Error)?.stack ?? error)}`);
  }
  return typeof syscall === "string" ? { code, syscall } : { code };
}

/** Runs one step's call with `files` under `root`. Asynchronous calls give their promise. */
function call(step: Step, { fs, fsp }: FileModules, root: string): unknown {
  const at = (path: string) => (path ? `${root}/${path}` : root);
  switch (step.kind) {
    case "write":
      return step.sync ? fs.writeFileSync(at(step.path), step.text) : fsp.writeFile(at(step.path), step.text);
    case "append":
      return fsp.appendFile(at(step.path), step.text);
    case "rename":
      return step.sync ? fs.renameSync(at(step.from), at(step.to)) : fsp.rename(at(step.from), at(step.to));
    case "copy":
      return step.sync ? fs.copyFileSync(at(step.from), at(step.to)) : fsp.copyFile(at(step.from), at(step.to));
    case "rm": {
      const options = { recursive: step.recursive, force: step.force };
      return step.sync ? fs.rmSync(at(step.path), options) : fsp.rm(at(step.path), options);
    }
    case "mkdir": {
      const options = { recursive: step.recursive };
      return step.sync ? fs.mkdirSync(at(step.path), options) : fsp.mkdir(at(step.path), options);
    }
    case "read":
      return step.sync ? fs.readFileSync(at(step.path)) : fsp.readFile(at(step.path));
    case "list":
      return [...fs.readdirSync(at(step.path))].sort().map((name) => {
        const stats = fs.statSync(at(step.path ? `${step.path}/${name}` : name));
        return `${name} ${stats.isDirectory() ? "folder" : stats.size}`;
      });
    default:
      return undefined;
  }
}

const isAsync = (step: Step) => step.kind === "append" || ("sync" in step && !step.sync);

type NodeRun = { steps: Step[]; outcomes: Outcome[]; after: Tree[] };

/** Makes up a sequence for `seed`, running each call on Node in `dir` (made empty first) as it goes. */
async function onNode(files: FileModules, dir: string, seed: number): Promise<NodeRun> {
  const { fs } = files;
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const random = mulberry32(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const kindOf = (path: string) => {
    const stats = fs.statSync(path ? join(dir, ...path.split("/")) : dir, { throwIfNoEntry: false });
    return stats ? (stats.isDirectory() ? "folder" : "file") : null;
  };
  const inFolder = (path: string) => kindOf(parentOf(path)) === "folder";
  const emptyFolder = (path: string) => fs.readdirSync(join(dir, ...path.split("/"))).length === 0;
  let written = 0;
  const text = () => (random() < 0.15 ? "" : `v${(written += 1)}${"-".repeat(Math.floor(random() * 4))}`);
  const sync = () => random() < 0.5;

  /** One step of `kind` whose answer is the same on every POSIX system, or null when none fits now. */
  const stepOf = (kind: string): Step | null => {
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const path = pick(NAMES);
      const other = pick(NAMES);
      switch (kind) {
        case "write":
          if (inFolder(path) && kindOf(path) !== "folder") return { kind, path, text: text(), sync: sync() };
          break;
        case "append":
          if (inFolder(path) && kindOf(path) !== "folder") return { kind, path, text: text() };
          break;
        case "rename": {
          const from = kindOf(path);
          const to = kindOf(other);
          if (!from && inFolder(path) && inFolder(other) && random() < 0.2)
            return { kind, from: path, to: other, sync: sync() };
          if (!from || path === other || !inFolder(other) || other.startsWith(`${path}/`)) break;
          if (!to || (to === from && (from === "file" || emptyFolder(other)))) {
            return { kind, from: path, to: other, sync: sync() };
          }
          break;
        }
        case "copy":
          if (path !== other && kindOf(path) === "file" && inFolder(other) && kindOf(other) !== "folder") {
            return { kind, from: path, to: other, sync: sync() };
          }
          break;
        case "rm": {
          const at = kindOf(path);
          if (at)
            return { kind, path, recursive: at === "folder" || random() < 0.5, force: random() < 0.5, sync: sync() };
          if (inFolder(path)) {
            const isSync = sync();
            return { kind, path, recursive: false, force: !isSync || random() < 0.5, sync: isSync };
          }
          break;
        }
        case "mkdir": {
          const at = kindOf(path);
          if (at === "folder") return { kind, path, recursive: random() < 0.5, sync: sync() };
          if (at) break;
          if (inFolder(path)) return { kind, path, recursive: random() < 0.5, sync: sync() };
          if (kindOf(parentOf(path)) === null && inFolder(parentOf(path)))
            return { kind, path, recursive: true, sync: sync() };
          break;
        }
        case "read":
          if (kindOf(path) || inFolder(path)) return { kind, path, sync: sync() };
          break;
        case "list":
          if (random() < 0.3) return { kind, path: "" };
          if (kindOf(path) === "folder") return { kind, path };
          break;
        case "lease":
          return { kind, paths: [path, ...(random() < 0.5 ? [other] : [])] };
        default:
          return { kind } as Step;
      }
    }
    return null;
  };
  const weights: Array<[string, number]> = [
    ["write", 12],
    ["append", 5],
    ["rename", 12],
    ["copy", 7],
    ["rm", 8],
    ["mkdir", 7],
    ["read", 9],
    ["list", 2],
    ["lease", 6],
    ["release", 3],
    ["settle", 3],
    ["flush", 3],
  ];
  const total = weights.reduce((sum, [, weight]) => sum + weight, 0);
  const steps: Step[] = [];
  const outcomes: Outcome[] = [];
  const after: Tree[] = [];
  // Every sequence starts with a folder holding a file, and a file beside it.
  const start: Step[] = [
    { kind: "mkdir", path: "d", recursive: false, sync: true },
    { kind: "write", path: "d/a", text: "start-da", sync: true },
    { kind: "write", path: "a", text: "start-a", sync: true },
  ];
  const length = 6 + Math.floor(random() * 10);
  while (steps.length < start.length + length) {
    let step: Step | null = start[steps.length] ?? null;
    if (!step) {
      let roll = random() * total;
      const [kind] = weights.find(([, weight]) => (roll -= weight) < 0) ?? weights[0]!;
      step = stepOf(kind);
      if (!step) continue;
    }
    steps.push(step);
    try {
      outcomes.push(outcomeOf(await call(step, files, dir), dir));
    } catch (error) {
      outcomes.push(errorOutcome(error));
    }
    after.push(treeOf(fs, dir));
  }
  return { steps, outcomes, after };
}

type PhoneRunOptions = {
  phone: PhoneFiles;
  backend: MemoryBackend;
  /** The sequence's folder, inside the phone's data folder, and its path in the backend. */
  root: string;
  prefix: string;
  steps: Step[];
  /** Node's run, which a run without refusals must match. */
  expected?: NodeRun;
  /** Refuses backend calls at random, from this seed. */
  refuseSeed?: number;
};

/** Runs `steps` on the phone and checks what it shows, after every flush, against the backend (and Node). */
async function onPhone(options: PhoneRunOptions) {
  const { phone, backend, root, prefix, steps, expected } = options;
  const { fs, fsp, deviceFiles } = phone;
  fs.mkdirSync(root);
  await deviceFiles.flushDeviceFiles();
  const refusals = options.refuseSeed === undefined ? null : mulberry32(options.refuseSeed);
  let readsRefused = false;
  let listsAnswer = false;
  let refusedCalls = 0;
  backend.refuse = refusals
    ? (what) => {
        if (what === "list") return !listsAnswer && refusals() < 0.5;
        if (!what.includes(` ${prefix}/`) && !what.endsWith(` ${prefix}`)) return false;
        const refused = refusals() < (what.startsWith("read ") ? 0.1 : 0.2);
        if (refused) refusedCalls += 1;
        if (refused && what.startsWith("read ")) readsRefused = true;
        return refused;
      }
    : null;
  backend.refuseAfter = refusals
    ? (what) => {
        if (!what.includes(` ${prefix}/`) || what.startsWith("read")) return false;
        const refused = refusals() < 0.1;
        if (refused) refusedCalls += 1;
        return refused;
      }
    : null;
  const leases: Array<{ release(): void; paths: string[] }> = [];
  const outcomes: Outcome[] = steps.map((step) =>
    "path" in step || "from" in step ? "pending" : { value: "undefined" },
  );
  const pending: Array<Promise<unknown>> = [];
  const at = (path: string) => (path ? `${root}/${path}` : root);

  /**
   * After a flush: the layer shows the backend's names and sizes, and every readable file reads the backend's bytes. A
   * backend that refused to say what a refused change left says so now: the next request's lease asks its list again.
   */
  const matchesStorage = async (when: string) => {
    listsAnswer = true;
    (await deviceFiles.makeReadable([])).release();
    listsAnswer = false;
    assert.deepEqual(sorted(treeOf(fs, root)), sorted(storedTree(backend, prefix)), `names and sizes ${when}`);
    for (const lease of leases) {
      for (const path of lease.paths) {
        const stored = backend.files.get(`${prefix}/${path}`);
        if (!stored) continue;
        try {
          assert.equal(
            Buffer.from(fs.readFileSync(at(path))).toString("utf8"),
            Buffer.from(stored).toString("utf8"),
            `${path} ${when}`,
          );
        } catch (error) {
          // A read the backend refused is that file's answer until it is read again, as Node's read of a damaged file.
          if (!(readsRefused && (error as { code?: string }).code === "EIO")) throw error;
        }
      }
    }
  };

  for (const [index, step] of steps.entries()) {
    if (step.kind === "lease") {
      const paths = step.paths;
      const lease = await deviceFiles.makeReadable(paths.map(at));
      leases.push({ release: () => lease.release(), paths });
    } else if (step.kind === "release") {
      leases.shift()?.release();
    } else if (step.kind === "settle") {
      await Promise.allSettled(pending);
    } else if (step.kind === "flush") {
      await Promise.allSettled(pending);
      const flushed = await deviceFiles.flushDeviceFiles().then(
        () => null,
        (error: unknown) => error,
      );
      if (expected) assert.equal(flushed, null, "a flush with nothing refused resolves");
      await matchesStorage(`after the flush at step ${index}`);
      if (expected)
        assert.deepEqual(
          sorted(storedTree(backend, prefix)),
          sorted(expected.after[index]!),
          `the backend at step ${index}`,
        );
    } else if (isAsync(step)) {
      let promise: Promise<unknown>;
      try {
        promise = Promise.resolve(call(step, phone, root) as Promise<unknown>);
      } catch (error) {
        promise = Promise.reject(error);
      }
      pending.push(
        promise.then(
          (value) => (outcomes[index] = outcomeOf(value, root)),
          (error: unknown) => (outcomes[index] = errorOutcome(error)),
        ),
      );
      // Node's appendFile opens the file before it writes, so its stand-in adds after the caller's synchronous calls.
      await ticks(3);
    } else {
      try {
        outcomes[index] = outcomeOf(call(step, phone, root), root);
      } catch (error) {
        outcomes[index] = errorOutcome(error);
      }
    }
    if (expected) {
      // As each call is made, the layer shows what Node's disk holds after it, and a synchronous call answers as there.
      assert.deepEqual(sorted(treeOf(fs, root)), sorted(expected.after[index]!), `the files after step ${index}`);
      if (!isAsync(step) && outcomes[index] !== "not ready") {
        assert.deepEqual(outcomes[index], expected.outcomes[index], `step ${index}`);
      }
    }
  }
  await Promise.allSettled(pending);
  const flushed = await deviceFiles.flushDeviceFiles().then(
    () => null,
    (error: unknown) => error,
  );
  await matchesStorage("at the end");
  if (expected) {
    assert.equal(flushed, null, "the last flush resolves");
    for (const [index, step] of steps.entries()) {
      if (isAsync(step)) assert.deepEqual(outcomes[index], expected.outcomes[index], `step ${index}, when it settled`);
    }
  }
  backend.refuse = null;
  backend.refuseAfter = null;
  // Every file reads what the backend holds, through a lease and asynchronously, and a read error does not outlast a
  // read that worked.
  const files = Object.entries(storedTree(backend, prefix)).flatMap(([path, size]) =>
    size === "folder" ? [] : [path],
  );
  const all = await deviceFiles.makeReadable(files.map(at));
  for (const path of files) {
    const stored = Buffer.from(backend.files.get(`${prefix}/${path}`)!).toString("utf8");
    assert.equal(Buffer.from(await fsp.readFile(at(path))).toString("utf8"), stored, `${path} read asynchronously`);
    assert.equal(Buffer.from(fs.readFileSync(at(path))).toString("utf8"), stored, `${path} read through a lease`);
  }
  all.release();
  for (const lease of leases.splice(0)) lease.release();
  fs.rmSync(root, { recursive: true, force: true });
  await deviceFiles.flushDeviceFiles();
  assert.equal(deviceFiles.deviceFileStats().readableBytes, 0, "no bytes are held once every lease is let go");
  return refusedCalls;
}

/** DEVICE_FILES_SEEDS as a list of seeds ("7" or "100-200"), or the fixed list CI runs. */
export function seedsToRun(fixedCount: number): number[] {
  const asked = process.env.DEVICE_FILES_SEEDS ?? `1-${fixedCount}`;
  const [, from, to = from] = /^(\d+)(?:-(\d+))?$/u.exec(asked.trim()) ?? [];
  // A setting that names no seed would run none and pass.
  if (from === undefined || Number(to) < Number(from)) {
    throw new Error(`DEVICE_FILES_SEEDS must be a seed or a range such as 100-200, not "${asked}"`);
  }
  return Array.from({ length: Number(to) - Number(from) + 1 }, (_, index) => Number(from) + index);
}

/**
 * Runs each seed's sequence on Node under `nodeRoot` and on `phone` under `phoneRoot`, without refusals (compared with
 * Node unless `withNode` is false) and with them. Throws with the seed of the first sequence that fails.
 */
export async function runRandomSequences(options: {
  phone: PhoneFiles;
  backend: MemoryBackend;
  node: FileModules;
  nodeRoot: string;
  phoneRoot: string;
  seeds: number[];
  withNode: boolean;
}): Promise<{ sequences: number; calls: number; refusedCalls: number }> {
  const { phone, backend, node, nodeRoot, phoneRoot, seeds, withNode } = options;
  let calls = 0;
  let refusedCalls = 0;
  for (const seed of seeds) {
    let run = "on Node";
    let steps: Step[] = [];
    try {
      const made = await onNode(node, nodeRoot, seed);
      steps = made.steps;
      calls += made.steps.length;
      backend.answerAtOnce = mulberry32(seed ^ 0x5bd1e995)() < 0.3;
      if (withNode) {
        run = "on the phone, compared with Node";
        await onPhone({
          phone,
          backend,
          root: `${phoneRoot}/s${seed}`,
          prefix: `s${seed}`,
          steps: made.steps,
          expected: made,
        });
      }
      run = "on the phone, with refusals";
      refusedCalls += await onPhone({
        phone,
        backend,
        root: `${phoneRoot}/r${seed}`,
        prefix: `r${seed}`,
        steps: made.steps,
        refuseSeed: seed * 7919,
      });
      backend.calls.length = 0;
    } catch (error) {
      backend.refuse = null;
      backend.refuseAfter = null;
      const calls = steps.map((step, index) => `  ${index}: ${JSON.stringify(step)}`).join("\n");
      throw new Error(`random sequence ${seed} failed ${run} (DEVICE_FILES_SEEDS=${seed} runs it alone):\n${calls}`, {
        cause: error,
      });
    }
  }
  backend.calls.length = 0;
  return { sequences: seeds.length, calls, refusedCalls };
}
