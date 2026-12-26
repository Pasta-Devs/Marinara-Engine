// The runtime environment's host work (#10605): finds and creates the .env file, loads it into process.env with dotenv
// when this module is imported and reloads it on request, anchors the server and repository folders on this file's
// location, and reads the TLS files, /etc/os-release and the saved request timeouts. A native build supplies the same
// names. config/runtime-config.ts is the only importer and re-exports them: importing this module first would let the
// logger and runtime-config's import-time reads run before .env is loaded.
import dotenv from "dotenv";
import { requestTimeoutEnv, requestTimeoutSettingsSchema, type RequestTimeoutSettings } from "@marinara-engine/shared";
import { logger as sharedLogger } from "../lib/logger.js";
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, isAbsolute, resolve } from "node:path";
import { createSecureContext } from "node:tls";
import { fileURLToPath } from "node:url";
import { writeFileAtomicSync } from "./atomic-write.js";
import { safeCompareString } from "./safe-compare.js";
import {
  isDockerRuntime,
  isPackagedDesktopApp,
  normalizeEnvValue,
  normalizeRuntimeTimezoneEnv,
} from "../config/env-values.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const SERVER_ROOT = resolve(__dirname, "../..");
const MONOREPO_ROOT = resolve(__dirname, "../../../..");
const STARTUP_DATA_DIR = process.env.DATA_DIR;
const DEFAULT_DOCKER_DATA_DIR = "/app/data";
export const DEFAULT_DATA_DIR = resolve(SERVER_ROOT, "data");

let envLoaded = false;
// Keys that the .env file currently contributes to process.env. Tracked so a
// reload can remove keys that were deleted from the file.
let envFileKeys = new Set<string>();

/**
 * What a server keeps from its start to its stop (#11270): its folders, and whether it is the packaged desktop app,
 * which decides where a relative folder starts. The store opens its folder once, so a reload leaves these keys alone in
 * process.env. getDataDir() and getFileStorageDir(), the copies of them that packages bundle and the programs the
 * server starts all read them there, so none of them can answer with a folder the open store does not use. A changed
 * line applies at the next start.
 */
const START_KEYS = ["DATA_DIR", "FILE_STORAGE_DIR", "MARINARA_FILE_STORAGE_DIR", "MARINARA_PACKAGED_APP"];
type StartKeyLines = Record<string, string | undefined>;
/** The .env's lines for them at the start and as last read. */
let linesAtStart: StartKeyLines = {};
let linesLastRead: StartKeyLines = {};

/** Takes the start keys out of a parsed .env and returns their lines. */
function takeStartKeys(parsed: Record<string, string>): StartKeyLines {
  const lines = Object.fromEntries(START_KEYS.map((key) => [key, parsed[key]]));
  for (const key of START_KEYS) delete parsed[key];
  return lines;
}

/**
 * The same at a reload, where a changed line needs a restart. It is logged once, unless it is the line of the start
 * again, and without its value: a path can hold a person's name.
 */
function keepStartKeys(parsed: Record<string, string>) {
  const lines = takeStartKeys(parsed);
  const changed = START_KEYS.filter((key) => lines[key] !== linesLastRead[key] && lines[key] !== linesAtStart[key]);
  linesLastRead = lines;
  if (changed.length === 0) return;
  sharedLogger.warn(
    "[env-watcher] Changed in the .env, but takes effect only after a server restart: %s. Until then the server uses what it started with, so its folders stay the same.",
    changed.join(", "),
  );
}

/**
 * The secret the packaged desktop app's shell makes for this server and adds to its own window's requests
 * (desktop/window-secret.mjs, middleware/app-window.ts). It leaves process.env as soon as it is read, so no program or
 * worker the server starts gets it.
 */
const APP_WINDOW_SECRET_KEY = "MARINARA_APP_WINDOW_SECRET";
let appWindowSecret: string | null = null;

