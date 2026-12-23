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
// The installed app looks for a new version at start and once a day, unless that is turned off in the tray menu, and
// downloads and installs one only when the person says so (updates.mjs).
//
// Flags: --devtools opens the DevTools; --hidden never shows the window or a dialog (the smoke test);
// --take-over-from=<folder> copies an old install's data on the first start without a dialog;
// --move-data-to=<folder> moves the data folder before the server starts without a dialog, and
// --remove-old-data=<yes or no> answers the question about the old folder.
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
  readFileSync,
  realpathSync,
  renameSync,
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
import {
  copyDataFolder,
  folderProblem,
  isCopyFolder,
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

// The checkout, or in a packaged app its resources folder, which holds the Engine in the checkout's layout.
const root = join(import.meta.dirname, "..");
const serverEntry = join(root, "packages/server/dist/index.js");
const clientEntry = join(root, "packages/client/dist/index.html");
/** The desktop app's own icons, which scripts/art/build-app-icons.mjs writes. */
const icons = join(import.meta.dirname, "icons");
const devTools = process.argv.includes("--devtools");
const hidden = process.argv.includes("--hidden");
/** A flag's value, as --name=<value> or --name <value>, or null without the flag. @param {string} name */
const flagValue = (name) => {
  const at = process.argv.findIndex((arg) => arg === name || arg.startsWith(`${name}=`));
  if (at === -1) return null;
  const arg = process.argv[at];
  return arg.includes("=") ? arg.slice(arg.indexOf("=") + 1) : (process.argv[at + 1] ?? "");
};
/** --take-over-from=<folder>: the first run's copy without a dialog, or null. */
const takeOverFrom = flagValue("--take-over-from");
/** --move-data-to=<folder>: the data folder's move without a dialog, or null. */
const moveDataTo = flagValue("--move-data-to");
/** --remove-old-data=<yes or no>: the answer to the question after --move-data-to, or null, which leaves it open. */
const removeOldData = flagValue("--remove-old-data");
/** A start that shows no message: what it would say goes to stdout and the log only. */
const quiet = hidden || moveDataTo !== null;
// The app remembers where its data folder is unless the environment names one, and a checkout uses the checkout's own.
const remembersDataFolder = app.isPackaged && !process.env.DATA_DIR?.trim();
// The first run offers to bring an old install's data, and the tray menu offers to move the data folder, only when the
// app chooses its own data folder and .env: not when the environment names either.
const choosesOwnData = remembersDataFolder && !process.env.MARINARA_ENV_FILE?.trim();

// The words the shell shows: its tray menu, the notice the first time the window closes and the app stays, the
// restart question, the message when a setting cannot be saved, the first run's questions, messages and progress, in
// the order a person meets them, those of moving the data folder and of a data folder that is not there, and those of
// updates.
// ponytail: English only, because the shell has no translations yet. The upgrade path is the client's locale catalogs
// (packages/client/src/localization/locales), read here for app.getPreferredSystemLanguages().
const text = {
  open: "Open Marinara Engine",
  openInBrowser: "Open in browser",
  keepRunning: "Keep running when the window is closed",
  hardwareAcceleration: "Hardware acceleration",
  moveData: "Move data folder…",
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
  choosePlace: "Choose where Marinara Engine keeps its data",
  choosePlaceDetail: "Choose an empty folder, or a drive or folder in which the app can make a new one.",
  cannotMove: "Marinara Engine cannot move its data there",
  samePlace: (/** @type {string} */ folder, /** @type {string} */ current) =>
    `${folder} and the folder that holds the data now, ${current}, are the same folder, or one is inside the other. ` +
    "Choose another folder.",
  inProgram: (/** @type {string} */ folder, /** @type {string} */ program) =>
    `${folder} is inside the app's own program folder, ${program}, which every update replaces. Choose another folder.`,
  inDownloads: (/** @type {string} */ folder, /** @type {string} */ downloads) =>
    `${folder} is inside ${downloads}, where the app downloads updates and deletes files. Choose another folder.`,
  cannotRead: (/** @type {string} */ folder, /** @type {string} */ detail) =>
    `Marinara Engine cannot read ${folder}: ${detail}. Choose another folder.`,
  cannotWrite: (/** @type {string} */ folder, /** @type {string} */ detail) =>
    `Marinara Engine cannot make a folder in ${folder}: ${detail}. Choose another folder.`,
  setInEnvironment: (/** @type {string} */ key, /** @type {string} */ value) =>
    `${key} is set to ${value} in the environment, which would name another place after the move. Set it to a full ` +
    "path outside the data folder where the app starts, then try again.",
  noRoomThere: (/** @type {string} */ needed, /** @type {string} */ free) =>
    `The copy needs ${needed} of free space there, and that disk has ${free}. Make room, or choose a folder on ` +
    "another disk.",
  roomThereUnknown: (/** @type {string} */ detail) =>
    `Marinara Engine could not read how much free space that disk has, so it copies nothing: ${detail}`,
  makeFolder: "Make a new folder for the data?",
  notEmpty: (/** @type {string} */ folder, /** @type {string} */ offer) =>
    `${folder} is not empty, and the data needs a folder of its own. The app can make a new one there: ${offer}`,
  notItself: (/** @type {string} */ folder, /** @type {string} */ offer) =>
    `The app cannot put the data directly in ${folder}. It can make a new folder there: ${offer}`,
  makeIt: "Make the folder",
  moveQuestion: "Move the data folder?",
  moveFrom: (/** @type {string} */ folder) => `From: ${folder}`,
  moveTo: (/** @type {string} */ folder) => `To: ${folder}`,
  storeStays: (/** @type {string} */ folder) =>
    `FILE_STORAGE_DIR keeps the store (chats, characters, settings) in ${folder}. It stays there.`,
  linksStay: (/** @type {string} */ names) =>
    `The data folder has links, and what they point to outside it stays where it is: ${names}`,
  moveStops:
    "Marinara Engine stops while it copies, which cuts off a reply it is writing, and starts again on the new folder. " +
    "The old folder is not changed, and the app then asks what to do with it.",
  move: "Move",
  moving: "Moving your data folder",
  movingNote: "The old folder is not changed.",
  notMoved: "The data folder was not moved",
  notMovedDetail: (/** @type {string} */ reason, /** @type {string} */ folder) =>
    `${reason} Marinara Engine still uses ${folder}, and nothing in it was changed.`,
  changedDuringMove: (/** @type {string} */ file) =>
    `${file} changed while it was being copied, so another program may be using the data. Close it, then try again.`,
  startedDuringMove: "Another Marinara Engine started on the data while it was being copied. Close it, then try again.",
  copyRemoved: "The unfinished copy was removed.",
  copyLeft: (/** @type {string} */ folder) =>
    `The unfinished copy in ${folder} could not be removed. The app tries again the next time it starts.`,
  moveCutOff: (/** @type {string} */ folder) => `The app closed before the move to ${folder} was finished.`,
  wholeCopyLeft: (/** @type {string} */ folder) => `The copy is in ${folder}, and you can delete it.`,
  wentBack: "Marinara Engine went back to the old data folder",
  wentBackDetail: (/** @type {string} */ reason, /** @type {string} */ from, /** @type {string} */ to) =>
    `${reason} Marinara Engine uses ${from} again, and nothing in it was changed. The copy is still in ${to}, for you ` +
    "to look at or delete.",
  didNotStart: (/** @type {string} */ log) => `Its server did not start on the new folder. The log is in ${log}.`,
  newPlaceNotSaved: (/** @type {string} */ detail) => `The app could not save where the new folder is: ${detail}.`,
  removeOld: "Do you want to remove the old folder?",
  yes: "Yes",
  no: "No",
  usesNew: (/** @type {string} */ folder) => `Marinara Engine now keeps its data in ${folder}.`,
  oldFolder: (/** @type {string} */ folder, /** @type {string} */ bytes, /** @type {string} */ files) =>
    `The old folder is ${folder} (${bytes} in ${files} files).`,
  oldIsLink: (/** @type {string} */ folder) =>
    `It is a link to ${folder}. Yes removes the link, and the files stay there.`,
  oldKept: "The old folder stays where it is",
  oldKeptDetail: (/** @type {string} */ folder) =>
    `It is in ${folder}. Marinara Engine does not use it any more, and you can delete it yourself.`,
  oldInUse: "The old folder was not removed",
  oldInUseDetail: (/** @type {string} */ folder) =>
    `Another Marinara Engine may be running on ${folder}. The app asks again the next time it starts.`,
  oldHasNewer: "A file in it changed after the copy was made, so it may hold something that the new folder does not.",
  oldChangedDetail: (/** @type {string} */ folder) =>
    `A file in ${folder} changed after the copy was made, so it may hold something that the new folder does not. The ` +
    "app asks again the next time it starts.",
  oldPartlyLeft: "Part of the old folder could not be removed",
  oldPartlyLeftDetail: (
    /** @type {string} */ folder,
    /** @type {string} */ bytes,
    /** @type {string} */ files,
    /** @type {string} */ detail,
  ) => `${files} files (${bytes}) are still in ${folder}. You can delete them yourself. The first problem: ${detail}`,
  folderGone: "Marinara Engine cannot find its data folder",
  folderGoneDetail: (/** @type {string} */ folder, /** @type {string} */ problem) =>
    `The app keeps its data in ${folder}. ${problem} If the folder is on a drive that is not connected, connect it ` +
    "and choose Try again.",
  defaultHolds: (/** @type {string} */ folder) =>
    `The default folder, ${folder}, holds whatever was left there, possibly nothing.`,
  tryAgain: "Try again",
  chooseWhere: "Choose where it is now",
  useDefault: "Use the default folder",
  chooseDataFolder: "Choose Marinara Engine's data folder",
  chooseDataFolderDetail: "Choose the data folder itself, where it is now.",
  notDataFolder: "This is not the data folder",
  notDataFolderDetail: (/** @type {string} */ folder) =>
    `There is no Marinara Engine data in ${folder}. Choose the data folder itself.`,
  moveNotHere:
    "--move-data-to works only in the installed app, and only when it chooses its own data folder: no DATA_DIR or " +
    "MARINARA_ENV_FILE where it starts.",
  moveNoFolder: "--move-data-to needs a folder: --move-data-to=<folder>",
  removeOldValues: "--remove-old-data takes yes or no",
  checkForUpdates: "Check for updates automatically",
  checkNow: "Check for updates now",
  updateTo: (/** @type {string} */ version) => `Update to Marinara Engine ${version}…`,
  updatingTo: (/** @type {string} */ version) => `Updating to Marinara Engine ${version}`,
  updateAvailable: (/** @type {string} */ version) => `Marinara Engine ${version} is available`,
  updateDetail: (/** @type {string} */ running) =>
    `You have ${running}. The app downloads the new version while Marinara Engine keeps running. Then Marinara Engine ` +
    "stops, which cuts off a reply it is writing, and starts again on the new version. Your data stays where it is.",
  updateByHand: (/** @type {string} */ running) =>
    `You have ${running}. This copy of the app cannot replace itself. Download the new version from the download page, ` +
    "quit Marinara Engine and install it over this one. Your data stays where it is.",
  installAndRestart: "Install and restart",
  openDownloadPage: "Open the download page",
  upToDate: "Marinara Engine is up to date",
  upToDateDetail: (/** @type {string} */ running, /** @type {string} */ newest) =>
    `You have ${running}, and the newest release is ${newest}.`,
  checkFailed: "Marinara Engine could not check for updates",
  downloadingUpdate: (/** @type {string} */ version) => `Downloading Marinara Engine ${version}`,
  downloadStarts: "The download is starting.",
  downloaded: (/** @type {string} */ bytes, /** @type {string} */ total) => `${bytes} of ${total} downloaded`,
  downloadNote: "Marinara Engine keeps running while it downloads.",
  installingUpdate: (/** @type {string} */ version) => `Installing Marinara Engine ${version}`,
  installingNote: "Marinara Engine starts again when it is done.",
  notUpdated: "Marinara Engine was not updated",
  notUpdatedDetail: (/** @type {string} */ reason, /** @type {string} */ running) =>
    `${reason} You still have ${running}, and nothing in it was changed.`,
  updateCancelled: "The download was cancelled.",
  updateOffline: "GitHub could not be reached. Check the internet connection, then try again.",
  updateMissing: "The newest release has no update file for this app. Try again later.",
  updateBusy: "GitHub refused the request for now, as it does after too many from one address. Try again in an hour.",
  updateAnswer: "GitHub answered with an error. Try again later.",
  updateUnreadable: "The release's update file could not be read. Try again later.",
  updateHash: "The download did not match the file that was released, so the app removed it. Try again later.",
  updatePublisher: "The download was not signed by the publisher of Marinara Engine, so the app removed it.",
  updateFailed: (/** @type {string} */ detail) => `The update failed: ${detail}.`,
  serverNotStopped:
    "Its server did not stop cleanly, and an update waits until everything is saved. Wait a minute, then try again.",
  updateDuringMove:
    "The app is moving the data folder, or waits for your answer about it. Finish that, then start the update again.",
  dataInProgram: (/** @type {string} */ path, /** @type {string} */ program) =>
    `${path} is inside the app's own program folder, ${program}, which an update replaces. Quit Marinara Engine, move ` +
    "it to another place, set its full path where the app starts, then try again.",
  dataInDownloads: (/** @type {string} */ path, /** @type {string} */ downloads) =>
    `${path} is inside ${downloads}, where the app downloads updates and deletes files. Quit Marinara Engine, move it ` +
    "to another place, set its full path where the app starts, then try again.",
  folderInDownloads: (/** @type {string} */ path, /** @type {string} */ downloads) =>
    `${path} is inside ${downloads}, where the app downloads updates and deletes files. Move it to another place, or ` +
    "delete it if you do not need it, then try again.",
  dataNotNamed:
    "Its server has not said where it keeps your data, so the app cannot tell whether an update would delete it. Wait " +
    "until Marinara Engine has started, or quit it and start it again, then try again.",
};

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
};
/**
 * @typedef {object} RememberedSettings
 * @property {string} [dataDir] The data folder in force, when it is not the default one.
 * @property {{ to: string, copy: string }} [move] A move that has not finished: its new place, and the folder beside it
 *   that the copy goes into. The old folder is still in force.
 * @property {{ folder: string, newest: number }[]} [oldDataDirs] The folders that moves left, each until the person says
 *   whether to remove it, with when a file in it was last written to before its copy.
 * @property {string} [updateAskedFor] The new version the app has asked about, which it does once for each.
 */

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
 * What a packaged app's server gets on top of the app's own environment. The app does not set these for itself: a
 * restart hands its environment to the new copy, which would take the folder for one the person's environment names.
 * MARINARA_PACKAGED_APP turns off what only fits a checkout (packages/server/src/platform/host.ts).
 */
