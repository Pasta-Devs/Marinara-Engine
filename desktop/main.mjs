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
// Engine already on this computer (take-over.mjs) before the server starts.
//
// Flags: --devtools opens the DevTools; --hidden never shows the window or a dialog (the smoke test);
// --take-over-from=<folder> copies an old install's data on the first start without a dialog.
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
import { fork } from "node:child_process";
import {
  chmodSync,
  closeSync,
  existsSync,
  fstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import { createRequire } from "node:module";
import { createServer, isIP } from "node:net";
import { dirname, join, resolve } from "node:path";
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
import {
  copyFolderOf,
  copyOldInstall,
  holdsEngineData,
  prepare,
  putCopyInPlace,
  removeLeftoverCopy,
  TakeOverError,
} from "./take-over.mjs";

// The checkout, or in a packaged app its resources folder, which holds the Engine in the checkout's layout.
const root = join(import.meta.dirname, "..");
const serverEntry = join(root, "packages/server/dist/index.js");
const clientEntry = join(root, "packages/client/dist/index.html");
/** The desktop app's own icons, which scripts/art/build-app-icons.mjs writes. */
const icons = join(import.meta.dirname, "icons");
const devTools = process.argv.includes("--devtools");
const hidden = process.argv.includes("--hidden");
/** --take-over-from=<folder> (or --take-over-from <folder>): the first run's copy without a dialog, or null. */
const takeOverFrom = (() => {
  const at = process.argv.findIndex((arg) => arg === "--take-over-from" || arg.startsWith("--take-over-from="));
  if (at === -1) return null;
  const arg = process.argv[at];
  return arg.includes("=") ? arg.slice(arg.indexOf("=") + 1) : (process.argv[at + 1] ?? "");
})();
// The first run offers to bring an old install's data only when the app chooses its own data folder and .env: not
// when the environment names either, and not from a checkout, which uses the checkout's own.
const choosesOwnData = app.isPackaged && !process.env.DATA_DIR?.trim() && !process.env.MARINARA_ENV_FILE?.trim();

// A packaged app writes nothing inside its own folder, which each update replaces and which is read-only once signed.
// Its data and .env go to a data folder in the user-data folder, unless the environment names others, and
// MARINARA_PACKAGED_APP turns off what only fits a checkout (packages/server/src/platform/host.ts). A relative DATA_DIR
// from the environment is resolved from the server's package folder, as a checkout's server does
// (packages/server/src/platform/env.ts), before the .env beside it is chosen.
const dataDir = app.isPackaged
  ? resolve(root, "packages/server", process.env.DATA_DIR?.trim() || join(app.getPath("userData"), "data"))
  : null;
if (dataDir) {
  process.env.DATA_DIR = dataDir;
  process.env.MARINARA_ENV_FILE ||= join(dataDir, ".env");
  process.env.NODE_ENV ||= "production";
  process.env.MARINARA_PACKAGED_APP = "true";
}
const envFile = resolve(root, process.env.MARINARA_ENV_FILE?.trim() || ".env");
// Where a relative path in a setting starts, as in the server (settingsBase in packages/server/src/platform/env.ts): the
// checkout, or in a packaged app, whose folder each update replaces, the folder that holds the .env.
const settingsFolder = dataDir ? dirname(envFile) : root;
// A packaged app has no terminal, so its output and its server's also go to this file.
const logFile = dataDir ? join(dataDir, "logs", "server.log") : null;
const LOG_LIMIT_BYTES = 10 * 1024 * 1024;

// The words the shell shows: its tray menu, the notice the first time the window closes and the app stays, the
// restart question, the message when a setting cannot be saved, and the first run's questions, messages and progress,
// in the order a person meets them.
// ponytail: English only, because the shell has no translations yet. The upgrade path is the client's locale catalogs
// (packages/client/src/localization/locales), read here for app.getPreferredSystemLanguages().
const text = {
  open: "Open Marinara Engine",
  openInBrowser: "Open in browser",
  keepRunning: "Keep running when the window is closed",
  hardwareAcceleration: "Hardware acceleration",
  quit: "Quit Marinara Engine",
  stillRunning: "Marinara Engine is still running",
  whereItIs:
    process.platform === "win32"
      ? "Its icon is in the notification area of the taskbar, under the arrow if Windows hides it. Click the icon to open the window again, or right-click it for Quit Marinara Engine."
      : `Its icon is in the ${process.platform === "darwin" ? "menu bar" : "system tray"}. Its menu has Open Marinara Engine and Quit Marinara Engine.`,
  restartQuestion: (/** @type {boolean} */ on) =>
    `Restart Marinara Engine to turn hardware acceleration ${on ? "on" : "off"}?`,
  restartDetail: "The change takes effect the next time Marinara Engine starts.",
  restartNow: "Restart now",
  restartLater: "Later",
  notSaved: "Marinara Engine could not save this setting, so it is unchanged.",
  firstRunQuestion: "Do you already use Marinara Engine on this computer?",
  firstRunDetail:
    "The app can copy your characters, chats, connections and settings from it, and your old install stays as it " +
    "is. The app asks only now, while it has no data of its own.",
  bringData: "Bring my data",
  startFresh: "Start fresh",
  quitNow: "Quit",
  chooseFolder: "Choose your Marinara Engine folder",
  chooseFolderDetail:
    "Choose the folder you installed Marinara Engine in (the one with start.bat or start.sh), or its data folder.",
  choose: "Choose",
  cannotCopy: "Marinara Engine cannot copy this data",
  noData: (/** @type {string} */ folder) =>
    `There is no Marinara Engine data in ${folder}. Choose the folder you installed Marinara Engine in (the one ` +
    "with start.bat or start.sh), or its data folder.",
  unreadable: (/** @type {string} */ detail) => `Marinara Engine could not read the old install: ${detail}`,
  ownFormatUnknown:
    "A file is missing from the app (storage-format.json), so it cannot tell which data it can read. Install the " +
    "app again.",
  newerFormat: (/** @type {number} */ found, /** @type {number} */ known) =>
    `This data was saved by a newer Marinara Engine (storage format ${found}), and this app reads format ${known} ` +
    "and older. It could damage newer data, so it copies nothing. Install the newest desktop app, then try again.",
  overlap: (/** @type {string} */ folder) =>
    `The old data folder ${folder} and the app's own data folder are the same folder, or one is inside the other. ` +
    "Choose another folder.",
  runningWithData: (/** @type {string} */ folder) =>
    `Marinara Engine is still running with the data in ${folder}. Close it, then try again: a copy made while it ` +
    "saves could be broken. If it is not running, start it once and close it, so it lets go of its data.",
  answering: (/** @type {string} */ address) =>
    `Marinara Engine is answering at ${address}. Close it, then try again: a copy made while it saves could be broken.`,
  noRoom: (/** @type {string} */ needed, /** @type {string} */ free) =>
    `The copy needs ${needed} of free space on the disk that holds the app's data, and that disk has ${free}. ` +
    "Make room, then try again.",
  roomUnknown: (/** @type {string} */ detail) =>
    `Marinara Engine could not read how much free space the disk that holds the app's data has, so it copies ` +
    `nothing: ${detail}`,
  chooseAnother: "Choose another folder",
  back: "Back",
  foundQuestion: "Copy this data into the app?",
  foundData: (/** @type {string} */ folder) => `Data folder: ${folder}`,
  foundSize: (/** @type {string} */ bytes, /** @type {string} */ files) => `Size: ${bytes} in ${files} files`,
  foundSettings: (/** @type {string} */ file) => `Settings: ${file}`,
  foundNoSettings: "Settings: none found",
  foundLinks: (/** @type {string} */ names) => `Links are left out, because the app never follows one: ${names}`,
  foundNoKey: "No encryption key was found with this data, so saved API keys will have to be entered again.",
  foundKept: "Your old install stays as it is.",
  copy: "Copy",
  copying: "Copying your data",
  copyingProgress: (
    /** @type {string} */ bytes,
    /** @type {string} */ total,
    /** @type {string} */ files,
    /** @type {string} */ count,
  ) => `${bytes} of ${total} copied (${files} of ${count} files)`,
  copyingNote: "Your old install is not changed.",
  cancel: "Cancel",
  copyFailed: "The copy did not finish",
  copyFailedDetail: (/** @type {string} */ reason) =>
    `${reason} Your old install was not changed, and the app keeps no part of the copy.`,
  copyCancelled: "The copy was cancelled.",
  fileChanged: (/** @type {string} */ file) =>
    `${file} changed while it was being copied, so Marinara Engine may be running. Close it, then try again.`,
  fileDiffers: (/** @type {string} */ file) => `The copy of ${file} does not match the original.`,
  copyError: (/** @type {string} */ detail) => `Marinara Engine could not copy a file: ${detail}.`,
  startedDuringCopy: "Marinara Engine started while the data was being copied. Close it, then try again.",
  copied: "Your data is in the app",
  copiedDetail: (/** @type {string} */ from) =>
    `Marinara Engine copied your data from ${from}, and your old install was not changed. When you have checked ` +
    "that everything is here, you can delete the old install.",
  stillInOld: (/** @type {string} */ names, /** @type {string} */ file) =>
    `These settings still use files in the old install: ${names}. Keep those files, or move them and change the ` +
    `settings in ${file}, before you delete it.`,
  takeOverNotHere:
    "--take-over-from works only in the installed app, and only when its data stays in its own folder: no DATA_DIR " +
    "or MARINARA_ENV_FILE where it starts, and no FILE_STORAGE_DIR there or in its .env.",
  takeOverHasData: (/** @type {string} */ folder) => `The app already has data in ${folder}, so it copies nothing.`,
  takeOverNoFolder: "--take-over-from needs a folder: --take-over-from=<folder>",
  ok: "OK",
};

// The shell's own settings, in one file in the user-data folder. They are read before the app is ready, because
// hardware acceleration can only be turned off then; a missing, unreadable or malformed file gives the defaults. Keep
// running is off on Linux: a desktop there may show no tray at all (stock GNOME), Electron cannot tell, and an app
// nobody can see or quit is worse than its memory. The switch is in the tray menu, so only someone with a tray turns
// it on.
const settingsFile = join(app.getPath("userData"), "desktop-settings.json");
const defaultSettings = { keepRunning: process.platform !== "linux", hardwareAcceleration: true, noticeShown: false };

function readSettings() {
  /** @type {any} */
  let saved;
  try {
    saved = JSON.parse(readFileSync(settingsFile, "utf8"));
  } catch {
    // No file yet, or one that cannot be read or parsed: the defaults.
  }
  const settings = { ...defaultSettings };
  for (const key of /** @type {(keyof typeof settings)[]} */ (Object.keys(settings))) {
    if (typeof saved?.[key] === "boolean") settings[key] = saved[key];
  }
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
    return null;
  } catch (error) {
    process.stderr.write(`\n  [WARN] Could not save the desktop app's settings in ${settingsFile}: ${error}\n\n`);
    return error;
  }
}

