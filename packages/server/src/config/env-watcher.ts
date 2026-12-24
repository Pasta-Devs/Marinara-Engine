// .env hot-reload
// Re-applies changes in the active runtime .env file to process.env
// without requiring a server restart. Most security middleware (basic-auth,
// IP allowlist, CSRF, admin secret, etc.) reads via getter functions in
// runtime-config.ts, so updates take effect on the next request.
//
// A small set of variables are bound at boot and CANNOT take effect from a
// reload — we still propagate them to process.env, but log a warning so the
// operator knows a restart is required for them. The folders (DATA_DIR,
// FILE_STORAGE_DIR) are not even propagated: platform/env.ts keeps the ones the
// server started with, and logs the warning for them itself.
//
// The file watching (#4707) lives in platform/env-file-watcher.ts.

import { logger } from "../lib/logger.js";
import { getLogLevel, reloadRuntimeEnv, type EnvReloadResult } from "./runtime-config.js";
import { personalServerExtensionRuntime } from "../services/extensions/personal-server-extension-runtime.js";
import { notifyFeatureSettingsChange } from "../services/features/feature-settings.js";

// Keys whose values are bound at process / app startup and won't take effect
// without a full restart, even though we propagate them to process.env.
//
// CORS_ORIGINS is intentionally NOT in this list — the @fastify/cors plugin
// uses a function-based origin that re-reads getCorsConfig() per request
// (see cors-config.ts), so adding/removing origins is hot-reloadable. The
// only sub-case that still needs a restart is switching between an explicit
// origin list and "*" (the credentials response header changes), but that's
// rare enough that we don't list the var here as "always restart-required."
const RESTART_REQUIRED_KEYS = new Set<string>([
  "PORT",
  "HOST",
  "SSL_CERT",
  "SSL_KEY",
  // Read once at module load to build the lazy-table tier (#5592).
  "MARINARA_EAGER_STORAGE",
  "MARINARA_ENV_FILE",
  "ENCRYPTION_KEY",
  "TZ",
  "AUTO_OPEN_BROWSER",
  "AUTO_CREATE_DEFAULT_CONNECTION",
  "NODE_ENV",
  "IMAGE_GEN_TIMEOUT_MS",
  "IMAGE_GEN_MAX_RESPONSE_BYTES",
  "VIDEO_GEN_TIMEOUT_MS",
  "VIDEO_GEN_MAX_RESPONSE_BYTES",
  "SPRITE_GENERATION_TIMEOUT_MS",
  "SPRITE_ANIMATED_FFMPEG_TIMEOUT_MS",
  "GOOGLE_VEO_VIDEO_POLL_INTERVAL_MS",
  "XAI_VIDEO_POLL_INTERVAL_MS",
  "OPENROUTER_VIDEO_POLL_INTERVAL_MS",
  "SEEDANCE_VIDEO_POLL_INTERVAL_MS",
  "COMFYUI_GEN_TIMEOUT",
  // Fastify reads the LogController configuration once at boot (app.ts), so
  // toggling this after startup has no effect until a restart.
  "LOG_DISABLE_REQUEST_LOGGING",
  // The logger picks its output (readable lines or JSON) once, when it is created.
  "LOG_FORMAT",
  // The watcher mode itself is decided once at startup.
  "MARINARA_ENV_WATCH",
  // Robustness settings read once at startup: the boot id cache flag is read at
  // module load (platform/writer-lease.ts), and the two shutdown flags when the
  // signal handlers are installed (platform/shutdown-signals.ts).
  "STORAGE_CACHE_WINDOWS_BOOT_ID",
  "SHUTDOWN_WINDOWS_CONSOLE_SIGNALS",
  "SHUTDOWN_FORCE_EXIT_ON_REPEAT",
]);

// Keys whose values must be masked when logged.
const SENSITIVE_KEYS = new Set<string>(["BASIC_AUTH_PASS", "ADMIN_SECRET", "ENCRYPTION_KEY", "GIPHY_API_KEY"]);

/** Debounce window for fs.watch events — editors fire several per save. */
export const ENV_WATCH_DEBOUNCE_MS = 250;

