// @ts-check
// Source mode (README, "Source mode"): the installed app runs the Engine from a copy of its own source, which it
// downloads, checks, installs and builds. source-copy.mjs does the work on the disk, and this has the requests, the
// windows, the person's switch and the way back to the built-in Engine. After an update of the app it brings what was
// changed in the earlier copy to the new version (source-changes.mjs). main.mjs loads it only once source mode is used,
// and lends it what it needs of the shell.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { Readable } from "node:stream";
import { stripVTControlCharacters } from "node:util";
import { app, session } from "electron";
import { RESTART_EXIT_CODE } from "../scripts/server-supervisor.mjs";
import { t } from "./language.mjs";
import {
  ARCHIVES,
  copiedVersions,
  copyPlaces,
  earlierCopy,
  installAndBuild,
  LEFT_OUT,
  makeDownloadFolder,
  otherStorageFormat,
  placeCopy,
  placePnpm,
  placesIn,
  pnpmPin,
  readList,
  readOriginals,
  readRecord,
  REGISTRY,
  remove,
  saveArchive,
  SourceError,
  unpacked,
  unpackSource,
  whyNotStarted,
  writeRecord,
} from "./source-copy.mjs";
import { freeSpace, renameTrying } from "./take-over.mjs";

/** @typedef {import("./source-copy.mjs").SourceProblem} SourceProblem */
/** @typedef {import("./source-copy.mjs").EarlierCopy} EarlierCopy */
/** @typedef {{ reason: import("./source-copy.mjs").SourceReason, message: string, detail: string }} Told */
/**
 * The files of an earlier copy whose changes do not fit this version of the app, which the person was told: turned on
 * again, source mode goes on without them.
 * @typedef {{ commit: string, copy: string, files: string[] }} LeftOut
 */
/**
 * How a run ended. "busy": another one is still going on. "built-in": the copy was built, but its server did not work,
 * so the built-in Engine runs. "running" is what state() says; a copy built while source mode is off does not run.
 * @typedef {{ outcome: "cancelled" | "busy" } | { outcome: "failed", problem: Told }} NotDone
 * @typedef {NotDone | { outcome: "done", running: boolean } | { outcome: "built-in", running: false, problem: Told }} SourceOutcome
 */

/** @typedef {"turning-on" | "updating" | "rebuilding"} Work */

/** What a change in the copy can be the reason for, before its server ever started. */
const CHANGES_BREAK = ["install", "build", "storage"];

const GIB = 1024 ** 3;
/** What a copy takes on the disk with its libraries and its build, and some room to work in (README has the measures). */
const ROOM = 4 * GIB;
/**
 * The same after an update of the app. The earlier copy gives its room for libraries and builds, and most libraries, so
 * this is for the source, the libraries that changed and the build.
 */
const UPDATE_ROOM = 2 * GIB;
/** Of the files whose changes do not fit, a message names as many. The log has them all. */
const NAMED = 10;
/** What of it stays in use, about. */
const KEPT = 2.5 * GIB;
/** The download beside the source: pnpm and the libraries, about (README, "Measures"). */
const LIBRARIES = 545_000_000;
/** The question names the whole download in steps of this, because the libraries differ by system. */
const STEP = 50 * 1024 ** 2;
/** A download that brings nothing for this long has stopped, and one that takes longer than this in all is given up. */
const STALL_MS = 60_000;
const DOWNLOAD_LIMIT_MS = 60 * 60_000;
const PNPM_LIMIT = 64 * 1024 * 1024;
/** A copy's server that stops within this time counts as one that does not work. */
const EARLY_MS = 60_000;
/** A copy's server that is not ready after this time is stopped. */
const START_LIMIT_MS = 5 * 60_000;

/**
 * Where the archive comes from: GitHub, or a test's stand-in on this computer, by number, so no name is looked up. What
 * comes from either has to match the list.
 * @param {string | undefined} named MARINARA_DESKTOP_SOURCE_FEED
 */
export function archivesAddress(named) {
  const url = named && URL.canParse(named) ? new URL(named) : null;
  const onThisComputer = url?.protocol === "http:" && ["127.0.0.1", "[::1]"].includes(url.hostname);
  return url && onThisComputer ? `${url.origin}/` : ARCHIVES;
}

/**
 * The program that runs the copy as Node. A signed macOS app with the hardened runtime loads only libraries that Apple
 * or its own developer signed, and the copy's native modules come from npm. Electron's helper for plug-ins may load
 * them (entitlements.mac.plugin.plist), and what it starts through process.execPath is that helper again.
 */
function nodeProgram() {
  if (process.platform !== "darwin") return process.execPath;
  const helper = `${basename(process.execPath)} Helper (Plugin)`;
  return join(dirname(process.execPath), "../Frameworks", `${helper}.app/Contents/MacOS`, helper);
}