// Off, Chromium draws in software and the app stays off the GPU, which leaves its memory to local models.
const hardwareAcceleration = settings.hardwareAcceleration;
if (!hardwareAcceleration) app.disableHardwareAcceleration();

/**
 * The server's address and certificate, read before each start of the server: an in-app restart applies a changed
 * HOST, PORT or TLS setting. The environment comes first, then the .env file the server loads (MARINARA_ENV_FILE, or
 * the checkout's .env), as in packages/server/src/platform/env.ts.
 */
function readConnection() {
  let envText = "";
  try {
    envText = readFileSync(envFile, "utf8");
  } catch {
    // No .env yet: the server creates it.
  }
  /** @param {string} key */
  const setting = (key) => (process.env[key] ?? readLauncherEnvValue(envText, key) ?? "").trim();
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
  if (!URL.canParse(address)) throw new Error(`HOST ${host} and PORT ${port} do not make a valid address.`);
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
    fail(`${error instanceof Error ? error.message : error} Change HOST or PORT in ${envFile} or the environment.`);
    return false;
  }
}

/** Asks the server to stop the way SIGTERM does (packages/server/src/platform/shutdown-signals.ts, onStopMessage). */
const STOP_MESSAGE = { type: "marinara:stop" };
/** @type {BrowserWindow | null} */
let window = null;
/** The server address the window shows. */
let windowOrigin = "";
/** @type {import("node:child_process").ChildProcess | null} */
let server = null;
/** Whether the running server has sent its ready message: false while it starts or restarts. */
let serverReady = false;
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

