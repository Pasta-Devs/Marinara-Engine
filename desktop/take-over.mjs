// @ts-check
// The installed app's first run (#11270, desktop/README.md "First run"): it can bring the data and the settings of a
// Marinara Engine already on this computer into its own data folder. Nothing here writes to, moves or deletes anything of
// the old install. It reads the old data folder and its .env, copies into a folder beside the app's data folder, checks
// every file as it goes, and one rename puts the whole copy in place. A copy that fails, is cancelled or is cut off by a
// crash or a power loss leaves that folder behind, never a half copy in the app's data folder, and the next first-run
// check removes it. The app's own data folder (its log and settings) is set aside until the copy is in place. This file
// has no Electron imports: main.mjs asks the questions, shows the progress and has the words, and maps each refusal's
// reason to them. Moving the app's own data folder later (move-data.mjs) uses the same checked copy.
import { createHash } from "node:crypto";
import {
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
} from "node:fs";
import { copyFile, lstat, mkdir, open, readdir, rm, stat, statfs, utimes, writeFile } from "node:fs/promises";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { isIP } from "node:net";
import { rootCertificates } from "node:tls";
import { uptime } from "node:os";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { parseEnv } from "node:util";

/**
 * @typedef {object} OldInstall
 * @property {string | null} root The checkout: a git install, or the Windows installer's folder.
 * @property {string} dataDir
 * @property {string} storageDir The store's folder: FILE_STORAGE_DIR, else storage in the data folder.
 * @property {string | null} envFile
 * @property {Record<string, string>} settings What that .env sets.
 * @property {string} rootBase Where a relative TLS or import path starts: the checkout, else the .env's folder.
 * @property {string} serverBase Where a relative data folder or program starts: the checkout's server folder.
 *
 * @typedef {{ from: string, to: string, size: number, mtimeMs: number, mode: number, hashed: boolean }} PlannedFile
 * @typedef {object} CopyPlan
 * @property {{ to: string, mode: number }[]} folders Parents before their contents.
 * @property {PlannedFile[]} files
 * @property {string[]} links Left out: a link is never followed, out of the data folder or into it.
 * @property {string[]} others Sockets, pipes and devices, which hold no data.
 * @property {number} bytes
 *
 * @typedef {{ reason: "unreadable", detail: string }
 *   | { reason: "no-data", folder: string }
 *   | { reason: "own-format-unknown" }
 *   | { reason: "newer-format", found: number, known: number }
 *   | { reason: "overlap", folder: string }
 *   | { reason: "running", folder: string, address: string | null }
 *   | { reason: "no-room", needed: number, free: number }
 *   | { reason: "room-unknown", detail: string }} Refusal
 *
 * @typedef {{ old: OldInstall, plan: CopyPlan, keyFound: boolean }} Prepared
 * @typedef {{ brought: string[], leftOut: string[], stillInOld: string[] }} SettingsBrought
 */

/** A failure that main.mjs explains in its own words: which check, and the file it concerns. */
export class TakeOverError extends Error {
  /**
   * @param {"changed" | "different" | "started" | "app-has-data" | "env-is-link" | "env-line-kept" | "other-drive"} reason
   * @param {string} [path]
   * @param {string} [keys] The settings it concerns.
   */
  constructor(reason, path = "", keys = "") {
    super([reason, path, keys].filter(Boolean).join(": "));
    this.name = "TakeOverError";
    this.reason = reason;
    this.path = path;
    this.keys = keys;
  }
}

/** What the app itself puts in its data folder before it holds any Engine data: its log and its settings. */
export const APP_OWN = new Set(["logs", ".env", ".env.timeouts.json"]);
/** A link the server makes itself: a package folder's node_modules. */
export const SERVER_LINK = /^capability-packages\/(?:[^/]+\/)?node_modules$/u;
/** Files copied at once: enough to keep a disk busy with many small files, few enough to stay light. */
const COPIES_AT_ONCE = 8;
/** The size of each read: a file goes through its copy's buffer a piece at a time and is never held whole in memory. */
const CHUNK_BYTES = 1024 * 1024;
const MIB = 1024 * 1024;

/**
 * Whether the app's data folder holds Engine data, anything but its own log and settings: one look at the folder, the
 * whole cost of the first-run check on a normal start. A folder that cannot be read counts as holding data, so the
 * server starts and reports it.
 * @param {string} dataDir
 */
