// @ts-check
// The desktop app's main process (Electron). It starts the built server (packages/server/dist) as its child on
// Electron's own Node, shows the built client in one window once the server is ready, and on quit stops the server
// through its graceful shutdown so pending saves are written. A tray icon opens the window again, opens the server's
// address in the system browser and quits. With Keep running on, closing the window frees it (its page and renderer
// process go) while the server stays. Run from a checkout, the server keeps the checkout's own settings: the same .env,
// data folder, HOST, PORT and TLS files that `pnpm start` uses. Packaged (package.mjs), the app holds the Engine beside
// this file and keeps the data, the .env and a log file in its user-data folder.
//
// The installed app's first start, while its data folder is empty, offers to copy the data and settings of a Marinara
// Engine already on this computer (take-over.mjs) before the server starts. Its tray menu can move the data folder to
// another place later (move-data.mjs), and it says so when the folder it remembers is not there.
//
// The installed app looks for a new version when it starts, unless that is turned off in the tray menu, and downloads
// and installs one only when the person says so (updates.mjs).
//
// The installed app can also run the Engine from a copy of its own source (source-mode.mjs, README "Source mode"). While
// that is off, the app loads and reads nothing for it.
//
// The app's own text is in the language of its window's page, which is the one chosen in Settings (language.mjs and
// "The language of the app's own text" below).
//
// Flags: --devtools opens the DevTools; --hidden never shows the window or a dialog (the smoke test);
// --take-over-from=<folder> copies an old install's data on the first start without a dialog;
// --move-data-to=<folder> moves the data folder before the server starts without a dialog, and
// --remove-old-data=<yes or no> answers the question about the old folder;
// --source-mode=<on or off> turns source mode on or off.
import {
  app,
  BaseWindow,
  BrowserWindow,
  dialog,
  Menu,
  nativeImage,
  Notification,
  session,
  shell,
  Tray,
} from "electron";
import { fork, spawn } from "node:child_process";
import {
  chmodSync,
  closeSync,
  existsSync,
  fstatSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  statSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import { createRequire } from "node:module";
import { createServer, isIP } from "node:net";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { readLauncherEnvValue } from "../scripts/read-launcher-env.mjs";
import {
  chooseServerHeapMb,
  exitCode,
  hasExplicitHeapFlag,
  outOfMemoryRestarts,
  RESTART_EXIT_CODE,
  STOP_TIMEOUT_MS,
  supervisedServerEnv,
} from "../scripts/server-supervisor.mjs";
import { savedChannel } from "./channel-names.mjs";
import { ENGLISH, readPack, speak, spoken, t } from "./language.mjs";
import {
  copyDataFolder,
  folderProblem,
  isCopyFolder,
  linksIn,
  makeCopyFolder,
  measure,
  placeIn,
  planMove,
  prepareMove,
  putMoveInPlace,
  releaseLeases,
  removeFolder,
  roomRefusal,
  takeLeases,
} from "./move-data.mjs";
import { placeDictionaries, rightClickMenu } from "./spelling.mjs";
import {
  copyFolderOf,
  copyOldInstall,
  holdsEngineData,
  overlap,
  prepare,
  putCopyInPlace,
  removeLeftoverCopy,
  storageFormat,
  syncRenames,
  TakeOverError,
} from "./take-over.mjs";
import {
  appImageFile,
  DOWNLOAD_PAGE,
  downloadsFolder,
  downloadUpdate,
  folderInDownloads,
  isNewer,
  newestVersion,
  releasesAddress,
  removeDownload,
  stoppedCleanly,
  UpdateError,
  updateKind,
  updateSession,
} from "./updates.mjs";
import { makeWindowSecret, WINDOW_SECRET_ENV, withWindowSecret } from "./window-secret.mjs";

// The checkout, or in a packaged app its resources folder, which holds the Engine in the checkout's layout.
const root = join(import.meta.dirname, "..");
const serverEntry = join(root, "packages/server/dist/index.js");
const clientEntry = join(root, "packages/client/dist/index.html");
/** The desktop app's own icons, which scripts/art/build-app-icons.mjs writes. */
const icons = join(import.meta.dirname, "icons");
/** The icons a person can choose instead (README, "The icon a person chooses"), in this system's shape. */
const choicesFolder = join(icons, process.platform === "darwin" ? "choices-mac" : "choices");
const iconChoices = readdirSync(choicesFolder)
  .filter((file) => file.endsWith(".png"))
  .map((file) => file.slice(0, -".png".length));
const DEFAULT_ICON = "Default";
const devTools = process.argv.includes("--devtools");
const hidden = process.argv.includes("--hidden");
/** A flag's value, as --name=<value> or --name <value>, or null without the flag. @param {string} name */
const flagValue = (name) => {
  const at = process.argv.findIndex((arg) => arg === name || arg.startsWith(`${name}=`));
  if (at === -1) return null;
  const arg = process.argv[at];
  return arg.includes("=") ? arg.slice(arg.indexOf("=") + 1) : (process.argv[at + 1] ?? "");
};
const takeOverFrom = flagValue("--take-over-from");
const moveDataTo = flagValue("--move-data-to");
const removeOldData = flagValue("--remove-old-data");
const sourceModeTo = flagValue("--source-mode");
/** A start that shows no message: what it would say goes to stdout and the log only. */
const quiet = hidden || moveDataTo !== null;
// The app remembers where its data folder is unless the environment names one, and a checkout uses the checkout's own.
const remembersDataFolder = app.isPackaged && !process.env.DATA_DIR?.trim();
// The first run offers to bring an old install's data, and the tray menu offers to move the data folder, only when the
// app chooses its own data folder and .env: not when the environment names either.
const choosesOwnData = remembersDataFolder && !process.env.MARINARA_ENV_FILE?.trim();

// The shell's own settings, in one file in the user-data folder. They are read before the app is ready, because
// hardware acceleration can only be turned off then; a missing, unreadable or malformed file gives the defaults. Keep
// running is off on Linux: a desktop there may show no tray at all (stock GNOME), Electron cannot tell, and an app
// nobody can see or quit is worse than its memory. The switch is in the tray menu, so only someone with a tray turns
// it on. The file also remembers the data folder once it was moved (see useDataFolder and "Moving the data folder").
const settingsFile = join(app.getPath("userData"), "desktop-settings.json");
const defaultSettings = {
  keepRunning: process.platform !== "linux",
  hardwareAcceleration: true,
  checkForUpdates: true,
  noticeShown: false,
  sandboxNoticeShown: false,
  sourceMode: false,
};
/**
 * @typedef {object} RememberedSettings
 * @property {string} [dataDir] The data folder in force, when it is not the default one.
 * @property {{ to: string, copy: string }} [move] A move that has not finished: its new place, and the folder beside it
 *   that the copy goes into. The old folder is still in force.
 * @property {{ folder: string, newest: number }[]} [oldDataDirs] The folders that moves left, each until the person says
 *   whether to remove it, with when a file in it was last written to before its copy.
 * @property {string} [updateAskedFor] The new version the app has asked about, which it does once for each.
 * @property {string} [language] The language of the window's page when it is not English (followPageLanguage).
 * @property {string} [icon] The app's icon by its name, when it is not the default one (chooseIcon).
 * @property {string} [sourceTold] Why there is no copy to run although source mode is on, which the app says once.
 * @property {import("./source-mode.mjs").LeftOut} [sourceLeftOut] The files whose changes did not fit a new version.
 * @property {import("./channel-names.mjs").Channel} [channel] The release channel whose Engine runs, when it is not
 *   Latest Stable, the built-in one (README, "Release channels").
 * @property {string} [channelAskedFor] The newest commit of the channel's branch that the app has asked about.
 */

/** A language other than English by its code, which is a file's name too. @param {unknown} code @returns {code is string} */
const isLanguage = (code) => typeof code === "string" && /^[a-z]{2,3}(?:-[A-Za-z0-9]+)*$/u.test(code) && code !== "en";

function readSettings() {
  /** @type {any} */
  let saved;
  try {
    saved = JSON.parse(readFileSync(settingsFile, "utf8"));
  } catch {
    // No file yet, or one that cannot be read or parsed: the defaults.
  }
  /** @type {typeof defaultSettings & RememberedSettings} */
  const settings = { ...defaultSettings };
  for (const key of /** @type {(keyof typeof defaultSettings)[]} */ (Object.keys(defaultSettings))) {
    if (typeof saved?.[key] === "boolean") settings[key] = saved[key];
  }
  const isFolder = (/** @type {unknown} */ value) => typeof value === "string" && isAbsolute(value);
  if (isFolder(saved?.dataDir)) settings.dataDir = saved.dataDir;
  if (Array.isArray(saved?.oldDataDirs)) {
    settings.oldDataDirs = saved.oldDataDirs.filter(
      (/** @type {any} */ old) => isFolder(old?.folder) && typeof old.newest === "number",
    );
  }
  if (isFolder(saved?.move?.to) && isFolder(saved.move.copy)) settings.move = saved.move;
  if (typeof saved?.updateAskedFor === "string") settings.updateAskedFor = saved.updateAskedFor;
  if (isLanguage(saved?.language)) settings.language = saved.language;
  if (iconChoices.includes(saved?.icon)) settings.icon = saved.icon;
  if (typeof saved?.sourceTold === "string") settings.sourceTold = saved.sourceTold;
  if (Array.isArray(saved?.sourceLeftOut?.files)) settings.sourceLeftOut = saved.sourceLeftOut;
  const channel = savedChannel(saved?.channel);
  if (channel) settings.channel = channel;
  if (typeof saved?.channelAskedFor === "string") settings.channelAskedFor = saved.channelAskedFor;
  return settings;
}
const settings = readSettings();

/**
 * Writes the settings to a new file and renames it over the old one, so a crash mid-write leaves the old file whole.
 * Returns the error when it could not.
 */
function saveSettings() {
  const temporary = `${settingsFile}.tmp`;
  try {
    mkdirSync(dirname(settingsFile), { recursive: true });
    writeFileSync(temporary, `${JSON.stringify(settings, null, 2)}\n`, { flush: true });
    renameSync(temporary, settingsFile);
    // Before an old data folder is removed, the file that names the new one has to be on the disk.
    syncRenames(dirname(settingsFile));
    return null;
  } catch (error) {
    process.stderr.write(`\n  [WARN] Could not save the desktop app's settings in ${settingsFile}: ${error}\n\n`);
    return error;
  }
}

// A packaged app writes nothing inside its own folder, which each update replaces and which is read-only once signed.
// Its data and .env go to a data folder: the one DATA_DIR in the environment names, else the one the settings remember,
// else data in the user-data folder. A relative DATA_DIR from the environment is resolved from the server's package
// folder, as a checkout's server does (packages/server/src/platform/env.ts), before the .env beside it is chosen.
const defaultDataDir = join(app.getPath("userData"), "data");
/** @type {string | null} The data folder in use; null in a checkout, whose server finds its own. */
let dataDir = null;
let envFile = resolve(root, process.env.MARINARA_ENV_FILE?.trim() || ".env");
// Where a relative path in a setting starts, as in the server (settingsBase in packages/server/src/platform/env.ts): the
// checkout, or in a packaged app, whose folder each update replaces, the folder that holds the .env.
let settingsFolder = root;
/**
 * @type {string | null} A packaged app has no terminal, so its output and its server's also go to this file. Null keeps
 * the lines in memory until there is a file again: while the data folder moves, and while it is not there.
 */
let logFile = null;
const LOG_LIMIT_BYTES = 10 * 1024 * 1024;

/** Uses this data folder from here on, with the .env and the log in it. @param {string} folder */
function useDataFolder(folder) {
  dataDir = folder;
  envFile = resolve(root, process.env.MARINARA_ENV_FILE?.trim() || join(folder, ".env"));
  settingsFolder = dirname(envFile);
  logFile = join(folder, "logs", "server.log");
}
if (app.isPackaged) {
  const named = process.env.DATA_DIR?.trim();
  useDataFolder(named ? resolve(root, "packages/server", named) : (settings.dataDir ?? defaultDataDir));
  // Not even the log may make a folder where the remembered one is missing (settleDataFolder).
  if (!named && settings.dataDir && folderProblem(settings.dataDir)) logFile = null;
}

/**
 * The settings as the server takes them, by name: the environment comes first, then the .env file the server loads
 * (MARINARA_ENV_FILE, or the checkout's .env), as in packages/server/src/platform/env.ts.
 */
function readEnv() {
  let envText = "";
  try {
    envText = readFileSync(envFile, "utf8");
  } catch {
    // No .env yet: the server creates it.
  }
  return (/** @type {string} */ key) => (process.env[key] ?? readLauncherEnvValue(envText, key) ?? "").trim();
}

// ── The language of the app's own text (README, "Language") ──
// The language is the one the window's page is in: the client says it on <html> each time it takes one
// (followPageLanguage). The settings keep it, so what the app says before its window has loaded is in it too. The words
// come from the pack that the server installed in the data folder when the person chose the language.

/** The app's own words from the last pack it read, for a start at which the data folder, and the pack in it, is gone. */
const languageCopy = join(app.getPath("userData"), "desktop-language.json");
/** The file that was read last, with its size and time: one that has not changed is not read again. */
let languageRead = "";

/** Speaks the settings' language, or English when its pack cannot be used. Returns whether the words changed. */
function readLanguage() {
  const { language } = settings;
  const before = spoken;
  let words = ENGLISH;
  let read = "";
  let file = languageCopy;
  try {
    if (language) {
      // A checkout's data folder is where its server finds it (packages/server/src/platform/env.ts).
      const folder = dataDir ?? resolve(root, "packages/server", readEnv()("DATA_DIR") || "data");
      if (!folderProblem(folder)) file = join(folder, "ui-packs", `${language}.json`);
      const { size, mtimeMs } = statSync(file);
      read = `${file} ${size} ${mtimeMs}`;
      if (read === languageRead) return false;
      words = readPack(file, language);
    }
  } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error)?.code !== "ENOENT")
      process.stderr.write(`\n  [WARN] Could not read the app's own text from ${file}: ${error}\n\n`);
  }
  languageRead = read;
  speak(words);
  if (file !== languageCopy && words !== ENGLISH) {
    const { text, ...metadata } = words;
    try {
      writeFileSync(languageCopy, JSON.stringify({ _meta: metadata, ...text }));
    } catch {
      // Without it, a start that does not find the data folder says so in English.
    }
  }
  return words !== before;
}