/** @type {AbortController | null} The first run's copy while it runs, which a quit cancels first. */
let copying = null;
/** A quit came while the first run copied: the app quits once the copy has stopped and is removed. */
let quitAfterCopy = false;
/** @type {{ from: string, stillInOld: string[] } | null} What the first run copied, told once when the window shows. */
let takenOver = null;
/** Closes the log file until the next line opens it again: the first run's copy replaces the folder that holds it. */
let closeLogFile = () => {};

/**
 * Copies everything this process writes to stdout and stderr, its server's output included, into the log file. Once
 * the file reaches LOG_LIMIT_BYTES it becomes server.log.1, replacing the one before, so the log stays under twice that.
 * Returns a function that closes the file until the next line opens it again.
 * @param {string} file
 */
function keepLog(file) {
  /** @type {number | undefined} The open log file; none until a line opens it, and none again after a rotation. */
  let fd;
  let size = 0;
  /** @param {string | Uint8Array} chunk */
  const append = (chunk) => {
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
  append(`\n--- Marinara Engine started at ${new Date().toISOString()} ---\n`);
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
const logLocation = () => (logFile ? `Its log is in ${logFile}.` : "Its log is in the terminal that started the app.");

/**
 * app.exit on the next turn. Called soon after the app is ready, as a refused first run or a failed start do, app.exit
 * sometimes crashes on Windows with 0xC0000005 instead of exiting (electron/electron#55011); from a timer it does not.
 */
function exitSoon(/** @type {number} */ code) {
  quitting = true;
  setTimeout(() => app.exit(code), 0);
}

/** Explains why the app cannot go on, then quits. The smoke test (--hidden) gets the text without a dialog. */
function fail(/** @type {string} */ message) {
  quitting = true;
  process.stderr.write(`\n  [ERROR] ${message}\n\n`);
  if (!hidden) dialog.showErrorBox("Marinara Engine could not start", message);
  exitSoon(1);
}

/** Pages the window does not show (other sites, new windows) open in the system browser. */
function openOutside(/** @type {string} */ url) {
  if (/^https?:/u.test(url)) void shell.openExternal(url);
}

/** Runs an action now when the server is ready, or once it is (it is starting or restarting). */
function whenServerReady(/** @type {() => void} */ action) {
  if (serverReady) action();
  else waitingForServer.add(action);
}

/** The tray's Open, a click on the Dock icon and a second start: shows the window, made again if it was closed. */
function openWindow() {
  whenServerReady(showWindow);
}

/** The tray's Open in browser: the server's address, the one the window loads, in the system browser. */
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
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, devTools },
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
  if (!hidden) window.once("ready-to-show", () => window?.show());
  if (devTools) window.webContents.openDevTools({ mode: "detach" });
  window.on("closed", () => {
    window = null;
    if (quitting) return;
    // Keep running: the window and its page are gone, so their renderer process exits; the server and the tray stay.
    // Without a tray (it could not be made) nobody could reach the app, so it quits.
    if (settings.keepRunning && tray) tellStillRunningOnce();
    else app.quit();
  });
  windowOrigin = connection.origin;
  void window.loadURL(windowOrigin);
}