export function holdsEngineData(dataDir) {
  try {
    return readdirSync(dataDir).some((name) => !APP_OWN.has(name));
  } catch (error) {
    return /** @type {NodeJS.ErrnoException} */ (error).code !== "ENOENT";
  }
}

/** The folder beside the app's data folder that a copy goes into until it is whole and checked. @param {string} dataDir */
export const copyFolderOf = (dataDir) => `${dataDir}.incoming`;
/**
 * Where putCopyInPlace keeps the app's data folder, its log and settings only, until the copy is in place.
 * @param {string} dataDir
 */
const previousFolderOf = (dataDir) => `${dataDir}.previous`;

/**
 * Removes what an earlier copy left beside the app's data folder (a crash, a power loss or the app killed while it
 * copied), and puts back the app's settings that putCopyInPlace had set aside when one stopped it between its two
 * renames. Returns whether there was a copy.
 * @param {string} dataDir
 */
export function removeLeftoverCopy(dataDir) {
  const previous = previousFolderOf(dataDir);
  if (existsSync(previous) && !holdsEngineData(previous)) {
    mkdirSync(dataDir, { recursive: true });
    for (const name of [".env", ".env.timeouts.json"]) {
      const from = join(previous, name);
      if (existsSync(from) && !existsSync(join(dataDir, name))) renameSync(from, join(dataDir, name));
    }
    // What is left is that start's log: the app has begun a new one in the data folder.
    rmSync(previous, { recursive: true, force: true, maxRetries: 10 });
  }
  const folder = copyFolderOf(dataDir);
  if (!existsSync(folder)) return false;
  rmSync(folder, { recursive: true, force: true, maxRetries: 10 });
  return true;
}

/** @param {string} path */
function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

/**
 * A .env's settings. A file that is there but cannot be read is an error: it may hold the encryption key.
 * @param {string} envFile
 * @returns {Record<string, string>}
 */
function readSettings(envFile) {
  return /** @type {Record<string, string>} */ (parseEnv(readFileSync(envFile, "utf8")));
}

/**
 * The first of these settings that is set, trimmed, as the server reads them; empty counts as unset.
 * @param {Record<string, string>} settings
 * @param {string[]} keys
 */
function setting(settings, ...keys) {
  for (const key of keys) {
    if (settings[key] !== undefined) return settings[key].trim() || null;
  }
  return null;
}

/** A checkout: its server package is Marinara Engine's (start.bat and start.sh run from here). @param {string} folder */
const isCheckout = (folder) =>
  readJson(join(folder, "packages", "server", "package.json"))?.name === "@marinara-engine/server";

/**
 * The storage format a store says it has, read the way the launchers' downgrade guard reads it
 * (checkTargetStorageFormat in scripts/protect-launcher-data.mjs): the version in manifest.json, else in the
 * manifest.json.bak a crash can leave. The manifest is what marks an Engine's data: null means there is none.
 * @param {string} storageDir
 * @returns {number | null}
 */
export function storageFormat(storageDir) {
  for (const name of ["manifest.json", "manifest.json.bak"]) {
    const version = readJson(join(storageDir, name))?.version;
    if (typeof version === "number") return version;
  }
  return null;
}

/**
 * The install the person chose. A checkout (a git install or the Windows installer's folder) keeps its settings in its
 * root .env, whose DATA_DIR names its data folder, relative to its server folder as there; without one the data is in
 * packages/server/data, or in data at its root for older Windows installs. A data folder is taken as it is, with the
 * settings of the checkout it belongs to, or else of a .env inside it. FILE_STORAGE_DIR moves the store.
 * @param {string} picked
 * @returns {OldInstall}
 */
export function findOldInstall(picked) {
  const folder = resolve(picked);
  if (isCheckout(folder)) return fromCheckout(folder);
  for (let up = dirname(folder), level = 0; level < 3 && up !== dirname(up); level++, up = dirname(up)) {
    if (!isCheckout(up)) continue;
    const install = fromCheckout(up);
    if (comparable(install.dataDir) === comparable(folder)) return install;
  }
  const envFile = existsSync(join(folder, ".env")) ? join(folder, ".env") : null;
  const settings = envFile ? readSettings(envFile) : {};
  const storage = setting(settings, "FILE_STORAGE_DIR", "MARINARA_FILE_STORAGE_DIR");
  return {
    root: null,
    dataDir: folder,
    storageDir: storage ? resolve(folder, storage) : join(folder, "storage"),
    envFile,
    settings,
    rootBase: folder,
    serverBase: folder,
  };
}