/**
 * @param {object} shell What main.mjs lends.
 * @param {{ sourceMode: boolean, sourceTold?: string, sourceLeftOut?: LeftOut }} shell.settings The shell's settings.
 * @param {() => unknown} shell.saveSettings Returns the error when it could not.
 * @param {(message: string, detail: string) => void} shell.tell A line in the log now, and a message once the server is ready.
 * @param {(question: { message: string, detail: string, byItself: boolean }) => Promise<boolean>} shell.ask Shows a
 *   question with Accept and Decline.
 * @param {(what: { title: string, line: string, note: string, onCancel: () => void }) =>
 *   Promise<{ show: (line: string, done: number) => void, close: () => void } | null>} shell.progressWindow
 * @param {(bytes: number, digits?: number) => string} shell.size
 * @param {(value: number) => string} shell.count
 * @param {(names: string[], most: number) => string} shell.firstOf The first of them, and how many more there are.
 * @param {() => string} shell.logLocation
 * @param {() => boolean} shell.updating An update is being downloaded or installed.
 * @param {(action: () => void) => void} shell.whenServerReady
 * @param {() => Promise<void>} shell.restartServer Stops the server and starts it again, from the copy or not. Resolves
 *   once the new one is ready.
 * @param {() => Promise<unknown>} shell.said Resolves once the server that asked for a run has said what it had to say.
 * @param {() => boolean} shell.blocked The server that is ready cannot open the data, and only shows a page that says why.
 */