/** Stat-poll interval when fs.watch is unavailable (was 2s — see #4707). */
export const ENV_WATCH_FALLBACK_POLL_MS = 30_000;

/** `MARINARA_ENV_WATCH=0` (or false/off/no) disables the watcher; anything else keeps it on. */
export function isEnvWatchDisabled(rawValue: string | undefined): boolean {
  if (rawValue === undefined) return false;
  const normalized = rawValue.trim().toLowerCase();
  return normalized === "0" || normalized === "false" || normalized === "off" || normalized === "no";
}

/**
 * `MARINARA_ENV_WATCH`: unset/anything → event-driven watch; `poll` → forced
 * 30s stat-poll (for setups where change events never arrive, e.g. remote
 * edits across network mounts); 0/false/off/no → no watching at all.
 */
export function resolveEnvWatchMode(rawValue: string | undefined): "watch" | "poll" | "off" {
  if (isEnvWatchDisabled(rawValue)) return "off";
  return rawValue?.trim().toLowerCase() === "poll" ? "poll" : "watch";
}

function maskValue(key: string, value: string | undefined): string {
  if (value === undefined) return "<unset>";
  if (SENSITIVE_KEYS.has(key)) {
    if (!value) return "<empty>";
    return `<set, length=${value.length}>`;
  }
  return value === "" ? "<empty>" : value;
}

function describeKey(key: string): string {
  return `${key}=${maskValue(key, process.env[key])}`;
}

function applyLogLevel(diff: EnvReloadResult) {
  const watchedKeys = ["LOG_LEVEL", "LOG_PRESET"];
  if (
    !watchedKeys.some((key) => diff.updated.includes(key) || diff.added.includes(key) || diff.removed.includes(key))
  ) {
    return;
  }
  const next = getLogLevel();
  try {
    logger.level = next;
  } catch (err) {
    logger.warn({ err, requested: next }, "[env-watcher] Could not apply new LOG_LEVEL to logger");
  }
}

function applyExternalExtensionsGate(diff: EnvReloadResult) {
  const key = "ENABLE_EXTERNAL_EXTENSIONS";
  if (!diff.updated.includes(key) && !diff.added.includes(key) && !diff.removed.includes(key)) return;
  void personalServerExtensionRuntime.enforceExternalPolicy();
}

function logDiff(diff: EnvReloadResult) {
  const totalChanges = diff.added.length + diff.updated.length + diff.removed.length;
  if (totalChanges === 0) {
    logger.debug("[env-watcher] .env modified, no effective changes");
    return;
  }

  const restartKeys: string[] = [];
  for (const key of [...diff.added, ...diff.updated, ...diff.removed]) {
    if (RESTART_REQUIRED_KEYS.has(key)) restartKeys.push(key);
  }

  if (diff.added.length > 0) {
    logger.info(`[env-watcher] Added: ${diff.added.map(describeKey).join(", ")}`);
  }
  if (diff.updated.length > 0) {
    logger.info(`[env-watcher] Updated: ${diff.updated.map(describeKey).join(", ")}`);
  }
  if (diff.removed.length > 0) {
    logger.info(`[env-watcher] Removed: ${diff.removed.join(", ")}`);
  }

  if (restartKeys.length > 0) {
    logger.warn(
      `[env-watcher] These variables changed but require a server restart to take effect: ${restartKeys.join(", ")}`,
    );
  }
}

/** Re-read .env and apply what changed. Returns null when the reload failed (it is logged). */
export function runEnvReload(): EnvReloadResult | null {
  try {
    const diff = reloadRuntimeEnv();
    logDiff(diff);
    applyLogLevel(diff);
    applyExternalExtensionsGate(diff);
    // Env-pinned feature switches (LOREBOOK_STABLE_GROUP_WINNERS and friends) may have flipped.
    if (diff.updated.length > 0 || diff.added.length > 0 || diff.removed.length > 0) notifyFeatureSettingsChange();
    return diff;
  } catch (err) {
    logger.error(err, "[env-watcher] Failed to reload .env");
    return null;
  }
}