/** Windows takes a window's icon from the program and macOS from the app bundle; Linux needs it on the window. */
function windowIcon() {
  if (process.platform !== "linux") return {};
  return { icon: nativeImage.createFromPath(join(icons, "icon.png")).resize({ width: 512, quality: "best" }) };
}

/**
 * The tray's icon at its size, with sharper copies for high-density screens: the app's icon on Windows and Linux. On
 * macOS the logo alone as a template image, which the system draws in the menu bar's own colour, dark or light.
 */
function trayIcon() {
  const macos = process.platform === "darwin";
  const source = nativeImage.createFromPath(join(icons, macos ? "menu-bar.png" : "icon.png"));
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
    { id: "open", label: text.open, click: openWindow },
    { id: "open-in-browser", label: text.openInBrowser, click: openInBrowser },
    { type: "separator" },
    {
      id: "keep-running",
      label: text.keepRunning,
      type: "checkbox",
      checked: settings.keepRunning,
      click: (item) => void changeSetting("keepRunning", item.checked),
    },
    {
      id: "hardware-acceleration",
      label: text.hardwareAcceleration,
      type: "checkbox",
      checked: settings.hardwareAcceleration,
      click: (item) => void changeHardwareAcceleration(item.checked),
    },
    { type: "separator" },
    { id: "quit", label: text.quit, click: () => app.quit() },
  ]);
  tray?.setContextMenu(trayMenu);
}

/** A message box in front: on macOS a menu bar menu does not bring the app forward, so it would open behind others. */
function showMessage(/** @type {Electron.MessageBoxOptions} */ options) {
  if (process.platform === "darwin" && !hidden) app.focus({ steal: true });
  return dialog.showMessageBox(options);
}

/**
 * Sets a switch from the tray menu and saves it. One that cannot be saved is set back with a message, because the next
 * start would not have it. Returns whether it was saved.
 * @param {"keepRunning" | "hardwareAcceleration"} key
 * @param {boolean} on
 */
function changeSetting(key, on) {
  const before = settings[key];
  settings[key] = on;
  const error = saveSettings();
  if (error) settings[key] = before;
  updateTrayMenu();
  if (error) void showMessage({ type: "error", message: text.notSaved, detail: String(error) });
  return !error;
}

/** Saves the hardware acceleration switch and offers the restart it needs. */
async function changeHardwareAcceleration(/** @type {boolean} */ on) {
  // Not saved, or back to what this run started with: there is nothing to restart for.
  if (!changeSetting("hardwareAcceleration", on) || on === hardwareAcceleration) return;
  const { response } = await showMessage({
    type: "question",
    message: text.restartQuestion(on),
    detail: text.restartDetail,
    buttons: [text.restartNow, text.restartLater],
    defaultId: 0,
    cancelId: 1,
  });
  if (response === 0 && !quitting) restart();
}