export function createSourceMode(shell) {
  const { settings } = shell;
  const home = join(app.getPath("userData"), "source");
  const list = readList(import.meta.dirname);
  const places = list && copyPlaces(home, list);
  const program = nodeProgram();
  const archives = archivesAddress(process.env.MARINARA_DESKTOP_SOURCE_FEED);
  const earlyMs = Number(process.env.MARINARA_DESKTOP_SOURCE_EARLY_MS) || EARLY_MS;
  /** @type {Electron.Session | null} */
  let requests = null;
  /** @type {{ kind: Work, cancel: AbortController, ended: Promise<unknown> } | null} */
  let work = null;
  /** The question about changes that do not fit is open. */
  let asking = false;
  /** This run of the app has begun what an update of the app leaves to do. */
  let begun = false;
  /** The folder that the running server heard of when it started (idleCopy). @type {string | null} */
  let heard = null;
  let stopped = false;
  /** The running server is the copy's, since when. */
  let startedAt = 0;
  let serverStarts = 0;
  let early = 0;
  let late = false;
  /** The copy's server is ready, but it cannot open the data. */
  let cannotOpen = false;
  /** The copy's server did not work in this run of the app. */
  let givenUp = false;
  /** Why the copy does not run, or what stopped the last run. @type {Told | null} */
  let why = null;

  const log = (/** @type {string} */ line) => void process.stdout.write(`  [source mode] ${line}\n`);

  /** The sentence for a reason. @param {SourceProblem} problem @param {Record<string, string | number>} [values] */
  function sentence({ reason, detail }, values = {}) {
    const folder = places?.folder ?? home;
    switch (reason) {
      case "no-list":
        return t("desktop.source.noList");
      case "no-room":
        return t("desktop.source.noRoom", { needed: values.needed, free: values.free, folder: home });
      case "room-unknown":
        return t("desktop.source.roomUnknown", { folder: home, detail });
      case "offline":
        return t("desktop.source.offline", { server: values.server });
      case "not-found":
        return t("desktop.source.notFound", { commit: list?.commit ?? "" });
      case "busy":
        return t("desktop.update.busy");
      case "answer":
        return t("desktop.source.answer", { server: values.server, code: values.code });
      case "different":
        return t("desktop.source.different");
      case "pnpm":
        return t("desktop.source.pnpm");
      case "install":
        return t("desktop.source.install", { folder });
      case "build":
        return t("desktop.source.build", { folder });
      case "cancelled":
        return t("desktop.source.cancelled", { folder });
      case "cut-off":
        return t("desktop.source.cutOff", { folder });
      case "stopped":
        return t("desktop.source.stopped", { folder });
      case "late":
        return t("desktop.source.late", { folder, minutes: START_LIMIT_MS / 60_000 });
      case "blocked":
        return t("desktop.source.blocked", { folder });
      case "storage":
        return t("desktop.source.storage");
      case "gone":
        return t("desktop.source.gone", { folder });
      case "other-version":
        return t("desktop.source.otherVersion", { copy: values.copy, running: list?.version ?? "" });
      case "does-not-fit":
        return t("desktop.source.doesNotFit", {
          ...{ copy: values.copy, running: list?.version ?? "", files: values.files, folder: values.folder },
        });
      case "no-earlier-list":
        return t("desktop.source.noEarlierList", { copy: values.copy, folder: values.folder });
      default:
        return t("desktop.source.failed", { detail: detail.split("\n")[0].replace(/\.$/u, "") });
    }
  }

  /** What an error is, with its sentence. The details go to the log. @param {unknown} error @returns {Told} */
  function told(error) {
    const detail = String(/** @type {Error} */ (error)?.message ?? error);
    const code = String(/** @type {any} */ (error)?.code ?? "");
    // What zlib cannot read is no archive of the source.
    const reason = error instanceof SourceError ? error.reason : /^Z_/u.test(code) ? "different" : "other";
    log(`Failed (${reason}): ${detail.split("\n")[0]}`);
    return { reason, detail, message: sentence({ reason, detail }, error instanceof SourceError ? error.values : {}) };
  }

  const running = () => startedAt > 0 && !cannotOpen;
  /** The problem of a copy that is there and would write another storage format, or null. */
  function storageProblem() {
    const problem = list && places && readRecord(places) ? otherStorageFormat(places.folder, list) : null;
    return problem && { ...problem, message: sentence(problem) };
  }
  /** Says why a copy that would write another storage format is not built. @param {Told} problem */
  function refuse(problem) {
    log(`Not built (${problem.detail}).`);
    why = problem;
    shell.tell(t("desktop.source.notRebuilt"), problem.message);
  }
  /** Whether the server's next start is the copy's. */
  const works = () =>
    !givenUp &&
    !!list &&
    !!places &&
    !whyNotStarted(readRecord(places), list) &&
    !otherStorageFormat(places.folder, list, true);

  /** The copy's folder when the built-in Engine runs although source mode is on, or null. */
  function toRepair() {
    const record = settings.sourceMode && startedAt === 0 && places ? readRecord(places) : null;
    const ours = record && list && record.version === list.version && record.commit === list.commit;
    return ours && places ? places.folder : null;
  }

  /** The copy of an earlier version, while this one has none. */
  const earlier = () => (list && places && !readRecord(places) ? earlierCopy(home, list) : null);
  /** Why nothing of an earlier copy can come along, when the app cannot tell what was changed in it. */
  function unlisted() {
    const from = earlier();
    if (!from || from.list) return null;
    const { list: detail, folder } = from.places;
    return new SourceError("no-earlier-list", detail, { copy: from.record.version, folder });
  }
  /** The free space that a new copy needs. @param {EarlierCopy | null} from */
  const roomFor = (from) => (from && existsSync(from.places.store) ? UPDATE_ROOM : ROOM);
  /** Which files of an earlier copy the person knows are left out. @param {EarlierCopy} from */
  function toLeaveOut(from) {
    const { commit, copy, files } = settings.sourceLeftOut ?? {};
    return files && commit === list?.commit && copy === basename(from.places.folder) ? files : [];
  }
  /**
   * An update of the app has left something to do: the changes of an earlier copy are not in this version's copy yet, or
   * that copy was made for them and never finished. When it did not build or its server did not work, a change in it has
   * to be repaired first.
   */
  function updateLeft() {
    if (!list || !places) return false;
    const record = readRecord(places);
    if (!record) return !!earlierCopy(home, list)?.list;
    const { reason } = whyNotStarted(record, list) ?? {};
    return !!record.before && !!reason && !["build", "storage", "stopped", "late", "blocked"].includes(reason);
  }

  /**
   * Writes how this version's copy is. What an update of the app wrote about it stays.
   * @param {import("./source-copy.mjs").CopyRecord["state"]} state @param {SourceProblem} [problem]
   */
  function mark(state, problem) {
    if (!list || !places) return;
    if (problem && CHANGES_BREAK.includes(problem.reason)) keepEarlier();
    /** @type {import("./source-copy.mjs").CopyRecord} */
    const { problem: _, ...record } = readRecord(places) ?? { version: list.version, commit: list.commit, state };
    writeRecord(places, { ...record, state, ...(problem ? { problem } : {}) });
  }

  /**
   * This copy did not build or start. While the earlier one is still there for it, that one stays then: a repair can take
   * a change out of this copy (FromEarlier).
   */
  function keepEarlier() {
    try {
      const record = places && readRecord(places);
      if (places && record?.before) writeRecord(places, { ...record, broke: true });
    } catch (error) {
      log(`The record of the copy could not be written (${error}).`);
    }
  }

  /** What a run that built the copy comes to, once the next server is ready. @returns {SourceOutcome} */
  function whatRuns() {
    if (running()) return { outcome: "done", running: true };
    const problem = why ?? { reason: "stopped", detail: "", message: sentence({ reason: "stopped", detail: "" }) };
    return { outcome: "built-in", running: false, problem };
  }

  /** The built-in Engine runs although source mode is on: says why. @param {string} message */
  const tellBuiltIn = (message) =>
    shell.tell(
      t("desktop.source.builtIn"),
      t("desktop.source.builtInDetail", { reason: message, log: shell.logLocation() }),
    );

  // ── Requests ──
  // They go through a session of their own, which is in memory only and refuses every address but the archive and pnpm.

  /**
   * One request, with the bytes of its answer.
   * @param {string} address @param {string} server Its name for a message. @param {AbortSignal} signal
   */
  async function* ask(address, server, signal) {
    if (!requests) {
      requests = session.fromPartition("source-mode", { cache: false });
      requests.setUserAgent(`MarinaraEngine/${app.getVersion()}`, "en");
      requests.webRequest.onBeforeRequest(({ url }, answer) =>
        answer({ cancel: url !== `${archives}${list?.commit}` && !url.startsWith(`${REGISTRY}@pnpm/exe.`) }),
      );
    }
    log(`Asking for ${address}`);
    const stalled = new AbortController();
    const timer = setTimeout(() => stalled.abort(), STALL_MS);
    const limited = AbortSignal.any([signal, stalled.signal, AbortSignal.timeout(DOWNLOAD_LIMIT_MS)]);
    try {
      const response = await requests.fetch(address, { credentials: "omit", signal: limited });
      const { ok, status, body } = response;
      if (!ok || !body) {
        const reason = status === 404 ? "not-found" : status === 403 || status === 429 ? "busy" : "answer";
        // The registry has pnpm and refuses nobody: its answers get the general sentence.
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

  /**
   * Downloads the source of the app's own commit into a new folder, checks every file of it against the list, puts what
   * was changed in an earlier copy on top, and only then puts the folder in its place. Nothing in it has run by then, and
   * a failure or a cancel leaves no part of a copy. The earlier copy stays as it is.
   * @param {import("./source-copy.mjs").SourceList} list @param {import("./source-copy.mjs").CopyPlaces} places
   * @param {EarlierCopy | null} from @param {AbortSignal} signal @param {(line: string, done: number) => void} show
   */
  async function download(list, places, from, signal, show) {
    mkdirSync(home, { recursive: true, mode: 0o700 });
    let free;
    try {
      free = await freeSpace(home);
    } catch (error) {
      throw new SourceError("room-unknown", String(/** @type {Error} */ (error)?.message ?? error));
    }
    const room = roomFor(from);
    if (free < room)
      throw new SourceError("no-room", `${free} bytes free`, { needed: shell.size(room), free: shell.size(free) });
    const folder = await makeDownloadFolder(home, places.own);
    const fetched = `${folder}.tar.gz`;
    try {
      // One that is there was checked already, by a run that ended before its copy was in place. It is checked again.
      const [archive, isThere] = existsSync(places.archive) ? [places.archive, true] : [fetched, false];
      const total = list.download ?? list.bytes;
      if (!isThere)
        await saveArchive(ask(`${archives}${list.commit}`, "GitHub", signal), list, archive, (bytes) => {
          const values = { size: shell.size(bytes), total: shell.size(Math.max(bytes, total)) };
          show(t("desktop.source.downloading", values), Math.min(bytes / total, 1) * 0.18);
        });
      signal.throwIfAborted();
      await unpackSource(unpacked(archive), list, folder, (bytes) => {
        signal.throwIfAborted();
        show(t("desktop.source.checking"), 0.18 + (bytes / list.bytes) * 0.02);
      }).catch(async (error) => {
        if (isThere && !signal.aborted) await remove(archive);
        throw error;
      });
      log(`All files of the source of ${list.version} (${list.commit}) match the list.`);
      if (!isThere) {
        mkdirSync(places.own, { recursive: true });
        renameTrying(archive, places.archive);
      }
      const back = from && (await bringBack(list, from, folder, signal, show));
      signal.throwIfAborted();
      placeCopy(folder, places, list, back ?? {});
      log(`The source of ${list.version} is in ${places.folder}.`);
    } catch (error) {
      for (const path of [folder, fetched]) await remove(path);
      throw error;
    }
  }

  /**
   * Puts the changes of an earlier copy on top of the new source. Files that do not fit end this, unless the person has
   * been told of each of them: source mode is off then, and turned on again it goes on without them.
   * @param {import("./source-copy.mjs").SourceList} list @param {EarlierCopy} from @param {string} folder
   * @param {AbortSignal} signal @param {(line: string, done: number) => void} show
   * @returns {Promise<import("./source-copy.mjs").FromEarlier>}
   */
  async function bringBack(list, from, folder, signal, show) {
    show(t("desktop.source.puttingBack"), 0.2);
    const { putBack } = await import("./source-changes.mjs");
    const copy = basename(from.places.folder);
    // A copy without a list does not get here (unlisted).
    const older = { places: from.places, list: /** @type {import("./source-copy.mjs").SourceList} */ (from.list) };
    const { changes, leftOut, taken } = await putBack(older, folder, list, signal);
    log(`${changes.length} files are changed in ${copy}. ${leftOut.length} of them do not fit ${list.version}.`);
    for (const path of leftOut) log(`| does not fit: ${path}`);
    const known = toLeaveOut(from);
    if (leftOut.some((path) => !known.includes(path))) {
      settings.sourceLeftOut = { commit: list.commit, copy, files: leftOut };
      settings.sourceMode = false;
      shell.saveSettings();
      throw new SourceError("does-not-fit", leftOut.join("\n"), {
        ...{ copy: from.record.version, files: shell.firstOf(leftOut, NAMED), folder: from.places.folder },
      });
    }
    return { before: copy, taken, ...(leftOut.length > 0 ? { leftOut } : {}) };
  }

  /**
   * Installs the copy's libraries and builds it. Its record says how that ended.
   * @param {import("./source-copy.mjs").SourceList} list @param {import("./source-copy.mjs").CopyPlaces} places
   * @param {AbortSignal} signal @param {(line: string, done: number) => void} show
   */
  async function build(list, places, signal, show) {
    const { state, before } = readRecord(places) ?? {};
    // Also here: the copy can have changed since the look before the Engine was stopped.
    const other = otherStorageFormat(places.folder, list);
    if (other) {
      // A copy that was built before stays as it was.
      if (state !== "ready") mark("failed", other);
      throw new SourceError(other.reason, other.detail);
    }
    mark("building");
    try {
      if (before) {
        const { takeBuildOut } = await import("./source-changes.mjs");
        await takeBuildOut(placesIn(join(home, basename(before))), places);
      }
      if (!existsSync(places.pnpm)) {
        // As the app's own version has them: with changes of an earlier copy, the ones in the folder can be others.
        const names = ["package.json", "pnpm-lock.yaml"];
        const originals = await readOriginals(places.archive, list, names);
        const [manifest, lockfile] = names.map((name) =>
          String(originals.get(name) ?? readFileSync(join(places.folder, name))),
        );
        const pin = pnpmPin(manifest, lockfile);
        const parts = [];
        let bytes = 0;
        for await (const part of ask(pin.address, new URL(REGISTRY).host, signal)) {
          parts.push(part);
          bytes += part.length;
          if (bytes > PNPM_LIMIT)
            throw new SourceError("pnpm", `pnpm ${pin.version} is larger than ${PNPM_LIMIT} bytes`);
        }
        await placePnpm(Buffer.concat(parts), pin, places.pnpm);
        log(`pnpm ${pin.version} is in place, and its hash is the one in the source's pnpm-lock.yaml.`);
      }
      const began = Date.now();
      let step = "";
      await installAndBuild(places, {
        ...{ program, signal, commit: list.commit },
        onLine: (line) => log(`| ${line}`),
        onStep: ({ step: now, done, all }) => {
          if (now !== step) log(`${now} after ${((Date.now() - began) / 1000).toFixed(1)} s`);
          step = now;
          const share = done / (all || 1);
          if (now === "build")
            show(
              t("desktop.source.building", { part: shell.count(done + 1), parts: shell.count(all) }),
              0.6 + share * 0.4,
            );
          else
            show(t("desktop.source.installing", { done: shell.count(done), all: shell.count(all) }), 0.2 + share * 0.4);
        },
      });
      log(`The copy is built after ${((Date.now() - began) / 1000).toFixed(1)} s.`);
      const built = otherStorageFormat(places.folder, list, true);
      if (built) throw new SourceError(built.reason, built.detail);
      mark("ready");
      givenUp = false;
      early = 0;
    } catch (error) {
      const reason = signal.aborted ? "cancelled" : error instanceof SourceError ? error.reason : "other";
      const detail = String(/** @type {Error} */ (error)?.message ?? error);
      mark("failed", { reason, detail });
      throw error;
    }
  }

  /**
   * Does something in a progress window with Cancel, one thing at a time.
   * @param {Work} kind @param {string} title
   * @param {(signal: AbortSignal, show: (line: string, done: number) => void) => Promise<void>} action
   * @returns {Promise<NotDone | { outcome: "done" }>}
   */
  async function run(kind, title, action) {
    if (work) return { outcome: "busy" };
    why = null;
    const cancel = new AbortController();
    const ended = (async () => {
      const progress = await shell.progressWindow({
        title,
        line: t("desktop.source.starting"),
        note: t("desktop.source.note"),
        onCancel: () => cancel.abort(),
      });
      try {
        if (!progress) cancel.abort();
        cancel.signal.throwIfAborted();
        await action(cancel.signal, (line, done) => progress?.show(line, done));
        return { outcome: /** @type {const} */ ("done") };
      } catch (error) {
        if (!cancel.signal.aborted) return { outcome: /** @type {const} */ ("failed"), problem: (why = told(error)) };
        log("Cancelled.");
        return { outcome: /** @type {const} */ ("cancelled") };
      } finally {
        progress?.close();
      }
    })();
    work = { kind, cancel, ended };
    const outcome = await ended;
    work = null;
    return outcome;
  }

  const refuseDuringUpdate = () => {
    if (shell.updating()) throw new SourceError("other", t("desktop.source.duringUpdate"));
  };

  /**
   * Makes the copy of this version if there is none, with the changes of an earlier one, and builds it if it has to be. A
   * cancel removes a copy that this made, unless changes of an earlier copy are in it: that one goes on another time.
   * @param {AbortSignal} signal @param {(line: string, done: number) => void} show
   */
  async function makeCopy(signal, show) {
    refuseDuringUpdate();
    if (!list || !places) throw new SourceError("no-list");
    begun = true;
    const found = readRecord(places);
    const problem = whyNotStarted(found, list);
    if (problem?.reason === "other-version")
      throw new SourceError("other-version", problem.detail, { copy: found?.version ?? "" });
    const other = found && storageProblem();
    if (other) throw new SourceError(other.reason, other.detail);
    const blind = unlisted();
    if (blind) throw blind;
    const from = found ? null : earlierCopy(home, list);
    try {
      if (!found) await download(list, places, from, signal, show);
      if (problem) await build(list, places, signal, show);
    } catch (error) {
      if (signal.aborted && !found && !from) for (const folder of [places.folder, places.own]) await remove(folder);
      throw error;
    }
  }

  /** Starts the Engine from the copy, once the server has said what it had to say. @returns {Promise<SourceOutcome>} */
  async function startCopy() {
    if (startedAt === 0) {
      await shell.said();
      await shell.restartServer();
    }
    return whatRuns();
  }

  /**
   * What an update of the app leaves to do: the copy of the new version with the changes of the earlier one, or the rest
   * of that when it was cut off. The Engine that runs goes on until then.
   * @param {boolean} [asked] Somebody asked for it, and hears how it ends each time.
   * @returns {Promise<SourceOutcome>}
   */
  async function update(asked = false) {
    const result = await run("updating", t("desktop.source.updating"), async (signal, show) => {
      const cancelled = new Promise((_done, fail) => signal.addEventListener("abort", () => fail(signal.reason)));
      // Professor Mari may still be changing a copy that is there already.
      await Promise.race([shell.said(), cancelled]);
      await makeCopy(signal, show);
    });
    if (result.outcome === "done") return settings.sourceMode ? startCopy() : { ...result, running: false };
    if (result.outcome === "busy" || stopped) return result;
    if (result.outcome === "failed" && result.problem.reason === "does-not-fit") return goOnWithout(result);
    await notUpdated(result, asked);
    return result;
  }

  /**
   * The changes of an earlier copy do not run in this version yet: says why. What a later start can mend is told once.
   * What a change in the copy can be the reason for is Professor Mari's to repair, and her server hears of the copy.
   * @param {Exclude<NotDone, { outcome: "busy" }>} result @param {boolean} asked
   */
  async function notUpdated(result, asked) {
    const problem =
      result.outcome === "failed"
        ? result.problem
        : { reason: /** @type {const} */ ("cancelled"), detail: "", message: t("desktop.source.updateCancelled") };
    const again = updateLeft();
    if (CHANGES_BREAK.includes(problem.reason) && toRepair() !== heard) {
      await shell.said();
      await shell.restartServer();
    }
    why = problem;
    // The first one counts what is told as told.
    if (!toldNow(problem.reason) && !asked && again) return;
    const folder = (places && readRecord(places) ? places : earlier()?.places)?.folder ?? home;
    const lines = again
      ? [t("desktop.source.changesKept", { reason: problem.message, folder }), t("desktop.source.triesAgain")]
      : [t("desktop.source.repairs", { reason: problem.message })];
    shell.tell(t("desktop.source.builtIn"), [...lines, shell.logLocation()].join(" "));
  }

  /**
   * Some changes of the earlier copy do not fit: says so, and offers to go on without them. Nothing is in place, and
   * source mode is off, so the person can also turn it on later.
   * @param {Extract<NotDone, { outcome: "failed" }>} result @returns {Promise<SourceOutcome>}
   */
  async function goOnWithout(result) {
    const { message } = result.problem;
    log(message);
    asking = true;
    const accepted = await shell
      .ask({
        message: t("desktop.source.someDoNotFit"),
        detail: `${message}\n\n${t("desktop.source.goOnWithout")}`,
        byItself: true,
      })
      .finally(() => (asking = false));
    return accepted ? turnOn() : result;
  }

  /** Whether the person has yet to hear of this reason, for this version of the app. It counts as told then. */
  function toldNow(/** @type {string} */ reason) {
    const key = `${list?.version} ${list?.commit} ${reason}`;
    if (settings.sourceTold === key) return false;
    settings.sourceTold = key;
    shell.saveSettings();
    return true;
  }

  /**
   * The earlier copies whose changes are all in this one go once its server has run for so long that a stop is no early
   * one any more. Another start of the server waits anew, and so does the next start of the app.
   * @param {number} start Which start of the server this is for.
   */
  function removeEarlierLater(start) {
    const isSame = () => start === serverStarts && running();
    if (!isSame()) return;
    const wait = setTimeout(() => void (isSame() && removeEarlierCopies()), startedAt + earlyMs - Date.now());
    wait.unref();
  }
  async function removeEarlierCopies() {
    if (!places) return;
    try {
      const { removeEarlier } = await import("./source-changes.mjs");
      const { gone, kept } = await removeEarlier(places);
      for (const folder of gone) log(`Removed ${folder}: its changes are in the new copy.`);
      if (kept) log(`Kept ${kept.folder}: ${kept.why}.`);
    } catch (error) {
      log(`An earlier copy could not be removed (${error}). The app tries again when it starts from the copy.`);
    }
  }

  /**
   * Turns source mode on: downloads and checks the source, installs its libraries, builds it, and starts the Engine from
   * it. The Engine keeps running until then. A copy that is there already is built if it has to be, and never downloaded
   * again. The changes of an earlier version's copy come along. A failure keeps the copy, and says why. When those
   * changes can be the reason, source mode is on all the same: only then can Professor Mari repair them.
   * @returns {Promise<SourceOutcome>}
   */
  async function turnOn() {
    const result = await run("turning-on", t("desktop.source.turningOn"), async (signal, show) => {
      /** @type {unknown} */
      let failed = null;
      await makeCopy(signal, show).catch((error) => {
        const { before, problem } = (places && readRecord(places)) ?? {};
        if (!before || !problem || !CHANGES_BREAK.includes(problem.reason)) throw error;
        failed = error;
      });
      const before = { ...settings };
      settings.sourceMode = true;
      delete settings.sourceTold;
      delete settings.sourceLeftOut;
      const notSaved = shell.saveSettings();
      if (notSaved) Object.assign(settings, before);
      if (failed ?? notSaved) throw failed ?? notSaved;
    });
    if (result.outcome === "done") return startCopy();
    if (result.outcome === "failed") {
      if (result.problem.reason === "does-not-fit") return goOnWithout(result);
      if (settings.sourceMode) {
        await notUpdated(result, true);
        return result;
      }
      const detail = t("desktop.source.notOnDetail", { reason: result.problem.message, log: shell.logLocation() });
      shell.tell(t("desktop.source.notOn"), detail);
    }
    return result;
  }

  return {
    turnOn,

    /**
     * Turns source mode off: the next start of the server is the built-in Engine. It deletes nothing, and the copy is
     * used again when source mode is turned on. Returns the error when the setting could not be saved, and it is then on
     * as before.
     */
    turnOff() {
      if (!settings.sourceMode) return null;
      settings.sourceMode = false;
      const notSaved = shell.saveSettings();
      if (notSaved) settings.sourceMode = true;
      else why = null;
      return notSaved;
    },

    /** Turns source mode off and starts the built-in Engine, which reads then that it is off. */
    async leave() {
      const notSaved = this.turnOff();
      if (notSaved) return shell.tell(t("desktop.settingNotSaved"), String(notSaved));
      await shell.said();
      await shell.restartServer();
    },

    /**
     * The question before source mode is turned on, or off. Her reason stands in a line of its own above the app's
     * sentences.
     * @param {"on" | "off"} to @param {string} [reason] Professor Mari's words, made plain (plainReason).
     */
    question(to, reason) {
      if (to === "off") return { message: t("desktop.source.offQuestion"), detail: t("desktop.source.offDetail") };
      const from = earlier();
      const leftOut = from ? toLeaveOut(from) : [];
      // The new copy gets the libraries that the earlier one downloaded.
      const less = !!from && existsSync(from.places.store);
      const download = Math.ceil(((list?.download ?? 0) + (less ? 0 : LIBRARIES)) / STEP) * STEP;
      const blind = unlisted();
      const lines = [
        ...(reason === undefined ? [] : [t("desktop.source.askedBy", { reason })]),
        t("desktop.source.about"),
      ];
      // Nothing is downloaded then.
      if (blind) lines.push(sentence({ reason: blind.reason, detail: "" }, blind.values));
      else
        lines.push(
          ...(from ? [t("desktop.source.comeAlong", { copy: from.record.version })] : []),
          ...(from && leftOut.length > 0
            ? [
                t("desktop.source.leavesOut", {
                  ...{ running: list?.version ?? "", files: shell.firstOf(leftOut, NAMED), folder: from.places.folder },
                }),
              ]
            : []),
          places && readRecord(places)
            ? t("desktop.source.copyThere", { folder: places.folder })
            : t(less ? "desktop.source.downloadsLess" : "desktop.source.downloads", {
                ...{ download: shell.size(download, 0), needed: shell.size(roomFor(from)), kept: shell.size(KEPT) },
              }),
          t("desktop.source.takes"),
        );
      return { message: t("desktop.source.question"), detail: lines.join("\n\n") };
    },

    /**
     * Builds the copy again after a change in it, and installs its libraries if they changed, then starts the Engine
     * from it. The built-in Engine runs meanwhile, because the build replaces the files that a server of the copy reads.
     * Cancelled or refused before the build began, it leaves the copy as it was, and the Engine runs from that. A copy
     * that would write another storage format is refused first of all, and the Engine that runs goes on.
     * @returns {Promise<SourceOutcome>}
     */
    async rebuild() {
      // After an update of the app there is no copy to build yet, or one that was never finished.
      if (settings.sourceMode && !work && updateLeft()) return update(true);
      const other = work ? null : storageProblem();
      if (other) {
        refuse(other);
        return { outcome: "failed", problem: other };
      }
      const result = await run("rebuilding", t("desktop.source.rebuilding"), async (signal, show) => {
        refuseDuringUpdate();
        if (!list || !places) throw new SourceError("no-list");
        const cancelled = new Promise((_done, fail) => signal.addEventListener("abort", () => fail(signal.reason)));
        // Also when the built-in Engine runs already: Professor Mari's run is over then, so the build reads no file that
        // she is still changing.
        await Promise.race([shell.said(), cancelled]);
        if (startedAt > 0) {
          // A server that is still starting is waited for first, so that a cancel meanwhile leaves no restart behind.
          await Promise.race([new Promise((ready) => shell.whenServerReady(() => ready(null))), cancelled]);
          await Promise.race([shell.restartServer(), cancelled]);
        }
        // Only now, so that the built-in Engine runs when the copy is not there any more.
        const record = readRecord(places);
        const problem = whyNotStarted(record, list);
        if (problem?.reason === "gone" || problem?.reason === "other-version")
          throw unlisted() ?? new SourceError(problem.reason, problem.detail, { copy: record?.version ?? "" });
        await build(list, places, signal, show);
      });
      if (result.outcome === "busy") return result;
      if (!settings.sourceMode) return result.outcome === "done" ? { ...result, running: false } : result;
      // The copy can run: it was built now, or this build has not begun and the copy is as it was. The built-in Engine
      // hands over to it then (startedAt is 0). A server of the copy runs on, or the next one is the copy's again.
      const next = works();
      if (next && startedAt === 0) {
        await shell.said();
        await shell.restartServer();
      }
      if (result.outcome === "done") return whatRuns();
      if (result.outcome === "failed") {
        if (next) shell.tell(t("desktop.source.notRebuilt"), result.problem.message);
        else tellBuiltIn(result.problem.message);
      }
      if (result.outcome === "cancelled" && !next) {
        why = { reason: "cancelled", detail: "", message: sentence({ reason: "cancelled", detail: "" }) };
        tellBuiltIn(why.message);
      }
      return result;
    },

    /** Why the copy that is there may not be built or started: it would write another storage format. */
    storageProblem,
    refuse,

    /** What source mode is now, for whoever shows it. Its texts are in the app's language. */
    state() {
      const record = places && readRecord(places);
      return {
        /** This app carries the list of its source files. */
        available: list !== null,
        on: settings.sourceMode,
        /** The server that runs now is the copy's, and it can open the data. */
        running: running(),
        work: work?.kind ?? null,
        copy: places && record ? { ...record, folder: places.folder } : null,
        /** Why the copy does not run, or what stopped the last run. */
        problem: why,
        /** Where the changes are that did not fit this version, while the copy has that folder. */
        ...(places && record && existsSync(join(places.folder, LEFT_OUT))
          ? { leftOut: join(places.folder, LEFT_OUT) }
          : {}),
        /** What turning it on downloads, in bytes: the source, and about how much pnpm and the libraries take. */
        download: { source: list?.download ?? 0, libraries: LIBRARIES },
      };
    },

    /** Whether a run is going on, or its question is open. An update would replace the program that it uses. */
    working: () => work !== null || asking,

    /**
     * What the server starts from now: the copy, or null for the built-in Engine. It says once why it is not the copy.
     * @returns {{ entry: string, folder: string, program: string } | null}
     */
    toStart() {
      serverStarts += 1;
      startedAt = 0;
      late = false;
      cannotOpen = false;
      if (!settings.sourceMode || work || givenUp) return null;
      const record = places && readRecord(places);
      const problem =
        list && places
          ? (whyNotStarted(record, list) ?? otherStorageFormat(places.folder, list, true))
          : { reason: /** @type {const} */ ("no-list"), detail: "" };
      if (!problem && places) {
        startedAt = Date.now();
        const start = serverStarts;
        if (record?.before) shell.whenServerReady(() => removeEarlierLater(start));
        log(`Starting the Engine from the copy in ${places.folder}.`);
        return { entry: places.entry, folder: places.folder, program };
      }
      if (!problem) return null;
      if (updateLeft()) {
        // The person has the app at once, and the rest goes on beside it. One try in each run of the app.
        if (!begun) shell.whenServerReady(() => void update());
        begun = true;
        return null;
      }
      const versions = record ? [record.version] : copiedVersions(home);
      const reason = !record && list && versions.length > 0 ? "other-version" : problem.reason;
      const message = sentence({ reason, detail: problem.detail }, { copy: versions.join(", ") });
      const blind = unlisted();
      why = blind ? told(blind) : { reason, detail: problem.detail, message };
      log(`Starting the built-in Engine. ${why.message}`);
      // A failure was told when it happened. The others are told here, once.
      if (record?.state === "failed") return null;
      // Another folder to move is another thing to say.
      if (toldNow(blind ? `${blind.reason} ${blind.values.folder}` : reason)) tellBuiltIn(why.message);
      return null;
    },

    /**
     * What a server hears when it starts: the copy's folder when the built-in Engine runs although source mode is on.
     * Professor Mari repairs a change of hers there. A copy of another version is not hers to change.
     */
    idleCopy: () => (heard = toRepair()),

    /** The copy's server is ready but cannot open the data, so the app stops it, and it counts as one that stopped. */
    cannotOpenData() {
      cannotOpen = true;
    },

    /**
     * Watches a server that has just started from the copy: one that is not ready in time is stopped.
     * @param {() => boolean} isDone Whether it is ready, or the app is on its way out. @param {() => void} stop
     */
    watch(isDone, stop) {
      const since = startedAt;
      setTimeout(() => {
        if (startedAt !== since || isDone()) return;
        late = true;
        stop();
      }, START_LIMIT_MS).unref();
    },

    /**
     * The copy's server has stopped by itself. Returns whether that was so early that the app starts one again: the
     * copy's once more, and after a second early stop in a row the built-in Engine, with a message.
     * @param {boolean} wasReady @param {number} code @param {string} [lastSaid] The end of what it wrote.
     */
    stoppedEarly(wasReady, code, lastSaid = "") {
      const isEarly = !wasReady || (code !== RESTART_EXIT_CODE && Date.now() - startedAt < earlyMs);
      if (!isEarly) {
        early = 0;
        return false;
      }
      early += 1;
      log(`The copy's server stopped early (exit code ${code}).`);
      if ((!late && !cannotOpen && early < 2) || !list || !places) return true;
      givenUp = true;
      early = 0;
      /** @type {SourceProblem} */
      const problem = {
        reason: cannotOpen ? "blocked" : late ? "late" : "stopped",
        detail: `exit code ${code}\n${stripVTControlCharacters(lastSaid)}`.trim(),
      };
      why = { ...problem, message: sentence(problem) };
      // At once: the app can close before the built-in Engine is ready.
      keepEarlier();
      const blockedToo = cannotOpen;
      // Only once the built-in Engine runs: when that does not start either, it is not the copy's fault.
      shell.whenServerReady(() => {
        // Nor when that cannot open the data either: its page says why, and the next start tries the copy again.
        if (blockedToo && shell.blocked()) return void (givenUp = false);
        mark("failed", problem);
        if (blockedToo) tellBuiltIn(sentence(problem));
      });
      if (!blockedToo) tellBuiltIn(sentence(problem));
      return true;
    },

    /** Ends what runs, with everything it started. @param {number} [wait] How long to wait until it has cleaned up. */
    async stop(wait = 0) {
      stopped = true;
      work?.cancel.abort();
      await Promise.race([work?.ended, new Promise((done) => setTimeout(done, wait))]);
    },
  };
}
/** @typedef {ReturnType<typeof createSourceMode>} SourceMode */