function takeAppWindowSecret() {
  appWindowSecret = normalizeEnvValue(process.env[APP_WINDOW_SECRET_KEY]);
  delete process.env[APP_WINDOW_SECRET_KEY];
}

/** Whether `value` is the desktop app's window secret. Never true where no shell handed one over. */
export function isAppWindowSecret(value: string): boolean {
  return appWindowSecret !== null && safeCompareString(value, appWindowSecret);
}

/** Only the iPhone app limits package code to the official catalog (#11634, platform-web/env.ts). No computer does. */
export function getOfficialPackagesKey(): string | null {
  return null;
}

/**
 * In source mode the shell also names its copy of the Engine's source (#11632): the one this server runs from, or the
 * one that this built-in Engine stands in for because it could not be built or would not start.
 */
const SOURCE_COPY_KEYS = ["MARINARA_SOURCE_COPY", "MARINARA_IDLE_SOURCE_COPY"] as const;
let sourceCopy: string | null = null;

/**
 * The real path of a copy that the shell made, or null for any other folder: it is called after its version and commit
 * in a folder `source`, and beside it is the shell's own record of it (copyPlaces in desktop/source-copy.mjs).
 */
function madeByShell(folder: string): string | null {
  if (!isAbsolute(folder)) return null;
  const own = `${folder}.tools`;
  try {
    const { version, commit } = JSON.parse(readFileSync(resolve(own, "copy.json"), "utf8"));
    const named = `${version}-${String(commit).slice(0, 8)}` === basename(folder);
    const made = named && basename(dirname(folder)) === "source";
    return made && [folder, own].every((path) => lstatSync(path).isDirectory()) ? realpathSync(folder) : null;
  } catch {
    return null;
  }
}

/** Only what the shell passed: it is called before dotenv, and what the .env says about a copy counts nowhere. */
function takeSourceCopy() {
  const [running, idle] = SOURCE_COPY_KEYS.map((key) => normalizeEnvValue(process.env[key]));
  const named = running ?? idle;
  if (!isPackagedDesktopApp() || !named) return;
  sourceCopy = madeByShell(named);
  // The copy a server runs from is where this file is.
  if (running && sourceCopy !== realpathSync(MONOREPO_ROOT)) sourceCopy = null;
  if (sourceCopy) return;
  setImmediate(() =>
    sharedLogger.warn("[env] The desktop app named a copy of the source that it did not make; ignored"),
  );
}

/**
 * What the packaged desktop app's shell chooses and passes in the environment (desktop/main.mjs): where the app keeps
 * its data and its .env, that it is the packaged app, its window's secret, and its copy of the source. A line for any
 * of them in that .env is ignored at start and at every reload, so the data stays in its folder (#11270). Anywhere else
 * the .env may still name them, as before.
 */
const DESKTOP_APP_KEYS = [
  "DATA_DIR",
  "MARINARA_ENV_FILE",
  "MARINARA_PACKAGED_APP",
  APP_WINDOW_SECRET_KEY,
  ...SOURCE_COPY_KEYS,
];
/** The ignored lines last logged, so an unrelated reload does not log them again. */
let ignoredDesktopLines = "";

/** Takes the packaged app's own keys out of a parsed .env, with a line in the log the first time each is seen. */
function dropDesktopAppKeys(parsed: Record<string, string>, envPath: string) {
  if (!isPackagedDesktopApp()) return;
  const ignored = DESKTOP_APP_KEYS.filter((key) => Object.hasOwn(parsed, key));
  const seen = ignored.map((key) => `${key}=${parsed[key]}`).join("\n");
  for (const key of ignored) delete parsed[key];
  if (seen === ignoredDesktopLines) return;
  ignoredDesktopLines = seen;
  if (ignored.length === 0) return;
  // On the next turn: at start this runs before the logger has finished loading (see ensureEnvFileExists).
  const dataDir = process.env.DATA_DIR;
  setImmediate(() => {
    sharedLogger.warn(
      "[env] The desktop app sets its data folder (%s), its .env, MARINARA_PACKAGED_APP, MARINARA_APP_WINDOW_SECRET and its copy of the source itself, so the %s %s in %s %s ignored.",
      dataDir,
      ignored.join(" and "),
      ignored.length > 1 ? "lines" : "line",
      envPath,
      ignored.length > 1 ? "are" : "is",
    );
  });
}