/** @param {string} root @returns {OldInstall} */
function fromCheckout(root) {
  const envFile = join(root, ".env");
  const settings = existsSync(envFile) ? readSettings(envFile) : {};
  const serverBase = join(root, "packages", "server");
  const named = setting(settings, "DATA_DIR");
  const storage = setting(settings, "FILE_STORAGE_DIR", "MARINARA_FILE_STORAGE_DIR");
  const candidates = [join(serverBase, "data"), join(root, "data")];
  const dataDir = named
    ? resolve(serverBase, named)
    : ((storage ? null : candidates.find((candidate) => storageFormat(join(candidate, "storage")) !== null)) ??
      candidates[0]);
  return {
    root,
    dataDir,
    storageDir: storage ? resolve(serverBase, storage) : join(dataDir, "storage"),
    envFile: existsSync(envFile) ? envFile : null,
    settings,
    rootBase: root,
    serverBase,
  };
}

/** A path with its links resolved as far as it exists. @param {string} path */
export function withLinksResolved(path) {
  const rest = [];
  let at = resolve(path);
  for (;;) {
    try {
      return join(realpathSync.native(at), ...rest.reverse());
    } catch {
      const parent = dirname(at);
      if (parent === at) return resolve(path);
      rest.push(basename(at));
      at = parent;
    }
  }
}

/** Windows and macOS compare names without case, as their disks usually do. @param {string} path */
export const withoutCase = (path) =>
  process.platform === "win32" || process.platform === "darwin" ? path.toLowerCase() : path;

/** A path for comparing two folders. @param {string} path */
const comparable = (path) => withoutCase(withLinksResolved(path));

/** Whether `inner` is `outer` or inside it, by path alone. @param {string} inner @param {string} outer */
export function isInside(inner, outer) {
  const prefix = outer.endsWith(sep) ? outer : `${outer}${sep}`;
  return inner === outer || inner.startsWith(prefix);
}

/** Whether two folders are the same, or one is inside the other, with links resolved. @param {string} a @param {string} b */
export function overlap(a, b) {
  const [x, y] = [comparable(a), comparable(b)];
  return isInside(x, y) || isInside(y, x);
}

/**
 * Whether the old Engine is running, with the address it answers on when that is how it showed. Two signs:
 * - The store's writer lease (packages/server/src/platform/writer-lease.ts), which a server holds while it has the store
 *   open and removes when it stops. It is live when its process runs and it was taken since this computer started:
 *   one from before then is a crash's leftover, whatever process has that number now. Leases came with storage format 4.
 * - Something answering as an Engine on the address in its settings, for an Engine from before leases.
 * @param {OldInstall} old
 * @returns {Promise<{ address: string | null } | null>}
 */
export async function oldEngineRunning(old) {
  if (holdsLease(old)) return { address: null };
  const address = engineAddress(old.settings);
  return (await answersAsEngine(address, ownCertificate(old))) ? { address } : null;
}

/** What a store's writer lease says about the server that took it, or null. @param {string} storageDir */
export const leaseOwner = (storageDir) => leaseRecord(join(storageDir, ".writer-lease"));
/** @param {string} lease */
export const leaseRecord = (lease) => readJson(join(lease, "owner.json"));

/** Whether a running server holds this store's writer lease. @param {{ storageDir: string }} store */
export function holdsLease({ storageDir }) {
  const owner = leaseOwner(storageDir);
  if (!owner || !Number.isSafeInteger(owner.pid) || /** @type {number} */ (owner.pid) <= 0) return false;
  const bootedAt = Date.now() - uptime() * 1000;
  if (typeof owner.acquiredAt === "string" && Date.parse(owner.acquiredAt) < bootedAt) return false;
  try {
    return process.kill(/** @type {number} */ (owner.pid), 0);
  } catch (error) {
    return /** @type {NodeJS.ErrnoException} */ (error).code === "EPERM";
  }
}

/**
 * The address the old Engine's settings give it, on this computer: HOST, PORT and TLS as its server reads them, with
 * an every-address HOST reached on loopback, as the launchers open it.
 * @param {Record<string, string>} settings
 */
function engineAddress(settings) {
  const host = setting(settings, "HOST");
  const reach = !host || host === "0.0.0.0" || host === "::" ? "127.0.0.1" : host;
  const port = Number.parseInt(setting(settings, "PORT") ?? "", 10) || 7860;
  const tls = setting(settings, "SSL_CERT") && setting(settings, "SSL_KEY");
  return `${tls ? "https" : "http"}://${isIP(reach) === 6 ? `[${reach}]` : reach}:${port}`;
}