/**
 * Runs in the window's page: resolves to the page's language once the client has set one other than `known`, or has set
 * one again, as it does after a refreshed language pack. The client writes both lang and dir on <html> then
 * (packages/client/src/localization/i18n.ts), and the page's own HTML has no dir.
 * @param {string | null} known
 */
const nextPageLanguage = (known) =>
  new Promise((done) => {
    const html = document.documentElement;
    if (html.dir && html.lang !== known) return done(html.lang);
    const observer = new MutationObserver(() => {
      if (!html.dir) return;
      observer.disconnect();
      done(html.lang);
    });
    observer.observe(html, { attributeFilter: ["lang", "dir"] });
  });

/**
 * Follows the language of the page that the window has just loaded, until that page goes away. It asks only a page of
 * the server's own address, and takes nothing from it but a language's code.
 * @param {Electron.WebContents} contents
 */
async function followPageLanguage(contents) {
  const page = contents.mainFrame;
  /** @type {string | null} */
  let known = null;
  try {
    while (page.origin === windowOrigin) {
      known = String(await page.executeJavaScript(`(${nextPageLanguage})(${JSON.stringify(known)})`));
      const language = isLanguage(known) ? known : undefined;
      if (language !== settings.language) {
        settings.language = language;
        saveSettings();
      }
      if (readLanguage()) updateTrayMenu();
    }
  } catch {
    // The page is gone. The next one is followed from its own start.
  }
}

/**
 * What a packaged app's server gets on top of the app's own environment. The app does not set these for itself: a
 * restart hands its environment to the new copy, which would take the folder for one the person's environment names.
 * MARINARA_PACKAGED_APP turns off what only fits a checkout (packages/server/src/platform/host.ts), and the window's
 * secret lets the server tell the window's requests from any other (addWindowSecret).
 */
const packagedServerEnv = () =>
  dataDir
    ? {
        DATA_DIR: dataDir,
        MARINARA_ENV_FILE: envFile,
        NODE_ENV: process.env.NODE_ENV || "production",
        MARINARA_PACKAGED_APP: "true",
        [WINDOW_SECRET_ENV]: windowSecret,
      }
    : {};

/**
 * A new one for each start of the server (superviseServer): while a server stops, another program could take its port and
 * receive the window's requests, and what it got must be of no use with the next server. The open window needs nothing
 * for it, because the secret goes onto each request as it leaves.
 */
let windowSecret = "";

// Off, Chromium draws in software and the app stays off the GPU, which leaves its memory to local models. The window's
// page is told (createWindow), and the client turns Reduce motion and effects on.
const hardwareAcceleration = settings.hardwareAcceleration;
if (!hardwareAcceleration) app.disableHardwareAcceleration();

/**
 * The server's address and certificate, read before each start of the server: an in-app restart applies a changed
 * HOST, PORT or TLS setting.
 */
function readConnection() {
  const setting = readEnv();
  const host = setting("HOST") || "127.0.0.1";
  const parsedPort = Number.parseInt(setting("PORT"), 10);
  const port = Number.isFinite(parsedPort) ? parsedPort : 7860;
  const tlsCertFile = setting("SSL_CERT") && setting("SSL_KEY") ? resolve(settingsFolder, setting("SSL_CERT")) : null;
  // The certificate the window trusts on this address (certificate-error below).
  let certificate = "";
  try {
    if (tlsCertFile) {
      certificate =
        /-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/u
          .exec(readFileSync(tlsCertFile, "utf8"))?.[0]
          .replace(/\s+/gu, "") ?? "";
    }
  } catch {
    // The server reports a missing certificate file itself.
  }
  // A server on every address (0.0.0.0, ::) is reached on loopback, as the launchers open it.
  const windowHost = ["0.0.0.0", "::"].includes(host) ? "127.0.0.1" : isIP(host) === 6 ? `[${host}]` : host;
  const address = `${tlsCertFile ? "https" : "http"}://${windowHost}:${port}`;
  if (!URL.canParse(address)) throw new Error(t("desktop.start.address", { host, port }));
  return { host, port, certificate, origin: new URL(address).origin };
}
/** @type {ReturnType<typeof readConnection>} */
let connection;

/** Reads the address settings; when the app cannot use them, it says so and quits. */
function loadConnection() {
  try {
    connection = readConnection();
    return true;
  } catch (error) {
    fail(t("desktop.start.changeAddress", { problem: problemText(error), file: envFile }));
    return false;
  }
}

/** Asks the server to stop the way SIGTERM does (packages/server/src/platform/shutdown-signals.ts, onStopMessage). */
const STOP_MESSAGE = { type: "marinara:stop" };
/** @type {BrowserWindow | null} */
let window = null;
/** The server address the window shows. After a restart connection.origin can already be another one. */
let windowOrigin = "";
/** @type {import("node:child_process").ChildProcess | null} */
let server = null;
/** Whether the running server has sent its ready message: false while it starts or restarts. */
let serverReady = false;
/** Whether the ready server has also finished loading its packages. */
let packagesLoaded = false;
/** The server cannot open the data and only says why: it has nothing to save, and an update may be what it needs. */
let blocked = false;
/** @type {Set<() => void>} What was asked for while the server was not ready: it runs once the server is. */
const waitingForServer = new Set();
/** The app is on its way out: quitting, restarting or failing. */
let quitting = false;
/** @type {Tray | null} */
let tray = null;
/**
 * @type {Electron.Menu | null} The tray's menu, built again when a switch changes. Exported for the smoke test, which
 * clicks its items the way a person does; only code in this process can import it.
 */
export let trayMenu = null;
/** @type {Notification | null} The notice, kept so that its failure is heard. */
let notice = null;
/** @type {BaseWindow | null} Windows only: a hidden window that hears the session end (stopServerBeforeSessionEnds). */
let sessionWindow = null;

/** @type {AbortController | null} The first run's or the move's copy while it runs, which a quit cancels first. */
let copying = null;
/** A quit came while the app copied: it quits once the copy has stopped and is removed. */
let quitAfterCopy = false;
/** @type {{ from: string, stillInOld: string[] } | null} What the first run copied, told once when the window shows. */
let takenOver = null;
/** Closes the log file until the next line opens it again: the first run's copy replaces the folder that holds it. */
let closeLogFile = () => {};
/**
 * @type {{ from: string, to: string, placed: boolean, newest?: number, problem?: string } | null} The move of the data
 * folder, from the person's yes until the server is ready on the new folder: placed once the copy is there, when a file
 * in the old folder was last written to before it, and the problem that sends the app back to the old folder.
 */
let move = null;
/** The move's dialogs or the question about the old folder are open, or it is being removed: no other move starts. */
let settlingMove = false;
/** A move the person said yes to waits for the server to be ready. */
let moveWaiting = false;
const moving = () => settlingMove || moveWaiting || move !== null;
let askedAboutOldFolder = false;
/** @type {string | null} The folder this run of the app moved the data from. */
let movedFrom = null;
/** @type {string | null} The newest release, when it is newer than this app: the tray menu names it. */
let newVersion = null;
/** @type {string | null} The version being downloaded or installed, from the person's yes until that failed. */
let updating = null;
/** @type {import("./updates.mjs").Update | null} The downloaded update the server is being stopped for. */
let installing = null;
/**
 * @type {string[] | null} The data folder, the store and the .env that the running server opened, as its ready message
 * names them. Null until then, and with a server that names none.
 */
let opened = null;
/** @type {ReturnType<typeof lostInUpdate>} What the app's own reading of the .env said when the server started. */
let lostAtStart = null;
/** @type {ReturnType<typeof import("./source-requests.mjs").createServerRequests> | null} Null until the first request. */
let serverRequests = null;
/** @type {import("./source-mode.mjs").SourceMode | null} Null until source mode is used (sourceMode). */
let source = null;
/** @type {import("./channel-mode.mjs").ChannelMode | null} Null until a release channel is used (channelMode). */
let channel = null;
/** What runs between two starts of the server that the app asked for (restartServer). @type {(() => Promise<void>) | null} */
let betweenStarts = null;
/** The server is being stopped to start it again on the other Engine: the copy of the source, or the built-in one. */
let changingEngine = false;

/**
 * Copies everything this process writes to stdout and stderr, its server's output included, into the log file. Once
 * the file reaches LOG_LIMIT_BYTES it becomes server.log.1, replacing the one before, so the log stays under twice that.
 * While logFile is null the lines wait, and the first line after that writes them.
 * Returns a function that closes the file until the next line opens it again.
 */
function keepLog() {
  /** @type {number | undefined} The open log file; none until a line opens it, and none again after a rotation. */
  let fd;
  let size = 0;
  /** @type {Buffer[]} */
  let waiting = [];
  /** @param {string | Uint8Array} line */
  const append = (line) => {
    const file = logFile;
    if (!file) return void waiting.push(Buffer.from(line));
    const chunk = waiting.length > 0 ? Buffer.concat([...waiting, Buffer.from(line)]) : line;
    try {
      if (fd === undefined) {
        // Private to its owner, like the server's own secrets: the log can hold a one-time login setup code. The folder
        // is tightened even when it was already there, which keeps both log files from other accounts; while that
        // fails, nothing is written to them.
        mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
        chmodSync(dirname(file), 0o700);
        fd = openSync(file, "a", 0o600);
        size = fstatSync(fd).size;
      }
      size += writeSync(fd, typeof chunk === "string" ? Buffer.from(chunk) : chunk);
      waiting = [];
      if (size >= LOG_LIMIT_BYTES) {
        const full = fd;
        fd = undefined;
        closeSync(full);
        renameSync(file, `${file}.1`);
      }
    } catch {
      // A full disk, a locked file or a log that cannot be opened or rotated must not stop the app: its output still
      // reaches stdout and stderr, and the next line opens the file again.
    }
  };
  for (const stream of [process.stdout, process.stderr]) {
    const write = stream.write.bind(stream);
    /** @type {any} */ (stream).write = (/** @type {string | Uint8Array} */ chunk, /** @type {any[]} */ ...rest) => {
      append(chunk);
      return write(chunk, ...rest);
    };
  }
  append(`\n--- Marinara Engine ${app.getVersion()} started at ${new Date().toISOString()} ---\n`);
  return () => {
    if (fd === undefined) return;
    const open = fd;
    fd = undefined;
    try {
      closeSync(open);
    } catch {
      // Already closed: the next line opens it again either way.
    }
  };
}

/** Where the server's log is, for a message that tells a person to read it. */
const logLocation = () => (logFile ? t("desktop.start.logFile", { file: logFile }) : t("desktop.start.logTerminal"));

/**
 * app.exit on the next turn. Called soon after the app is ready, as a refused first run or a failed start do, app.exit
 * sometimes crashes on Windows with 0xC0000005 instead of exiting (electron/electron#55011); from a timer it does not.
 */
function exitSoon(/** @type {number} */ code) {
  quitting = true;
  setTimeout(() => app.exit(code), 0);
}

/**
 * What went wrong, for a sentence that names it. What the app itself refuses while it copies or removes has its own
 * words; the rest are the system's, as they are.
 * @param {unknown} error
 */
function problemText(error) {
  const { reason = "", path = "", keys = "" } = error instanceof TakeOverError ? error : {};
  if (reason === "env-is-link") return t("desktop.copy.envIsLink", { file: path, keys });
  if (reason === "env-line-kept") return t("desktop.copy.envLineKept", { key: keys });
  if (reason === "other-drive") return t("desktop.oldFolder.otherDrive", { path });
  return String(/** @type {Error} */ (error)?.message ?? error);
}

/** Explains why the app cannot go on, then quits. The smoke test (--hidden) gets the text without a dialog. */
function fail(/** @type {string} */ message) {
  quitting = true;
  process.stderr.write(`\n  [ERROR] ${message}\n\n`);
  if (!hidden) dialog.showErrorBox(t("desktop.start.failed"), message);
  exitSoon(1);
}

/** What the window does not show opens outside: other sites and new windows in the browser, an email address in the mail app. */
function openOutside(/** @type {string} */ url) {
  if (/^(?:https?|mailto):/u.test(url)) void shell.openExternal(url);
}

function whenServerReady(/** @type {() => void} */ action) {
  if (serverReady) action();
  else waitingForServer.add(action);
}

/** The tray's Open, a click on the Dock icon and a second start: shows the window, made again if it was closed. */
function openWindow() {
  whenServerReady(showWindow);
}

function openInBrowser() {
  whenServerReady(() => openOutside(connection.origin));
}

function showWindow() {
  if (quitting) return;
  if (!window) return createWindow();
  if (hidden) return;
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
}

function createWindow() {
  window = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 360,
    minHeight: 560,
    title: "Marinara Engine",
    backgroundColor: "#121114",
    autoHideMenuBar: true,
    ...windowIcon(),
    show: false,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      devTools,
      preload: join(import.meta.dirname, "preload.cjs"),
      // What this run started with: a change in the tray menu takes effect at the next start.
      additionalArguments: hardwareAcceleration ? [] : ["--marinara-hardware-acceleration=off"],
    },
  });
  // The client asks for the focus when its notification is clicked (preload.cjs).
  window.webContents.ipc.on("bring-forward", showWindow);
  // And here for a No to its first question.
  window.webContents.ipc.on("quit", () => app.quit());
  // And here for the app's icon: what it is, and first another one when the page names it.
  window.webContents.ipc.handle("icon", (_event, /** @type {unknown} */ name) => {
    if (name !== undefined) chooseIcon(name);
    return { icons: [DEFAULT_ICON, ...iconChoices], current: settings.icon ?? DEFAULT_ICON };
  });
  // The app has one window: links that would open another go to the system browser.
  window.webContents.setWindowOpenHandler(({ url }) => {
    openOutside(url);
    return { action: "deny" };
  });
  // The window never leaves the server's origin, by a link or by a redirect.
  /** @param {Electron.Event<Electron.WebContentsWillNavigateEventParams | Electron.WebContentsWillRedirectEventParams>} navigation */
  const stayOnOrigin = (navigation) => {
    const target = new URL(navigation.url).origin;
    if (!navigation.isMainFrame || target === windowOrigin) return;
    navigation.preventDefault();
    // The page from the server's old address reloading itself while the window moves is not a link to open.
    const current = window?.webContents.getURL();
    if (!current || new URL(current).origin !== target) openOutside(navigation.url);
  };
  window.webContents.on("will-navigate", stayOnOrigin);
  window.webContents.on("will-redirect", stayOnOrigin);
  const { webContents } = window;
  webContents.on("dom-ready", () => void followPageLanguage(webContents));
  // Electron shows no menu for a right-click. It reports each one that the page left alone, and the menu is made then.
  webContents.on("context-menu", (_event, click) => {
    const items = rightClickMenu(click, webContents);
    if (!window || items.length === 0) return;
    Menu.buildFromTemplate(items).popup({ window, x: click.x, y: click.y, sourceType: click.menuSourceType });
  });
  if (!hidden) window.once("ready-to-show", () => window?.show());
  // A new version that was found while the window was closed or minimized is asked about now.
  window.on("show", () => void askAboutUpdate());
  window.on("restore", () => void askAboutUpdate());
  if (devTools) window.webContents.openDevTools({ mode: "detach" });
  window.on("closed", () => {
    window = null;
    // The move and an update close the window, and it opens again when the server is back.
    if (quitting || move || installing) return;
    // Keep running: the window and its page are gone, so their renderer process exits; the server and the tray stay.
    // Without a tray (it could not be made) nobody could reach the app, so it quits.
    if (settings.keepRunning && tray) tellStillRunningOnce();
    else app.quit();
  });
  windowOrigin = connection.origin;
  void window.loadURL(windowOrigin);
}

