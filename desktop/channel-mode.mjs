// @ts-check
// Release channels (README, "Release channels"): the installed app can run the Engine from another branch than the one
// it was made from, such as Staging, from a copy that it downloads, checks, installs and builds as source mode does
// (source-copy.mjs). The branches it offers are the ones that release-channels.json lists in the repository. Latest
// Stable is the built-in Engine. A switch is saved at once and done at the next start, before the Engine starts. While a
// branch runs, the app asks at each start whether to update it when the branch has a newer commit. main.mjs loads this
// once a channel is chosen or asked about, and lends it what it needs of the shell.
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { cp, mkdir, readdir, rename, rm } from "node:fs/promises";
import { basename, dirname, join, resolve, sep } from "node:path";
import { Readable } from "node:stream";
import { stripVTControlCharacters } from "node:util";
import { app, session } from "electron";
import { RESTART_EXIT_CODE } from "../scripts/server-supervisor.mjs";
import { t } from "./language.mjs";
import { releaseLeases, takeLeases } from "./move-data.mjs";
import {
  channelAddresses,
  channelPlaces,
  dataFormat,
  isListed,
  nodeFits,
  SHELL_PROTOCOL,
  treeList,
} from "./channel-list.mjs";
import {
  installAndBuild,
  makeDownloadFolder,
  mayRemove,
  otherStorageFormat,
  placeCopy,
  placePnpm,
  placesIn,
  pnpmPin,
  readList,
  readRecord,
  REGISTRY,
  remove,
  saveArchive,
  SourceError,
  unpacked,
  unpackSource,
  writeRecord,
} from "./source-copy.mjs";
import { freeSpace } from "./take-over.mjs";

/** @typedef {import("./channel-list.mjs").Channel} Channel */

const GIB = 1024 ** 3;
/** What a copy takes with its libraries and its build, and some room to work in, as for source mode. */
const ROOM = 4 * GIB;
const STALL_MS = 60_000;
const DOWNLOAD_LIMIT_MS = 60 * 60_000;
const TREE_LIMIT = 32 * 1024 * 1024;
const LIST_LIMIT = 64 * 1024;
const PNPM_LIMIT = 64 * 1024 * 1024;
const EARLY_MS = 60_000;
/** In a store while a backup is put back into it; one left after a crash says where the data is. */
const RESTORE_MARKER = ".restore-in-progress.json";
const START_LIMIT_MS = 5 * 60_000;
/** The folders the app makes for a channel's copy (channelPlaces): <id>-<first 8 of the commit>. */
const COPY_NAME = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?-[0-9a-f]{8}$/u;

/** The Node program that runs a copy, as in source mode. */
function nodeProgram() {
  if (process.platform !== "darwin") return process.execPath;
  const helper = `${basename(process.execPath)} Helper (Plugin)`;
  return join(dirname(process.execPath), "../Frameworks", `${helper}.app/Contents/MacOS`, helper);
}

/**
 * @param {object} shell What main.mjs lends.
 * @param {{ channel?: Channel, channelAskedFor?: string, sourceMode: boolean, checkForUpdates: boolean }} shell.settings
 * @param {() => unknown} shell.saveSettings Returns the error when it could not.
 * @param {(message: string, detail: string) => void} shell.tell A line in the log now, and a message once the server is ready.
 * @param {(question: { message: string, detail: string, buttons: string[], byItself: boolean }) => Promise<number>}
 *   shell.choose Which button was pressed, or -1 when nobody can be asked.
 * @param {(what: { title: string, line: string, note: string, onCancel: () => void }) =>
 *   Promise<{ show: (line: string, done: number) => void, close: () => void } | null>} shell.progressWindow
 * @param {(bytes: number, digits?: number) => string} shell.size
 * @param {(value: number) => string} shell.count
 * @param {() => string} shell.logLocation
 * @param {() => string} shell.store The store folder that the next server opens.
 * @param {() => string | null} shell.dataDir
 * @param {(action: () => void) => void} shell.whenServerReady
 * @param {(between?: () => Promise<void>) => Promise<void>} shell.restartServer Stops the server, runs `between`, and
 *   starts it again. Resolves once the new one is ready.
 * @param {() => void} shell.restartApp
 * @param {() => boolean} shell.blocked
 */