/**
 * The certificate the old install serves with TLS (SSL_CERT, from the folder its server reads it from), or null.
 * @param {OldInstall} old
 */
function ownCertificate(old) {
  const file = setting(old.settings, "SSL_CERT");
  try {
    return file && setting(old.settings, "SSL_KEY") ? readFileSync(resolve(old.rootBase, file)) : null;
  } catch {
    return null;
  }
}

/**
 * Whether an Engine answers its health check here, within a second and a half. With TLS, the old install's own
 * certificate is trusted beside the system's, under whatever name it was made for: a server that holds its key is that
 * Engine.
 * @param {string} address
 * @param {Buffer | null} certificate
 * @returns {Promise<boolean>}
 */
function answersAsEngine(address, certificate) {
  return new Promise((done) => {
    const url = new URL("/api/health", address);
    const send = url.protocol === "https:" ? httpsRequest : httpRequest;
    const trust = certificate ? { ca: [...rootCertificates, certificate], checkServerIdentity: () => undefined } : {};
    const ask = send(url, { timeout: 1500, ...trust }, (response) => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => {
        body += chunk;
        if (body.length > 65_536) ask.destroy();
      });
      response.on("end", () => {
        try {
          done(["ok", "restarting"].includes(JSON.parse(body)?.status));
        } catch {
          done(false);
        }
      });
      response.on("error", () => done(false));
    });
    ask.on("timeout", () => ask.destroy());
    ask.on("error", () => done(false));
    ask.end();
  });
}

/**
 * Everything the copy takes, by walking the old data folder without following a link. Left out: the store's writer
 * lease, the package runtime copies and the packages' links to the server's node_modules (runtime state, which the
 * server makes again), the names the app keeps for itself at the folder's top (a .env and its saved timeouts, whose
 * settings come from the old install's own .env by the rule in settingsFor, and logs, where the app's own log goes),
 * links, and sockets, pipes and devices. A store outside the data folder (FILE_STORAGE_DIR) becomes the copy's
 * storage folder.
 * @param {OldInstall} old
 * @returns {Promise<CopyPlan>}
 */
export async function planCopy(old) {
  /** @type {CopyPlan} */
  const plan = { folders: [], files: [], links: [], others: [], bytes: 0 };
  const storageInside = resolve(old.storageDir) === resolve(old.dataDir, "storage");
  const runtime = ["capability-runtime-snapshots", "storage/.writer-lease"];
  await walk(old.dataDir, "", plan, (to, from) =>
    APP_OWN.has(to) || runtime.includes(to)
      ? true
      : !storageInside && (to === "storage" || isInside(from, resolve(old.storageDir))),
  );
  if (!storageInside) {
    plan.folders.push({ to: "storage", mode: (await lstat(old.storageDir)).mode });
    await walk(old.storageDir, "storage", plan, (to, from) => to === "storage/.writer-lease" || from === old.dataDir);
  }
  return plan;
}

/**
 * @param {string} from
 * @param {string} to The same place in the copy, with "/" between its parts.
 * @param {CopyPlan} plan
 * @param {(to: string, from: string) => boolean} skip
 */
export async function walk(from, to, plan, skip) {
  for (const entry of await readdir(from, { withFileTypes: true })) {
    const source = join(from, entry.name);
    const target = to ? `${to}/${entry.name}` : entry.name;
    if (skip(target, source)) continue;
    const stats = await lstat(source);
    // The server links a package folder's node_modules to its own and makes the link again when it is missing
    // (linkCapabilityPackageDependencies in packages/server/src/platform/capability-native-dependencies.service.ts),
    // so that one is left out without a word.
    if (stats.isSymbolicLink() && SERVER_LINK.test(target)) continue;
    if (stats.isSymbolicLink()) plan.links.push(target);
    else if (stats.isDirectory()) {
      plan.folders.push({ to: target, mode: stats.mode });
      await walk(source, target, plan, skip);
    } else if (stats.isFile()) {
      // The store's own files and those at the data folder's top (its key and login files) are hashed.
      const hashed = target.startsWith("storage/") || !target.includes("/");
      plan.files.push({ from: source, to: target, size: stats.size, mtimeMs: stats.mtimeMs, mode: stats.mode, hashed });
      plan.bytes += stats.size;
    } else plan.others.push(target);
  }
}

