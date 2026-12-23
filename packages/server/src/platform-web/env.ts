// platform/env.ts for the phone build (#11270). A phone has no environment variables and no .env file: the app hands
// the core its settings through platform-web/host-settings.ts before it loads the core, and this module puts them in
// process.env when it loads, where a computer's .env goes, so config/runtime-config.ts reads them unchanged and applies
// its own defaults to every name left out. Loaded before the hand-over, it throws.
// The app is installed the way a checkout is laid out, from "/": the server at /packages/server, its data folder at
// /packages/server/data unless DATA_DIR names another, and relative path settings resolve from those two as on a
// computer. What only a computer's server has answers as a fresh install without TLS files does: no certificate, no
// .env to reload, nothing to find on disk.
import { requestTimeoutSettingsSchema } from "@marinara-engine/shared";
import { normalizeRuntimeTimezoneEnv } from "../config/env-values.js";
import type * as Platform from "../platform/env.js";
import { isAbsolute, resolve } from "./host-path.js";
import { readHostSettings } from "./host-settings.js";
import { refuse } from "./not-available.js";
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
 * A computer keeps saved request timeouts in a file beside .env. On a phone they are the host's settings, and the core
 * has no way to hand a change back, so a valid change is refused rather than kept until the app closes.
 */
export const saveRequestTimeoutSettings: typeof Platform.saveRequestTimeoutSettings = (input) => {
  requestTimeoutSettingsSchema.parse(input);
  return refuse("Saving request timeouts");
};