const packagedServerEnv = () =>
  dataDir
    ? {
        DATA_DIR: dataDir,
        MARINARA_ENV_FILE: envFile,
        NODE_ENV: process.env.NODE_ENV || "production",
        MARINARA_PACKAGED_APP: "true",
      }
    : {};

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
/** The question about the old folder was asked in this run of the app. */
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
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      devTools,
      preload: join(import.meta.dirname, "preload.cjs"),
    },
  });
  // The client asks for the focus when its notification is clicked (preload.cjs).
  window.webContents.ipc.on("bring-forward", showWindow);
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
    ...(app.isPackaged ? updateItems() : []),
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
    ...(choosesOwnData
      ? [
          {
            id: "move-data-folder",
            label: text.moveData,
            enabled: !updating,
            click: () => whenServerReady(() => void chooseNewPlace()),
          },
        ]
      : []),
    { type: "separator" },
    { id: "quit", label: text.quit, click: () => app.quit() },
  ]);
  tray?.setContextMenu(trayMenu);
}

/**
 * The tray menu's entries for updates: the new version once there is one, the check and its switch.
 * @returns {Electron.MenuItemConstructorOptions[]}
 */
function updateItems() {
  const version = updating ?? newVersion;
  return [
    ...(version
      ? [
          {
            id: "update",
            label: (updating ? text.updatingTo : text.updateTo)(version),
            enabled: !updating,
            click: () => void askAboutUpdate(true),
          },
        ]
      : []),
    { id: "check-now", label: text.checkNow, enabled: !updating, click: () => void checkForUpdates(true) },
    {
      id: "check-for-updates",
      label: text.checkForUpdates,
      type: "checkbox",
      checked: settings.checkForUpdates,
      click: (item) => {
        changeSetting("checkForUpdates", item.checked);
        scheduleUpdateChecks();
      },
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
 * Starts the app again through the same graceful stop as Quit. The new copy starts once this process has exited, and this
 * process exits only after its server has (superviseServer), so the new copy finds the server's port and data folder
 * free.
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
    lostAtStart = lostInUpdate(readFolders());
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
      env: {
        ...supervisedServerEnv(),
        ...packagedServerEnv(),
        ELECTRON_RUN_AS_NODE: "1",
        MARINARA_STOP_WITH_PARENT: "true",
      },
      stdio: dataDir ? ["ignore", "pipe", "pipe", "ipc"] : ["ignore", "inherit", "inherit", "ipc"],
      detached: process.platform === "win32",
    });
    child.stdout?.on("data", (chunk) => process.stdout.write(chunk));
    child.stderr?.on("data", (chunk) => process.stderr.write(chunk));
    server = child;
    serverReady = false;
    opened = null;
    // It cannot open the data and only says why: it has nothing to save, and an update may be what it needs.
    let blocked = false;
    child.on("message", (/** @type {{ type?: unknown, blocked?: unknown, folders?: any } | null} */ message) => {
      if (message?.type !== "marinara:ready") return;
      blocked = message.blocked === true;
      opened = namedFolders(message.folders);
      // A quit during startup can reach the server before it listens for the stop message: ask again.
      if (quitting) return void child.send(STOP_MESSAGE);
      // The first start on a moved data folder: from here on the new folder is in force, or the app goes back.
      if (move?.placed && !newFolderWorks(move, blocked)) return askServerToStop();
      serverReady = true;
      if (!ready) {
        showWindow();
        tellTakenOverOnce();
        startUpdateChecks();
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
    server = null;
    serverReady = false;
    if (quitting) return app.exit(lastCode);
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
  const child = server;
  if (child?.connected) child.send(STOP_MESSAGE);
  else child?.kill("SIGTERM");
  // This server only: after a move another one runs by then.
  setTimeout(() => child?.kill("SIGKILL"), STOP_TIMEOUT_MS).unref();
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
  // The smoke test's hidden window and a move without dialogs never ask: they start with an empty data folder.
  if (quiet) return true;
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
  if (!folder.trim()) return refuse(text.takeOverNoFolder);
  const prepared = await prepare(resolve(folder), { appDataDir, appRoot: root });
  if ("refusal" in prepared) return refuse(`${text.cannotCopy}. ${refusalText(prepared.refusal)}`);
  process.stdout.write(`  [first run] ${foundText(prepared).join("\n  [first run] ")}\n`);
  const outcome = await copyAndPutInPlace(prepared, appDataDir, tenthsToStdout(prepared.plan, "first run"));
  if (outcome === "cancelled") return refuse(text.copyCancelled, 1);
  if (outcome !== "done") return refuse(`${text.copyFailed}. ${text.copyFailedDetail(outcome)}`, 1);
  process.stdout.write(`  [first run] ${text.copied}. ${copiedText()}\n`);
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
    const outcome = await copyWithProgress(
      { title: text.copying, note: text.copyingNote, plan: prepared.plan, tag: "first run" },
      (onProgress) => copyAndPutInPlace(prepared, appDataDir, onProgress),
    );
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

/** The first names of a list, for a message. @param {string[]} names */
const firstOf = (names) => names.slice(0, 3).join(", ") + (names.length > 3 ? ` and ${names.length - 3} more` : "");

/** What the app found, one line each. @param {import("./take-over.mjs").Prepared} prepared */
function foundText({ old, plan, keyFound }) {
  return [
    text.foundData(old.dataDir),
    text.foundSize(size(plan.bytes), count(plan.files.length)),
    old.envFile ? text.foundSettings(old.envFile) : text.foundNoSettings,
    ...(plan.links.length > 0 ? [text.foundLinks(firstOf(plan.links))] : []),
    ...(keyFound ? [] : [text.foundNoKey]),
    text.foundKept,
  ];
}

/** @param {import("./take-over.mjs").CopyPlan} plan @param {number} bytes @param {number} files */
const progressText = (plan, bytes, files) =>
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
  // The page's Cancel sets its title, which needs no bridge into the page.
  progress.on("page-title-updated", (event, now) => {
    event.preventDefault();
    if (now === "cancel") onCancel?.();
  });
  progress.on("close", () => onCancel?.());
  if (!hidden) progress.once("ready-to-show", () => progress.show());
  const html = (/** @type {string} */ words) => words.replace(/[&<>"]/gu, (mark) => `&#${mark.charCodeAt(0)};`);
  const page = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>${html(title)}</title><style>
body{margin:0;padding:20px 24px;display:flex;flex-direction:column;gap:12px;font:14px system-ui,sans-serif;background:#121114;color:#eee}
p{margin:0}progress{width:100%;height:10px}.note{color:#aaa;font-size:13px}button{align-self:flex-end;padding:6px 16px;font:inherit}
</style></head><body><p id="what">${html(line)}</p><progress id="bar" max="1"></progress>
<p class="note">${html(note)}</p><button id="cancel"${onCancel ? "" : " hidden"}>${html(text.cancel)}</button><script>
const what = document.getElementById("what"), bar = document.getElementById("bar"), cancel = document.getElementById("cancel");
window.show = (line, done) => { what.textContent = line; bar.value = done; };
cancel.addEventListener("click", () => { cancel.disabled = true; document.title = "cancel"; });
</script></body></html>`;
  await progress.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(page)}`).catch(() => undefined);
  if (progress.isDestroyed()) return null;
  let shownAt = 0;
  return {
    /** @param {string} line @param {number} done The share of the work that is done, from 0 to 1. */
    show(line, done) {
      if (Date.now() - shownAt < 100 || progress.isDestroyed()) return;
      shownAt = Date.now();
      progress.setProgressBar(done);
      const call = `window.show?.(${JSON.stringify(line)}, ${done})`;
      void progress.webContents.executeJavaScript(call).catch(() => undefined);
    },
    close() {
      if (!progress.isDestroyed()) progress.destroy();
    },
  };
}

/**
 * Copies with a progress window, whose Cancel stops the copy.
 * @param {{ title: string, note: string, plan: import("./take-over.mjs").CopyPlan, tag: string }} what
 * @param {(onProgress: (copied: { bytes: number, files: number }) => void) => Promise<string>} copy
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
      return text.samePlace(refusal.folder, refusal.current);
    case "in-program":
      return text.inProgram(refusal.folder, refusal.program);
    case "in-downloads":
      return text.inDownloads(refusal.folder, refusal.downloads);
    case "unreadable":
      return text.cannotRead(refusal.folder, refusal.detail);
    case "unwritable":
      return text.cannotWrite(refusal.folder, refusal.detail);
    case "environment":
      return text.setInEnvironment(refusal.key, refusal.value);
    case "no-room":
      return text.noRoomThere(size(refusal.needed), size(refusal.free));
    case "room-unknown":
      return text.roomThereUnknown(refusal.detail);
  }
}

/** @param {import("./move-data.mjs").PlaceOffer} place */
const offerText = ({ folder, offer, empty }) => (empty ? text.notItself : text.notEmpty)(folder, offer);

/** What a move does, one line each, for the question before it. @param {string} from @param {string} to @param {import("./move-data.mjs").Measured} measured */
function moveLines(from, to, { bytes, files, links }) {
  const store = storeOf(from);
  return [
    text.moveFrom(from),
    text.moveTo(to),
    text.foundSize(size(bytes), count(files)),
    ...(placeIn(from, store) === null ? [text.storeStays(store)] : []),
    ...(links.length > 0 ? [text.linksStay(firstOf(links))] : []),
    text.moveStops,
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
  });

/** The window, when it is on the screen: a message box belongs to it then. */
const visibleWindow = () => (window?.isVisible() && !window.isMinimized() ? window : null);

/** The picker for a data folder. Returns the folder, or null. @param {string} title @param {string} message */
async function pickFolder(title, message) {
  if (process.platform === "darwin") app.focus({ steal: true });
  const picked = await dialog.showOpenDialog({
    title,
    message,
    buttonLabel: text.choose,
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
      picked ??= await pickFolder(text.choosePlace, text.choosePlaceDetail);
      if (!picked) return;
      const place = await checkPlace(picked, from);
      picked = null;
      /** @param {string} message @param {string} detail @param {string} [yes] */
      const ask = async (message, detail, yes) => {
        const buttons = [...(yes ? [yes] : []), text.chooseAnother, text.cancel];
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
        return buttons[response] ?? text.cancel;
      };
      const answer =
        "refusal" in place
          ? await ask(text.cannotMove, placeRefusalText(place.refusal))
          : "offer" in place
            ? await ask(text.makeFolder, offerText(place), text.makeIt)
            : await ask(text.moveQuestion, moveLines(from, place.to, place.size).join("\n"), text.move);
      if (answer === text.cancel) return;
      if (answer === text.makeIt && "offer" in place) picked = place.offer;
      if (answer !== text.move || !("to" in place)) continue;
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
  let outcome;
  try {
    const plan = await planMove(from, storeOf(from));
    const noRoom = await roomRefusal(plan.bytes, to);
    outcome = noRoom
      ? placeRefusalText(noRoom)
      : await copyWithProgress({ title: text.moving, note: text.movingNote, plan, tag: "data folder" }, (onProgress) =>
          copyToNewPlace(current, plan, onProgress),
        );
  } catch (error) {
    outcome = text.copyError(String(/** @type {Error} */ (error)?.message ?? error));
  }
  if (outcome === "done") return;
  move = null;
  if (outcome !== "cancelled") tell("error", text.notMoved, text.notMovedDetail(outcome, from));
}

/**
 * Copies the data folder beside its new place, checks it and puts it there. Returns "done", "cancelled", or why it
 * failed; after both of those the copy is removed and the app uses the old folder again. While it runs, the log's lines
 * wait in memory: the log file is in the folder that is copied.
 * @param {NonNullable<typeof move>} current
 * @param {import("./take-over.mjs").CopyPlan & { newest: number }} plan
 * @param {(copied: { bytes: number, files: number }) => void} onProgress
 * @returns {Promise<string>}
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
    const removed = left ? text.copyLeft(copy) : copy ? text.copyRemoved : "";
    if (controller.signal.aborted) {
      process.stdout.write(`  [data folder] The move was cancelled. ${removed}\n`);
      return "cancelled";
    }
    process.stderr.write(`  [data folder] The move failed: ${/** @type {Error} */ (error)?.stack ?? error}\n`);
    const { reason = "", path = "" } = error instanceof TakeOverError ? error : {};
    const why =
      reason === "changed"
        ? text.changedDuringMove(path)
        : reason === "different"
          ? text.fileDiffers(path)
          : reason === "started"
            ? text.startedDuringMove
            : text.copyError(String(/** @type {Error} */ (error)?.message ?? error));
    return `${why} ${removed}`.trim();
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
    current.problem = text.newPlaceNotSaved(String(error));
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
  const reason = problem ?? text.didNotStart(join(to, "logs", "server.log"));
  useDataFolder(from);
  closeLogFile();
  delete settings.move;
  saveSettings();
  tell("error", text.wentBack, text.wentBackDetail(reason, from, to));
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
    void showMessage({ type, message, detail, buttons: [text.ok], noLink: true }, visibleWindow());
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
        message: text.removeOld,
        detail: [
          text.usesNew(inUse),
          text.oldFolder(old, size(found.bytes), count(found.files)),
          ...(toldNewer ? [text.oldHasNewer] : []),
          ...(lstatSync(old).isSymbolicLink() ? [text.oldIsLink(realpathSync(old))] : []),
        ].join("\n"),
        buttons: [text.yes, text.no],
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
    return tell("info", text.oldKept, text.oldKeptDetail(old));
  }
  if (nothingToRemove()) return forget();
  let failure;
  /** @type {import("./move-data.mjs").Lease[] | null} */
  let leases = null;
  try {
    // Every place another Engine could have it: FILE_STORAGE_DIR in this app's environment is not that Engine's.
    leases = takeLeases(old, [storeOf(old), storeOf(old, {}), join(old, "storage")], storeOf(inUse));
    if (!leases) return tell("warning", text.oldInUse, text.oldInUseDetail(old));
    if (!toldNewer && (await measure(old)).newest > newest) {
      return tell("warning", text.oldInUse, text.oldChangedDetail(old));
    }
    failure = await removeFolder(old, leases);
  } catch (error) {
    failure = String(/** @type {Error} */ (error)?.message ?? error);
  } finally {
    releaseLeases(leases ?? []);
  }
  forget();
  if (!failure) return void process.stdout.write(`  [data folder] Removed the old folder ${old}.\n`);
  const left = await measure(old);
  tell("warning", text.oldPartlyLeft, text.oldPartlyLeftDetail(old, size(left.bytes), count(left.files), failure));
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
    if (left) return tell("warning", text.notMoved, `${text.moveCutOff(to)} ${text.copyLeft(copy)}`);
    result = text.copyRemoved;
  } else result = folderProblem(to) ? "" : text.wholeCopyLeft(to);
  delete settings.move;
  saveSettings();
  tell("warning", text.notMoved, `${text.notMovedDetail(text.moveCutOff(to), dataDir)} ${result}`.trim());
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
    const detail = text.folderGoneDetail(folder, problem);
    if (quiet) return refuse(`${text.folderGone}. ${detail}`);
    const { response } = await showMessage({
      type: "warning",
      message: text.folderGone,
      detail: `${detail}\n\n${text.defaultHolds(defaultDataDir)}`,
      buttons: [text.tryAgain, text.chooseWhere, text.useDefault, text.quitNow],
      defaultId: 0,
      cancelId: 3,
      noLink: true,
    });
    if (response === 3) {
      exitSoon(0);
      return false;
    }
    if (response === 1) {
      const picked = await pickFolder(text.chooseDataFolder, text.chooseDataFolderDetail);
      if (!picked) continue;
      if (!isDataFolder(picked)) {
        await showMessage({
          type: "warning",
          message: text.notDataFolder,
          detail: text.notDataFolderDetail(picked),
          buttons: [text.back],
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
      await showMessage({ type: "error", message: text.notSaved, detail: String(error) });
    } else useDataFolder(settings.dataDir ?? defaultDataDir);
  }
  return true;
}

/** --move-data-to: the same checks and copy as the dialogs, before the server's first start, with the words on stdout. */
async function moveWithoutDialogs(/** @type {string} */ folder) {
  if (!choosesOwnData || !dataDir) return refuse(text.moveNotHere);
  if (!folder.trim()) return refuse(text.moveNoFolder);
  if (removeOldData !== null && !["yes", "no"].includes(removeOldData)) return refuse(text.removeOldValues);
  const from = dataDir;
  const place = await checkPlace(folder, from);
  if ("refusal" in place) return refuse(`${text.cannotMove}. ${placeRefusalText(place.refusal)}`);
  if ("offer" in place) return refuse(`${text.cannotMove}. ${offerText(place)}`);
  process.stdout.write(`  [data folder] ${moveLines(from, place.to, place.size).join("\n  [data folder] ")}\n`);
  let plan;
  try {
    plan = await planMove(from, storeOf(from));
  } catch (error) {
    return refuse(`${text.notMoved}. ${text.copyError(String(/** @type {Error} */ (error)?.message ?? error))}`, 1);
  }
  move = { from, to: place.to, placed: false };
  const outcome = await copyToNewPlace(move, plan, tenthsToStdout(plan, "data folder"));
  if (outcome === "done") return true;
  move = null;
  return refuse(`${text.notMoved}. ${outcome === "cancelled" ? "" : text.notMovedDetail(outcome, from)}`, 1);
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
const UPDATE_CHECK_MS = 24 * 60 * 60 * 1000;
let checkedAt = 0;
/** @type {NodeJS.Timeout | undefined} */
let checkTimer;
let checking = false;
/** Someone asked for the check that runs now: it answers in words. */
let checkAsked = false;
let askingAboutUpdate = false;

const logUpdate = (/** @type {unknown} */ line) => void process.stdout.write(`  [update] ${line}\n`);

/** The server is ready for the first time: from here on the app may look for a new version. */
function startUpdateChecks() {
  if (!app.isPackaged) return;
  const named = process.env.MARINARA_DESKTOP_UPDATE_FEED;
  if (named) logUpdate(`MARINARA_DESKTOP_UPDATE_FEED is ${named}. Updates come from ${releases}`);
  // What the update that brought this version left on the disk. It stays while someone's data may be in there with it.
  if (!updateRefusal()) void removeDownload().catch(() => undefined);
  scheduleUpdateChecks();
}

/** While the switch is on: a check when the last one is a day old. Off, no request is made and no timer runs. */
function scheduleUpdateChecks() {
  clearInterval(checkTimer);
  if (!settings.checkForUpdates) return;
  const checkWhenDue = () => {
    if (Math.abs(Date.now() - checkedAt) >= UPDATE_CHECK_MS) void checkForUpdates(false);
  };
  checkWhenDue();
  // It looks at the clock every hour: a timer of one day would not count the time the computer sleeps.
  checkTimer = setInterval(checkWhenDue, 60 * 60 * 1000);
}

/** One check: by itself it only logs what went wrong, and from the tray menu it answers in words. */
async function checkForUpdates(/** @type {boolean} */ asked) {
  if (updating) return;
  checkAsked ||= asked;
  if (checking) return;
  checking = true;
  checkedAt = Date.now();
  /** @type {Electron.MessageBoxOptions | null} */
  let answer = null;
  try {
    const newest = await newestVersion(updateRequests(), releases);
    newVersion = isNewer(newest, running) ? newest : null;
    logUpdate(`The newest release is ${newest}, and this is ${running}.`);
    if (!newVersion) answer = { type: "info", message: text.upToDate, detail: text.upToDateDetail(running, newest) };
  } catch (error) {
    answer = { type: "warning", message: text.checkFailed, detail: updateProblem(error) };
  } finally {
    checking = false;
  }
  const inWords = checkAsked;
  checkAsked = false;
  if (quitting) return;
  updateTrayMenu();
  if (!answer) return askAboutUpdate(inWords);
  if (inWords) void showMessage({ ...answer, buttons: [text.ok], noLink: true }, visibleWindow());
}

/** The sentence for what stopped a check or an update. The details go to the log. @param {unknown} error */
function updateProblem(error) {
  const reason = error instanceof UpdateError ? error.reason : "other";
  const message = String(/** @type {Error} */ (error)?.message ?? error);
  // One line: electron-updater's messages bring the answer's headers and a stack.
  logUpdate(`Failed (${reason}): ${message.replaceAll(/\s+/gu, " ").slice(0, 400)}`);
  switch (reason) {
    case "offline":
      return text.updateOffline;
    case "no-files":
      return text.updateMissing;
    case "busy":
      return text.updateBusy;
    case "answer":
      return text.updateAnswer;
    case "unreadable":
      return text.updateUnreadable;
    case "hash":
      return text.updateHash;
    case "publisher":
      return text.updatePublisher;
    default:
      return text.updateFailed(message.split("\n")[0].replace(/\.$/u, ""));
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
        message: text.updateAvailable(version),
        detail: (byHand ? text.updateByHand : text.updateDetail)(running),
        buttons: [byHand ? text.openDownloadPage : text.installAndRestart, text.restartLater],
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

/** The data folder, the .env and the store that the next server would open, by the app's own reading of the .env. */
function readFolders() {
  const [named, alias] = storageSettings(envFile);
  const store = resolve(settingsFolder, (named ?? alias)?.trim() || join(dataDir ?? "", "storage"));
  return [dataDir ?? "", envFile, store];
}

/**
 * The first of these paths that an update would delete, and what it is in: the program's own folder, which the update
 * replaces, or the updater's folder for downloads, where the app deletes files.
 * @param {string[]} paths
 */
function lostInUpdate(paths) {
  for (const within of [programFolder, downloadsFolder()]) {
    const path = paths.find((path) => placeIn(within, path) !== null);
    if (path !== undefined) return { path, within };
  }
  return null;
}

/** Why no update may start or be installed now, or null. */
function updateRefusal() {
  if (moving()) return text.updateDuringMove;
  // Only the server knows what it opened: the .env can have changed between the app's reading of it and the server's.
  if (!opened) return text.dataNotNamed;
  // The app's own readings only add reasons: when the server started, and now, for what the next one would open.
  const lost = lostInUpdate(opened) ?? lostAtStart ?? lostInUpdate(readFolders());
  if (lost) return (lost.within === programFolder ? text.dataInProgram : text.dataInDownloads)(lost.path, lost.within);
  // What no server uses can still be someone's: an old data folder that they chose to keep.
  const kept = folderInDownloads();
  return kept && text.folderInDownloads(kept, downloadsFolder());
}

/** The person's yes: downloads the update and checks it, then stops the server. Until then nothing has changed. */
async function installUpdate(/** @type {string} */ version) {
  const refusal = updateRefusal();
  // Said at once: a server that is not ready may never be.
  if (refusal) {
    const answer = { type: /** @type {const} */ ("warning"), message: text.notUpdated, detail: refusal };
    return void showMessage({ ...answer, buttons: [text.ok], noLink: true }, visibleWindow());
  }
  updating = version;
  updateTrayMenu();
  const cancelled = new AbortController();
  /** @type {import("./updates.mjs").Update | null} */
  let update = null;
  let problem = "";
  const progress = await progressWindow({
    title: text.downloadingUpdate(version),
    line: text.downloadStarts,
    note: text.downloadNote,
    onCancel: () => cancelled.abort(),
  });
  try {
    if (!progress) cancelled.abort();
    update = await downloadUpdate({
      ...{ releases, version, quiet: hidden },
      session: updateRequests(),
      signal: cancelled.signal,
      onProgress: (bytes, total) => progress?.show(text.downloaded(size(bytes), size(total)), bytes / total),
      // What it calls an error is thrown too, and updateProblem logs that.
      logger: { info: logUpdate, warn: logUpdate, error() {} },
    });
  } catch (error) {
    problem = cancelled.signal.aborted ? text.updateCancelled : updateProblem(error);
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
          title: text.installingUpdate(version),
          line: text.installingUpdate(version),
          note: text.installingNote,
        })
      : null;
  let problem = text.serverNotStopped;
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
  logUpdate(`${text.notUpdated}. ${problem}`);
  showOnceReady("warning", text.notUpdated, text.notUpdatedDetail(problem, running));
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

async function start() {
  if (!existsSync(serverEntry) || !existsSync(clientEntry)) {
    return fail(
      app.isPackaged
        ? `Marinara Engine's files are missing from ${root}. Install the app again.`
        : `Marinara Engine is not built yet. Run "pnpm build" in ${root}, then start the desktop app again.`,
    );
  }
  await settleUnfinishedMove();
  if (!(await settleDataFolder())) return;
  // Before the address is read: a copied .env can bring HOST, PORT and TLS.
  if (!(await settleFirstRun())) return;
  if (moveDataTo !== null && !(await moveWithoutDialogs(moveDataTo))) return;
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
  await removeServiceWorker();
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
  // first run's or the move's copy it stops the copy, which removes what it copied, and the app quits after that.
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
  if (dataDir) closeLogFile = keepLog();
  if (hidden) app.dock?.hide();
  // The id the installer gives its shortcuts (appId in package.mjs), so Windows groups the window with them.
  if (process.platform === "win32" && app.isPackaged) app.setAppUserModelId("net.marinaraengine.desktop");
  void app.whenReady().then(start);
}