/** Free space on the disk that holds this folder. @param {string} folder */
export async function freeSpace(folder) {
  const disk = await statfs(folder);
  return Number(disk.bavail) * Number(disk.bsize);
}

/** The free space a copy of this size needs: the copy and a tenth more, at least 512 MiB more. @param {number} bytes */
export const roomNeeded = (bytes) => bytes + Math.max(512 * MIB, Math.ceil(bytes / 10));

/**
 * Runs every check before anything is copied, in the order a person can fix them, and plans the copy.
 * @param {string} picked the folder the person chose
 * @param {{ appDataDir: string, appRoot: string }} app the app's data folder, and the folder that holds the Engine
 * @returns {Promise<Prepared | { refusal: Refusal }>}
 */
export async function prepare(picked, { appDataDir, appRoot }) {
  /** @type {OldInstall} */
  let old;
  try {
    old = findOldInstall(picked);
  } catch (error) {
    return { refusal: { reason: "unreadable", detail: String(/** @type {Error} */ (error).message ?? error) } };
  }
  // First, because a server that has not saved yet has written no manifest.
  if (holdsLease(old)) return { refusal: { reason: "running", folder: old.dataDir, address: null } };
  const found = storageFormat(old.storageDir);
  if (found === null) return { refusal: { reason: "no-data", folder: old.dataDir } };
  const known = readJson(join(appRoot, "storage-format.json"))?.storageFormat;
  if (typeof known !== "number") return { refusal: { reason: "own-format-unknown" } };
  // A newer store would be damaged by this app's server. An older one is fine: the server brings it up to date when
  // it opens it, in the copy.
  if (found > known) return { refusal: { reason: "newer-format", found, known } };
  for (const folder of [old.dataDir, old.storageDir]) {
    if ([appDataDir, copyFolderOf(appDataDir), previousFolderOf(appDataDir)].some((app) => overlap(folder, app))) {
      return { refusal: { reason: "overlap", folder } };
    }
  }
  const running = await oldEngineRunning(old);
  if (running) return { refusal: { reason: "running", folder: old.dataDir, address: running.address } };
  /** @type {CopyPlan} */
  let plan;
  try {
    plan = await planCopy(old);
  } catch (error) {
    return { refusal: { reason: "unreadable", detail: String(/** @type {Error} */ (error).message ?? error) } };
  }
  let free;
  try {
    free = await freeSpace(dirname(appDataDir));
  } catch (error) {
    return { refusal: { reason: "room-unknown", detail: String(/** @type {Error} */ (error).message ?? error) } };
  }
  const needed = roomNeeded(plan.bytes);
  if (free < needed) return { refusal: { reason: "no-room", needed, free } };
  const keyFound =
    plan.files.some((file) => file.to === ".encryption-key") || setting(old.settings, "ENCRYPTION_KEY") !== null;
  return { old, plan, keyFound };
}

/**
 * Copies the old data and settings into the folder beside the app's data folder and checks them, ready for
 * putCopyInPlace. Removes that folder again when anything fails or `signal` cancels it, and throws.
 * @param {Prepared} prepared
 * @param {{ appDataDir: string, signal: AbortSignal, onProgress?: (copied: { bytes: number, files: number }) => void }} options
 * @returns {Promise<SettingsBrought>}
 */
export async function copyOldInstall({ old, plan }, { appDataDir, signal, onProgress }) {
  const staging = copyFolderOf(appDataDir);
  try {
    await rm(staging, { recursive: true, force: true, maxRetries: 10 });
    await mkdir(staging, { mode: 0o700 });
    await copyPlanned(plan, staging, signal, onProgress);
    let ownEnv = "";
    try {
      ownEnv = readFileSync(join(appDataDir, ".env"), "utf8");
    } catch (error) {
      // The app has no .env yet. Any other failure stops the copy: the app's .env is replaced by the merged one.
      if (/** @type {NodeJS.ErrnoException} */ (error).code !== "ENOENT") throw error;
    }
    const { text, ...brought } = settingsFor(old, appDataDir, ownEnv);
    if (text) await writeFile(join(staging, ".env"), text, { mode: 0o600 });
    const timeouts = old.envFile ? `${old.envFile}.timeouts.json` : null;
    const ownTimeouts = join(appDataDir, ".env.timeouts.json");
    if (existsSync(ownTimeouts)) await copyFile(ownTimeouts, join(staging, ".env.timeouts.json"));
    else if (timeouts && existsSync(timeouts)) await copyFile(timeouts, join(staging, ".env.timeouts.json"));
    const settings = [".env", ".env.timeouts.json"].filter((name) => existsSync(join(staging, name)));
    await syncCopy(plan, staging, settings, signal);
    // A last look before the copy goes in place: an Engine started during the copy may have written after its files
    // were copied.
    if (await oldEngineRunning(old)) throw new TakeOverError("started");
    // A cancel during the syncs or that last look still counts: the copy goes in place only when nothing cancelled it.
    signal.throwIfAborted();
    return brought;
  } catch (error) {
    await rm(staging, { recursive: true, force: true, maxRetries: 10 }).catch(() => undefined);
    throw error;
  }
}