/**
 * The window's icon on Windows and Linux. Windows takes the default one from the program and macOS both from the app;
 * Linux needs it on the window.
 */
function windowIcon() {
  if (process.platform === "darwin" || (process.platform === "win32" && !settings.icon)) return {};
  return { icon: iconPicture() };
}

/** The app's icon as the person has it. */
function iconPicture() {
  if (settings.icon) return nativeImage.createFromPath(join(choicesFolder, `${settings.icon}.png`));
  return nativeImage.createFromPath(join(icons, "icon.png")).resize({ width: 512, quality: "best" });
}

/** Takes the icon that the window's page names, when the app has it, and saves it for the next start. */
function chooseIcon(/** @type {unknown} */ name) {
  const before = settings.icon;
  const icon = name === DEFAULT_ICON ? undefined : iconChoices.find((choice) => choice === name);
  if (icon === before || (!icon && name !== DEFAULT_ICON)) return;
  settings.icon = icon;
  // One that could not be saved would be gone at the next start.
  if (saveSettings()) settings.icon = before;
  else showIcon();
}

/** Shows the app's icon where it can change while the app runs; the macOS menu bar keeps the logo. */
function showIcon() {
  if (process.platform === "darwin") {
    // Null gives the Dock the app bundle's own icon again.
    const file = settings.icon ? join(choicesFolder, `${settings.icon}.png`) : null;
    app.dock?.setIcon(/** @type {string} */ (file));
    return;
  }
  for (const open of BrowserWindow.getAllWindows()) open.setIcon(iconPicture());
  tray?.setImage(trayIcon());
}

/**
 * The tray's icon at its size, with sharper copies for high-density screens: the app's icon on Windows and Linux. On
 * macOS the logo alone as a template image, which the system draws in the menu bar's own colour, dark or light.
 */
function trayIcon() {
  const macos = process.platform === "darwin";
  const source = macos ? nativeImage.createFromPath(join(icons, "menu-bar.png")) : iconPicture();
  // In points: macOS's menu bar icons are about 18 high and Windows's notification area icons 16. Linux sends the
  // largest copy and the panel scales it.
  const size = macos ? 18 : process.platform === "win32" ? 16 : 24;
  const icon = nativeImage.createEmpty();
  for (const scaleFactor of [1, 1.25, 1.5, 2]) {
    const pixels = Math.round(size * scaleFactor);
    icon.addRepresentation({
      scaleFactor,
      buffer: source.resize({ width: pixels, height: pixels, quality: "best" }).toPNG(),
    });
  }
  icon.setTemplateImage(macos);
  return icon;
}

function createTray() {
  tray = new Tray(trayIcon());
  tray.setToolTip("Marinara Engine");
  // Windows opens the window on a click and shows the menu on a right-click. On macOS a click shows the menu, as menu
  // bar apps do. On Linux a click opens the window in an XEmbed tray; a StatusNotifierItem host (KDE Plasma, Ubuntu's
  // AppIndicator extension) shows the menu instead, because Electron's tray tells it there is no click action.
  if (process.platform !== "darwin") tray.on("click", openWindow);
  updateTrayMenu();
}

/** Builds the tray's menu from the settings. Linux shows a changed menu only once it is set again. */
function updateTrayMenu() {
  trayMenu = Menu.buildFromTemplate([
    { id: "open", label: t("desktop.tray.open"), click: openWindow },
    { id: "open-in-browser", label: t("desktop.tray.openInBrowser"), click: openInBrowser },
    { type: "separator" },
    ...(app.isPackaged ? updateItems() : []),
    {
      id: "keep-running",
      label: t("desktop.tray.keepRunning"),
      type: "checkbox",
      checked: settings.keepRunning,
      click: (item) => void changeSetting("keepRunning", item.checked),
    },
    {
      id: "hardware-acceleration",
      label: t("desktop.tray.hardwareAcceleration"),
      type: "checkbox",
      checked: settings.hardwareAcceleration,
      click: (item) => void changeHardwareAcceleration(item.checked),
    },
    ...(choosesOwnData
      ? [
          {
            id: "move-data-folder",
            label: t("desktop.tray.moveData"),
            enabled: !updating,
            click: () => whenServerReady(() => void chooseNewPlace()),
          },
        ]
      : []),
    { type: "separator" },
    { id: "quit", label: t("desktop.tray.quit"), click: () => app.quit() },
  ]);
  tray?.setContextMenu(trayMenu);
}

/** @returns {Electron.MenuItemConstructorOptions[]} */
function updateItems() {
  const version = updating ?? newVersion;
  return [
    ...(settings.channel
      ? [{ id: "channel", label: t("desktop.tray.channel", { label: settings.channel.label }), enabled: false }]
      : []),
    ...(version
      ? [
          {
            id: "update",
            label: t(updating ? "desktop.tray.updatingTo" : "desktop.tray.updateTo", { version }),
            enabled: !updating,
            click: () => void askAboutUpdate(true),
          },
        ]
      : []),
    { id: "check-now", label: t("desktop.tray.checkNow"), enabled: !updating, click: () => void checkForUpdates(true) },
    {
      id: "check-for-updates",
      label: t("desktop.tray.checkForUpdates"),
      type: "checkbox",
      checked: settings.checkForUpdates,
      click: (item) => void changeSetting("checkForUpdates", item.checked),
    },
    { type: "separator" },
  ];
}

/**
 * A message box in front: on macOS a menu bar menu does not bring the app forward, so it would open behind others.
 * With a parent window it belongs to that window.
 * @param {Electron.MessageBoxOptions} options
 * @param {BrowserWindow | null} [parent]
 */
function showMessage(options, parent = null) {
  if (process.platform === "darwin" && !hidden) app.focus({ steal: true });
  return parent ? dialog.showMessageBox(parent, options) : dialog.showMessageBox(options);
}

/**
 * Sets a switch from the tray menu and saves it. One that cannot be saved is set back with a message, because the next
 * start would not have it. Returns whether it was saved.
 * @param {"keepRunning" | "hardwareAcceleration" | "checkForUpdates"} key
 * @param {boolean} on
 */
function changeSetting(key, on) {
  const before = settings[key];
  settings[key] = on;
  const error = saveSettings();
  if (error) settings[key] = before;
  updateTrayMenu();
  if (error) void showMessage({ type: "error", message: t("desktop.settingNotSaved"), detail: String(error) });
  return !error;
}

async function changeHardwareAcceleration(/** @type {boolean} */ on) {
  // Not saved, or back to what this run started with: there is nothing to restart for.
  if (!changeSetting("hardwareAcceleration", on) || on === hardwareAcceleration) return;
  const { response } = await showMessage({
    type: "question",
    message: t(on ? "desktop.restart.questionOn" : "desktop.restart.questionOff"),
    // Without acceleration the client turns its calm look on (packages/client/src/lib/hardware-acceleration.ts).
    detail: on ? t("desktop.restart.detail") : `${t("desktop.restart.detail")} ${t("desktop.restart.reducedEffects")}`,
    buttons: [t("desktop.restart.now"), t("desktop.button.later")],
    defaultId: 0,
    cancelId: 1,
  });
  if (response === 0 && !quitting) restart();
}

/**
 * Starts the app again through the same graceful stop as Quit. The new copy starts once this process has exited, which
 * it does only after its server has (superviseServer), so the server's port and data folder are free by then.
 */
function restart() {
  const appImage = appImageFile();
  if (appImage) startAppImageLater(appImage);
  else app.relaunch();
  app.quit();
}

/**
 * An AppImage runs from a mount that goes away with it, so the new copy starts from the file. app.relaunch cannot start
 * it: it takes the right to use setuid programs (no_new_privs) from the new copy, which mounts itself with one,
 * fusermount. A shell waits instead, bash as in the AppImage's own launcher: its input ends when this process does. It
 * first closes the files it got from this process, which would keep the old mount, and the new copy does not get the
 * variables that point into that mount.
 * @param {string} appImage
 */
function startAppImageLater(appImage) {
  const mount = String(process.env.APPDIR);
  const env = Object.entries(process.env).map(([name, value = ""]) => {
    const parts = value.split(":").filter((part) => !part.startsWith(mount));
    return [name, parts.join(":")];
  });
  const script =
    'for fd in /proc/self/fd/*; do fd=${fd##*/}; [ "$fd" -le 2 ] || eval "exec $fd>&-"; done; ' +
    'read -r _; exec "$0" "$@" </dev/null';
  const starter = spawn("bash", ["-c", script, appImage, ...process.argv.slice(1)], {
    detached: true,
    stdio: ["pipe", "ignore", "ignore"],
    env: Object.fromEntries(env),
  });
  starter.on("error", (error) => process.stderr.write(`The app cannot start itself again: ${error}\n`));
  starter.unref();
}

/**
 * The first time the window closes and the app stays, it says once where it went. Windows shows the tray icon's own
 * notification, which needs no Start menu entry. macOS and Linux show a system notification, or a message box where
 * that cannot show (macOS refuses notifications to an unsigned app, or to one they are turned off for).
 */
function tellStillRunningOnce() {
  if (settings.noticeShown) return;
  settings.noticeShown = true;
  saveSettings();
  const title = t("desktop.stillRunning.title");
  if (process.platform === "win32" && tray) {
    return tray.displayBalloon({ title, content: t("desktop.stillRunning.where.windows"), icon: trayIcon() });
  }
  const where = t(`desktop.stillRunning.where.${process.platform === "darwin" ? "macos" : "linux"}`);
  const showBox = () => void dialog.showMessageBox({ type: "info", message: title, detail: where });
  if (!Notification.isSupported()) return showBox();
  notice = new Notification({ title, body: where, silent: true });
  notice.once("failed", showBox);
  notice.show();
}

/**
 * Moves the window to the server's new address. The page from the old address can cancel the move with a navigation
 * of its own while its server is gone (a reload, as the client's chunk recovery does), so a cancelled move is tried
 * again.
 */
function moveWindow(attempt = 1) {
  window?.loadURL(windowOrigin).catch(() => {
    // Closed while it moved (its page goes before the window): the next window opens the new address.
    const contents = window && !window.isDestroyed() ? window.webContents : null;
    if (!contents || contents.isDestroyed()) return;
    const current = contents.getURL();
    // On the next turn: a load started while the page's own navigation starts fails at once.
    if (attempt < 5 && current && new URL(current).origin !== windowOrigin) setImmediate(moveWindow, attempt + 1);
  });
}

/** Whether the server could listen on its address: anything already there (another Marinara, too) blocks it. */
function portIsFree() {
  return new Promise((done) => {
    const probe = createServer();
    probe.once("error", (/** @type {NodeJS.ErrnoException} */ error) => done(error.code !== "EADDRINUSE"));
    probe.listen({ host: connection.host, port: connection.port }, () => probe.close(() => done(true)));
  });
}

