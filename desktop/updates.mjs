// @ts-check
// The installed app's updates (README, "Updates"): where it asks for a new version and what it accepts, the download
// through electron-updater, and the change to the new version. main.mjs has the words, the tray, the dialogs and the
// server's stop. package.mjs and update-file.mjs name the update files with the functions here.
//
// The check that runs by itself is one small request made here. electron-updater is loaded only once someone chose to
// install: loading it for the check would keep about 5 MB more in memory for as long as the app runs.
import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  accessSync,
  constants,
  createReadStream,
  createWriteStream,
  existsSync,
  lstatSync,
  mkdtempSync,
} from "node:fs";
import { chmodSync, readdirSync, readFileSync, renameSync, rmdirSync, rmSync } from "node:fs";
import { rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { syncRenames } from "./take-over.mjs";

/** The Engine's releases: the only place an update comes from. */
export const RELEASES = "https://github.com/Pasta-Devs/Marinara-Engine/releases/";
export const DOWNLOAD_PAGE = `${RELEASES}latest`;
/** Who signs a released Windows installer (scripts/check-signed-installer.ps1). */
export const RELEASE_PUBLISHER = "SignPath Foundation";
const CHECK_TIMEOUT_MS = 30_000;

/**
 * @typedef {"offline" | "no-files" | "busy" | "answer" | "unreadable" | "hash" | "publisher" | "other"} UpdateReason
 */
/** Why a check or an update stopped: main.mjs has the sentence for each reason, and the detail goes to the log. */
export class UpdateError extends Error {
  /** @param {UpdateReason} reason @param {string} detail */
  constructor(reason, detail) {
    super(detail);
    this.reason = reason;
  }
}

const SYSTEMS = /** @type {Record<string, string>} */ ({ win32: "windows", darwin: "macos" });

/**
 * The name of an installer: the website links it and the updater reads it.
 * @param {string} version @param {string} extension @param {string} [platform] @param {string} [arch]
 */
export const installerName = (version, extension, platform = process.platform, arch = process.arch) =>
  `Marinara-Engine-${version}-${SYSTEMS[platform] ?? "linux"}-${arch}.${extension}`;

/**
 * The update channel of this system. macOS has one per processor, because its two builds come from two machines and
 * electron-builder gives both update files the same name otherwise.
 * @param {string} [platform] @param {string} [arch]
 */
export const updateChannel = (platform = process.platform, arch = process.arch) =>
  platform === "darwin" ? `latest-${arch}` : "latest";

/**
 * The update file of a system in a release: electron-builder writes it and electron-updater reads it.
 * @param {string} [platform] @param {string} [arch]
 */
export function updateFileName(platform = process.platform, arch = process.arch) {
  const system = platform === "darwin" ? "-mac" : platform === "linux" ? "-linux" : "";
  return `${updateChannel(platform, arch)}${system}${platform === "linux" && arch !== "x64" ? `-${arch}` : ""}.yml`;
}

/**
 * Where updates come from: the Engine's releases, or the stand-in server of a test, which can only be on this computer
 * (127.0.0.1 or ::1 by number, so no name is looked up). Anything else named there is not used.
 * @param {string | undefined} named MARINARA_DESKTOP_UPDATE_FEED
 */
export function releasesAddress(named) {
  const url = named && URL.canParse(named) ? new URL(named) : null;
  const onThisComputer = url?.protocol === "http:" && ["127.0.0.1", "[::1]"].includes(url.hostname);
  return url && onThisComputer ? `${url.origin}/` : RELEASES;
}

/**
 * Whether a request for an update may go to this address: the releases, and for GitHub's the server it hands their
 * files out from (release-assets.githubusercontent.com today), over HTTPS. Redirects are asked about too.
 * @param {string} releases @param {string} address
 */
export function mayAsk(releases, address) {
  if (address.startsWith(releases)) return true;
  const { protocol, hostname } = new URL(address);
  return releases === RELEASES && protocol === "https:" && hostname.endsWith(".githubusercontent.com");
}

/**
 * The session every request for an update goes through, electron-updater's too (it takes the one with this name). It is
 * in memory only and refuses every other address.
 * @param {typeof Electron.Session} sessions @param {string} releases @param {string} running
 */
export function updateSession(sessions, releases, running) {
  const session = sessions.fromPartition("electron-updater", { cache: false });
  session.setUserAgent(`MarinaraEngine/${running}`, "en");
  session.webRequest.onBeforeRequest(({ url }, answer) => answer({ cancel: !mayAsk(releases, url) }));
  return session;
}

/** Whether a release is newer than the running version. A release also follows its own pre-releases (2.6.0-beta.1). */
export function isNewer(/** @type {string} */ found, /** @type {string} */ running) {
  const numbers = (/** @type {string} */ version) => version.split("-")[0].split(".").map(Number);
  const [theirs, ours] = [numbers(found), numbers(running)];
  const at = [0, 1, 2].find((part) => theirs[part] !== ours[part]);
  return at === undefined ? running.includes("-") : theirs[at] > ours[at];
}

/** The reason of a request that brought no answer, or one that sent it on to an address it may not go to. */
function networkError(/** @type {string} */ detail) {
  if (detail.includes("ERR_BLOCKED_BY_CLIENT")) return new UpdateError("answer", detail);
  return /net::|ECONN|ETIMEDOUT|aborted by the server/u.test(detail) ? new UpdateError("offline", detail) : null;
}

/** @param {number} status @param {string} detail */
const answerError = (status, detail) =>
  new UpdateError(status === 404 ? "no-files" : status === 403 || status === 429 ? "busy" : "answer", detail);

/**
 * The version of the newest stable release, from its update file for this system: one request, which GitHub redirects
 * to the file. GitHub's "latest" is never a draft or a pre-release.
 * @param {Electron.Session} session @param {string} releases
 */
export async function newestVersion(session, releases) {
  const address = `${releases}latest/download/${updateFileName()}`;
  let response;
  let file;
  try {
    response = await session.fetch(address, { credentials: "omit", signal: AbortSignal.timeout(CHECK_TIMEOUT_MS) });
    file = await response.text();
  } catch (error) {
    const detail = `${address}: ${/** @type {Error} */ (error)?.message ?? error}`;
    throw networkError(detail) ?? new UpdateError("offline", detail);
  }
  if (!response.ok) throw answerError(response.status, `${address} answered ${response.status}`);
  const version = /^version: (["']?)(\d+\.\d+\.\d+)\1\r?$/mu.exec(file)?.[2];
  if (!version) throw new UpdateError("unreadable", `${address} names no stable version`);
  return version;
}

/** The file of the running AppImage, or null when the app does not run from one. */
export function appImageFile() {
  const { APPIMAGE, APPDIR } = process.env;
  return APPIMAGE && APPDIR && process.execPath.startsWith(APPDIR) ? APPIMAGE : null;
}

/**
 * How this copy of the app changes to a new version. "page" is a copy that cannot: the person gets the download page.
 * - "nsis": installed by the Windows installer, which leaves its uninstaller beside the program.
 * - "squirrel": a signed macOS app (package.mjs --sign). macOS's updater takes only an app signed by the same team, so an
 *   unsigned one cannot change itself.
 * - "appimage": an AppImage whose file and folder this account can write. Not a deb: installing one takes administrator
 *   rights, and the package may come from a repository.
 */
export function updateKind() {
  if (process.platform === "win32") {
    return existsSync(join(dirname(process.execPath), "Uninstall Marinara Engine.exe")) ? "nsis" : "page";
  }
  if (process.platform === "darwin") {
    const { marinaraSigned } = JSON.parse(readFileSync(join(import.meta.dirname, "package.json"), "utf8"));
    return marinaraSigned === true ? "squirrel" : "page";
  }
  const file = appImageFile();
  try {
    if (!file || !lstatSync(file).isFile()) return "page";
    for (const path of [file, dirname(file)]) accessSync(path, constants.W_OK);
    return "appimage";
  } catch {
    return "page";
  }
}

/**
 * Whether the server stopped with everything saved. A stop that overran its bound, and a last save that the disk
 * refused, also end with exit code 0, but the server's own record of the session then does not say "clean"
 * (packages/server/src/platform/session-postmortem.ts).
 * @param {string} dataDir @param {number | undefined} pid
 */
export function stoppedCleanly(dataDir, pid) {
  try {
    const record = JSON.parse(readFileSync(join(dataDir, "diagnostics", "session-heartbeat.json"), "utf8"));
    return record.pid === pid && record.exitKind === "clean";
  } catch {
    return false;
  }
}

/** Where electron-updater keeps what it downloads (getAppCacheDir in its AppAdapter.js). */
export const downloadsFolder = () =>
  join(
    process.platform === "win32"
      ? process.env.LOCALAPPDATA || join(homedir(), "AppData", "Local")
      : process.platform === "darwin"
        ? join(homedir(), "Library", "Caches")
        : process.env.XDG_CACHE_HOME || join(homedir(), ".cache"),
    "marinara-engine-desktop-updater",
  );
const pendingFolder = () => join(downloadsFolder(), "pending");

/**
 * A folder that someone has among the downloads, such as a data folder that was moved out of there and kept.
 * electron-updater puts only files there, and it empties the folder before each download.
 */
export function folderInDownloads() {
  try {
    const entry = readdirSync(pendingFolder(), { withFileTypes: true }).find((entry) => !entry.isFile());
    return entry ? join(pendingFolder(), entry.name) : null;
  } catch {
    return null;
  }
}

const BESIDE = ".marinara-update-";
const COPY = "new.AppImage";
/**
 * Removes the copies of a new AppImage beside the running one that were never put in place: only the file the app puts
 * into such a folder, and the folder only when nothing else is in it. The folder beside belongs to the person.
 */
function removeCopies(/** @type {string} */ folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (entry.isDirectory() && entry.name.startsWith(BESIDE)) removeCopy(join(folder, entry.name));
  }
}
function removeCopy(/** @type {string} */ beside) {
  try {
    rmSync(join(beside, COPY), { force: true });
    rmdirSync(beside);
  } catch {
    // Something else is in it, or this account may not remove it: it stays.
  }
}

/**
 * Removes what the last update left, once this version runs: its download, or its copy beside the AppImage when the app
 * ended in the middle. What the next download builds on stays. It tries again for half a minute: on Windows the
 * installer may still run from there. main.mjs calls it only when nothing of the person's is in the updater's folder.
 */
export async function removeDownload() {
  await rm(pendingFolder(), { recursive: true, force: true, maxRetries: 5, retryDelay: 2_000 });
  const running = appImageFile();
  if (running) removeCopies(dirname(running));
}

/**
 * An update that is downloaded and checked. install() puts it in place once the server has stopped; the app then ends.
 * discard() removes what is in the way when it is not installed.
 * @typedef {{ install: () => Promise<void>, discard: () => void }} Update
 */

/**
 * Downloads a release's installer for this system and checks it: its name, its hash, and on Windows its publisher when
 * this app was signed for release (app-update.yml names the publisher then). Nothing is installed or run.
 * @param {object} what
 * @param {string} what.releases
 * @param {string} what.version The version the person agreed to. The release has to offer exactly this one.
 * @param {Electron.Session} what.session
 * @param {boolean} what.quiet The installer shows no window.
 * @param {AbortSignal} what.signal
 * @param {(bytes: number, total: number) => void} what.onProgress
 * @param {import("electron-updater").Logger} what.logger
 * @returns {Promise<Update>}
 */
export async function downloadUpdate({ releases, version, session, quiet, signal, onProgress, logger }) {
  const kind = updateKind();
  const { AppImageUpdater, CancellationToken, MacUpdater, NsisUpdater } =
    /** @type {typeof import("electron-updater")} */ (createRequire(import.meta.url)("electron-updater"));
  if (kind === "squirrel") {
    // Each MacUpdater goes on listening to Electron's own updater. One from an earlier try is not needed any more.
    createRequire(import.meta.url)("electron").autoUpdater.removeAllListeners();
  }
  const Updater = kind === "nsis" ? NsisUpdater : kind === "squirrel" ? MacUpdater : AppImageUpdater;
  // The release of that version by its tag, not the newest: what was offered is what gets installed. The address is set
  // here and not read from app-update.yml.
  const updater = new Updater({
    provider: "generic",
    url: `${releases}download/v${version}/`,
    channel: updateChannel(),
    useMultipleRangeRequest: false,
  });
  Object.assign(updater, {
    logger,
    autoDownload: false,
    autoInstallOnAppQuit: false,
    disableWebInstaller: true,
    // electron-updater makes a random id for each install, keeps it in the user-data folder and sends it along, for
    // releases that go to a share of people at a time. The Engine has none of those, so there is no id.
    stagingUserIdPromise: { value: Promise.resolve("") },
    computeFinalHeaders: () => ({ accept: "*/*", "User-Agent": session.getUserAgent() }),
  });
  if (updater instanceof NsisUpdater) {
    updater.verifyUpdateCodeSignature = (publishers, file) => publisherProblem(file, publishers, version);
  }
  const cancellation = new CancellationToken();
  /** @type {Promise<never>} */
  const cancelled = new Promise((_done, fail) => {
    signal.addEventListener("abort", () => {
      cancellation.cancel();
      fail(signal.reason);
    });
  });
  cancelled.catch(() => undefined);
  // MacUpdater hands the zip over through a server on this computer, which would go on listening.
  const discard = () => {
    if (updater instanceof MacUpdater) updater["closeServerIfExists"]();
  };
  updater.on("download-progress", ({ transferred, total }) => onProgress(transferred, total));
  try {
    const name = installerName(version, kind === "nsis" ? "exe" : kind === "squirrel" ? "zip" : "AppImage");
    signal.throwIfAborted();
    // electron-updater has no way to cancel this request, so Cancel stops waiting for its answer.
    const info = (await Promise.race([updater.checkForUpdates(), cancelled]))?.updateInfo;
    const file = info?.files?.find(({ url }) => url === name);
    if (info?.version !== version || !file || Buffer.from(String(file.sha512), "base64").length !== 64) {
      throw new UpdateError("unreadable", `The update file of ${version} does not name ${name} with its hash`);
    }
    // Only the file that was checked here, whatever else the update file lists.
    Object.assign(info, { files: [file] });
    signal.throwIfAborted();
    const [downloaded] = await updater.downloadUpdate(cancellation);
    signal.throwIfAborted();
    if (kind === "nsis") return { install: () => startInstaller(downloaded, quiet), discard };
    if (kind === "appimage")
      return await putBeside(downloaded, /** @type {string} */ (appImageFile()), file.sha512, signal);
    return { install: () => changeWithSquirrel(updater), discard };
  } catch (error) {
    discard();
    throw error instanceof UpdateError ? error : updaterError(/** @type {any} */ (error));
  }
}

/** What electron-updater or the system threw, with the reason it stands for. @param {any} error */
function updaterError(error) {
  const detail = String(error?.message ?? error);
  // The status of a file's download is only in its message (httpExecutor.js in builder-util-runtime).
  const status = error?.statusCode ?? /^Cannot download .*, status (\d{3}):/u.exec(detail)?.[1];
  if (status) return answerError(Number(status), detail);
  const code = String(error?.code ?? "");
  if (code === "ERR_UPDATER_CHANNEL_FILE_NOT_FOUND") return new UpdateError("no-files", detail);
  if (code === "ERR_CHECKSUM_MISMATCH") return new UpdateError("hash", detail);
  if (code === "ERR_UPDATER_INVALID_SIGNATURE") return new UpdateError("publisher", detail);
  if (code.startsWith("ERR_UPDATER_")) return new UpdateError("unreadable", detail);
  return networkError(detail) ?? new UpdateError("other", detail);
}

/**
 * Why a Windows installer is not a release of this version signed by one of the publishers, or null when it is: the same
 * rules as scripts/check-signed-installer.ps1. Used in place of electron-updater's own check, which accepts any file when
 * PowerShell does not work; here everything but the one right answer is a refusal.
 * @param {string} file @param {string[]} publishers @param {string} version
 * @returns {Promise<string | null>}
 */
export function publisherProblem(file, publishers, version) {
  const script =
    "$ErrorActionPreference = 'Stop'; $file = $env:MARINARA_UPDATE_FILE; " +
    "$signature = Get-AuthenticodeSignature -LiteralPath $file; $info = (Get-Item -LiteralPath $file).VersionInfo; " +
    "$signer = if ($signature.SignerCertificate) { $signature.SignerCertificate.GetNameInfo('SimpleName', $false) }; " +
    "[Console]::Out.Write((@($signature.Status, $signer, $info.ProductName, $info.ProductVersion) -join '|'))";
  const powershell = join(process.env.SystemRoot ?? "C:\\Windows", "System32\\WindowsPowerShell\\v1.0\\powershell.exe");
  // Without PSModulePath: one set by a newer PowerShell makes this one load modules it cannot use.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => key.toLowerCase() !== "psmodulepath"));
  return new Promise((done) => {
    execFile(
      powershell,
      ["-NoProfile", "-NonInteractive", "-Command", script],
      { env: { ...env, MARINARA_UPDATE_FILE: file }, timeout: 60_000, windowsHide: true },
      (error, stdout) => {
        const right = publishers.some((publisher) => stdout === `Valid|${publisher}|Marinara Engine|${version}`);
        done(right && !error ? null : `expected ${publishers.join(" or ")}, found ${stdout || error}`);
      },
    );
  });
}

/**
 * Starts the Windows installer, which waits for the app to end, replaces the program and starts it again. It fails here
 * when Windows does not start it.
 * @param {string} file @param {boolean} quiet
 * @returns {Promise<void>}
 */
const startInstaller = (file, quiet) =>
  new Promise((done, fail) => {
    const args = ["--updated", "--force-run", ...(quiet ? ["/S"] : [])];
    // Not in the app's own folder, which the installer removes.
    const installer = spawn(file, args, { cwd: dirname(file), detached: true, stdio: "ignore" });
    installer.once("error", fail);
    installer.once("spawn", () => {
      installer.unref();
      done();
    });
  });

/**
 * Hands the download to macOS's updater (Squirrel.Mac), which takes it only when it is signed by the team that signed
 * the running app, replaces the app and starts it again. It returns only when that fails.
 * @param {import("electron-updater").AppUpdater} updater
 * @returns {Promise<void>}
 */
const changeWithSquirrel = (updater) =>
  new Promise((_done, fail) => {
    updater.once("error", fail);
    updater.quitAndInstall();
  });

/**
 * Copies a downloaded AppImage into a folder beside the running one and checks the copy, so the change itself is one
 * rename: there is no moment without a whole AppImage under its name. It keeps the old file's name, which menu entries
 * and autostart entries point to. electron-updater deletes the old file first and moves the new one after that.
 * @param {string} downloaded @param {string} running @param {string} sha512 @param {AbortSignal} signal
 * @returns {Promise<Update>}
 */
async function putBeside(downloaded, running, sha512, signal) {
  const folder = dirname(running);
  removeCopies(folder);
  const beside = mkdtempSync(join(folder, BESIDE));
  const discard = () => removeCopy(beside);
  try {
    const copy = join(beside, COPY);
    const hash = createHash("sha512");
    const hashed = new Transform({
      transform(chunk, _encoding, next) {
        hash.update(chunk);
        next(null, chunk);
      },
    });
    await pipeline(createReadStream(downloaded), hashed, createWriteStream(copy, { flush: true }), { signal });
    if (hash.digest("base64") !== sha512) throw new UpdateError("hash", `${downloaded} changed after its download`);
    chmodSync(copy, lstatSync(running).mode | 0o111);
    return {
      async install() {
        renameSync(copy, running);
        syncRenames(folder);
        discard();
      },
      discard,
    };
  } catch (error) {
    discard();
    throw error;
  }
}