/**
 * Starts the app again through the same graceful stop as Quit. Electron starts the new copy once this process has
 * exited, and this process exits only after its server has (superviseServer), so the new copy finds the server's port
 * and data folder free.
 */
function restart() {
  // An AppImage runs from a mount that goes away with it, so the new copy starts from the AppImage file.
  const { APPIMAGE, APPDIR } = process.env;
  const appImage = APPIMAGE && APPDIR && process.execPath.startsWith(APPDIR) ? APPIMAGE : null;
  app.relaunch(appImage ? { execPath: appImage, args: process.argv.slice(1) } : undefined);
  app.quit();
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
  if (process.platform === "win32" && tray) {
    return tray.displayBalloon({ title: text.stillRunning, content: text.whereItIs, icon: trayIcon() });
  }
  const showBox = () =>
    void dialog.showMessageBox({ type: "info", message: text.stillRunning, detail: text.whereItIs });
  if (!Notification.isSupported()) return showBox();
  notice = new Notification({ title: text.stillRunning, body: text.whereItIs, silent: true });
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
    if (!loadConnection()) return;
    // ponytail: fork with ELECTRON_RUN_AS_NODE, not utilityProcess, because the server speaks Node's IPC (its ready
    // message, the stop message) and starts process.execPath for its own Node helpers. A packaged app must keep
    // Electron's RunAsNode fuse on, or move this to utilityProcess with a parentPort bridge.
    // Packaged, the server starts in its data folder: a path a library writes relative to it lands there too.
    // MARINARA_STOP_WITH_PARENT: when this process is gone, crashed or killed too, the IPC channel closes and the
    // server stops the way the stop message stops it (packages/server/src/platform/shutdown-signals.ts). On Windows
    // the server is detached: Node puts any other child in a job object that ends it at once when this process ends,
    // which drops its pending saves. Its process.ppid still names this process, which in-app restarts need.
    const child = fork(serverEntry, [], {
      cwd: dataDir ?? root,
      execPath: process.execPath,
      execArgv: heapMb ? [`--max-old-space-size=${heapMb}`] : [],
      env: { ...supervisedServerEnv(), ELECTRON_RUN_AS_NODE: "1", MARINARA_STOP_WITH_PARENT: "true" },
      stdio: logFile ? ["ignore", "pipe", "pipe", "ipc"] : ["ignore", "inherit", "inherit", "ipc"],
      detached: process.platform === "win32",
    });
    child.stdout?.on("data", (chunk) => process.stdout.write(chunk));
    child.stderr?.on("data", (chunk) => process.stderr.write(chunk));
    server = child;
    serverReady = false;
    child.on("message", (/** @type {{ type?: unknown } | null} */ message) => {
      if (message?.type !== "marinara:ready") return;
      // A quit during startup can reach the server before it listens for the stop message: ask again.
      if (quitting) return void child.send(STOP_MESSAGE);
      serverReady = true;
      if (!ready) {
        showWindow();
        tellTakenOverOnce();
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
      const waiting = [...waitingForServer];
      waitingForServer.clear();
      for (const action of waiting) action();
    });
    lastCode = await exitCode(child);
    server = null;
    serverReady = false;
    if (quitting) return app.exit(lastCode);
    if (lastCode === RESTART_EXIT_CODE || restartAfterOutOfMemory(lastCode, startedAt)) continue;
    return fail(
      ready
        ? `Marinara Engine's server stopped (exit code ${lastCode}). ${logLocation()}`
        : `Marinara Engine's server stopped before it was ready (exit code ${lastCode}). ${logLocation()}`,
    );
  }
}

/** Asks the server to stop the way SIGTERM does on every system, and kills it only if it overruns the bound. */
function askServerToStop() {
  if (server?.connected) server.send(STOP_MESSAGE);
  else server?.kill("SIGTERM");
  setTimeout(() => server?.kill("SIGKILL"), STOP_TIMEOUT_MS).unref();
}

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

/** A size as people read it: 1024 bytes to the KB. @param {number} bytes */
function size(bytes) {
  const units = ["KB", "MB", "GB", "TB"];
  if (bytes < 1024) return `${bytes} bytes`;
  let value = bytes / 1024;
  let unit = 0;
  for (; value >= 1024 && unit < units.length - 1; unit++) value /= 1024;
  return `${value.toFixed(1)} ${units[unit]}`;
}
const count = (/** @type {number} */ value) => value.toLocaleString("en");

