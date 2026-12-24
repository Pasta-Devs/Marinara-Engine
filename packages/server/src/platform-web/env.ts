// platform/env.ts for the phone build (#11270). A phone has no environment variables and no .env file: the app hands
// the core its settings through platform-web/host-settings.ts before it loads the core, and this module puts them in
// process.env when it loads, where a computer's .env goes, so config/runtime-config.ts reads them unchanged and applies
// its own defaults to every name left out. Loaded before the hand-over, it throws.
// The app is installed the way a checkout is laid out, from "/": the server at /packages/server, its data folder at
// /packages/server/data unless DATA_DIR names another, and relative path settings resolve from those two as on a
// computer. What only a computer's server has answers as a fresh install without TLS files does: no certificate, no
// .env to reload, nothing to find on disk.
// The request time limits saved in Settings are the one setting the core keeps itself, in a file in the data folder
// (REQUEST_TIMEOUTS_FILE in device-files.ts). They win over the host's, as they win over a computer's .env.
import { requestTimeoutEnv, requestTimeoutSettingsSchema } from "@marinara-engine/shared";
import { normalizeRuntimeTimezoneEnv } from "../config/env-values.js";
import type * as Platform from "../platform/env.js";
import { deviceFilesRoot, findInfo, readSync, REQUEST_TIMEOUTS_FILE, writeBytes } from "./device-files.js";
import { isAbsolute, resolve } from "./host-path.js";
import { readHostSettings } from "./host-settings.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./env.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const MONOREPO_ROOT = "/";
const SERVER_ROOT = "/packages/server";
export const DEFAULT_DATA_DIR = "/packages/server/data";

let envLoaded = false;

export const loadRuntimeEnv: typeof Platform.loadRuntimeEnv = () => {
  if (envLoaded) return;
  Object.assign(process.env, readHostSettings());
  applySavedRequestTimeouts();
  normalizeRuntimeTimezoneEnv();
  envLoaded = true;
};

loadRuntimeEnv();

/** Where a computer's .env would be. Nothing reads or writes it on a phone. */
export const getEnvFilePath: typeof Platform.getEnvFilePath = () => resolve(MONOREPO_ROOT, ".env");

/** No desktop app's window opens a phone's core. */
export const isAppWindowSecret: typeof Platform.isAppWindowSecret = () => false;

/** The settings came from the host once, so a reload finds nothing to change, as on a computer with no .env. */
export const reloadRuntimeEnv: typeof Platform.reloadRuntimeEnv = () => ({
  added: [],
  updated: [],
  removed: [],
  unchanged: [],
});

export const resolveFromRepoRoot: typeof Platform.resolveFromRepoRoot = (targetPath) =>
  isAbsolute(targetPath) ? targetPath : resolve(MONOREPO_ROOT, targetPath);

export const resolveFromServerRoot: typeof Platform.resolveFromServerRoot = (targetPath) =>
  isAbsolute(targetPath) ? targetPath : resolve(SERVER_ROOT, targetPath);

export const resolvePath: typeof Platform.resolvePath = (...segments) => resolve(...segments);

export const getMonorepoRoot: typeof Platform.getMonorepoRoot = () => MONOREPO_ROOT;

/** No /etc/os-release to read: never SteamOS. */
export const detectSteamOs: typeof Platform.detectSteamOs = () => false;

// The phone listens on no port, so SSL_CERT, SSL_KEY and the multiplayer pair name nothing it can use.
export const getTlsFilePaths: typeof Platform.getTlsFilePaths = () => null;
export const loadTlsOptions: typeof Platform.loadTlsOptions = () => null;
export const loadMultiplayerTlsOptions: typeof Platform.loadMultiplayerTlsOptions = () => null;

/**
 * Puts the saved request time limits over the host's settings. openDeviceFiles(), which comes before the core, has read
 * the file; a core without its files opened, as some regressions load it, has none saved.
 */
function applySavedRequestTimeouts() {
  const root = deviceFilesRoot();
  if (root === null) return;
  const path = resolve(root, REQUEST_TIMEOUTS_FILE);
  if (!findInfo(path)) return;
  try {
    const settings = requestTimeoutSettingsSchema.parse(JSON.parse(new TextDecoder().decode(readSync(path))));
    Object.assign(process.env, requestTimeoutEnv(settings));
  } catch (error) {
    // The logger reads its level from the settings this module puts in place, so it cannot load with it.
    void import("../lib/logger.js").then(({ logger }) =>
      logger.warn(error, "Ignoring invalid saved request timeout settings"),
    );
  }
}

/** Applies the limits once storage has them, so one it refused (a full phone) is an error here, not a lost setting. */
export const saveRequestTimeoutSettings: typeof Platform.saveRequestTimeoutSettings = async (input) => {
  const settings = requestTimeoutSettingsSchema.parse(input);
  const path = resolve(deviceFilesRoot()!, REQUEST_TIMEOUTS_FILE);
  await writeBytes(path, new TextEncoder().encode(JSON.stringify(settings, null, 2) + "\n"), {}, false);
  Object.assign(process.env, requestTimeoutEnv(settings));
  return settings;
};