/** Runs the server like scripts/run-server.mjs does: the same heap size, in-app restarts and out-of-memory restarts. */
async function superviseServer() {
  const explicitHeapFlag = hasExplicitHeapFlag();
  const heapMb = chooseServerHeapMb(envFile, explicitHeapFlag);
  const restartAfterOutOfMemory = outOfMemoryRestarts(heapMb, explicitHeapFlag);
  let ready = false;
  let lastCode = 0;
  while (true) {
    const startedAt = Date.now();
    changingEngine = false;
    if (!loadConnection()) return;
    // A link that could not be read then is looked at again before an update.
    const lost = lostInUpdate(readFolders());
    lostAtStart = lost && "within" in lost ? lost : null;
    windowSecret = makeWindowSecret();
    // ponytail: fork with ELECTRON_RUN_AS_NODE, not utilityProcess, because the server speaks Node's IPC (its ready
    // message, the stop message) and starts process.execPath for its own Node helpers. A packaged app must keep
    // Electron's RunAsNode fuse on, or move this to utilityProcess with a parentPort bridge.
    // Packaged, the server starts in its data folder: a path a library writes relative to it lands there too.
    // MARINARA_STOP_WITH_PARENT: when this process is gone, crashed or killed too, the IPC channel closes and the
    // server stops the way the stop message stops it (packages/server/src/platform/shutdown-signals.ts). On Windows
    // the server is detached: Node puts any other child in a job object that ends it at once when this process ends,
    // which drops its pending saves. Its process.ppid still names this process, which in-app restarts need.
    // Null for the built-in Engine.
    // A release channel's copy, else source mode's, which are never both on (README, "Release channels").
    const fromChannel = channel?.toStart() ?? null;
    const copy = fromChannel ?? source?.toStart() ?? null;
    const runner = fromChannel ? channel : source;
    const child = fork(copy?.entry ?? serverEntry, [], {
      cwd: dataDir ?? root,
      execPath: copy?.program ?? process.execPath,
      execArgv: heapMb ? [`--max-old-space-size=${heapMb}`] : [],
      env: {
        ...supervisedServerEnv(),
        ...packagedServerEnv(),
        ELECTRON_RUN_AS_NODE: "1",
        MARINARA_STOP_WITH_PARENT: "true",
        // Where the copy of the source is that this server runs from. Undefined, the server does not get it.
        MARINARA_SOURCE_COPY: runner === source ? copy?.folder : undefined,
        // And where it is when source mode is on but the built-in Engine runs: Professor Mari repairs a change there.
        MARINARA_IDLE_SOURCE_COPY: runner === source ? (source?.idleCopy() ?? undefined) : undefined,
      },
      stdio: dataDir ? ["ignore", "pipe", "pipe", "ipc"] : ["ignore", "inherit", "inherit", "ipc"],
      detached: process.platform === "win32",
    });
    child.stdout?.on("data", (chunk) => process.stdout.write(chunk));
    child.stderr?.on("data", (chunk) => process.stderr.write(chunk));
    // What a copy that stops early said last: Professor Mari repairs a change of hers with it.
    let lastSaid = "";
    if (copy)
      for (const stream of [child.stdout, child.stderr])
        stream?.on("data", (chunk) => (lastSaid = `${lastSaid}${chunk}`.slice(-3000)));
    server = child;
    serverReady = false;
    opened = null;
    if (copy) runner?.watch(() => serverReady || server !== child, askServerToStop);
    blocked = false;
    child.on("message", (/** @type {{ type?: unknown, blocked?: unknown, folders?: any, loading?: unknown } | null} */ message) => {
      if (message?.type === "marinara:request" || message?.type === "marinara:said")
        return void answerServer(child, message);
      if (message?.type === "marinara:loaded") return void (packagesLoaded = true);
      if (message?.type !== "marinara:ready") return;
      packagesLoaded = message.loading !== true;
      blocked = message.blocked === true;
      opened = namedFolders(message.folders);
      // A quit during startup can reach the server before it listens for the stop message: ask again.
      if (quitting) return void child.send(STOP_MESSAGE);
      // The first start on a moved data folder: from here on the new folder is in force, or the app goes back.
      if (move?.placed && !newFolderWorks(move, blocked)) return askServerToStop();
      // A copy that cannot open the data does not work, so the built-in Engine takes over (stoppedEarly).
      if (copy && blocked) {
        runner?.cannotOpenData();
        return askServerToStop();
      }
      serverReady = true;
      if (!ready) {
        showWindow();
        void tellNoSandboxOnce(tellTakenOverOnce());
        checkForUpdatesAtStart();
      }
      // With the window closed there is nothing to move or reload: the next window opens the server's new address.
      else if (window) {
        // A restart onto another address (a changed HOST, PORT or TLS setting) moves the window there.
        if (connection.origin !== windowOrigin) {
          windowOrigin = connection.origin;
          moveWindow();
        }
        // After an in-app restart the page reloads itself; after a crash it needs a reload.
        else if (lastCode !== RESTART_EXIT_CODE) window.reload();
      }
      ready = true;
      // Before what waits for the server: a question left open comes before another move.
      void askAboutOldFolders();
      const waiting = [...waitingForServer];
      waitingForServer.clear();
      for (const action of waiting) action();
    });
    lastCode = await exitCode(child);
    // A server that stops while its packages load has not started, unless the user restarted it.
    const wasReady = serverReady && (packagesLoaded || lastCode === RESTART_EXIT_CODE);
    server = null;
    serverReady = false;
    if (quitting) {
      await Promise.all([source?.stop(STOP_TIMEOUT_MS), channel?.stop(STOP_TIMEOUT_MS)]);
      return app.exit(lastCode);
    }
    // What a restart of the Engine asked to do between two starts runs first, so a move that came at the same time does
    // not lose it.
    if (betweenStarts) {
      const between = betweenStarts;
      betweenStarts = null;
      await between().catch((error) => process.stderr.write(`\n  [WARN] Before the next start: ${error}\n\n`));
    }
    if (move) {
      if (move.placed) goBack(move);
      else await moveDataFolder(move);
      if (quitting) return;
      continue;
    }
    if (installing) {
      const saved = blocked || (lastCode === 0 && !!dataDir && stoppedCleanly(dataDir, child.pid));
      if (await installNow(installing, saved)) return;
      continue;
    }
    const early = !changingEngine && copy ? await runner?.stoppedEarly(wasReady, lastCode, lastSaid) : false;
    // No Engine may open a store that a restore left in part: the app says where the data is and ends.
    if (typeof early === "string") return fail(early);
    if (changingEngine || early) {
      // A quit while the data was being restored waited for the restore (before-quit): the app ends now.
      if (quitting) {
        await Promise.all([source?.stop(STOP_TIMEOUT_MS), channel?.stop(STOP_TIMEOUT_MS)]);
        return app.exit(lastCode);
      }
      continue;
    }
    if (lastCode === RESTART_EXIT_CODE || restartAfterOutOfMemory(lastCode, startedAt)) continue;
    return fail(
      t(ready ? "desktop.start.serverStopped" : "desktop.start.serverStoppedEarly", {
        code: lastCode,
        log: logLocation(),
      }),
    );
  }
}

/** Asks the server to stop the way SIGTERM does on every system, and kills it only if it overruns the bound. */
function askServerToStop() {
  const child = server;
  if (child?.connected) child.send(STOP_MESSAGE);
  else child?.kill("SIGTERM");
  // This server only: after a move another one runs by then.
  setTimeout(() => child?.kill("SIGKILL"), STOP_TIMEOUT_MS).unref();
}

// ── Source mode (README, "Source mode") ──
// --source-mode calls these functions, and so does what the server may ask for (source-requests.mjs).

/** Source mode's own code, loaded at the first use. */
async function sourceMode() {
  const { createSourceMode } = await import("./source-mode.mjs");
  return (source ??= createSourceMode({
    ...{ settings, saveSettings, progressWindow, size, count, firstOf, logLocation, whenServerReady, restartServer },
    ask: askToAccept,
    updating: () => updating !== null,
    said: async () => serverRequests?.said(),
    blocked: () => blocked,
    tell(message, detail) {
      process.stdout.write(`  [source mode] ${message}. ${detail}\n`);
      if (!quiet) showOnceReady("warning", message, detail);
    },
  }));
}

/**
 * A question about source mode, with Accept and Decline. `byItself`: nobody pressed anything for it.
 * @param {{ message: string, detail: string, byItself: boolean }} question
 */
async function askToAccept({ message, detail, byItself }) {
  // Nobody is there to press anything.
  if (quiet) return false;
  const { response } = await showMessage(
    {
      ...{ type: "question", message, detail },
      buttons: [t("desktop.button.accept"), t("desktop.button.decline")],
      // One that comes by itself could take an Enter meant for the page.
      defaultId: byItself ? 1 : 0,
      cancelId: 1,
      noLink: true,
    },
    visibleWindow(),
  );
  return response === 0 && !quitting;
}

/**
 * A request of a server that the app started (README, "Requests from the server").
 * @param {import("node:child_process").ChildProcess} child @param {object} message
 */
async function answerServer(child, message) {
  try {
    const { createServerRequests } = await import("./source-requests.mjs");
    serverRequests ??= createServerRequests({
      sourceMode,
      channelMode,
      busy: () => updating !== null || moving(),
      isServer: (one) => one === server && !quitting,
      ask: askToAccept,
    });
    await serverRequests.receive(child, message);
  } catch (error) {
    process.stderr.write(`\n  [WARN] A request of the server failed: ${error}\n\n`);
  }
}

/**
 * Stops the server once it is ready, and starts it again. `between` runs while no server runs. Resolves once the new one
 * is ready. @param {() => Promise<void>} [between] @returns {Promise<void>}
 */
const restartServer = (between) =>
  new Promise((done) =>
    whenServerReady(() => {
      changingEngine = true;
      betweenStarts = between ?? null;
      waitingForServer.add(done);
      askServerToStop();
    }),
  );

// ── Release channels (README, "Release channels") ──

/** Release channels' own code, loaded at the first use. */
async function channelMode() {
  const { createChannelMode } = await import("./channel-mode.mjs");
  return (channel ??= createChannelMode({
    ...{
      settings,
      saveSettings,
      progressWindow,
      size,
      count,
      logLocation,
      whenServerReady,
      restartServer,
      restartApp: restart,
    },
    store: () => readFolders()[1],
    dataDir: () => dataDir,
    blocked: () => blocked,
    async choose({ message, detail, buttons, byItself }) {
      if (quiet || quitting) return -1;
      const { response } = await showMessage(
        // One that comes by itself could take an Enter meant for the page.
        {
          type: "question",
          message,
          detail,
          buttons,
          defaultId: byItself ? buttons.length - 1 : 0,
          cancelId: buttons.length - 1,
          noLink: true,
        },
        visibleWindow(),
      );
      return quitting ? -1 : response;
    },
    tell(message, detail) {
      process.stdout.write(`  [channel] ${message}. ${detail}\n`);
      if (!quiet) showOnceReady("warning", message, detail);
    },
  }));
}

/** Downloads, checks and builds the copy of the source, then runs the Engine from it. */
export const turnOnSourceMode = async () => {
  // As in Settings: a chosen release channel and source mode never run together.
  // A channel that still runs after a switch for later counts too: channel mode is loaded then.
  const refused = settings.channel || channel ? (await channelMode()).sourceModeRefused() : null;
  if (refused) {
    void showMessage(
      { type: "warning", message: refused, buttons: [t("desktop.button.ok")], noLink: true },
      visibleWindow(),
    );
    return /** @type {const} */ ({ outcome: "refused" });
  }
  return (await sourceMode()).turnOn();
};
/** The next start of the server is the built-in Engine again. The copy stays. Returns the error when that was not saved. */
export const turnOffSourceMode = async () => (await sourceMode()).turnOff();
/** Builds the copy again after a change in it, then runs the Engine from it. */
export const rebuildSourceCopy = async () => (await sourceMode()).rebuild();
export const sourceModeState = async () => (await sourceMode()).state();

/** Quit: closes the window and stops the server. The app exits once the server has (superviseServer). */
function stopServer() {
  quitting = true;
  window?.destroy();
  askServerToStop();
}

/**
 * Windows ends a session (shut down, restart, sign out) without before-quit: Electron tells every window, then ends
 * the app as soon as the handlers return (native_window_views_win.cc in Electron). So the server is asked to stop here
 * and this waits for it, up to Quit's bound. While it waits, nothing else in this process runs: a server still
 * starting, which may not listen for the stop message yet and whose ready message cannot arrive, is asked again every
 * second, and one still running at the bound is ended, as Quit's timer would. The window is left alone: it may be the
 * one whose message is being handled.
 */
function stopServerBeforeSessionEnds() {
  const child = server;
  const starting = !serverReady;
  if (!quitting) {
    quitting = true;
    askServerToStop();
  }
  /** A pid that has exited answers ESRCH, also while this process still holds its handle. */
  const running = () => {
    try {
      return process.kill(/** @type {number} */ (child?.pid), 0);
    } catch {
      return false;
    }
  };
  const pause = new Int32Array(new SharedArrayBuffer(4));
  const deadline = Date.now() + STOP_TIMEOUT_MS;
  for (let waited = 50; child && running() && Date.now() < deadline; waited += 50) {
    Atomics.wait(pause, 0, 0, 50);
    if (starting && waited % 1000 === 0 && child.connected) child.send(STOP_MESSAGE);
  }
  if (child && running()) child.kill("SIGKILL");
}

/**
 * The packaged app carries Chromium's language files only for the languages the Engine shows (package.mjs), and on a
 * system in any other language Chromium runs in English. Its spell-checker starts in Chromium's language, so on
 * Windows and Linux it is set to the system's language, which it had when every language file was there. macOS's own
 * spell-checker finds the language by itself.
 */
function useSystemSpellCheckLanguage() {
  if (process.platform === "darwin") return;
  const [system = ""] = app.getPreferredSystemLanguages();
  const base = (/** @type {string} */ code) => code.toLowerCase().split(/[-_]/u)[0];
  const available = session.defaultSession.availableSpellCheckerLanguages;
  const language =
    available.find((code) => code.toLowerCase() === system.toLowerCase()) ??
    available.find((code) => base(code) === base(system));
  if (language) session.defaultSession.setSpellCheckerLanguages([language]);
}

/**
 * Puts the dictionaries the app carries for the computer's language, and for the one Chromium runs in, where Chromium's
 * spell-checker looks for them (README, "Spelling"). It looks when a session is made and not again, so this comes before
 * the first one.
 */
function placeSpellingDictionaries() {
  const [system = ""] = app.getPreferredSystemLanguages();
  try {
    placeDictionaries(
      [system, app.getLocale()],
      join(root, "dictionaries"),
      join(app.getPath("sessionData"), "Dictionaries"),
    );
  } catch (error) {
    process.stderr.write(`\n  [WARN] Could not set up the spelling dictionary: ${error}\n\n`);
  }
}

/**
 * A size as people read it: 1024 bytes to the KB. In another language than English with its own number and unit.
 * @param {number} bytes @param {number} [decimals]
 */