export function createChannelMode(shell) {
  const { settings } = shell;
  const home = join(app.getPath("userData"), "channels");
  /** The app's own list: the built-in Engine's storage format. Without one (a checkout) there are no channels. */
  const own = readList(import.meta.dirname);
  const program = nodeProgram();
  const addresses = channelAddresses(process.env.MARINARA_DESKTOP_CHANNEL_FEED);
  const earlyMs = Number(process.env.MARINARA_DESKTOP_SOURCE_EARLY_MS) || EARLY_MS;
  /** @type {Electron.Session | null} */
  let requests = null;
  /** @type {{ kind: "switching" | "updating", cancel: AbortController, ended: Promise<unknown> } | null} */
  let work = null;
  let asking = false;
  let startedAt = 0;
  let serverStarts = 0;
  /** The folder of the copy whose server runs: no cleanup removes it, nor those of copies being made. @type {string | null} */
  let running = null;
  let restarting = false;
  /** @type {Set<string>} */
  const inUse = new Set();
  let early = 0;
  let late = false;
  let cannotOpen = false;
  let givenUp = false;
  let stopped = false;
  /** Why the channel's Engine does not run, or what stopped the last run. @type {string | null} */
  let why = null;
  /** The channel whose copy this start of the app runs, as prepare() found it. @type {Channel | undefined} */
  let current = settings.channel;
  /** The backup made before this start, to say where it is. @type {string | null} */
  let backedUp = null;
  /** The store that the last storage check looked at, wherever a link to it leads. @type {string | null} */
  let checkedStore = null;
  /**
   * The newest backup this run that the built-in Engine can open, and the store it is a copy of.
   * @type {{ folder: string, store: string } | null}
   */
  let recovery = null;
  /** A restore of that backup, which a quit waits for. @type {Promise<unknown> | null} */
  let restoring = null;

  const log = (/** @type {string} */ line) => void process.stdout.write(`  [channel] ${line}\n`);
  const short = (/** @type {string} */ commit) => commit.slice(0, 7);

  /** The sentence for what stopped a switch or an update. @param {unknown} error */
  function sentence(error) {
    const detail = String(/** @type {Error} */ (error)?.message ?? error);
    const reason = error instanceof SourceError ? error.reason : "other";
    const values = error instanceof SourceError ? error.values : {};
    log(`Failed (${reason}): ${detail.split("\n")[0]}`);
    switch (reason) {
      case "no-room":
        return t("desktop.channel.noRoom", { needed: values.needed, free: values.free, folder: home });
      case "offline":
        return t("desktop.source.offline", { server: values.server });
      case "not-found":
        return t("desktop.channel.notFound", { branch: values.branch ?? "" });
      case "busy":
        return t("desktop.update.busy");
      case "answer":
        return t("desktop.source.answer", { server: values.server, code: values.code });
      case "different":
        return t("desktop.channel.different");
      case "pnpm":
        return t("desktop.source.pnpm");
      case "install":
      case "build":
        return t(`desktop.source.${reason}`, { folder: values.folder ?? home });
      case "storage":
        return String(values.message ?? t("desktop.source.storage"));
      default:
        return t("desktop.source.failed", { detail: detail.split("\n")[0].replace(/\.$/u, "") });
    }
  }

  // ── Requests ──
  // A session of its own, in memory only, that refuses every address but GitHub's for this repository and pnpm.

  /** @param {string} url */
  const allowed = (url) =>
    url.startsWith(addresses.api) ||
    url.startsWith(addresses.archives) ||
    url === addresses.list ||
    url.startsWith(`${REGISTRY}@pnpm/exe.`);

  /**
   * One request, with the bytes of its answer.
   * @param {string} address @param {string} server @param {AbortSignal} signal @param {Record<string, string>} [headers]
   */
  async function* ask(address, server, signal, headers = {}) {
    if (!requests) {
      requests = session.fromPartition("release-channels", { cache: false });
      requests.setUserAgent(`MarinaraEngine/${app.getVersion()}`, "en");
      requests.webRequest.onBeforeRequest(({ url }, answer) => answer({ cancel: !allowed(url) }));
    }
    log(`Asking for ${address}`);
    const stalled = new AbortController();
    const timer = setTimeout(() => stalled.abort(), STALL_MS);
    const limited = AbortSignal.any([signal, stalled.signal, AbortSignal.timeout(DOWNLOAD_LIMIT_MS)]);
    try {
      const response = await requests.fetch(address, { credentials: "omit", signal: limited, headers });
      const { ok, status, body } = response;
      if (!ok || !body) {
        const reason = status === 404 ? "not-found" : status === 403 || status === 429 ? "busy" : "answer";
        throw new SourceError(server === "GitHub" ? reason : "answer", `${address} answered ${status}`, {
          server,
          code: status,
        });
      }
      for await (const chunk of Readable.fromWeb(/** @type {any} */ (body), { signal: limited })) {
        timer.refresh();
        yield /** @type {Uint8Array} */ (chunk);
      }
    } catch (error) {
      if (error instanceof SourceError || signal.aborted) throw error;
      throw new SourceError("offline", `${address}: ${/** @type {Error} */ (error)?.message ?? error}`, { server });
    } finally {
      clearTimeout(timer);
    }
  }

  /** The whole answer, up to a size. @param {Parameters<typeof ask>} args @param {number} limit */
  async function read(limit, ...args) {
    const parts = [];
    let bytes = 0;
    for await (const part of ask(...args)) {
      parts.push(part);
      bytes += part.length;
      if (bytes > limit) throw new SourceError("different", `${args[0]} sent more than ${limit} bytes`);
    }
    return Buffer.concat(parts);
  }

  /** The newest commit of a branch. @param {string} branch @param {AbortSignal} signal */
  async function newestCommit(branch, signal) {
    const path = branch.split("/").map(encodeURIComponent).join("/");
    const answer = await read(4096, `${addresses.api}commits/${path}`, "GitHub", signal, {
      Accept: "application/vnd.github.sha",
    }).catch((error) => {
      if (error instanceof SourceError && error.reason === "not-found") error.values.branch = branch;
      throw error;
    });
    const commit = answer.toString().trim();
    if (!/^[0-9a-f]{40}$/u.test(commit)) throw new SourceError("different", `no commit for ${branch}`);
    return commit;
  }

  // ── The copy ──

  /**
   * Downloads the source of a commit of the channel into a new folder, checks every file of it against GitHub's tree,
   * installs its libraries and builds it. Nothing in it has run before every file matched. A copy that is built already
   * is kept as it is.
   * @param {Channel} channel @param {string} commit @param {AbortSignal} signal
   * @param {(line: string, done: number) => void} show
   */
  async function makeCopy(channel, commit, signal, show) {
    const places = channelPlaces(home, channel, commit);
    const found = readRecord(places);
    if (found?.state === "ready" && found.commit === commit) return places;
    if (found) await removeCopy(places, true);
    await removeOthers([channel.commit, commit]);
    let free;
    try {
      mkdirSync(home, { recursive: true, mode: 0o700 });
      free = await freeSpace(home);
    } catch (error) {
      throw new SourceError("other", String(/** @type {Error} */ (error)?.message ?? error));
    }
    if (free < ROOM)
      throw new SourceError("no-room", `${free} bytes free`, { needed: shell.size(ROOM), free: shell.size(free) });
    show(t("desktop.channel.listing", { branch: channel.branch }), 0.01);
    const tree = JSON.parse(
      String(await read(TREE_LIMIT, `${addresses.api}git/trees/${commit}?recursive=1`, "GitHub", signal)),
    );
    const list = treeList(tree, channel.id, commit);
    const folder = await makeDownloadFolder(home, places.own, [shell.dataDir(), shell.store()]);
    const fetched = `${folder}.tar.gz`;
    try {
      await saveArchive(ask(`${addresses.archives}${commit}`, "GitHub", signal), list, fetched, (bytes) =>
        show(t("desktop.channel.downloading", { size: shell.size(bytes) }), Math.min(bytes / list.bytes, 1) * 0.18),
      );
      signal.throwIfAborted();
      await unpackSource(unpacked(fetched), list, folder, (bytes) => {
        signal.throwIfAborted();
        show(t("desktop.source.checking"), 0.18 + (bytes / list.bytes) * 0.02);
      });
      log(`All files of ${channel.branch} at ${commit} match GitHub's tree.`);
      list.storageFormat = readJson(join(folder, "storage-format.json"))?.storageFormat;
      const other = otherStorageFormat(folder, list);
      if (other) throw new SourceError("storage", other.detail);
      const desktop = readJson(join(folder, "desktop/package.json"));
      if (desktop?.marinaraShellProtocol !== SHELL_PROTOCOL)
        throw new SourceError("other", t("desktop.channel.otherShell", { branch: channel.branch }));
      const engines = readJson(join(folder, "package.json"))?.engines?.node;
      if (!nodeFits(engines, process.versions.node))
        throw new SourceError(
          "other",
          t("desktop.channel.otherNode", { branch: channel.branch, wanted: engines, node: process.versions.node }),
        );
      await remove(fetched);
      placeCopy(folder, places, list);
    } catch (error) {
      for (const path of [folder, fetched]) await remove(path);
      throw error;
    }
    try {
      await build(list, places, signal, show);
    } catch (error) {
      await removeCopy(places, false);
      throw error;
    }
    return places;
  }

  /**
   * Removes a copy that is not built and its tools, unless the data folder or the store is in them, also through a link.
   * Then nothing goes, and with `refuse` the copy is not made.
   * @param {import("./source-copy.mjs").CopyPlaces} places @param {boolean} refuse
   */
  async function removeCopy(places, refuse) {
    const held = [shell.dataDir(), shell.store()];
    const there = [places.folder, places.own].filter((path) => lstatSync(path, { throwIfNoEntry: false }));
    const kept = there.find((path) => !mayRemove(path, held));
    if (kept) {
      log(`Not removing ${kept}: the data is in it.`);
      if (refuse) throw new SourceError("other", t("desktop.channel.dataInCopy", { folder: kept }));
      return;
    }
    await Promise.all(there.map((path) => remove(path)));
  }

  /**
   * Installs the copy's libraries with the pnpm its source names, and builds it.
   * @param {import("./source-copy.mjs").SourceList} list @param {import("./source-copy.mjs").CopyPlaces} places
   * @param {AbortSignal} signal @param {(line: string, done: number) => void} show
   */
  async function build(list, places, signal, show) {
    const [manifest, lockfile] = ["package.json", "pnpm-lock.yaml"].map((name) =>
      readFileSync(join(places.folder, name), "utf8"),
    );
    const pin = pnpmPin(manifest, lockfile);
    const parts = [];
    let bytes = 0;
    for await (const part of ask(pin.address, new URL(REGISTRY).host, signal)) {
      parts.push(part);
      bytes += part.length;
      if (bytes > PNPM_LIMIT) throw new SourceError("pnpm", `pnpm ${pin.version} is larger than ${PNPM_LIMIT} bytes`);
    }
    await placePnpm(Buffer.concat(parts), pin, places.pnpm);
    const began = Date.now();
    await installAndBuild(places, {
      ...{ program, signal, commit: list.commit },
      onLine: (line) => log(`| ${line}`),
      onStep: ({ step, done, all }) => {
        const share = done / (all || 1);
        if (step === "build")
          show(
            t("desktop.source.building", { part: shell.count(done + 1), parts: shell.count(all) }),
            0.6 + share * 0.4,
          );
        else
          show(t("desktop.source.installing", { done: shell.count(done), all: shell.count(all) }), 0.2 + share * 0.4);
      },
    }).catch((error) => {
      if (error instanceof SourceError) error.values.folder = places.folder;
      throw error;
    });
    log(`Built after ${((Date.now() - began) / 1000).toFixed(1)} s.`);
    const built = otherStorageFormat(places.folder, list, true);
    if (built) throw new SourceError("storage", built.detail);
    writeRecord(places, { version: list.version, commit: list.commit, state: "ready" });
  }

  /** @param {string} file */
  function readJson(file) {
    try {
      return JSON.parse(readFileSync(file, "utf8"));
    } catch {
      return null;
    }
  }

  /** The storage format a built copy writes. @param {import("./source-copy.mjs").CopyPlaces} places */
  const copyFormat = (places) => readJson(places.list)?.storageFormat;

  /**
   * Before the Engine of a copy starts on the data: one that writes an older format than the data has cannot open it,
   * and before one that writes a newer format the app copies the store, because no older Engine opens it after that.
   * Runs while no server runs.
   * @param {Channel} channel @param {import("./source-copy.mjs").CopyPlaces} places
   * @param {(line: string, done: number) => void} show @param {AbortSignal} [signal]
   */
  async function beforeStart(channel, places, show, signal = new AbortController().signal) {
    const format = copyFormat(places);
    const store = shell.store();
    const data = dataFormat(store);
    if (typeof format !== "number") throw new SourceError("storage", "the copy has no storage format");
    if (data === null || format === data) return void (checkedStore = storeKey(store));
    if (format < data)
      throw new SourceError("storage", `the data has format ${data}, and ${channel.branch} writes ${format}`, {
        message: t("desktop.channel.olderFormat", { label: channel.label, format, data }),
      });
    const stamp = new Date().toISOString().replaceAll(":", "-").replace(/\..*$/u, "");
    const backups = join(shell.dataDir() ?? dirname(store), "storage-backups");
    const backup = join(backups, `before-${channel.id}-${stamp}`);
    show(t("desktop.channel.backingUp"), 1);
    log(`The data is in format ${data}, and ${channel.branch} writes ${format}: copying ${store} to ${backup}.`);
    // The folder copied is the one the backup belongs to, even if a link to the store changes meanwhile.
    const from = storeKey(store);
    try {
      // The store itself, where a link to it leads, and the files behind every link in it: a backup that shares no file
      // with the data. With FILE_STORAGE_DIR=. the store is the data folder and holds the backups, which stay out.
      const skipped = backupsFolder(backups);
      for (const name of await readdir(from)) {
        if (name === ".writer-lease" || skipped.has(resolve(from, name))) continue;
        await cp(join(from, name), join(backup, name), {
          recursive: true,
          dereference: true,
          errorOnExist: true,
          force: false,
          // Cancel stops the copy at the next file, and the copy does not start. A backups folder deeper in the store, by
          // way of a link, stays out too.
          filter: (source) => !signal.aborted && basename(source) !== ".writer-lease" && !skipped.has(resolve(source)),
        });
        signal.throwIfAborted();
      }
      signal.throwIfAborted();
    } catch (error) {
      await rm(backup, { recursive: true, force: true });
      if (signal.aborted) throw error;
      throw new SourceError("other", t("desktop.channel.backupFailed", { detail: String(error) }));
    }
    backedUp = backup;
    checkedStore = from;
    // One after a second change of format is too new for the built-in Engine too: then the older backup stays the one.
    if (own?.storageFormat !== undefined && data <= own.storageFormat)
      recovery = { folder: backup, store: checkedStore };
  }

  /**
   * Puts back the store that `backup` holds, after a copy changed it to a format the built-in Engine cannot open. Nothing
   * is deleted: what the store held moves into a folder beside the backup first. Runs while no server runs.
   * @param {string} backup @param {string} from The store the backup is a copy of, as storeKey names it.
   * @returns {Promise<string>} Where the replaced data went.
   */
  async function restoreBackup(backup, from) {
    const store = shell.store();
    // FILE_STORAGE_DIR can change while the question is open: the backup goes only into the store it came from.
    if (storeKey(store) !== from) throw new Error(`the storage folder is now ${store}`);
    const backups = dirname(backup);
    const skipped = backupsFolder(backups);
    // A backups folder inside one of the store's folders would have to move into itself: that store is not touched.
    const nested = [...skipped].find((path) => path.startsWith(from + sep) && dirname(path) !== from);
    if (nested) throw new Error(`the backups folder ${nested} is inside a folder of the store`);
    // No Engine may have the store open meanwhile: one started by hand, say, while the question was open. After a crash
    // in the middle the lease stays, so no Engine opens a store that is half one, half the other; the server's refusal
    // names the lease, and both the backup and `kept` are whole.
    const leases = takeLeases(from, [from], from);
    if (!leases) throw new Error(`another Engine has ${store} open`);
    const stamp = new Date().toISOString().replaceAll(":", "-").replace(/\..*$/u, "");
    const name = `${basename(backup).replace(/^before-/u, "")}-${stamp}`;
    const kept = join(backups, `replaced-${name}`);
    const incoming = join(backups, `restoring-${name}`);
    /**
     * Another drive cannot take a rename: then a copy, and the original goes only once it is copied. `done` runs once
     * the target is whole, so a failure before it leaves the source whole and at most part of the target.
     */
    const move = async (/** @type {string} */ source, /** @type {string} */ target, /** @type {() => void} */ done) => {
      try {
        await rename(source, target);
      } catch {
        // A relative link inside the store keeps pointing beside itself, as after a rename.
        await cp(source, target, { recursive: true, errorOnExist: true, force: false, verbatimSymlinks: true });
        done();
        await rm(source, { recursive: true, force: true });
        return;
      }
      done();
    };
    /** @type {string[]} */
    const moved = [];
    /** @type {string[]} */
    const restored = [];
    /** @type {string | null} */
    let partial = null;
    // With FILE_STORAGE_DIR naming the backups folder itself, the store holds the backup and the folders made here.
    const ours = new Set([...skipped, ...[backup, kept, incoming].map(onDisk)]);
    const marker = join(from, RESTORE_MARKER);
    // Kept when the store could not be put back whole, so that no Engine opens it and the next start says where it is.
    let keepLease = false;
    try {
      // The backup is copied whole before the store is touched, so a copy that fails changes nothing.
      await cp(backup, incoming, { recursive: true, errorOnExist: true, force: false });
      await mkdir(kept, { recursive: true });
      // A crash from here on leaves the store part one, part the other: the next start reads this and says so.
      writeFileSync(marker, JSON.stringify({ backup, kept }));
      try {
        for (const entry of await readdir(from)) {
          if (entry === ".writer-lease" || entry === RESTORE_MARKER || ours.has(resolve(from, entry))) continue;
          partial = join(kept, entry);
          await move(join(from, entry), partial, () => void ((partial = null), moved.push(entry)));
        }
        for (const entry of await readdir(incoming)) {
          partial = join(from, entry);
          await move(join(incoming, entry), partial, () => void ((partial = null), restored.push(entry)));
        }
      } catch (error) {
        // The store as it was: a part copied goes, what came from the backup goes, and what the store held returns.
        // What did not come back whole stays in `kept`, and the message names it.
        let whole = true;
        // Something of the backup's left in the store, or in its way, means the store is not as it was.
        const undo = (/** @type {string} */ path) =>
          rm(path, { recursive: true, force: true }).catch(() => void (whole = whole && dirname(path) !== from));
        if (partial) await undo(partial);
        for (const entry of restored) await undo(join(from, entry));
        for (const entry of moved) {
          // What is left here is the store's own, and the copy below fills in the rest.
          await rm(join(from, entry), { recursive: true, force: true }).catch(() => {});
          // A folder that could be removed only in part keeps the rest: the missing files come back beside it.
          await move(join(kept, entry), join(from, entry), () => {}).catch(() =>
            cp(join(kept, entry), join(from, entry), {
              recursive: true,
              errorOnExist: false,
              force: false,
              verbatimSymlinks: true,
            }).catch(() => void (whole = false)),
          );
        }
        keepLease = !whole;
        if (whole) rmSync(marker, { force: true });
        throw Object.assign(new Error(String(error), { cause: error }), { kept: whole ? null : kept });
      }
      rmSync(marker, { force: true });
    } finally {
      await rm(incoming, { recursive: true, force: true }).catch(() => {});
      if (!keepLease) releaseLeases(leases);
    }
    log(`Restored ${backup} into ${store}; what the store held is in ${kept}.`);
    return kept;
  }

  /** Says, before any Engine starts, that a restore of a backup stopped halfway and where the data is. */
  async function tellInterruptedRestore() {
    let record;
    try {
      record = JSON.parse(readFileSync(join(shell.store(), RESTORE_MARKER), "utf8"));
    } catch {
      return;
    }
    log(`A restore of ${record?.backup} did not finish; what the store held is in ${record?.kept}.`);
    await shell.choose({
      message: t("desktop.channel.restoreFailed"),
      detail: t("desktop.channel.restoreInterrupted", {
        backup: record?.backup,
        folder: record?.kept,
        marker: join(shell.store(), RESTORE_MARKER),
      }),
      buttons: [t("desktop.button.ok")],
      byItself: false,
    });
  }

  /**
   * The backups folder as an entry of the store names it, and where a link there leads: with FILE_STORAGE_DIR=. it is
   * one of the store's entries, and with FILE_STORAGE_DIR=storage-backups the store itself.
   * @param {string} backups
   */
  function backupsFolder(backups) {
    return new Set([join(storeKey(dirname(backups)), basename(backups)), onDisk(backups)]);
  }

  /** A folder's path with the links to it and above it resolved, also before it exists. @param {string} path */
  function onDisk(path) {
    return existsSync(path) ? storeKey(path) : join(storeKey(dirname(path)), basename(path));
  }

  /** A store's path as it is on disk, so that two ways to name one folder are one. @param {string} store */
  function storeKey(store) {
    try {
      return realpathSync.native(store);
    } catch {
      return resolve(store);
    }
  }

  /** Removes the copies of channels that are not in use and not about to be. @param {(string | undefined)[]} kept */
  async function removeOthers(kept = [settings.channel?.commit]) {
    const keep = new Set(
      kept.flatMap((commit) =>
        commit && settings.channel ? [basename(channelPlaces(home, settings.channel, commit).folder)] : [],
      ),
    );
    let names = [];
    try {
      names = readdirSync(home);
    } catch {
      return;
    }
    if (running) keep.add(running);
    for (const name of inUse) keep.add(name);
    // Only what the app made goes: a channel's copy (<id>-<commit>) or its tools beside it, never a folder someone put
    // here, nor the data, wherever it was moved.
    for (const name of names) {
      const copy = name.endsWith(".tools") ? name.slice(0, -6) : name;
      if (keep.has(copy) || !COPY_NAME.test(copy)) continue;
      const path = resolve(home, name);
      if (!mayRemove(path, [shell.dataDir(), shell.store()])) continue;
      await remove(path);
    }
  }

  /**
   * Does something in a progress window with Cancel, one thing at a time.
   * @param {"switching" | "updating"} kind @param {string} title
   * @param {(signal: AbortSignal, show: (line: string, done: number) => void) => Promise<void>} action
   * @returns {Promise<"done" | "cancelled" | "busy" | { failed: string }>}
   */
  async function run(kind, title, action) {
    if (work) return "busy";
    const cancel = new AbortController();
    const ended = (async () => {
      const progress = await shell.progressWindow({
        title,
        line: t("desktop.source.starting"),
        note: t(kind === "switching" ? "desktop.channel.noteSwitching" : "desktop.channel.noteUpdating"),
        onCancel: () => cancel.abort(),
      });
      try {
        if (!progress) cancel.abort();
        cancel.signal.throwIfAborted();
        await action(cancel.signal, (line, done) => progress?.show(line, done));
        return /** @type {const} */ ("done");
      } catch (error) {
        if (cancel.signal.aborted) {
          log("Cancelled.");
          return /** @type {const} */ ("cancelled");
        }
        return { failed: sentence(error) };
      } finally {
        progress?.close();
      }
    })();
    work = { kind, cancel, ended };
    const outcome = await ended;
    work = null;
    return outcome;
  }

  /**
   * The copy that runs for a channel, or null: by default the one whose Engine this start of the app runs. A switch
   * saved after that waits for the next start of the app, and a restart of the Engine alone keeps the channel it had.
   * @param {Channel | undefined} [channel]
   */
  function readyCopy(channel = current) {
    if (!channel?.commit) return null;
    const places = channelPlaces(home, channel, channel.commit);
    const record = readRecord(places);
    return record?.state === "ready" && record.commit === channel.commit && record.version === channel.id
      ? places
      : null;
  }

  /** Saves the commit that runs from here on, or throws when it could not. @param {Channel} channel @param {string} commit */
  function useCommit(channel, commit) {
    const before = settings.channel;
    settings.channel = { ...channel, commit };
    const notSaved = shell.saveSettings();
    if (notSaved) {
      settings.channel = before;
      throw new SourceError("other", `${t("desktop.settingNotSaved")} ${notSaved}`);
    }
    current = settings.channel;
    givenUp = false;
    early = 0;
  }

  /**
   * Whether the repository's list, as the app reads it itself, has this channel on this branch.
   * @param {{ id: string, branch: string }} wanted @returns {Promise<boolean | { unread: string }>}
   */
  async function listed(wanted) {
    if (isListed("", wanted)) return true;
    try {
      const text = String(await read(LIST_LIMIT, addresses.list, "GitHub", AbortSignal.timeout(30_000)));
      return isListed(text, wanted);
    } catch (error) {
      log(`The list of channels could not be read (${error}).`);
      // No list on GitHub lists nothing. Otherwise the list was not read, which a later try can change.
      if (error instanceof SourceError && error.reason === "not-found") return false;
      return { unread: sentence(error) };
    }
  }

  /** The built-in Engine runs although a channel is chosen: says why. @param {string} reason */
  const tellBuiltIn = (reason) =>
    shell.tell(
      t("desktop.channel.builtIn", { label: settings.channel?.label ?? "" }),
      t("desktop.channel.builtInDetail", { reason, log: shell.logLocation() }),
    );

  /** Builds the channel's newer commit beside the running copy, then restarts on it. @param {Channel} channel @param {string} newest */
  async function updateTo(channel, newest) {
    const result = await run("updating", t("desktop.channel.updating", { label: channel.label }), (signal, show) =>
      makeCopy(channel, newest, signal, show).then(() => undefined),
    );
    if (result === "cancelled" || result === "busy") return;
    if (typeof result === "object")
      return shell.tell(t("desktop.channel.notUpdated", { label: channel.label }), result.failed);
    /** @type {string | null} */
    let refused = null;
    // No switch may come between the build and the start of the new copy: its useCommit would undo the switch.
    restarting = true;
    try {
      await shell.restartServer(async () => {
        try {
          await beforeStart(channel, channelPlaces(home, channel, newest), () => {});
          useCommit(channel, newest);
        } catch (error) {
          refused = sentence(error);
        }
      });
    } finally {
      restarting = false;
    }
    if (refused) return shell.tell(t("desktop.channel.notUpdated", { label: channel.label }), refused);
    if (backedUp) shell.tell(t("desktop.channel.backedUp"), t("desktop.channel.backedUpDetail", { folder: backedUp }));
  }

  return {
    /** Whether this app can run channels: a packaged one, which knows its own storage format. */
    available: own !== null,

    /**
     * Before the first start of the server: the copy of the chosen channel, made now when there is none yet. Without a
     * channel the copies go. The progress window can cancel it, and the built-in Engine runs this time then.
     */
    async prepare() {
      if (!own) return;
      await tellInterruptedRestore();
      const channel = settings.channel;
      current = channel;
      if (!channel) return void (await removeOthers([]));
      if (settings.sourceMode) {
        why = t("desktop.channel.sourceModeOn");
        return tellBuiltIn(why);
      }
      const ready = readyCopy();
      // A channel that the list no longer has does not run. When the list cannot be read, a copy that is built runs,
      // and none is made.
      const isOn = await listed(channel);
      if (isOn === false || (!ready && isOn !== true)) {
        why =
          isOn === false
            ? t("desktop.channel.delisted", { label: channel.label, branch: channel.branch })
            : isOn.unread;
        givenUp = true;
        return tellBuiltIn(why);
      }
      // Only a copy whose format differs from the data's has anything to do before it starts.
      const data = ready && dataFormat(shell.store());
      if (ready && (data === null || data === copyFormat(ready))) return;
      if (ready) {
        const result = await run("switching", t("desktop.channel.starting", { label: channel.label }), (signal, show) =>
          beforeStart(channel, ready, show, signal),
        );
        // Without its storage check the copy does not start: cancelled, the built-in Engine runs this time.
        if (result !== "done") {
          why = typeof result === "object" ? result.failed : t("desktop.channel.cancelled");
          givenUp = true;
          tellBuiltIn(why);
        }
        return;
      }
      const result = await run(
        "switching",
        t("desktop.channel.switching", { label: channel.label }),
        async (signal, show) => {
          const commit = await newestCommit(channel.branch, signal);
          const places = await makeCopy(channel, commit, signal, show);
          await beforeStart(channel, places, show, signal);
          useCommit(channel, commit);
        },
      );
      if (result === "done") {
        if (backedUp)
          shell.tell(t("desktop.channel.backedUp"), t("desktop.channel.backedUpDetail", { folder: backedUp }));
        return;
      }
      why = result === "cancelled" ? t("desktop.channel.cancelled") : typeof result === "object" ? result.failed : null;
      // Whatever was built, it does not start without its storage check: the built-in Engine runs this time.
      givenUp = true;
      if (why) tellBuiltIn(why);
    },

    /** What the channel is now, for whoever shows it. */
    state() {
      const channel = settings.channel;
      return {
        available: own !== null,
        channel: channel
          ? { id: channel.id, label: channel.label, branch: channel.branch, commit: channel.commit ?? null }
          : null,
        // The copy of this channel runs, not one of a channel chosen before that waits for the next start.
        running:
          !!channel?.commit &&
          running === basename(channelPlaces(home, channel, channel.commit).folder) &&
          startedAt > 0 &&
          !cannotOpen,
        work: work?.kind ?? null,
        problem: why,
      };
    },

    working: () => work !== null || asking || restarting,

    /**
     * The question before a switch, with what it means for the data. Null when the switch is refused, with why.
     * @param {{ id: string, branch: string, label: string, warning?: string | null }} to
     * @returns {{ message: string, detail: string } | { refused: string }}
     */
    question(to) {
      if (to.id === "stable") {
        const data = dataFormat(shell.store());
        if (own?.storageFormat !== undefined && data !== null && data > own.storageFormat)
          return { refused: t("desktop.channel.stableTooOld", { format: own.storageFormat, data }) };
        return { message: t("desktop.channel.toStable"), detail: t("desktop.channel.toStableDetail") };
      }
      const lines = [
        ...(to.warning ? [to.warning] : []),
        t("desktop.channel.about", { label: to.label, branch: to.branch }),
        t("desktop.channel.takes", { needed: shell.size(ROOM) }),
      ];
      return { message: t("desktop.channel.question", { label: to.label }), detail: lines.join("\n\n") };
    },

    /**
     * Saves the switch, and asks whether to restart the app now: the next start makes the copy and runs it.
     * @param {{ id: string, branch: string, label: string }} to
     */
    async switchTo(to) {
      const before = settings.channel;
      if (to.id === "stable") delete settings.channel;
      else settings.channel = { id: to.id, branch: to.branch, label: to.label };
      delete settings.channelAskedFor;
      const notSaved = shell.saveSettings();
      if (notSaved) {
        settings.channel = before;
        return shell.tell(t("desktop.settingNotSaved"), String(notSaved));
      }
      // A problem of the channel chosen before is not this one's.
      why = null;
      log(`Switched to ${to.id} (${to.branch}). It takes effect at the next start.`);
      asking = true;
      const choice = await shell
        .choose({
          message: t("desktop.channel.restartQuestion"),
          detail: t(to.id === "stable" ? "desktop.channel.restartToStable" : "desktop.channel.restartDetail", {
            label: to.label,
          }),
          buttons: [t("desktop.restart.now"), t("desktop.button.later")],
          byItself: false,
        })
        .finally(() => (asking = false));
      if (choice === 0) shell.restartApp();
    },

    /**
     * Whether the channel's branch has a newer commit, and if so asks whether to update. By itself it asks once for each
     * commit; asked (the tray menu), it answers in words too when there is nothing new.
     * @param {boolean} asked
     */
    async check(asked) {
      const channel = settings.channel;
      if (!own || !channel || work || asking || stopped) return;
      if (!channel.commit || !running) {
        // No copy of this channel runs. Asked, say why rather than nothing: a switch waits for the next start (whatever
        // runs now), or the built-in Engine runs because the channel's copy failed.
        const pending = !channel.commit && !why;
        if (asked)
          await shell.choose({
            message: pending
              ? t("desktop.channel.restartDetail", { label: channel.label })
              : t("desktop.channel.builtIn", { label: channel.label }),
            detail: pending ? "" : (why ?? t("desktop.channel.restartDetail", { label: channel.label })),
            buttons: [t("desktop.button.ok")],
            byItself: false,
          });
        return;
      }
      let newest;
      try {
        newest = await newestCommit(channel.branch, AbortSignal.timeout(30_000));
      } catch (error) {
        const reason = sentence(error);
        if (asked)
          await shell.choose({
            message: t("desktop.update.checkFailed"),
            detail: reason,
            buttons: [t("desktop.button.ok")],
            byItself: false,
          });
        return;
      }
      log(`The newest commit of ${channel.branch} is ${newest}, and ${channel.commit} runs.`);
      if (newest === channel.commit) {
        if (asked)
          await shell.choose({
            message: t("desktop.channel.upToDate", { label: channel.label }),
            detail: t("desktop.channel.upToDateDetail", { branch: channel.branch, commit: short(newest) }),
            buttons: [t("desktop.button.ok")],
            byItself: false,
          });
        return;
      }
      if (!asked && settings.channelAskedFor === newest) return;
      // Newer commits of a channel that the list no longer has are not offered, nor while the list cannot be read.
      const isOn = await listed(channel);
      if (isOn !== true) {
        const reason =
          isOn === false
            ? t("desktop.channel.delisted", { label: channel.label, branch: channel.branch })
            : isOn.unread;
        if (isOn === false) {
          why = reason;
          givenUp = true;
          shell.tell(t("desktop.channel.notUpdated", { label: channel.label }), reason);
        } else if (asked)
          await shell.choose({
            message: t("desktop.update.checkFailed"),
            detail: reason,
            buttons: [t("desktop.button.ok")],
            byItself: false,
          });
        return;
      }
      settings.channelAskedFor = newest;
      shell.saveSettings();
      asking = true;
      const choice = await shell
        .choose({
          message: t("desktop.channel.updateAvailable", { label: channel.label }),
          detail: t("desktop.channel.updateDetail", {
            ...{ branch: channel.branch, newest: short(newest), running: short(channel.commit) },
          }),
          buttons: [t("desktop.channel.update"), t("desktop.button.later")],
          byItself: !asked,
        })
        .finally(() => (asking = false));
      if (choice !== 0 || stopped || settings.channel?.id !== channel.id) return;
      // The Engine that runs goes on while the new copy is made beside it, and no cleanup takes the new copy meanwhile.
      const candidate = basename(channelPlaces(home, channel, newest).folder);
      inUse.add(candidate);
      try {
        await updateTo(channel, newest);
      } finally {
        inUse.delete(candidate);
      }
    },

    /**
     * What the server starts from now: the channel's copy, or null for the built-in Engine.
     * @returns {{ entry: string, folder: string, program: string } | null}
     */
    toStart() {
      serverStarts += 1;
      startedAt = 0;
      late = false;
      cannotOpen = false;
      running = null;
      if (!current || settings.sourceMode || givenUp || work?.kind === "switching") return null;
      const places = readyCopy();
      if (!places) return null;
      // FILE_STORAGE_DIR can name another store before a restart of the Engine alone. One in another format than the
      // copy writes was never checked or backed up, so the copy does not open it before the app starts again.
      const store = shell.store();
      const data = dataFormat(store);
      if (data !== null && data !== copyFormat(places) && storeKey(store) !== checkedStore) {
        givenUp = true;
        why = t("desktop.channel.storeChanged", { label: current.label });
        const message = why;
        log(`The store is now ${store}, in format ${data}, which no storage check looked at: not starting the copy.`);
        shell.whenServerReady(() => tellBuiltIn(message));
        return null;
      }
      running = basename(places.folder);
      startedAt = Date.now();
      const start = serverStarts;
      // The copies of earlier commits go once this one has run for so long that a stop is no early one any more.
      shell.whenServerReady(() => {
        const wait = setTimeout(
          () => void (start === serverStarts && startedAt > 0 && !cannotOpen && removeOthers()),
          Math.max(0, startedAt + earlyMs - Date.now()),
        );
        wait.unref();
      });
      log(`Starting the Engine of ${current.branch} from ${places.folder}.`);
      return { entry: places.entry, folder: places.folder, program };
    },

    cannotOpenData() {
      cannotOpen = true;
    },

    /** @param {() => boolean} isDone @param {() => void} stop */
    watch(isDone, stop) {
      const since = startedAt;
      setTimeout(() => {
        if (startedAt !== since || isDone()) return;
        late = true;
        stop();
      }, START_LIMIT_MS).unref();
    },

    /**
     * The copy's server has stopped by itself. Returns whether the app starts one again: the copy's once more, and after
     * a second early stop in a row the built-in Engine, with a message. A message instead of true when no Engine may
     * start: a restore of the backup left the store in part.
     * @param {boolean} wasReady @param {number} code @param {string} [lastSaid]
     * @returns {Promise<boolean | string>}
     */
    async stoppedEarly(wasReady, code, lastSaid = "") {
      const isEarly = !wasReady || (code !== RESTART_EXIT_CODE && Date.now() - startedAt < earlyMs);
      if (!isEarly) {
        early = 0;
        return false;
      }
      early += 1;
      log(`The channel's server stopped early (exit code ${code}). ${stripVTControlCharacters(lastSaid).slice(-500)}`);
      if (!late && !cannotOpen && early < 2) return true;
      givenUp = true;
      early = 0;
      const folder = readyCopy()?.folder ?? home;
      why = cannotOpen
        ? t("desktop.source.blocked", { folder })
        : late
          ? t("desktop.source.late", { folder, minutes: START_LIMIT_MS / 60_000 })
          : t("desktop.source.stopped", { folder });
      const message = why;
      const blockedToo = cannotOpen;
      // The copy changed the data to a format the built-in Engine cannot open, after the app backed it up this run: the
      // backup can come back before the built-in Engine starts, else nothing could open the data.
      const data = dataFormat(shell.store());
      const chosen = recovery?.store === storeKey(shell.store()) ? recovery : null;
      const backup = chosen?.folder ?? null;
      if (backup && current && own?.storageFormat !== undefined && data !== null && data > own.storageFormat) {
        const answer = await shell.choose({
          message: t("desktop.channel.restoreQuestion", { label: current.label }),
          detail: t("desktop.channel.restoreDetail", { label: current.label, reason: message, folder: backup }),
          buttons: [t("desktop.channel.restoreButton"), t("desktop.button.later")],
          byItself: true,
        });
        if (answer === 0) {
          try {
            restoring = restoreBackup(backup, /** @type {{ store: string }} */ (chosen).store);
            const kept = /** @type {string} */ (await restoring);
            recovery = null;
            shell.whenServerReady(() =>
              shell.tell(t("desktop.channel.restored"), t("desktop.channel.restoredDetail", { folder: kept })),
            );
            return true;
          } catch (error) {
            const left = /** @type {{ kept?: string | null }} */ (error).kept;
            log(`The backup could not be restored: ${error}`);
            // A store that is not whole again is opened by no Engine: the app says where the data is and ends.
            if (left) return t("desktop.channel.restoreFailedDetail", { folder: left });
            const detail = t("desktop.channel.backedUpDetail", { folder: backup });
            shell.whenServerReady(() => shell.tell(t("desktop.channel.restoreFailed"), detail));
            return true;
          } finally {
            restoring = null;
          }
        }
      }
      shell.whenServerReady(() => {
        if (blockedToo && shell.blocked()) return void (givenUp = false);
        tellBuiltIn(message);
      });
      return true;
    },

    /** Whether the backup is being put back, which a quit waits for. */
    restoring: () => restoring !== null,

    /** Ends what runs. @param {number} [wait] */
    async stop(wait = 0) {
      stopped = true;
      work?.cancel.abort();
      // A restore is not cut short: the store would be half one, half the other.
      await restoring?.catch(() => {});
      await Promise.race([work?.ended, new Promise((done) => setTimeout(done, wait))]);
    },

    /**
     * Why source mode cannot be turned on: a channel is chosen, or one still runs until the next start of the app after
     * a switch for later. Null when it can.
     */
    sourceModeRefused: () => {
      const chosen = settings.channel ?? (running ? current : undefined);
      return chosen ? t("desktop.channel.noSourceMode", { label: chosen.label }) : null;
    },
    /** Says that a setting could not be saved. @param {unknown} error */
    notSaved: (error) => shell.tell(t("desktop.settingNotSaved"), String(error)),
    /** Why a switch accepted while source mode built its copy was not saved. */
    sourceModeBusy: () => t("desktop.channel.sourceModeBusy"),
    /** The line of a switch's question when source mode is on. */
    sourceModeGoesOff: () => t("desktop.channel.sourceModeGoesOff"),
    /** @param {{ label: string, branch: string }} to */
    notListed: (to) => t("desktop.channel.notListed", { label: to.label, branch: to.branch }),

    /**
     * Whether the repository's list, as the app reads it itself, has this channel on this branch.
     * @param {{ id: string, branch: string }} wanted
     */
    isListed: listed,
  };
}
/** @typedef {ReturnType<typeof createChannelMode>} ChannelMode */
