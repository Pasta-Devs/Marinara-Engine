// The runtime environment's host work (#10605): finds and creates the .env file, loads it into process.env with dotenv
// when this module is imported and reloads it on request, anchors the server and repository folders on this file's
// location, and reads the TLS files, /etc/os-release and the saved request timeouts. A native build supplies the same
// names. config/runtime-config.ts is the only importer and re-exports them: importing this module first would let the
// logger and runtime-config's import-time reads run before .env is loaded.
import dotenv from "dotenv";
import { REQUEST_TIMEOUTS, requestTimeoutSettingsSchema, type RequestTimeoutSettings } from "@marinara-engine/shared";
import { logger as sharedLogger } from "../lib/logger.js";
import { chmodSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import { createSecureContext } from "node:tls";
import { fileURLToPath } from "node:url";
import { writeFileAtomicSync } from "./atomic-write.js";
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
 * Where the packaged desktop app keeps its data and its .env, which its shell chooses and passes in the environment
 * (desktop/main.mjs). A line for either in that .env is ignored at start and at every reload, so the data stays in its
 * folder (#11270). Anywhere else the .env may still name them, as before.
 */
const DESKTOP_APP_KEYS = ["DATA_DIR", "MARINARA_ENV_FILE"];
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
      "[env] The desktop app keeps its data in %s and chooses its own .env, so the %s %s in %s %s ignored.",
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

  const envPath = getEnvFilePath();
  ensureEnvFileExists(envPath);
  if (existsSync(envPath)) {
    const result = dotenv.config({ path: envPath, quiet: true });
    if (result.parsed) {
      // dotenv never overrides the environment, where the desktop app sets these: they only need to stay out of
      // the keys a reload treats as the file's.
      dropDesktopAppKeys(result.parsed, envPath);
      envFileKeys = new Set(Object.keys(result.parsed));
    }
  } else {
    dotenv.config({ quiet: true });
  }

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
 *
 * Returns a diff so callers can log or react to specific changes. Throws when
 * the .env file is missing or unreadable so the caller can decide how to
 * surface the failure.
 */
export function reloadRuntimeEnv(): EnvReloadResult {
  const envPath = getEnvFilePath();
  if (!existsSync(envPath)) {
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
    for (const [key, spec] of Object.entries(REQUEST_TIMEOUTS)) {
      process.env[spec.env] = String(settings[key as keyof RequestTimeoutSettings] * spec.unit);
    }
  } catch (error) {
    setImmediate(() => sharedLogger.warn(error, "Ignoring invalid saved request timeout settings"));
  }
}

export function saveRequestTimeoutSettings(input: unknown): RequestTimeoutSettings {
  const settings = requestTimeoutSettingsSchema.parse(input);
  const path = requestTimeoutSettingsPath();
  mkdirSync(dirname(path), { recursive: true });
  writeFileAtomicSync(path, JSON.stringify(settings, null, 2) + "\n", { mode: 0o600 });
  applySavedRequestTimeouts();
  return settings;
}