/**
 * Copies a plan's folders and files into `staging`, an empty folder, and checks each file (copyFileChecked).
 * @param {CopyPlan} plan
 * @param {string} staging
 * @param {AbortSignal} signal
 * @param {(copied: { bytes: number, files: number }) => void} [onProgress]
 */
export async function copyPlanned(plan, staging, signal, onProgress) {
  for (const folder of plan.folders) {
    await mkdir(join(staging, ...folder.to.split("/")), { mode: (folder.mode & 0o777) | 0o700 });
  }
  let bytes = 0;
  let files = 0;
  await eachAtOnce(plan.files, signal, async (file, buffer, stop) => {
    await copyFileChecked(file, staging, buffer, stop, (count) => {
      bytes += count;
      onProgress?.({ bytes, files });
    });
    files++;
  });
  onProgress?.({ bytes, files });
}

/**
 * Every file and folder of the copy reaches the disk before the rename puts it in place, so a power loss cannot leave a
 * half copy there. One pass at the end: the first files' syncs write most of what waits, which makes the rest cheap
 * (19,130 files in 0.3 s on an Apple SSD, where a sync as each file closed took 23 s).
 * @param {CopyPlan} plan
 * @param {string} staging
 * @param {string[]} others files at the copy's top that the plan does not list
 * @param {AbortSignal} signal
 */
export async function syncCopy(plan, staging, others, signal) {
  await eachAtOnce([...plan.files.map((file) => file.to), ...others], signal, (to) => syncToDisk(join(staging, to)));
  if (process.platform === "win32") return;
  for (const folder of ["", ...plan.folders.map(({ to }) => to)]) await syncToDisk(join(staging, folder), "r");
}

/**
 * Runs `action` on every item, COPIES_AT_ONCE at a time, each with a buffer of its own. Stops at the first failure or
 * when `signal` cancels, and throws that.
 * @template T
 * @param {T[]} items
 * @param {AbortSignal} signal
 * @param {(item: T, buffer: Buffer, signal: AbortSignal) => Promise<void>} action
 */
async function eachAtOnce(items, signal, action) {
  const stop = new AbortController();
  const cancel = () => stop.abort(signal.reason);
  signal.addEventListener("abort", cancel, { once: true });
  let next = 0;
  /** @type {unknown} */
  let failure;
  const worker = async () => {
    const buffer = Buffer.allocUnsafe(CHUNK_BYTES);
    while (!stop.signal.aborted && next < items.length) {
      try {
        await action(items[next++], buffer, stop.signal);
      } catch (error) {
        failure ??= error;
        stop.abort(error);
      }
    }
  };
  try {
    await Promise.all(Array.from({ length: COPIES_AT_ONCE }, worker));
  } finally {
    signal.removeEventListener("abort", cancel);
  }
  signal.throwIfAborted();
  if (failure !== undefined) throw failure;
}

/**
 * Copies one file into the copy through `buffer`, a piece at a time, and checks it: its size for every file, and a
 * SHA-256 of the copy read back against the bytes read for the store's own files and those at the data folder's top.
 * The original must not have changed while it was read, or an Engine may be writing to it.
 * @param {PlannedFile} file
 * @param {string} staging
 * @param {Buffer} buffer
 * @param {AbortSignal} signal
 * @param {(count: number) => void} counted
 */