/**
 * The installed app's first run (README, "First run"), before its server starts: one look at the data folder on a
 * normal start. With no Engine data there yet it asks whether to start fresh or bring the data of an install already on
 * this computer, or does that from --take-over-from without a dialog. Returns false when the app quits instead.
 */
async function settleFirstRun() {
  if (!choosesOwnData || !dataDir) return takeOverFrom === null || refuse(text.takeOverNotHere);
  if (holdsEngineData(dataDir)) return takeOverFrom === null || refuse(text.takeOverHasData(dataDir));
  // First, so the settings a crash left set aside come back even when the first run then turns itself off.
  if (removeLeftoverCopy(dataDir)) {
    process.stdout.write(`  [first run] Removed an unfinished copy from ${copyFolderOf(dataDir)}.\n`);
  }
  if (storeElsewhere()) return takeOverFrom === null || refuse(text.takeOverNotHere);
  if (takeOverFrom !== null) return takeOverWithoutDialogs(takeOverFrom, dataDir);
  // The hidden window of the smoke test never asks: it starts with an empty data folder.
  if (hidden) return true;
  for (;;) {
    const { response } = await showMessage({
      type: "question",
      message: text.firstRunQuestion,
      detail: text.firstRunDetail,
      buttons: [text.bringData, text.startFresh, text.quitNow],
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
 * Whether FILE_STORAGE_DIR, in the environment or the app's .env, gives the server a store outside the data folder
 * (getFileStorageDir in packages/server/src/config/runtime-config.ts): a copy into the data folder would go unused.
 * The .env is read with the server's own reader (dotenv, which also takes "KEY: value"), so a line counts here exactly
 * when it counts there.
 */
function storeElsewhere() {
  /** @type {Record<string, string>} */
  let own = {};
  try {
    const text = readFileSync(envFile, "utf8");
    own = createRequire(join(root, "packages/server/package.json"))("dotenv").parse(text);
  } catch {
    // No .env yet.
  }
  return ["FILE_STORAGE_DIR", "MARINARA_FILE_STORAGE_DIR"].some((key) => (process.env[key] ?? own[key])?.trim());
}

/** Says why the app cannot go on without a dialog (--take-over-from), then quits with this code. */
function refuse(/** @type {string} */ message, code = 2) {
  process.stderr.write(`\n  [ERROR] ${message}\n\n`);
  exitSoon(code);
  return false;
}

/** --take-over-from: the same checks and copy as the dialogs, with the progress on stdout. */
async function takeOverWithoutDialogs(/** @type {string} */ folder, /** @type {string} */ appDataDir) {
  if (!folder.trim()) return refuse(text.takeOverNoFolder);
  const prepared = await prepare(resolve(folder), { appDataDir, appRoot: root });
  if ("refusal" in prepared) return refuse(`${text.cannotCopy}. ${refusalText(prepared.refusal)}`);
  process.stdout.write(`  [first run] ${foundText(prepared).join("\n  [first run] ")}\n`);
  const outcome = await copyAndPutInPlace(prepared, appDataDir, tenthsToStdout(prepared));
  if (outcome === "cancelled") return refuse(text.copyCancelled, 1);
  if (outcome !== "done") return refuse(`${text.copyFailed}. ${text.copyFailedDetail(outcome)}`, 1);
  process.stdout.write(`  [first run] ${text.copied}. ${copiedText()}\n`);
  return true;
}

/**
 * Writes the copy's progress to stdout at every tenth, for --take-over-from and for the log of a copy in the window.
 * @param {import("./take-over.mjs").Prepared} prepared
 */
function tenthsToStdout(prepared) {
  let tenths = 0;
  return (/** @type {{ bytes: number, files: number }} */ { bytes, files }) => {
    const reached = Math.floor((bytes / Math.max(prepared.plan.bytes, 1)) * 10);
    if (reached <= tenths) return;
    tenths = reached;
    process.stdout.write(`  [first run] ${progressText(prepared, bytes, files)}\n`);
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
      title: text.chooseFolder,
      message: text.chooseFolderDetail,
      buttonLabel: text.choose,
      ...(folder ? { defaultPath: folder } : {}),
      properties: ["openDirectory", "showHiddenFiles", "dontAddToRecent"],
    });
    if (picked.canceled || !picked.filePaths[0]) return false;
    folder = picked.filePaths[0];
    const prepared = await prepare(folder, { appDataDir, appRoot: root });
    if ("refusal" in prepared) {
      const { response } = await showMessage({
        type: "warning",
        message: text.cannotCopy,
        detail: refusalText(prepared.refusal),
        buttons: [text.chooseAnother, text.back],
        defaultId: 0,
        cancelId: 1,
        noLink: true,
      });
      if (response === 0) continue;
      return false;
    }
    const { response } = await showMessage({
      type: "question",
      message: text.foundQuestion,
      detail: foundText(prepared).join("\n"),
      buttons: [text.copy, text.chooseAnother, text.back],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
    });
    if (response === 1) continue;
    if (response !== 0) return false;
    const outcome = await copyWithProgress(prepared, appDataDir);
    if (outcome === "done") return true;
    if (outcome !== "cancelled") {
      await showMessage({
        type: "error",
        message: text.copyFailed,
        detail: text.copyFailedDetail(outcome),
        buttons: [text.back],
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
      return text.unreadable(refusal.detail);
    case "no-data":
      return text.noData(refusal.folder);
    case "own-format-unknown":
      return text.ownFormatUnknown;
    case "newer-format":
      return text.newerFormat(refusal.found, refusal.known);
    case "overlap":
      return text.overlap(refusal.folder);
    case "running":
      return refusal.address ? text.answering(refusal.address) : text.runningWithData(refusal.folder);
    case "no-room":
      return text.noRoom(size(refusal.needed), size(refusal.free));
    case "room-unknown":
      return text.roomUnknown(refusal.detail);
  }
}

/** What the app found, one line each. @param {import("./take-over.mjs").Prepared} prepared */
function foundText({ old, plan, keyFound }) {
  const links = plan.links.slice(0, 3).join(", ") + (plan.links.length > 3 ? ` and ${plan.links.length - 3} more` : "");
  return [
    text.foundData(old.dataDir),
    text.foundSize(size(plan.bytes), count(plan.files.length)),
    old.envFile ? text.foundSettings(old.envFile) : text.foundNoSettings,
    ...(plan.links.length > 0 ? [text.foundLinks(links)] : []),
    ...(keyFound ? [] : [text.foundNoKey]),
    text.foundKept,
  ];
}

/** @param {import("./take-over.mjs").Prepared} prepared @param {number} bytes @param {number} files */
const progressText = ({ plan }, bytes, files) =>
  text.copyingProgress(size(bytes), size(plan.bytes), count(files), count(plan.files.length));

/** The notice after the copy, with the settings that still use files in the old install. */
function copiedText() {
  if (!takenOver) return "";
  const { from, stillInOld } = takenOver;
  return [
    text.copiedDetail(from),
    ...(stillInOld.length > 0 ? [text.stillInOld(stillInOld.join(", "), envFile)] : []),
  ].join(" ");
}

/** Tells once, after the first run's copy, that the old install was not changed and may be deleted. */
function tellTakenOverOnce() {
  if (!takenOver || hidden || takeOverFrom !== null) return;
  void showMessage({ type: "info", message: text.copied, detail: copiedText(), buttons: [text.ok], noLink: true });
  takenOver = null;
}

/**
 * Copies with a small window that shows the progress and has Cancel; closing the window cancels too.
 * @param {import("./take-over.mjs").Prepared} prepared
 * @param {string} appDataDir
 */
async function copyWithProgress(prepared, appDataDir) {
  const progress = new BrowserWindow({
    width: 480,
    height: 190,
    useContentSize: true,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    title: text.copying,
    backgroundColor: "#121114",
    show: false,
    ...windowIcon(),
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, devTools: false },
  });
  progress.removeMenu();
  // The page's Cancel sets its title, which needs no bridge into the page.
  progress.on("page-title-updated", (event, title) => {
    event.preventDefault();
    if (title === "cancel") copying?.abort();
  });
  progress.on("close", () => copying?.abort());
  if (!hidden) progress.once("ready-to-show", () => progress.show());
  const html = (/** @type {string} */ words) => words.replace(/[&<>"]/gu, (mark) => `&#${mark.charCodeAt(0)};`);
  const page = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>${html(text.copying)}</title><style>
body{margin:0;padding:20px 24px;display:flex;flex-direction:column;gap:12px;font:14px system-ui,sans-serif;background:#121114;color:#eee}
p{margin:0}progress{width:100%;height:10px}.note{color:#aaa;font-size:13px}button{align-self:flex-end;padding:6px 16px;font:inherit}
</style></head><body><p id="what">${html(progressText(prepared, 0, 0))}</p><progress id="bar" max="1" value="0"></progress>
<p class="note">${html(text.copyingNote)}</p><button id="cancel">${html(text.cancel)}</button><script>
const what = document.getElementById("what"), bar = document.getElementById("bar"), cancel = document.getElementById("cancel");
window.show = (line, done) => { what.textContent = line; bar.value = done; };
cancel.addEventListener("click", () => { cancel.disabled = true; document.title = "cancel"; });
</script></body></html>`;
  // The copy starts once the page and its Cancel are there; a window closed before that cancels it.
  await progress.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(page)}`).catch(() => undefined);
  if (progress.isDestroyed()) return "cancelled";
  let shownAt = 0;
  const toStdout = tenthsToStdout(prepared);
  const outcome = await copyAndPutInPlace(prepared, appDataDir, ({ bytes, files }) => {
    toStdout({ bytes, files });
    if (Date.now() - shownAt < 100 || progress.isDestroyed()) return;
    shownAt = Date.now();
    const done = prepared.plan.bytes > 0 ? bytes / prepared.plan.bytes : 1;
    progress.setProgressBar(done);
    const line = JSON.stringify(progressText(prepared, bytes, files));
    void progress.webContents.executeJavaScript(`window.show?.(${line}, ${done})`).catch(() => undefined);
  });
  if (!progress.isDestroyed()) progress.destroy();
  return outcome;
}

/**
 * Copies the old install into the folder beside the data folder, checks it, and puts it in place. Returns "done",
 * "cancelled" (the Cancel button, the window closed, or a quit), or why it failed, after removing what it copied.
 * @param {import("./take-over.mjs").Prepared} prepared
 * @param {string} appDataDir
 * @param {(copied: { bytes: number, files: number }) => void} onProgress
 * @returns {Promise<string>}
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
    if (!(error instanceof TakeOverError))
      return text.copyError(String(/** @type {Error} */ (error)?.message ?? error));
    if (error.reason === "changed") return text.fileChanged(error.path);
    if (error.reason === "different") return text.fileDiffers(error.path);
    if (error.reason === "started") return text.startedDuringCopy;
    return text.takeOverHasData(appDataDir);
  } finally {
    copying = null;
    if (quitAfterCopy) {
      quitting = true;
      app.exit(takeOverFrom === null ? 0 : 1);
    }
  }
}

async function start() {
  if (!existsSync(serverEntry) || !existsSync(clientEntry)) {
    return fail(
      app.isPackaged
        ? `Marinara Engine's files are missing from ${root}. Install the app again.`
        : `Marinara Engine is not built yet. Run "pnpm build" in ${root}, then start the desktop app again.`,
    );
  }
  // Before the address is read: a copied .env can bring HOST, PORT and TLS.
  if (!(await settleFirstRun())) return;
  // After the first run, which may quit the app: the spell-checker starts only for an app that goes on to its window.
  useSystemSpellCheckLanguage();
  if (!loadConnection()) return;
  if (!(await portIsFree())) {
    return fail(
      `Port ${connection.port} on ${connection.host} is already in use, so Marinara Engine's server cannot start. ` +
        `If Marinara Engine is already running (pnpm start, a launcher or another copy), close it first, or set PORT ` +
        `to another value in ${envFile}.`,
    );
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
  void superviseServer();
}

if (!app.requestSingleInstanceLock()) {
  // Another copy is open: it shows its window instead (second-instance below).
  app.quit();
} else {
  app.on("second-instance", openWindow);
  // macOS: a click on the Dock icon opens the window again.
  app.on("activate", openWindow);
  // The window's closed handler decides whether the app stays (Keep running) or quits; without this listener
  // Electron would quit on its own.
  app.on("window-all-closed", () => {});
  // Quitting (the tray, the app menu, Cmd+Q, and on macOS a shutdown or sign-out) stops the server first. During the
  // first run's copy it stops the copy, which removes what it copied, and the app quits after that.
  app.on("before-quit", (event) => {
    if (copying) {
      event.preventDefault();
      quitAfterCopy = true;
      copying.abort();
      return;
    }
    if (!server) return;
    event.preventDefault();
    if (!quitting) stopServer();
  });
  // A server still running when the app exits without its quit gets SIGTERM, which it handles like the stop message.
  // That is a Linux session ending: Electron exits when the display or the session bus goes away.
  app.on("quit", () => server?.kill("SIGTERM"));
  // The checkout's own certificate (often self-signed) is trusted for the server's address only.
  app.on("certificate-error", (event, _contents, url, _error, certificate, callback) => {
    const trusted =
      new URL(url).origin === connection.origin && certificate.data.replace(/\s+/gu, "") === connection.certificate;
    if (trusted) event.preventDefault();
    callback(trusted);
  });
  if (logFile) closeLogFile = keepLog(logFile);
  if (hidden) app.dock?.hide();
  // The id the installer gives its shortcuts (appId in package.mjs), so Windows groups the window with them.
  if (process.platform === "win32" && app.isPackaged) app.setAppUserModelId("net.marinaraengine.desktop");
  void app.whenReady().then(start);
}