/** A path from `base` unless it is absolute. */
function fromBase(base: string, targetPath: string) {
  return isAbsolute(targetPath) ? targetPath : resolve(base, targetPath);
}

export function getEnvFilePath() {
  // Always from the checkout root: the .env's own folder is where the packaged app's other relative paths start.
  const explicit = normalizeEnvValue(process.env.MARINARA_ENV_FILE);
  if (explicit) return fromBase(MONOREPO_ROOT, explicit);

  const repoEnvPath = resolve(MONOREPO_ROOT, ".env");
  if (!isDockerRuntime()) return repoEnvPath;

  const dataEnvPath = resolve(
    fromBase(SERVER_ROOT, normalizeEnvValue(STARTUP_DATA_DIR) ?? DEFAULT_DOCKER_DATA_DIR),
    ".env",
  );
  if (existsSync(repoEnvPath) && !existsSync(dataEnvPath)) {
    return repoEnvPath;
  }

  return dataEnvPath;
}

const EMPTY_ENV_HEADER = `# Marinara Engine - runtime configuration.
# This file is empty by design. Copy any setting you want to change from
# .env.example (same folder) and edit the value here. Most changes take
# effect within ~2 seconds without a restart.
`;

/**
 * Create an empty .env at the runtime config path if one doesn't exist so users
 * can find the file without having to copy .env.example first. The write
 * is best-effort: read-only filesystems (some Docker images, locked-down
 * installs) silently fall back to "no .env" mode, which dotenv handles
 * the same as today.
 */
function ensureEnvFileExists(envPath: string) {
  if (existsSync(envPath)) {
    if (process.platform !== "win32") {
      try {
        if ((statSync(envPath).mode & 0o077) !== 0) chmodSync(envPath, 0o600);
      } catch (error) {
        // Read-only mounts may reject chmod even when the mounted file is
        // already private. Only fail when the resulting mode is unsafe.
        try {
          if ((statSync(envPath).mode & 0o077) === 0) return;
        } catch {
          // The original chmod failure remains the useful startup error.
        }
        throw new Error(`Cannot enforce private permissions on ${envPath}`, { cause: error });
      }
      if ((statSync(envPath).mode & 0o077) !== 0) {
        throw new Error(`Cannot enforce private permissions on ${envPath}`);
      }
    }
    return;
  }
  try {
    mkdirSync(dirname(envPath), { recursive: true });
    // 'wx' = exclusive create. Race-safe across concurrent startups: a second
    // process that loses the race gets EEXIST, which we ignore.
    writeFileSync(envPath, EMPTY_ENV_HEADER, { flag: "wx", mode: 0o600 });
  } catch (err) {
    const code = (err as NodeJS.ErrnoException | null)?.code;
    if (code === "EEXIST") return;
    // Defer the warn one tick. ensureEnvFileExists runs from top-level
    // loadRuntimeEnv(), which fires while the runtime-config ↔ logger import
    // cycle is still resolving — when index.ts imports logger.ts first, the
    // logger module hasn't finished evaluating yet and sharedLogger is in
    // TDZ. Synchronous access throws ReferenceError and crashes startup,
    // masking the real "couldn't write .env" error. setImmediate runs after
    // both modules finish evaluating so the diagnostic survives intact.
    setImmediate(() => {
      sharedLogger.warn({ err, envPath }, "[runtime-config] Could not auto-create .env file; continuing without it");
    });
  }
}