async function copyFileChecked(file, staging, buffer, signal, counted) {
  const target = join(staging, ...file.to.split("/"));
  const hash = file.hashed ? createHash("sha256") : null;
  let written = 0;
  const source = await open(file.from, "r");
  try {
    const copy = await open(target, "wx", (file.mode & 0o777) | 0o600);
    try {
      for (let read; (read = (await source.read(buffer, 0, buffer.length)).bytesRead) > 0;) {
        signal.throwIfAborted();
        for (let at = 0; at < read;) at += (await copy.write(buffer, at, read - at)).bytesWritten;
        hash?.update(buffer.subarray(0, read));
        written += read;
        counted(read);
      }
    } finally {
      await copy.close();
    }
  } finally {
    await source.close();
  }
  const now = await lstat(file.from);
  if (now.size !== file.size || now.mtimeMs !== file.mtimeMs) throw new TakeOverError("changed", file.to);
  if (written !== file.size || (await stat(target)).size !== file.size) throw new TakeOverError("different", file.to);
  if (hash && (await hashOf(target, buffer, signal)) !== hash.digest("hex"))
    throw new TakeOverError("different", file.to);
  await utimes(target, now.atime, now.mtime);
}

/** @param {string} path @param {Buffer} buffer @param {AbortSignal} signal */
async function hashOf(path, buffer, signal) {
  const hash = createHash("sha256");
  const file = await open(path, "r");
  try {
    for (let read; (read = (await file.read(buffer, 0, buffer.length)).bytesRead) > 0;) {
      signal.throwIfAborted();
      hash.update(buffer.subarray(0, read));
    }
  } finally {
    await file.close();
  }
  return hash.digest("hex");
}

/** Writes what the system still holds of a file or folder of the copy to the disk. @param {string} path */
async function syncToDisk(path, flags = "r+") {
  const handle = await open(path, flags);
  try {
    await handle.sync();
  } finally {
    await handle.close();
  }
}

/** Settings the app sets itself: where the data and the .env are, and how its server runs. */
const NOT_BROUGHT = new Set([
  "DATA_DIR",
  "FILE_STORAGE_DIR",
  "MARINARA_FILE_STORAGE_DIR",
  "MARINARA_ENV_FILE",
  "NODE_ENV",
]);
/** Files a checkout's server reads from the checkout's folder (resolveFromRepoRoot in platform/env.ts). */
export const FROM_ROOT = new Set([
  "SSL_CERT",
  "SSL_KEY",
  "MULTIPLAYER_SSL_CERT",
  "MULTIPLAYER_SSL_KEY",
  "IMPORT_ALLOWED_ROOTS",
]);
/** Programs, which a name without a folder finds on PATH. */
export const PROGRAMS = new Set([
  "FFMPEG_PATH",
  "FFMPEG_COMMAND",
  "BACKGROUNDREMOVER_COMMAND",
  "BACKGROUNDREMOVER_PYTHON",
]);
/** Programs and files the server or its helpers open from its working folder, a checkout's packages/server. */
export const FROM_SERVER = new Set([...PROGRAMS, "U2NET_PATH", "U2NETP_PATH", "MARINARA_ANDROID_SECRET_FILE"]);

/**
 * The app's .env after the takeover. Its own lines, if it has a .env already, stay first and win. Then every setting of
 * the old .env, except where the data and the .env are and NODE_ENV, which the app sets itself. A setting that names a
 * path is brought as an absolute path to the same file: a relative one is resolved from where the old install read it,
 * and one inside the old data folder names the same file in the copy. A program named without a folder is looked up on
 * PATH and stays as it is; a file named without one is in the old server's folder. The settings that still name a file
 * in the old install are listed, so the person keeps those files when they delete it. HOST, PORT and TLS come as they
 * were: the app takes the old address, and the old install and the app cannot both run on it.
 * @param {OldInstall} old
 * @param {string} appDataDir
 * @param {string} ownEnv the app's .env, or ""
 * @returns {SettingsBrought & { text: string }}
 */