function size(bytes, decimals = 1) {
  const units = ["bytes", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unit = 0;
  for (; value >= 1024 && unit < units.length - 1; unit++) value /= 1024;
  const digits = unit === 0 ? 0 : decimals;
  if (spoken.locale === "en") return `${value.toFixed(digits)} ${units[unit]}`;
  return value.toLocaleString(spoken.locale, {
    ...{ style: "unit", unit: ["byte", "kilobyte", "megabyte", "gigabyte", "terabyte"][unit] },
    unitDisplay: unit === 0 ? "long" : "short",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}
const count = (/** @type {number} */ value) => value.toLocaleString(spoken.locale);

/**
 * The installed app's first run (README, "First run"), before its server starts: one look at the data folder on a
 * normal start. With no Engine data there yet it asks whether to start fresh or bring the data of an install already on
 * this computer, or does that from --take-over-from without a dialog. Returns false when the app quits instead.
 */
async function settleFirstRun() {
  if (!choosesOwnData || !dataDir) return takeOverFrom === null || refuse(t("desktop.firstRun.flagNotHere"));
  if (holdsEngineData(dataDir))
    return takeOverFrom === null || refuse(t("desktop.firstRun.hasData", { folder: dataDir }));
  // First, so the settings a crash left set aside come back even when the first run then turns itself off.
  if (removeLeftoverCopy(dataDir)) {
    process.stdout.write(`  [first run] Removed an unfinished copy from ${copyFolderOf(dataDir)}.\n`);
  }
  if (storeElsewhere()) return takeOverFrom === null || refuse(t("desktop.firstRun.flagNotHere"));
  if (takeOverFrom !== null) return takeOverWithoutDialogs(takeOverFrom, dataDir);
  // The smoke test's hidden window and a move without dialogs never ask: they start with an empty data folder.
  if (quiet) return true;
  for (;;) {
    const { response } = await showMessage({
      type: "question",
      message: t("desktop.firstRun.question"),
      detail: t("desktop.firstRun.detail"),
      buttons: [t("desktop.firstRun.bringData"), t("desktop.firstRun.startFresh"), t("desktop.button.quit")],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
    });
    if (response === 1) return true;
    if (response !== 0) {
      exitSoon(0);
      return false;
    }
    if (await chooseAndCopy(dataDir)) return true;
  }
}

/**
 * The settings in a .env, read with the server's own reader (dotenv, which also takes "KEY: value"), so a line counts
 * here exactly when it counts there.
 * @param {string} text
 * @returns {Record<string, string>}
 */
const parseEnvFile = (text) => createRequire(join(root, "packages/server/package.json"))("dotenv").parse(text);

/**
 * FILE_STORAGE_DIR and its alias, from the environment or this .env, as the server takes them.
 * @param {string} file
 * @param {NodeJS.ProcessEnv} [env]
 */
function storageSettings(file, env = process.env) {
  /** @type {Record<string, string>} */
  let own = {};
  try {
    own = parseEnvFile(readFileSync(file, "utf8"));
  } catch {
    // No .env yet.
  }
  return ["FILE_STORAGE_DIR", "MARINARA_FILE_STORAGE_DIR"].map((key) => env[key] ?? own[key]);
}

/**
 * Whether FILE_STORAGE_DIR, in the environment or the app's .env, gives the server a store outside the data folder
 * (getFileStorageDir in packages/server/src/config/runtime-config.ts): a copy into the data folder would go unused.
 */
const storeElsewhere = () => storageSettings(envFile).some((value) => value?.trim());

/** The store of a data folder, as getFileStorageDir finds it. @param {string} folder @param {NodeJS.ProcessEnv} [env] */
function storeOf(folder, env) {
  const [named, alias] = storageSettings(join(folder, ".env"), env);
  return resolve(folder, (named ?? alias)?.trim() || "storage");
}

/** Says why the app cannot go on without a dialog (--take-over-from), then quits with this code. */
function refuse(/** @type {string} */ message, code = 2) {
  process.stderr.write(`\n  [ERROR] ${message}\n\n`);
  exitSoon(code);
  return false;
}

/** --take-over-from: the same checks and copy as the dialogs, with the progress on stdout. */
async function takeOverWithoutDialogs(/** @type {string} */ folder, /** @type {string} */ appDataDir) {
  if (!folder.trim()) return refuse(t("desktop.firstRun.flagNoFolder", { usage: "--take-over-from=<folder>" }));
  const prepared = await prepare(resolve(folder), { appDataDir, appRoot: root });
  if ("refusal" in prepared) return refuse(`${t("desktop.firstRun.cannotCopy")}. ${refusalText(prepared.refusal)}`);
  process.stdout.write(`  [first run] ${foundText(prepared).join("\n  [first run] ")}\n`);
  const outcome = await copyAndPutInPlace(prepared, appDataDir, tenthsToStdout(prepared.plan, "first run"));
  if (outcome === "cancelled") return refuse(t("desktop.firstRun.copyCancelled"), 1);
  if (outcome !== "done")
    return refuse(
      `${t("desktop.firstRun.copyFailed")}. ${t("desktop.firstRun.copyFailedDetail", { reason: outcome.failed })}`,
      1,
    );
  process.stdout.write(`  [first run] ${t("desktop.firstRun.copied")}. ${copiedText()}\n`);
  return true;
}

/**
 * Writes the copy's progress to stdout at every tenth, for a copy without dialogs and for the log of one in the window.
 * @param {import("./take-over.mjs").CopyPlan} plan
 * @param {string} tag
 */
function tenthsToStdout(plan, tag) {
  let tenths = 0;
  return (/** @type {{ bytes: number, files: number }} */ { bytes, files }) => {
    const reached = Math.floor((bytes / Math.max(plan.bytes, 1)) * 10);
    if (reached <= tenths) return;
    tenths = reached;
    process.stdout.write(`  [${tag}] ${progressText(plan, bytes, files)}\n`);
  };
}

/**
 * The dialogs: the folder picker (at the Windows installer's folder when there is one), what was found or why it cannot
 * be copied, then the copy with its progress. Returns whether the data was copied; false goes back to the question.
 * @param {string} appDataDir
 */
async function chooseAndCopy(appDataDir) {
  const installed = process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, "Marinara-Engine") : "";
  let folder = process.platform === "win32" && existsSync(installed) ? installed : undefined;
  for (;;) {
    if (process.platform === "darwin") app.focus({ steal: true });
    const picked = await dialog.showOpenDialog({
      title: t("desktop.firstRun.chooseFolder"),
      message: t("desktop.firstRun.chooseFolderDetail"),
      buttonLabel: t("desktop.button.choose"),
      ...(folder ? { defaultPath: folder } : {}),
      properties: ["openDirectory", "showHiddenFiles", "dontAddToRecent"],
    });
    if (picked.canceled || !picked.filePaths[0]) return false;
    folder = picked.filePaths[0];
    const prepared = await prepare(folder, { appDataDir, appRoot: root });
    if ("refusal" in prepared) {
      const { response } = await showMessage({
        type: "warning",
        message: t("desktop.firstRun.cannotCopy"),
        detail: refusalText(prepared.refusal),
        buttons: [t("desktop.button.chooseAnother"), t("desktop.button.back")],
        defaultId: 0,
        cancelId: 1,
        noLink: true,
      });
      if (response === 0) continue;
      return false;
    }
    const { response } = await showMessage({
      type: "question",
      message: t("desktop.firstRun.copyQuestion"),
      detail: foundText(prepared).join("\n"),
      buttons: [t("desktop.firstRun.copy"), t("desktop.button.chooseAnother"), t("desktop.button.back")],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
    });
    if (response === 1) continue;
    if (response !== 0) return false;
    const outcome = await copyWithProgress(
      {
        title: t("desktop.firstRun.copying"),
        note: t("desktop.firstRun.copyingNote"),
        plan: prepared.plan,
        tag: "first run",
      },
      (onProgress) => copyAndPutInPlace(prepared, appDataDir, onProgress),
    );
    if (outcome === "done") return true;
    if (outcome !== "cancelled") {
      await showMessage({
        type: "error",
        message: t("desktop.firstRun.copyFailed"),
        detail: t("desktop.firstRun.copyFailedDetail", { reason: outcome.failed }),
        buttons: [t("desktop.button.back")],
        noLink: true,
      });
    }
    return false;
  }
}

/** @param {import("./take-over.mjs").Refusal} refusal */
function refusalText(refusal) {
  switch (refusal.reason) {
    case "unreadable":
      return t("desktop.firstRun.unreadable", { detail: refusal.detail });
    case "no-data":
      return t("desktop.firstRun.noData", { folder: refusal.folder });
    case "own-format-unknown":
      return t("desktop.firstRun.ownFormatUnknown");
    case "newer-format":
      return t("desktop.firstRun.newerFormat", { found: refusal.found, known: refusal.known });
    case "overlap":
      return t("desktop.firstRun.overlap", { folder: refusal.folder });
    case "running":
      return refusal.address
        ? t("desktop.firstRun.answering", { address: refusal.address })
        : t("desktop.firstRun.runningWithData", { folder: refusal.folder });
    case "no-room":
      return t("desktop.firstRun.noRoom", { needed: size(refusal.needed), free: size(refusal.free) });
    case "room-unknown":
      return t("desktop.firstRun.roomUnknown", { detail: refusal.detail });
  }
}

/** The first names of a list, for a message, and how many more there are. @param {string[]} names */
function firstOf(names, most = 3) {
  const first = names.slice(0, most).join(", ");
  return names.length > most ? t("desktop.copy.moreNames", { names: first, number: names.length - most }) : first;
}

/** What the app found, one line each. @param {import("./take-over.mjs").Prepared} prepared */
function foundText({ old, plan, keyFound }) {
  return [
    t("desktop.firstRun.foundData", { folder: old.dataDir }),
    t("desktop.copy.sizeAndFiles", { size: size(plan.bytes), files: count(plan.files.length) }),
    old.envFile ? t("desktop.firstRun.foundSettings", { file: old.envFile }) : t("desktop.firstRun.foundNoSettings"),
    ...(plan.links.length > 0 ? [t("desktop.firstRun.foundLinks", { names: firstOf(plan.links) })] : []),
    ...(keyFound ? [] : [t("desktop.firstRun.foundNoKey")]),
    t("desktop.firstRun.foundKept"),
  ];
}

/** @param {import("./take-over.mjs").CopyPlan} plan @param {number} bytes @param {number} files */
const progressText = (plan, bytes, files) =>
  t("desktop.copy.copiedSoFar", {
    copied: size(bytes),
    size: size(plan.bytes),
    files: count(files),
    allFiles: count(plan.files.length),
  });

/** The notice after the copy, with the settings that still use files in the old install. */
function copiedText() {
  if (!takenOver) return "";
  const { from, stillInOld } = takenOver;
  return [
    t("desktop.firstRun.copiedDetail", { folder: from }),
    ...(stillInOld.length > 0
      ? [t("desktop.firstRun.stillInOld", { settings: stillInOld.join(", "), file: envFile })]
      : []),
  ].join(" ");
}

/**
 * Tells once, after the first run's copy, that the old install was not changed and may be deleted. Returns the message,
 * which ends when the person closes it.
 */
function tellTakenOverOnce() {
  if (!takenOver || hidden || takeOverFrom !== null) return;
  const told = showMessage({
    type: "info",
    message: t("desktop.firstRun.copied"),
    detail: copiedText(),
    buttons: [t("desktop.button.ok")],
    noLink: true,
  });
  takenOver = null;
  return told;
}

/**
 * An AppImage cannot bring the AppArmor profile that the deb installs. Where unprivileged user namespaces are blocked,
 * its launcher starts the app with --no-sandbox (README, "Installers"), and the app says so once, with the download page
 * for the deb. The switch is Chromium's own and tells for certain: on Linux Chromium ends at its start when its sandbox
 * cannot start and the switch is not there. Another dialog comes first: this waits for the first run's message, and for
 * the next start while a question is open.
 * @param {Promise<unknown> | undefined} takenOverTold
 */
async function tellNoSandboxOnce(takenOverTold) {
  if (settings.sandboxNoticeShown || process.platform !== "linux" || !appImageFile()) return;
  if (!app.commandLine.hasSwitch("no-sandbox")) return;
  await takenOverTold;
  await windowLoaded();
  if (quitting || moving() || askingAboutUpdate) return;
  const [message, detail] = [t("desktop.sandbox.off"), t("desktop.sandbox.offDetail")];
  process.stdout.write(`  [sandbox] ${message}. ${detail}\n`);
  if (quiet) return;
  settings.sandboxNoticeShown = true;
  saveSettings();
  const { response } = await showMessage(
    {
      type: "warning",
      message,
      detail,
      buttons: [t("desktop.update.openPage"), t("desktop.button.ok")],
      // It comes by itself, so it could take an Enter meant for the page.
      defaultId: 1,
      cancelId: 1,
      noLink: true,
    },
    visibleWindow(),
  );
  if (response === 0 && !quitting) openOutside(DOWNLOAD_PAGE);
}

/**
 * A small window that shows how far something is. With onCancel it has Cancel, and closing it cancels too. Without a
 * share of the work done, its bar shows that something goes on. Resolves to null when it was closed before its page and
 * its Cancel were there.
 * @param {{ title: string, line: string, note: string, onCancel?: () => void }} what
 */
async function progressWindow({ title, line, note, onCancel }) {
  const progress = new BrowserWindow({
    width: 480,
    height: 190,
    useContentSize: true,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    title,
    backgroundColor: "#121114",
    show: false,
    ...windowIcon(),
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, devTools: false },
  });
  progress.removeMenu();
  // The page's Cancel sets its title, which needs no bridge into the page. A word that no text can be: the page's own
  // title is translated text.
  const cancel = crypto.randomUUID();
  progress.on("page-title-updated", (event, now) => {
    event.preventDefault();
    if (now === cancel) onCancel?.();
  });
  progress.on("close", () => onCancel?.());
  if (!hidden) progress.once("ready-to-show", () => progress.show());
  const html = (/** @type {string} */ words) => words.replace(/[&<>"]/gu, (mark) => `&#${mark.charCodeAt(0)};`);
  const page = `<!doctype html><html lang="${spoken.locale}" dir="${spoken.direction}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>${html(title)}</title><style>
body{margin:0;padding:20px 24px;display:flex;flex-direction:column;gap:12px;font:14px system-ui,sans-serif;background:#121114;color:#eee}
p,button{unicode-bidi:plaintext}p{margin:0}progress{width:100%;height:10px}.note{color:#aaa;font-size:13px}button{align-self:flex-end;padding:6px 16px;font:inherit}
</style></head><body><p id="what">${html(line)}</p><progress id="bar" max="1"></progress>
<p class="note">${html(note)}</p><button id="cancel"${onCancel ? "" : " hidden"}>${html(t("desktop.button.cancel"))}</button><script>
const what = document.getElementById("what"), bar = document.getElementById("bar"), cancel = document.getElementById("cancel");
window.show = (line, done) => { what.textContent = line; bar.value = done; };
cancel.addEventListener("click", () => { cancel.disabled = true; document.title = "${cancel}"; });
</script></body></html>`;
  await progress.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(page)}`).catch(() => undefined);
  if (progress.isDestroyed()) return null;
  let shownAt = 0;
  /** @type {NodeJS.Timeout | undefined} */
  let later;
  /** @param {string} line @param {number} done The share of the work that is done, from 0 to 1. */
  const show = (line, done) => {
    clearTimeout(later);
    if (progress.isDestroyed()) return;
    // Ten times a second. The last one before a pause is shown too, or a new step would keep the line of the one before.
    const wait = shownAt + 100 - Date.now();
    if (wait > 0) return void (later = setTimeout(show, wait, line, done));
    shownAt = Date.now();
    progress.setProgressBar(done);
    const call = `window.show?.(${JSON.stringify(line)}, ${done})`;
    void progress.webContents.executeJavaScript(call).catch(() => undefined);
  };
  return {
    show,
    close() {
      if (!progress.isDestroyed()) progress.destroy();
    },
  };
}

/**
 * How a copy ended. A failure says why in the language spoken now, so it is never told from the other two by its words.
 * @typedef {"done" | "cancelled" | { failed: string }} CopyOutcome
 */

/**
 * Copies with a progress window, whose Cancel stops the copy.
 * @param {{ title: string, note: string, plan: import("./take-over.mjs").CopyPlan, tag: string }} what
 * @param {(onProgress: (copied: { bytes: number, files: number }) => void) => Promise<CopyOutcome>} copy
 * @returns {Promise<CopyOutcome>}
 */
async function copyWithProgress({ title, note, plan, tag }, copy) {
  const line = progressText(plan, 0, 0);
  // The copy starts once the page and its Cancel are there; a window closed before that cancels it.
  const progress = await progressWindow({ title, line, note, onCancel: () => copying?.abort() });
  if (!progress) return "cancelled";
  const toStdout = tenthsToStdout(plan, tag);
  const outcome = await copy(({ bytes, files }) => {
    toStdout({ bytes, files });
    progress.show(progressText(plan, bytes, files), plan.bytes > 0 ? bytes / plan.bytes : 1);
  });
  progress.close();
  return outcome;
}

/**
 * Copies the old install into the folder beside the data folder, checks it, and puts it in place. Returns "done",
 * "cancelled" (the Cancel button, the window closed, or a quit), or why it failed, after removing what it copied.
 * @param {import("./take-over.mjs").Prepared} prepared
 * @param {string} appDataDir
 * @param {(copied: { bytes: number, files: number }) => void} onProgress
 * @returns {Promise<CopyOutcome>}
 */
async function copyAndPutInPlace(prepared, appDataDir, onProgress) {
  const controller = new AbortController();
  copying = controller;
  const startedAt = Date.now();
  try {
    const brought = await copyOldInstall(prepared, { appDataDir, signal: controller.signal, onProgress });
    // The log file is inside the data folder the copy replaces: the next line opens it there again.
    closeLogFile();
    putCopyInPlace(appDataDir);
    takenOver = { from: prepared.old.root ?? prepared.old.dataDir, stillInOld: brought.stillInOld };
    const { plan } = prepared;
    process.stdout.write(
      `  [first run] Copied ${count(plan.files.length)} files (${size(plan.bytes)}) from ${prepared.old.dataDir} ` +
        `in ${((Date.now() - startedAt) / 1000).toFixed(1)} s. Settings brought from ${prepared.old.envFile}: ` +
        `${brought.brought.join(", ") || "none"}; left out: ${brought.leftOut.join(", ") || "none"}. Links left ` +
        `out: ${plan.links.join(", ") || "none"}. Other files left out: ${plan.others.join(", ") || "none"}.\n`,
    );
    return "done";
  } catch (error) {
    if (controller.signal.aborted) {
      process.stdout.write("  [first run] The copy was cancelled and removed.\n");
      return "cancelled";
    }
    process.stderr.write(`  [first run] The copy failed: ${/** @type {Error} */ (error)?.stack ?? error}\n`);
    try {
      removeLeftoverCopy(appDataDir);
    } catch {
      // The next start removes it.
    }
    if (!(error instanceof TakeOverError)) return { failed: t("desktop.copy.failed", { detail: problemText(error) }) };
    if (error.reason === "changed") return { failed: t("desktop.firstRun.fileChanged", { file: error.path }) };
    if (error.reason === "different") return { failed: t("desktop.copy.fileDiffers", { file: error.path }) };
    if (error.reason === "started") return { failed: t("desktop.firstRun.startedDuringCopy") };
    return { failed: t("desktop.firstRun.hasData", { folder: appDataDir }) };
  } finally {
    copying = null;
    if (quitAfterCopy) {
      quitting = true;
      app.exit(takeOverFrom === null ? 0 : 1);
    }
  }
}

// ── Moving the data folder (README, "Moving the data folder") ──
// The settings file says which folder is in force, and each step writes it whole. While the copy runs, and until the
// server is ready on it, that is the old folder: `move` only says where the copy is, so the next start can remove what
// a crash left. One write then puts the new folder in force and remembers the old one, until the person says whether
// to remove it.

const programFolder = process.platform === "darwin" ? resolve(root, "../..") : dirname(root);

/** @param {import("./move-data.mjs").PlaceRefusal} refusal */
function placeRefusalText(refusal) {
  switch (refusal.reason) {
    case "same-place":
      return t("desktop.move.samePlace", { folder: refusal.folder, current: refusal.current });
    case "in-program":
      return t("desktop.move.inProgram", { folder: refusal.folder, program: refusal.program });
    case "in-downloads":
      return t("desktop.move.inDownloads", { folder: refusal.folder, downloads: refusal.downloads });
    case "in-copies":
      return t("desktop.move.inCopies", { folder: refusal.folder, copies: refusal.copies });
    case "unreadable":
      return t("desktop.move.cannotRead", { folder: refusal.folder, detail: refusal.detail });
    case "unwritable":
      return t("desktop.move.cannotWrite", { folder: refusal.folder, detail: refusal.detail });
    case "environment":
      return t("desktop.move.setInEnvironment", { key: refusal.key, value: refusal.value });
    case "no-room":
      return t("desktop.move.noRoom", { needed: size(refusal.needed), free: size(refusal.free) });
    case "room-unknown":
      return t("desktop.move.roomUnknown", { detail: refusal.detail });
  }
}

/** @param {import("./move-data.mjs").PlaceOffer} place */
const offerText = ({ folder, offer, empty }) =>
  t(empty ? "desktop.move.notItself" : "desktop.move.notEmpty", { folder, offer });

/** What a move does, one line each, for the question before it. @param {string} from @param {string} to @param {import("./move-data.mjs").Measured} measured */
function moveLines(from, to, { bytes, files, links }) {
  const store = storeOf(from);
  return [
    t("desktop.move.from", { folder: from }),
    t("desktop.move.to", { folder: to }),
    t("desktop.copy.sizeAndFiles", { size: size(bytes), files: count(files) }),
    ...(placeIn(from, store) === null ? [t("desktop.move.storeStays", { folder: store })] : []),
    ...(links.length > 0 ? [t("desktop.move.linksStay", { names: firstOf(links) })] : []),
    t("desktop.move.stops"),
  ];
}

/** Checks a chosen folder against the data folder in use. @param {string} picked @param {string} from */
const checkPlace = (picked, from) =>
  prepareMove(picked, {
    dataDir: from,
    storageDir: storeOf(from),
    programFolder,
    downloads: downloadsFolder(),
    env: process.env,
    copies: ["source", "channels"].map((name) => join(app.getPath("userData"), name)),
  });

/** The window, when it is on the screen: a message box belongs to it then. */
const visibleWindow = () => (window?.isVisible() && !window.isMinimized() ? window : null);

/** The picker for a data folder. Returns the folder, or null. @param {string} title @param {string} message */
async function pickFolder(title, message) {
  if (process.platform === "darwin") app.focus({ steal: true });
  const picked = await dialog.showOpenDialog({
    title,
    message,
    buttonLabel: t("desktop.button.choose"),
    properties: ["openDirectory", "createDirectory", "showHiddenFiles", "dontAddToRecent"],
  });
  return picked.canceled ? null : (picked.filePaths[0] ?? null);
}

/** The tray's Move data folder: the picker, what the app would do or why it cannot, then the server's stop. */
async function chooseNewPlace() {
  if (moving() || updating || quitting || !dataDir) return;
  settlingMove = true;
  try {
    const from = dataDir;
    /** @type {string | null} */
    let picked = null;
    for (;;) {
      picked ??= await pickFolder(t("desktop.move.choosePlace"), t("desktop.move.choosePlaceDetail"));
      if (!picked) return;
      const place = await checkPlace(picked, from);
      picked = null;
      /** @param {string} message @param {string} detail @param {string} [yes] */
      const ask = async (message, detail, yes) => {
        // The answer is the button's place, not its label: two labels can be the same words in some language.
        const answers = [...(yes ? ["yes"] : []), "another", "cancel"];
        const buttons = [...(yes ? [yes] : []), t("desktop.button.chooseAnother"), t("desktop.button.cancel")];
        const { response } = await showMessage(
          {
            type: yes ? "question" : "warning",
            message,
            detail,
            buttons,
            defaultId: 0,
            cancelId: buttons.length - 1,
            noLink: true,
          },
          visibleWindow(),
        );
        return answers[response] ?? "cancel";
      };
      const answer =
        "refusal" in place
          ? await ask(t("desktop.move.cannotMove"), placeRefusalText(place.refusal))
          : "offer" in place
            ? await ask(t("desktop.move.makeFolderQuestion"), offerText(place), t("desktop.move.makeFolder"))
            : await ask(
                t("desktop.move.question"),
                moveLines(from, place.to, place.size).join("\n"),
                t("desktop.move.move"),
              );
      if (answer === "cancel") return;
      if (answer === "yes" && "offer" in place) picked = place.offer;
      if (answer !== "yes" || !("to" in place)) continue;
      const { to } = place;
      // The server may have restarted meanwhile: one that is starting does not hear the stop message yet.
      moveWaiting = true;
      return whenServerReady(() => {
        moveWaiting = false;
        if (quitting) return;
        move = { from, to, placed: false };
        if (window) waitingForServer.add(showWindow);
        window?.destroy();
        // The rest happens once the server has stopped (superviseServer).
        askServerToStop();
      });
    }
  } finally {
    settlingMove = false;
  }
}

/** The move itself, between the server's stop and its next start: on the new folder, or on the old one again. */
async function moveDataFolder(/** @type {NonNullable<typeof move>} */ current) {
  const { from, to } = current;
  /** @type {CopyOutcome} */
  let outcome;
  try {
    const plan = await planMove(from, storeOf(from));
    const noRoom = await roomRefusal(plan.bytes, to);
    outcome = noRoom
      ? { failed: placeRefusalText(noRoom) }
      : await copyWithProgress(
          { title: t("desktop.move.moving"), note: t("desktop.move.movingNote"), plan, tag: "data folder" },
          (onProgress) => copyToNewPlace(current, plan, onProgress),
        );
  } catch (error) {
    outcome = { failed: t("desktop.copy.failed", { detail: problemText(error) }) };
  }
  if (outcome === "done") return;
  move = null;
  if (outcome !== "cancelled")
    tell(
      "error",
      t("desktop.move.notMoved"),
      t("desktop.move.notMovedDetail", { reason: outcome.failed, folder: from }),
    );
}

/**
 * Copies the data folder beside its new place, checks it and puts it there. Returns "done", "cancelled", or why it
 * failed; after both of those the copy is removed and the app uses the old folder again. While it runs, the log's lines
 * wait in memory: the log file is in the folder that is copied.
 * @param {NonNullable<typeof move>} current
 * @param {import("./take-over.mjs").CopyPlan & { newest: number }} plan
 * @param {(copied: { bytes: number, files: number }) => void} onProgress
 * @returns {Promise<CopyOutcome>}
 */
async function copyToNewPlace(current, plan, onProgress) {
  const { from, to } = current;
  current.newest = plan.newest;
  const controller = new AbortController();
  copying = controller;
  const startedAt = Date.now();
  logFile = null;
  closeLogFile();
  let copy = "";
  try {
    copy = makeCopyFolder(to);
    settings.move = { to, copy };
    const notSaved = saveSettings();
    if (notSaved) throw notSaved;
    const storageDir = storeOf(from);
    const changed = await copyDataFolder({
      ...{ plan, from, to, copy, storageDir, onProgress },
      parse: parseEnvFile,
      signal: controller.signal,
    });
    putMoveInPlace(copy, to);
    current.placed = true;
    useDataFolder(to);
    process.stdout.write(
      `  [data folder] Copied ${count(plan.files.length)} files (${size(plan.bytes)}) from ${from} to ${to} in ` +
        `${((Date.now() - startedAt) / 1000).toFixed(1)} s. Paths changed in the .env: ${changed.join(", ") || "none"}. ` +
        `Links made again: ${plan.links.join(", ") || "none"}. Other files left out: ${plan.others.join(", ") || "none"}.\n`,
    );
    return "done";
  } catch (error) {
    const left = copy ? await removeFolder(copy).catch(() => copy) : null;
    // A copy that could not be removed stays in the settings, and the next start removes it.
    if (!left) {
      delete settings.move;
      saveSettings();
    }
    useDataFolder(from);
    const removed = left ? t("desktop.move.copyLeft", { folder: copy }) : copy ? t("desktop.move.copyRemoved") : "";
    if (controller.signal.aborted) {
      process.stdout.write(`  [data folder] The move was cancelled. ${removed}\n`);
      return "cancelled";
    }
    process.stderr.write(`  [data folder] The move failed: ${/** @type {Error} */ (error)?.stack ?? error}\n`);
    const { reason = "", path = "" } = error instanceof TakeOverError ? error : {};
    const why =
      reason === "changed"
        ? t("desktop.move.fileChanged", { file: path })
        : reason === "different"
          ? t("desktop.copy.fileDiffers", { file: path })
          : reason === "started"
            ? t("desktop.move.startedDuringMove")
            : t("desktop.copy.failed", { detail: problemText(error) });
    return { failed: `${why} ${removed}`.trim() };
  } finally {
    copying = null;
    if (quitAfterCopy) {
      quitting = true;
      app.exit(moveDataTo === null ? 0 : 1);
    }
  }
}

/**
 * The server is ready on the new folder: one write of the settings puts it in force. Returns false when the server only
 * explains why it cannot open the store (storage-blocked-server.ts), or when the settings cannot be saved.
 * @param {NonNullable<typeof move>} current
 * @param {boolean} blocked
 */
function newFolderWorks(current, blocked) {
  if (blocked) return false;
  const { dataDir: folder, oldDataDirs, move: unfinished } = settings;
  settings.dataDir = placeIn(defaultDataDir, current.to) === "" ? undefined : current.to;
  const left = { folder: current.from, newest: current.newest ?? 0 };
  settings.oldDataDirs = [...(oldDataDirs ?? []).filter((old) => old.folder !== left.folder), left];
  delete settings.move;
  const error = saveSettings();
  if (error) {
    Object.assign(settings, { dataDir: folder, oldDataDirs, move: unfinished });
    current.problem = t("desktop.move.placeNotSaved", { detail: String(error) });
    return false;
  }
  move = null;
  movedFrom = current.from;
  askedAboutOldFolder = false;
  process.stdout.write(`  [data folder] The server is ready on ${current.to}, which is the data folder now.\n`);
  return true;
}

/** The server did not work on the new folder: the old one, still in force, is used again. */
function goBack(/** @type {NonNullable<typeof move>} */ { from, to, problem }) {
  move = null;
  const reason = problem ?? t("desktop.move.didNotStart", { log: join(to, "logs", "server.log") });
  useDataFolder(from);
  closeLogFile();
  delete settings.move;
  saveSettings();
  tell("error", t("desktop.move.wentBack"), t("desktop.move.wentBackDetail", { reason, from, to }));
}

/** Waits until the window's page has loaded, so a message box does not cover an empty window. */
function windowLoaded() {
  return new Promise((done) => {
    if (!window?.webContents.isLoading()) return done(undefined);
    window.webContents.once("did-stop-loading", () => done(undefined));
    window.once("closed", () => done(undefined));
  });
}

/**
 * Says something that needs no answer: in the log now, and in a message once the server is ready.
 * @param {"info" | "warning" | "error"} type
 * @param {string} message
 * @param {string} detail
 */
function tell(type, message, detail) {
  process.stdout.write(`  [data folder] ${message}. ${detail}\n`);
  if (!quiet) showOnceReady(type, message, detail);
}

/** A message once the server is ready and the window has its page. @type {typeof tell} */
function showOnceReady(type, message, detail) {
  whenServerReady(async () => {
    await windowLoaded();
    void showMessage({ type, message, detail, buttons: [t("desktop.button.ok")], noLink: true }, visibleWindow());
  });
}

/**
 * Once the server is ready on the new folder, asks whether to remove the old one. A question that was not answered, or
 * a removal that was cut off (the app was quit or ended), comes back at the next start. With a .env that the environment
 * names, it waits for a start without one: the store in use is then not where the data folders say.
 */
async function askAboutOldFolders() {
  const { oldDataDirs = [] } = settings;
  if (oldDataDirs.length === 0 || !dataDir || !choosesOwnData || askedAboutOldFolder || settlingMove || move) return;
  askedAboutOldFolder = true;
  settlingMove = true;
  try {
    for (const old of oldDataDirs) await settleOldFolder(old, dataDir);
  } finally {
    settlingMove = false;
  }
}

/** @param {{ folder: string, newest: number }} left @param {string} inUse */
async function settleOldFolder({ folder: old, newest }, inUse) {
  const forget = () => {
    settings.oldDataDirs = settings.oldDataDirs?.filter(({ folder }) => folder !== old);
    saveSettings();
  };
  // Gone already, or the folder or the store in use is in it: there is nothing the app may remove. Looked at again
  // after each wait: measuring a large folder takes a while, and so can the answer.
  const nothingToRemove = () => !existsSync(old) || overlap(old, inUse) || placeIn(old, storeOf(inUse)) !== null;
  if (nothingToRemove()) return forget();
  // The command line answers for the folder that this run moved the data from, not for one an earlier run left.
  let answer = old === movedFrom ? removeOldData : null;
  // Whether the person was told that something wrote to the folder after the copy: another Engine that used it.
  let toldNewer = false;
  if (!quiet) {
    const found = await measure(old);
    toldNewer = found.newest > newest;
    await windowLoaded();
    if (nothingToRemove()) return forget();
    const { response } = await showMessage(
      {
        type: "question",
        message: t("desktop.oldFolder.question"),
        detail: [
          t("desktop.oldFolder.usesNew", { folder: inUse }),
          t("desktop.oldFolder.foundWithSize", { folder: old, size: size(found.bytes), files: count(found.files) }),
          ...(toldNewer ? [t("desktop.oldFolder.hasNewer")] : []),
          ...(lstatSync(old).isSymbolicLink() ? [t("desktop.oldFolder.linkOnly", { folder: realpathSync(old) })] : []),
        ].join("\n"),
        buttons: [t("desktop.oldFolder.remove"), t("desktop.oldFolder.keep")],
        defaultId: 1,
        cancelId: 1,
        noLink: true,
      },
      visibleWindow(),
    );
    answer = response === 0 ? "yes" : "no";
  }
  if (quitting || answer === null) return;
  if (answer === "no") {
    forget();
    return tell("info", t("desktop.oldFolder.kept"), t("desktop.oldFolder.keptDetail", { folder: old }));
  }
  if (nothingToRemove()) return forget();
  let failure;
  /** @type {import("./move-data.mjs").Lease[] | null} */
  let leases = null;
  try {
    // Every place another Engine could have it: FILE_STORAGE_DIR in this app's environment is not that Engine's.
    leases = takeLeases(old, [storeOf(old), storeOf(old, {}), join(old, "storage")], storeOf(inUse));
    if (!leases)
      return tell("warning", t("desktop.oldFolder.notRemoved"), t("desktop.oldFolder.inUse", { folder: old }));
    if (!toldNewer && (await measure(old)).newest > newest) {
      return tell("warning", t("desktop.oldFolder.notRemoved"), t("desktop.oldFolder.changed", { folder: old }));
    }
    failure = await removeFolder(old, leases);
  } catch (error) {
    failure = error;
  } finally {
    releaseLeases(leases ?? []);
  }
  forget();
  if (!failure) return void process.stdout.write(`  [data folder] Removed the old folder ${old}.\n`);
  const left = await measure(old);
  tell(
    "warning",
    t("desktop.oldFolder.partlyLeft"),
    t("desktop.oldFolder.partStillThere", {
      folder: old,
      size: size(left.bytes),
      files: count(left.files),
      detail: problemText(failure),
    }),
  );
}

/**
 * At start: a move the last run did not finish (a crash, a power loss, the app ended while it copied). The old folder is
 * in force. The unfinished copy is removed; one that was whole and in place already stays, and the app says where.
 */
async function settleUnfinishedMove() {
  const { move: unfinished } = settings;
  if (!remembersDataFolder || !unfinished || !dataDir) return;
  const { to, copy } = unfinished;
  // On a drive that is not connected now: a later start removes it.
  if (!existsSync(dirname(copy))) return;
  /** @type {string} */
  let result;
  if (existsSync(copy) && isCopyFolder(copy) && !overlap(copy, dataDir)) {
    const left = await removeFolder(copy).catch(() => copy);
    if (left)
      return tell(
        "warning",
        t("desktop.move.notMoved"),
        `${t("desktop.move.cutOff", { folder: to })} ${t("desktop.move.copyLeft", { folder: copy })}`,
      );
    result = t("desktop.move.copyRemoved");
  } else result = folderProblem(to) ? "" : t("desktop.move.wholeCopyLeft", { folder: to });
  delete settings.move;
  saveSettings();
  tell(
    "warning",
    t("desktop.move.notMoved"),
    `${t("desktop.move.notMovedDetail", { reason: t("desktop.move.cutOff", { folder: to }), folder: dataDir })} ${result}`.trim(),
  );
}

/**
 * Whether a folder the person picks can be the data folder: its own settings lead to a store, or the environment names
 * the store and a server has run on the folder (each start makes game-assets there). The environment's store alone says
 * nothing about the folder.
 * @param {string} folder
 */
const isDataFolder = (folder) =>
  !folderProblem(folder) &&
  (storageFormat(storeOf(folder, {})) !== null ||
    (storageFormat(storeOf(folder)) !== null && existsSync(join(folder, "game-assets"))));

/** @param {NonNullable<ReturnType<typeof folderProblem>>} problem */
const folderProblemText = ({ reason, detail = "" }) => t(`desktop.dataFolder.${reason}`, { detail });

/**
 * At start: the remembered data folder has to be there, with data in it. When it is not, nothing is made at its path,
 * and the person chooses what to do. Returns false when the app quits instead.
 */
async function settleDataFolder() {
  while (remembersDataFolder && settings.dataDir) {
    const folder = settings.dataDir;
    const problem = folderProblem(folder);
    if (!problem) {
      useDataFolder(folder);
      return true;
    }
    const detail = t("desktop.dataFolder.goneDetail", { folder, problem: folderProblemText(problem) });
    if (quiet) return refuse(`${t("desktop.dataFolder.gone")}. ${detail}`);
    const { response } = await showMessage({
      type: "warning",
      message: t("desktop.dataFolder.gone"),
      detail: `${detail}\n\n${t("desktop.dataFolder.defaultHolds", { folder: defaultDataDir })}`,
      buttons: [
        t("desktop.dataFolder.tryAgain"),
        t("desktop.dataFolder.chooseWhere"),
        t("desktop.dataFolder.useDefault"),
        t("desktop.button.quit"),
      ],
      defaultId: 0,
      cancelId: 3,
      noLink: true,
    });
    if (response === 3) {
      exitSoon(0);
      return false;
    }
    if (response === 1) {
      const picked = await pickFolder(t("desktop.dataFolder.choose"), t("desktop.dataFolder.chooseDetail"));
      if (!picked) continue;
      if (!isDataFolder(picked)) {
        await showMessage({
          type: "warning",
          message: t("desktop.dataFolder.wrong"),
          detail: t("desktop.dataFolder.wrongDetail", { folder: picked }),
          buttons: [t("desktop.button.back")],
          noLink: true,
        });
        continue;
      }
      settings.dataDir = placeIn(defaultDataDir, picked) === "" ? undefined : picked;
    } else if (response === 2) settings.dataDir = undefined;
    else continue;
    const error = saveSettings();
    if (error) {
      settings.dataDir = folder;
      await showMessage({ type: "error", message: t("desktop.settingNotSaved"), detail: String(error) });
    } else useDataFolder(settings.dataDir ?? defaultDataDir);
  }
  return true;
}

/** --move-data-to: the same checks and copy as the dialogs, before the server's first start, with the words on stdout. */
async function moveWithoutDialogs(/** @type {string} */ folder) {
  if (!choosesOwnData || !dataDir) return refuse(t("desktop.move.flagNotHere"));
  if (!folder.trim()) return refuse(t("desktop.move.flagNoFolder", { usage: "--move-data-to=<folder>" }));
  if (removeOldData !== null && !["yes", "no"].includes(removeOldData)) return refuse(t("desktop.move.flagYesOrNo"));
  const from = dataDir;
  const place = await checkPlace(folder, from);
  if ("refusal" in place) return refuse(`${t("desktop.move.cannotMove")}. ${placeRefusalText(place.refusal)}`);
  if ("offer" in place) return refuse(`${t("desktop.move.cannotMove")}. ${offerText(place)}`);
  process.stdout.write(`  [data folder] ${moveLines(from, place.to, place.size).join("\n  [data folder] ")}\n`);
  let plan;
  try {
    plan = await planMove(from, storeOf(from));
  } catch (error) {
    return refuse(`${t("desktop.move.notMoved")}. ${t("desktop.copy.failed", { detail: problemText(error) })}`, 1);
  }
  move = { from, to: place.to, placed: false };
  const outcome = await copyToNewPlace(move, plan, tenthsToStdout(plan, "data folder"));
  if (outcome === "done") return true;
  move = null;
  return refuse(
    `${t("desktop.move.notMoved")}. ${outcome === "cancelled" ? "" : t("desktop.move.notMovedDetail", { reason: outcome.failed, folder: from })}`,
    1,
  );
}

// ── Updates (README, "Updates") ──
// newVersion is what the last check found. `updating` runs from the person's yes to the end of the app or the failure,
// and keeps the data folder from being moved meanwhile. `installing` is set once the download is checked: the server is
// then stopped the way Quit stops it, and superviseServer installs once it is gone.

const running = app.getVersion();
/** The Engine's releases, or a test's stand-in for them on this computer. */
const releases = releasesAddress(process.env.MARINARA_DESKTOP_UPDATE_FEED);
/** @type {Electron.Session | null} */
let requests = null;
const updateRequests = () => (requests ??= updateSession(session, releases, running));
let checking = false;
/** A check has begun since the app started, by itself or from the tray menu. */
let checked = false;
/** Someone asked for the check that runs now: it answers in words. */
let checkAsked = false;
let askingAboutUpdate = false;

const logUpdate = (/** @type {unknown} */ line) => void process.stdout.write(`  [update] ${line}\n`);

/**
 * The server is ready for the first time: the one check that the app makes by itself, if the switch is on by now and
 * nobody picked Check for updates now before. While it runs it asks for nothing more and keeps no timer, because people
 * run local models on the same computer. Turning the switch on later counts from the next start, and Check for updates
 * now is there for the time between.
 */
function checkForUpdatesAtStart() {
  if (!app.isPackaged) return;
  const named = process.env.MARINARA_DESKTOP_UPDATE_FEED;
  if (named) logUpdate(`MARINARA_DESKTOP_UPDATE_FEED is ${named}. Updates come from ${releases}`);
  // What the update that brought this version left on the disk. It stays while someone's data may be in there with it.
  if (!updateRefusal()) void removeDownload().catch(() => undefined);
  if (settings.checkForUpdates && !checked) void checkForUpdates(false);
}

/** One check: by itself it only logs what went wrong, and from the tray menu it answers in words. */
async function checkForUpdates(/** @type {boolean} */ asked) {
  if (updating) return;
  checkAsked ||= asked;
  if (checking) return;
  checking = checked = true;
  /** @type {Electron.MessageBoxOptions | null} */
  let answer = null;
  try {
    const newest = await newestVersion(updateRequests(), releases);
    newVersion = isNewer(newest, running) ? newest : null;
    logUpdate(`The newest release is ${newest}, and this is ${running}.`);
    if (!newVersion)
      answer = {
        type: "info",
        message: t("desktop.update.upToDate"),
        detail: t("desktop.update.upToDateDetail", { running, newest }),
      };
  } catch (error) {
    answer = { type: "warning", message: t("desktop.update.checkFailed"), detail: updateProblem(error) };
  } finally {
    checking = false;
  }
  const inWords = checkAsked;
  checkAsked = false;
  if (quitting) return;
  updateTrayMenu();
  if (!answer) return askAboutUpdate(inWords);
  // With the app up to date, a channel's branch can have a newer commit, and the channel answers in words for both.
  const channelAnswers = !!settings.channel && answer.type === "info";
  if (inWords && !channelAnswers)
    void showMessage({ ...answer, buttons: [t("desktop.button.ok")], noLink: true }, visibleWindow());
  if (settings.channel) void (await channelMode()).check(inWords && channelAnswers);
}

/** The sentence for what stopped a check or an update. The details go to the log. @param {unknown} error */
function updateProblem(error) {
  const reason = error instanceof UpdateError ? error.reason : "other";
  const message = String(/** @type {Error} */ (error)?.message ?? error);
  // One line: electron-updater's messages bring the answer's headers and a stack.
  logUpdate(`Failed (${reason}): ${message.replaceAll(/\s+/gu, " ").slice(0, 400)}`);
  switch (reason) {
    case "offline":
      return t("desktop.update.offline");
    case "no-files":
      return t("desktop.update.noFiles");
    case "busy":
      return t("desktop.update.busy");
    case "answer":
      return t("desktop.update.answer");
    case "unreadable":
      return t("desktop.update.unreadable");
    case "hash":
      return t("desktop.update.hash");
    case "publisher":
      return t("desktop.update.publisher");
    default:
      return t("desktop.update.failed", { detail: message.split("\n")[0].replace(/\.$/u, "") });
  }
}

/**
 * Asks whether to install the new version. By itself it asks once for each version, and only over a window that is on
 * the screen; the tray menu asks every time.
 */
async function askAboutUpdate(asked = false) {
  const mayAskNow = () =>
    newVersion &&
    !updating &&
    !quitting &&
    (asked || (!quiet && settings.updateAskedFor !== newVersion && !moving() && visibleWindow()));
  // The question is open already, maybe behind another window.
  if (askingAboutUpdate && asked) return showWindow();
  if (askingAboutUpdate || !mayAskNow()) return;
  askingAboutUpdate = true;
  try {
    if (!asked) await windowLoaded();
    const version = newVersion;
    if (!version || !mayAskNow()) return;
    const byHand = updateKind() === "page";
    const { response } = await showMessage(
      {
        type: "question",
        message: t("desktop.update.available", { version }),
        detail: t(byHand ? "desktop.update.byHand" : "desktop.update.detail", { running }),
        buttons: [byHand ? t("desktop.update.openPage") : t("desktop.update.install"), t("desktop.button.later")],
        // One that comes by itself could take an Enter meant for the page.
        defaultId: asked ? 0 : 1,
        cancelId: 1,
        noLink: true,
      },
      visibleWindow(),
    );
    if (settings.updateAskedFor !== version) {
      settings.updateAskedFor = version;
      saveSettings();
    }
    if (response !== 0 || quitting) return;
    if (byHand) openOutside(DOWNLOAD_PAGE);
    else void installUpdate(version);
  } finally {
    askingAboutUpdate = false;
  }
}

/** The folders of a ready message (openedFolders in the server), or null when one is missing. @param {any} folders */
function namedFolders(folders) {
  const paths = [folders?.dataDir, folders?.storageDir, folders?.envFile];
  return paths.every((path) => typeof path === "string" && isAbsolute(path)) ? paths : null;
}

/** The data folder, the store and the .env that the next server would open, by the app's own reading of the .env. */
function readFolders() {
  const [named, alias] = storageSettings(envFile);
  const store = resolve(settingsFolder, (named ?? alias)?.trim() || join(dataDir ?? "", "storage"));
  return [dataDir ?? "", store, envFile];
}

/**
 * What an update would delete of the data, and what it is in: the program's own folder, which the update replaces, or the
 * updater's folder for downloads, where the app deletes files. It looks at the data folder, the store, the .env and what
 * the links directly in the two folders lead to, not at links further down. Only a `detail` says why a link, or the
 * folder it would be in, could not be read.
 * @param {string[][]} readings Each names the data folder, the store and the .env.
 * @returns {{ path: string, within: string, link?: string } | { detail: string } | null}
 */
function lostInUpdate(...readings) {
  /** @type {{ path: string, link?: string }[]} */
  const places = [];
  let unread = null;
  // Each folder once: the readings mostly name the same ones.
  for (const folder of new Set(readings.flatMap(([data, store]) => [data, store]))) {
    places.push({ path: folder });
    try {
      places.push(...linksIn(folder));
    } catch (error) {
      unread ??= { detail: String(/** @type {Error} */ (error)?.message ?? error) };
    }
  }
  places.push(...readings.map(([, , env]) => ({ path: env })));
  for (const within of [programFolder, downloadsFolder()]) {
    const lost = places.find(({ path }) => placeIn(within, path) !== null);
    if (lost) return { ...lost, within };
  }
  return unread;
}

/** @param {NonNullable<ReturnType<typeof lostInUpdate>>} lost */
function lostText(lost) {
  if (!("within" in lost)) return t("desktop.update.linksUnread", lost);
  const { path, within, link } = lost;
  const inProgram = within === programFolder;
  if (link === undefined)
    return t(inProgram ? "desktop.update.dataInProgram" : "desktop.update.dataInDownloads", { path, within });
  return t(inProgram ? "desktop.update.linkInProgram" : "desktop.update.linkInDownloads", { link, path, within });
}

/** Why no update may start or be installed now, or null. */
function updateRefusal() {
  if (moving()) return t("desktop.update.duringMove");
  // It runs the program that the update replaces.
  if (source?.working()) return t("desktop.source.working");
  // Only the server knows what it opened: the .env can have changed between the app's reading of it and the server's.
  if (!opened) return t("desktop.update.dataNotNamed");
  // The app's own readings only add reasons: now, for what the next server would open, and when this one started.
  const lost = lostInUpdate(opened, readFolders()) ?? lostAtStart;
  if (lost) return lostText(lost);
  // What no server uses can still be someone's: an old data folder that they chose to keep.
  const kept = folderInDownloads();
  return kept && t("desktop.update.folderInDownloads", { path: kept, downloads: downloadsFolder() });
}

/** The person's yes: downloads the update and checks it, then stops the server. Until then nothing has changed. */
async function installUpdate(/** @type {string} */ version) {
  const refusal = updateRefusal();
  // Said at once: a server that is not ready may never be.
  if (refusal) {
    const answer = { type: /** @type {const} */ ("warning"), message: t("desktop.update.notUpdated"), detail: refusal };
    return void showMessage({ ...answer, buttons: [t("desktop.button.ok")], noLink: true }, visibleWindow());
  }
  updating = version;
  updateTrayMenu();
  const cancelled = new AbortController();
  /** @type {import("./updates.mjs").Update | null} */
  let update = null;
  let problem = "";
  const progress = await progressWindow({
    title: t("desktop.update.downloading", { version }),
    line: t("desktop.update.downloadStarts"),
    note: t("desktop.update.downloadNote"),
    onCancel: () => cancelled.abort(),
  });
  try {
    if (!progress) cancelled.abort();
    update = await downloadUpdate({
      ...{ releases, version, quiet: hidden },
      session: updateRequests(),
      signal: cancelled.signal,
      onProgress: (bytes, total) =>
        progress?.show(t("desktop.update.downloaded", { size: size(bytes), total: size(total) }), bytes / total),
      // What it calls an error is thrown too, and updateProblem logs that.
      logger: { info: logUpdate, warn: logUpdate, error() {} },
    });
  } catch (error) {
    problem = cancelled.signal.aborted ? t("desktop.update.cancelled") : updateProblem(error);
  }
  progress?.close();
  if (!update) return updateStopped(problem);
  logUpdate(`${version} is downloaded and checked.`);
  const ready = update;
  // The server may have restarted meanwhile: one that is starting does not hear the stop message yet.
  whenServerReady(() => {
    if (quitting) return;
    // The server may have restarted meanwhile and opened other folders.
    const late = updateRefusal();
    if (late) {
      ready.discard();
      return updateStopped(late);
    }
    installing = ready;
    if (window) waitingForServer.add(showWindow);
    window?.destroy();
    // The rest happens once the server has stopped (superviseServer).
    askServerToStop();
  });
}

/**
 * The server has stopped for an update: installs it, which ends the app. Returns false when it did not, and the server
 * then starts again. A server that did not save everything keeps its version.
 * @param {import("./updates.mjs").Update} update
 * @param {boolean} saved
 */
async function installNow(update, saved) {
  const version = updating ?? "";
  // macOS's updater unpacks and checks the new app without a window of its own. The Windows installer has one.
  const progress =
    saved && process.platform === "darwin"
      ? await progressWindow({
          title: t("desktop.update.installing", { version }),
          line: t("desktop.update.installing", { version }),
          note: t("desktop.update.installingNote"),
        })
      : null;
  let problem = t("desktop.update.serverNotStopped");
  try {
    if (saved) {
      logUpdate(`The server has stopped. Installing ${version}.`);
      await update.install();
      // The Windows installer starts the new version. An AppImage does it like any restart.
      if (appImageFile()) restart();
      else exitSoon(0);
      return true;
    }
  } catch (error) {
    problem = updateProblem(error);
  }
  progress?.close();
  update.discard();
  installing = null;
  updateStopped(problem);
  return false;
}

/** No update after all: everything is as it was, and the person hears why. */
function updateStopped(/** @type {string} */ problem) {
  updating = null;
  updateTrayMenu();
  logUpdate(`${t("desktop.update.notUpdated")}. ${problem}`);
  showOnceReady(
    "warning",
    t("desktop.update.notUpdated"),
    t("desktop.update.notUpdatedDetail", { reason: problem, running }),
  );
}

/**
 * Removes the client's service worker, and the copy of the client's files it kept, that an earlier version of the app
 * left in the profile. The window registers none (preload.cjs), but a worker that is there would still answer for it.
 */
async function removeServiceWorker() {
  try {
    await session.defaultSession.clearStorageData({ storages: ["serviceworkers", "cachestorage"] });
  } catch (error) {
    process.stderr.write(`\n  [WARN] Could not remove an earlier version's service worker: ${error}\n\n`);
  }
}

/**
 * Adds the window's secret to the requests of the window's own page, and to no others: not to a frame from another site
 * inside that page, nor while no server runs, when another program could be listening on its port. The page cannot read
 * the headers its requests go out with. The progress window asks for nothing, and updates have a session of their own.
 */
function addWindowSecret() {
  session.defaultSession.webRequest.onBeforeSendHeaders(({ url, requestHeaders, resourceType, frame }, answer) => {
    const own = serverReady && (resourceType === "mainFrame" || frame?.origin === windowOrigin);
    answer({ requestHeaders: withWindowSecret(requestHeaders, url, own ? windowOrigin : "", windowSecret) });
  });
}

async function start() {
  if (settings.icon) showIcon();
  if (sourceModeTo !== null && !["on", "off"].includes(sourceModeTo)) return refuse(t("desktop.source.flagOnOrOff"));
  if (!existsSync(serverEntry) || !existsSync(clientEntry)) {
    return fail(t(app.isPackaged ? "desktop.start.filesMissing" : "desktop.start.notBuilt", { folder: root }));
  }
  placeSpellingDictionaries();
  await settleUnfinishedMove();
  if (!(await settleDataFolder())) return;
  // Before the address is read: a copied .env can bring HOST, PORT and TLS.
  if (!(await settleFirstRun())) return;
  if (moveDataTo !== null && !(await moveWithoutDialogs(moveDataTo))) return;
  // After the first run, which may quit the app: the spell-checker starts only for an app that goes on to its window.
  useSystemSpellCheckLanguage();
  if (!loadConnection()) return;
  if (!(await portIsFree())) {
    return fail(t("desktop.start.portTaken", { port: connection.port, host: connection.host, file: envFile }));
  }
  // Without a tray (a Linux desktop with no tray host can still have one made, unseen) the app keeps working, and
  // closing the window quits it.
  try {
    createTray();
  } catch (error) {
    process.stderr.write(`\n  [WARN] Could not show the tray icon: ${error}\n\n`);
  }
  if (process.platform === "win32") {
    sessionWindow = new BaseWindow({ show: false, skipTaskbar: true, focusable: false, width: 1, height: 1 });
    sessionWindow.on("session-end", stopServerBeforeSessionEnds);
  }
  await removeServiceWorker();
  if (dataDir) addWindowSecret();
  if (sourceModeTo === "off") {
    const notSaved = await turnOffSourceMode();
    if (notSaved) {
      // This start keeps to the flag all the same. The next one would not.
      settings.sourceMode = false;
      if (!quiet) showOnceReady("warning", t("desktop.settingNotSaved"), String(notSaved));
    }
  }
  if (settings.sourceMode) await sourceMode();
  // The chosen channel's copy is made before the Engine first starts, and without a channel its copies go.
  if (app.isPackaged && (settings.channel || existsSync(join(app.getPath("userData"), "channels"))))
    await (await channelMode()).prepare();
  if (sourceModeTo === "on") whenServerReady(() => void turnOnSourceMode());
  void superviseServer();
}

if (!app.requestSingleInstanceLock()) {
  // Another copy is open: it shows its window instead (second-instance below).
  app.quit();
} else {
  app.on("second-instance", openWindow);
  // Chromium asks a server at Google for a spelling dictionary that is not in the profile. This address takes the place of
  // that server for the whole app. No request leaves for it, because Chromium knows no such scheme, and the language goes
  // without a dictionary. A session is told while it is made, before its spell-checker has looked. macOS downloads none.
  app.on("session-created", (made) => made.setSpellCheckerDictionaryDownloadURL("no-download:"));
  // macOS: a click on the Dock icon opens the window again.
  app.on("activate", openWindow);
  // The window's closed handler decides whether the app stays (Keep running) or quits; without this listener
  // Electron would quit on its own.
  app.on("window-all-closed", () => {});
  // Quitting (the tray, the app menu, Cmd+Q, and on macOS a shutdown or sign-out) stops the server first. During the
  // first run's or the move's copy it stops the copy, which removes what it copied, and the app quits after that.
  app.on("before-quit", (event) => {
    if (copying) {
      event.preventDefault();
      quitAfterCopy = true;
      copying.abort();
      return;
    }
    if (!server) {
      // No server runs while a channel's backup is put back: the app quits once the store is whole again.
      if (channel?.restoring()) {
        event.preventDefault();
        quitting = true;
        window?.destroy();
      }
      return;
    }
    event.preventDefault();
    if (!quitting) stopServer();
  });
  // A server still running when the app exits without its quit gets SIGTERM, which it handles like the stop message.
  // That is a Linux session ending: Electron exits when the display or the session bus goes away.
  app.on("quit", () => {
    server?.kill("SIGTERM");
    void source?.stop();
  });
  // The checkout's own certificate (often self-signed) is trusted for the server's address only.
  app.on("certificate-error", (event, _contents, url, _error, certificate, callback) => {
    const trusted =
      new URL(url).origin === connection.origin && certificate.data.replace(/\s+/gu, "") === connection.certificate;
    if (trusted) event.preventDefault();
    callback(trusted);
  });
  if (dataDir) closeLogFile = keepLog();
  // Before the app says anything, and once the log can hear that a pack cannot be read.
  readLanguage();
  if (hidden) app.dock?.hide();
  // The id the installer gives its shortcuts (appId in package.mjs), so Windows groups the window with them.
  if (process.platform === "win32" && app.isPackaged) app.setAppUserModelId("net.marinaraengine.desktop");
  void app.whenReady().then(start);
}