export function loadRuntimeEnv() {
  if (envLoaded) return;

  takeSourceCopy();
  const envPath = getEnvFilePath();
  ensureEnvFileExists(envPath);
  if (existsSync(envPath)) {
    const result = dotenv.config({ path: envPath, quiet: true });
    if (result.parsed) {
      // dotenv never overrides the environment, where the desktop app sets these: they only need to stay out of
      // the keys a reload treats as the file's. So do the start keys, which dotenv has just applied.
      dropDesktopAppKeys(result.parsed, envPath);
      linesAtStart = linesLastRead = takeStartKeys(result.parsed);
      envFileKeys = new Set(Object.keys(result.parsed));
    }
  } else {
    dotenv.config({ quiet: true });
  }
  // After dotenv, which would otherwise put a line for it from the .env in the place the shell's value has just left.
  takeAppWindowSecret();
  if (isPackagedDesktopApp()) for (const key of SOURCE_COPY_KEYS) delete process.env[key];

  applySavedRequestTimeouts();
  normalizeRuntimeTimezoneEnv();

  envLoaded = true;
}

loadRuntimeEnv();

export interface EnvReloadResult {
  added: string[];
  updated: string[];
  removed: string[];
  unchanged: string[];
}

/**
 * Re-read the .env file and propagate changes to process.env with override
 * semantics. Keys removed from the file are deleted from process.env so that
 * unsetting a value (e.g. clearing BASIC_AUTH_PASS) takes effect immediately.
 * The folders (START_KEYS) stay as they were at start, and the diff leaves them out.
 *
 * Returns a diff so callers can log or react to specific changes. Throws when
 * the .env file is missing or unreadable so the caller can decide how to
 * surface the failure.
 */
export function reloadRuntimeEnv(): EnvReloadResult {
  const envPath = getEnvFilePath();
  if (!existsSync(envPath)) {
    keepStartKeys({});
    // No .env to read — clear any keys we previously set from a now-missing file.
    const removed = [...envFileKeys];
    for (const key of removed) {
      delete process.env[key];
    }
    envFileKeys = new Set();
    applySavedRequestTimeouts();
    return { added: [], updated: [], removed, unchanged: [] };
  }

  const fileContent = readFileSync(envPath);
  const parsed = dotenv.parse(fileContent);
  dropDesktopAppKeys(parsed, envPath);
  keepStartKeys(parsed);
  const newKeys = new Set(Object.keys(parsed));

  const added: string[] = [];
  const updated: string[] = [];
  const unchanged: string[] = [];
  const removed: string[] = [];

  for (const [key, value] of Object.entries(parsed)) {
    const previous = process.env[key];
    if (!envFileKeys.has(key)) {
      added.push(key);
      process.env[key] = value;
    } else if (previous !== value) {
      updated.push(key);
      process.env[key] = value;
    } else {
      unchanged.push(key);
    }
  }

  for (const key of envFileKeys) {
    if (!newKeys.has(key)) {
      removed.push(key);
      delete process.env[key];
    }
  }

  applySavedRequestTimeouts();
  normalizeRuntimeTimezoneEnv();
  envFileKeys = newKeys;
  return { added, updated, removed, unchanged };
}

/**
 * Where a relative path in a setting starts (#11270). A checkout resolves it from `checkoutBase`, as it always has. The
 * packaged desktop app's folder holds no settings and each update replaces it, so there it starts at the folder that
 * holds the .env.
 */
function settingsBase(checkoutBase: string) {
  return isPackagedDesktopApp() ? dirname(getEnvFilePath()) : checkoutBase;
}

/** A path setting (the TLS files, the import roots): from the checkout root, or the packaged app's .env folder. */
export function resolveFromRepoRoot(targetPath: string) {
  if (isAbsolute(targetPath)) return targetPath;
  return resolve(settingsBase(MONOREPO_ROOT), targetPath);
}

/** A data folder setting (DATA_DIR, FILE_STORAGE_DIR): from the server's folder, or the packaged app's .env folder. */
export function resolveFromServerRoot(targetPath: string) {
  if (isAbsolute(targetPath)) return targetPath;
  return resolve(settingsBase(SERVER_ROOT), targetPath);
}

