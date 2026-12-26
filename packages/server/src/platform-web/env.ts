// platform/env.ts for the phone build (#11270). A phone has no environment variables and no .env file: the app hands
// the core its settings through platform-web/host-settings.ts before it loads the core, and this module puts them in
// process.env when it loads, where a computer's .env goes, so config/runtime-config.ts reads them unchanged and applies
// its own defaults to every name left out. Loaded before the hand-over, it throws.
// The app is installed the way a checkout is laid out, from "/": the server at /packages/server, its data folder at
// /packages/server/data unless DATA_DIR names another, and relative path settings resolve from those two as on a
// computer. What only a computer's server has answers as a fresh install without TLS files does: no certificate, no
// .env to reload, nothing to find on disk.
// The core keeps two settings itself, each in a file in the data folder (device-files.ts): the request time limits
// saved in Settings, and the switches there that take the place of a computer's .env lines (PhoneSwitches). They win
// over the host's, as the limits win over a computer's .env.
import {
  phoneSwitchEnv,
  phoneSwitchesSchema,
  requestTimeoutEnv,
  requestTimeoutSettingsSchema,
  type PhoneSwitches,
} from "@marinara-engine/shared";
import { normalizeRuntimeTimezoneEnv } from "../config/env-values.js";
import type * as Platform from "../platform/env.js";
import {
  deviceFilesRoot,
  findInfo,
  PHONE_SWITCHES_FILE,
  readSync,
  REQUEST_TIMEOUTS_FILE,
  writeBytes,
} from "./device-files.js";
import { isAbsolute, resolve } from "./host-path.js";
import { hostSetting, readHostSettings } from "./host-settings.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./env.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const MONOREPO_ROOT = "/";
const SERVER_ROOT = "/packages/server";
export const DEFAULT_DATA_DIR = "/packages/server/data";

/**
 * The setting that limits package code to what this device downloaded from the official catalog (#11634). Only the
 * iPhone app hands it over (mobile/core/ios-embedder.mjs). Its value is the secret the core marks those downloads with,
 * which the app keeps in the iPhone's keychain; it is empty when the keychain did not answer, and then no package code
 * runs. It never enters process.env, where a package's code could read it.
 */
const OFFICIAL_PACKAGES_KEY = "OFFICIAL_PACKAGES_KEY";

let envLoaded = false;
/** The switches a person has set on this phone; one left out keeps the host's setting, or its default. */
let phoneSwitches: Partial<PhoneSwitches> = {};

export const loadRuntimeEnv: typeof Platform.loadRuntimeEnv = () => {
  if (envLoaded) return;
  Object.assign(process.env, readHostSettings());
  delete process.env[OFFICIAL_PACKAGES_KEY];
  applySaved(REQUEST_TIMEOUTS_FILE, "Ignoring invalid saved request timeout settings", (saved) =>
    requestTimeoutEnv(requestTimeoutSettingsSchema.parse(saved)),
  );
  applySaved(PHONE_SWITCHES_FILE, "Ignoring invalid saved switches of this phone", (saved) =>
    phoneSwitchEnv((phoneSwitches = phoneSwitchesSchema.parse(saved))),
  );
  normalizeRuntimeTimezoneEnv();
  envLoaded = true;
};

loadRuntimeEnv();

/** Where a computer's .env would be. Nothing reads or writes it on a phone. */
export const getEnvFilePath: typeof Platform.getEnvFilePath = () => resolve(MONOREPO_ROOT, ".env");

/** No desktop app's window opens a phone's core. */
export const isAppWindowSecret: typeof Platform.isAppWindowSecret = () => false;

export const getOfficialPackagesKey: typeof Platform.getOfficialPackagesKey = () =>
  hostSetting(OFFICIAL_PACKAGES_KEY) ?? null;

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

/** A phone's app holds no source that could be changed there. */
export const getEngineSourceRoot: typeof Platform.getEngineSourceRoot = () => null;

/** No /etc/os-release to read: never SteamOS. */
export const detectSteamOs: typeof Platform.detectSteamOs = () => false;

// The phone listens on no port, so SSL_CERT, SSL_KEY and the multiplayer pair name nothing it can use.
export const getTlsFilePaths: typeof Platform.getTlsFilePaths = () => null;
export const loadTlsOptions: typeof Platform.loadTlsOptions = () => null;
export const loadMultiplayerTlsOptions: typeof Platform.loadMultiplayerTlsOptions = () => null;

/**
 * Puts the settings saved in `file` over the host's, as the variables `read` makes of them, or logs `ignored` when it
 * cannot. openDeviceFiles(), which comes before the core, has read the file; a core without its files opened, as some
 * regressions load it, has none saved.
 */
function applySaved(file: string, ignored: string, read: (saved: unknown) => Record<string, string>) {
  const root = deviceFilesRoot();
  if (root === null) return;
  const path = resolve(root, file);
  if (!findInfo(path)) return;
  try {
    Object.assign(process.env, read(JSON.parse(new TextDecoder().decode(readSync(path)))));
  } catch (error) {
    // The logger reads its level from the settings this module puts in place, so it cannot load with it.
    void import("../lib/logger.js").then(({ logger }) => logger.warn(error, ignored));
  }
}

/** Resolves once storage has the settings, so one it refused (a full phone) is an error here, not a lost setting. */
const saveTo = (file: string, settings: object) =>
  writeBytes(
    resolve(deviceFilesRoot()!, file),
    new TextEncoder().encode(JSON.stringify(settings, null, 2) + "\n"),
    {},
    false,
  );

export const saveRequestTimeoutSettings: typeof Platform.saveRequestTimeoutSettings = async (input) => {
  const settings = requestTimeoutSettingsSchema.parse(input);
  await saveTo(REQUEST_TIMEOUTS_FILE, settings);
  Object.assign(process.env, requestTimeoutEnv(settings));
  return settings;
};

let lastSave: Promise<void> = Promise.resolve();

/**
 * Takes the switches that changed. One whose variable is read only at the start applies at the next one. The saves go one
 * after the other: one that began before another had ended would put back what that one changed, a permission included.
 */
export const savePhoneSwitches: typeof Platform.savePhoneSwitches = async (input) => {
  const changed = phoneSwitchesSchema.strict().parse(input);
  const save = lastSave.then(async () => {
    const switches = { ...phoneSwitches, ...changed };
    await saveTo(PHONE_SWITCHES_FILE, switches);
    phoneSwitches = switches;
    Object.assign(process.env, phoneSwitchEnv(switches));
  });
  lastSave = save.catch(() => {});
  await save;
};