export function settingsFor(old, appDataDir, ownEnv) {
  const own = parseEnv(ownEnv);
  /** @type {string[]} */
  const lines = [];
  /** @type {SettingsBrought} */
  const result = { brought: [], leftOut: [], stillInOld: [] };
  /** @param {string} path */
  const sameFileInCopy = (path) =>
    resolve(old.storageDir) !== resolve(old.dataDir, "storage") && isInside(path, resolve(old.storageDir))
      ? join(appDataDir, "storage", relative(old.storageDir, path))
      : isInside(path, resolve(old.dataDir))
        ? join(appDataDir, relative(old.dataDir, path))
        : path;
  for (const [key, value] of Object.entries(old.settings)) {
    if (NOT_BROUGHT.has(key)) {
      result.leftOut.push(key);
      continue;
    }
    if (Object.hasOwn(own, key)) continue;
    let brought = value;
    if (FROM_ROOT.has(key) || FROM_SERVER.has(key)) {
      const parts = key === "IMPORT_ALLOWED_ROOTS" ? value.split(",") : [value];
      brought = parts
        .map((part) => {
          const path = part.trim();
          if (!path || (PROGRAMS.has(key) && !/[\\/]/u.test(path))) return path;
          const absolute = resolve(FROM_ROOT.has(key) ? old.rootBase : old.serverBase, path);
          const inCopy = sameFileInCopy(absolute);
          if (inCopy === absolute && old.root && isInside(absolute, resolve(old.root))) result.stillInOld.push(key);
          return inCopy;
        })
        .join(",");
    }
    const line = envLine(key, brought);
    if (line) {
      lines.push(line);
      result.brought.push(key);
    } else result.leftOut.push(key);
  }
  if (lines.length === 0) return { ...result, text: ownEnv };
  const heading = `# Brought from ${old.envFile} when the desktop app copied the data of ${old.dataDir} (${new Date().toISOString().slice(0, 10)}).`;
  const before = ownEnv && !ownEnv.endsWith("\n") ? `${ownEnv}\n` : ownEnv;
  return {
    ...result,
    stillInOld: [...new Set(result.stillInOld)],
    text: `${before}${before ? "\n" : ""}${heading}\n${lines.join("\n")}\n`,
  };
}

/**
 * One .env line that reads back as exactly this value, quoted only as much as it needs; null for a value no quoting
 * keeps whole (a line break, or every kind of quote).
 * @param {string} key
 * @param {string} value
 */
export function envLine(key, value) {
  if (/[\r\n]/u.test(value)) return null;
  const quote = /^[^\s'"`#]*$/u.test(value) ? "" : ["'", "`", '"'].find((mark) => !value.includes(mark));
  if (quote === undefined || (quote === '"' && value.includes("\\"))) return null;
  const line = `${key}=${quote}${value}${quote}`;
  return parseEnv(`${line}\n`)[key] === value ? line : null;
}

/**
 * Puts a copy that copyOldInstall finished in place, with one rename. The app's data folder may be there already with
 * its own log and settings only (checked again here): it is set aside first, and comes back when the rename fails.
 * Once the copy is in place, the app's log moves into it (the copy has no logs of its own, see planCopy) and the rest
 * of the set-aside folder goes: its .env was merged into the copy, its saved timeouts copied. A crash between the two
 * renames leaves the set-aside folder, and the next first run puts its settings back (removeLeftoverCopy).
 * Synchronous, so nothing else runs between the steps; main.mjs closes its log file first. On Windows a scanner can
 * hold a file a moment, so a rename is tried again for up to two seconds.
 * @param {string} appDataDir
 */
export function putCopyInPlace(appDataDir) {
  const staging = copyFolderOf(appDataDir);
  const previous = previousFolderOf(appDataDir);
  const setAside = existsSync(appDataDir);
  if (setAside) {
    if (holdsEngineData(appDataDir)) throw new TakeOverError("app-has-data", appDataDir);
    renameTrying(appDataDir, previous);
  }
  try {
    renameTrying(staging, appDataDir);
  } catch (error) {
    try {
      if (setAside) renameTrying(previous, appDataDir);
    } catch {
      // The next first run puts the settings back.
    }
    throw error;
  }
  if (setAside) {
    try {
      const logs = join(previous, "logs");
      if (existsSync(logs)) renameTrying(logs, join(appDataDir, "logs"));
      rmSync(previous, { recursive: true, force: true, maxRetries: 10 });
    } catch {
      // The copy is in place; what could not move stays beside it.
    }
  }
  syncRenames(dirname(appDataDir));
}

/** The renames in a folder reach the disk (macOS and Linux; Windows cannot sync a folder). @param {string} path */
export function syncRenames(path) {
  if (process.platform === "win32") return;
  try {
    const folder = openSync(path, "r");
    try {
      fsyncSync(folder);
    } finally {
      closeSync(folder);
    }
  } catch {
    // A file system that cannot sync a folder still has the rename.
  }
}

/** @param {string} from @param {string} to */
export function renameTrying(from, to) {
  const pause = new Int32Array(new SharedArrayBuffer(4));
  for (let attempt = 1; ; attempt++) {
    try {
      return renameSync(from, to);
    } catch (error) {
      const code = /** @type {NodeJS.ErrnoException} */ (error).code ?? "";
      if (attempt >= 20 || !["EPERM", "EBUSY", "EACCES"].includes(code)) throw error;
      Atomics.wait(pause, 0, 0, 100);
    }
  }
}