/** node:path's resolve, for the getters in config/runtime-config.ts, which import no Node built-in. */
export function resolvePath(...segments: string[]) {
  return resolve(...segments);
}

export function getMonorepoRoot() {
  return MONOREPO_ROOT;
}

/**
 * Where the Engine's own source is that a person here may change: the checkout, or the installed desktop app's copy of
 * it in source mode. Null in the installed app without one.
 */
export function getEngineSourceRoot(): string | null {
  return isPackagedDesktopApp() ? sourceCopy : MONOREPO_ROOT;
}

/** Exported for the regression lane; production goes through the cached path. */
export function detectSteamOs(
  osReleasePath = "/etc/os-release",
  platform: NodeJS.Platform = process.platform,
): boolean {
  if (platform !== "linux") return false;
  try {
    return /^ID=["']?steamos["']?\s*$/mu.test(readFileSync(osReleasePath, "utf8"));
  } catch {
    return false;
  }
}

export function getTlsFilePaths() {
  const cert = normalizeEnvValue(process.env.SSL_CERT);
  const key = normalizeEnvValue(process.env.SSL_KEY);
  if (!cert || !key) return null;

  return {
    certPath: resolveFromRepoRoot(cert),
    keyPath: resolveFromRepoRoot(key),
  };
}

export function loadTlsOptions() {
  const tlsPaths = getTlsFilePaths();
  if (!tlsPaths) return null;

  try {
    return {
      cert: readFileSync(tlsPaths.certPath),
      key: readFileSync(tlsPaths.keyPath),
    };
  } catch (err) {
    throw new Error(
      `Failed to load TLS certificate/key files.\n` +
        `  SSL_CERT=${process.env.SSL_CERT}\n` +
        `  SSL_KEY=${process.env.SSL_KEY}\n` +
        `  ${err instanceof Error ? err.message : String(err)}\n` +
        `Please ensure the paths are correct and the files are readable.`,
    );
  }
}

/** Only the room listener reads these paths. A partial override must never select the admin certificate. */
export function loadMultiplayerTlsOptions() {
  const cert = normalizeEnvValue(process.env.MULTIPLAYER_SSL_CERT);
  const key = normalizeEnvValue(process.env.MULTIPLAYER_SSL_KEY);
  if (!cert && !key) return loadTlsOptions();
  if (!cert || !key) return null;
  const tls = { cert: readFileSync(resolveFromRepoRoot(cert)), key: readFileSync(resolveFromRepoRoot(key)) };
  // Catch a malformed or mismatched pair during the availability check, before the host builds a party.
  createSecureContext(tls);
  return tls;
}

/** Kept beside the active .env, so server-wide preferences survive profile changes. */
function requestTimeoutSettingsPath() {
  return `${getEnvFilePath()}.timeouts.json`;
}

function applySavedRequestTimeouts() {
  const path = requestTimeoutSettingsPath();
  if (!existsSync(path)) return;
  try {
    const settings = requestTimeoutSettingsSchema.parse(JSON.parse(readFileSync(path, "utf8")));
    Object.assign(process.env, requestTimeoutEnv(settings));
  } catch (error) {
    setImmediate(() => sharedLogger.warn(error, "Ignoring invalid saved request timeout settings"));
  }
}

/** At once here; a phone answers when its storage has the file (platform-web/env.ts). */
export function saveRequestTimeoutSettings(input: unknown): RequestTimeoutSettings | Promise<RequestTimeoutSettings> {
  const settings = requestTimeoutSettingsSchema.parse(input);
  const path = requestTimeoutSettingsPath();
  mkdirSync(dirname(path), { recursive: true });
  writeFileAtomicSync(path, JSON.stringify(settings, null, 2) + "\n", { mode: 0o600 });
  applySavedRequestTimeouts();
  return settings;
}

/**
 * Saves the switches a phone's own Engine has in Settings (#11607). Null here, where the .env is the only place for
 * them.
 */
export const savePhoneSwitches: ((input: unknown) => Promise<void>) | null = null;
