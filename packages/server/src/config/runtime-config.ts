import { REQUEST_TIMEOUTS, type RequestTimeoutSettings } from "@marinara-engine/shared";
import { logger as sharedLogger } from "../lib/logger.js";
import {
  DEFAULT_DATA_DIR,
  detectSteamOs,
  getOfficialPackagesKey,
  getTlsFilePaths,
  resolveFromRepoRoot,
  resolveFromServerRoot,
  resolvePath,
  savePhoneSwitches,
} from "../platform/env.js";
import { isDisabledFlag, isEnabledFlag, normalizeEnvValue } from "./env-values.js";
import { DATA_FOLDERS } from "../platform/data-layout.js";

// platform/env.ts loads .env when it is imported, so the load still runs before any getter below and before
// multiplayerAvailable is read. The names that moved there and to env-values.ts stay importable from here.
export {
  detectSteamOs,
  getEngineSourceRoot,
  getEnvFilePath,
  getMonorepoRoot,
  getOfficialPackagesKey,
  isAppWindowSecret,
  loadMultiplayerTlsOptions,
  loadTlsOptions,
  reloadRuntimeEnv,
  savePhoneSwitches,
  saveRequestTimeoutSettings,
  type EnvReloadResult,
} from "../platform/env.js";
export { isDockerRuntime, isPackagedDesktopApp, normalizeRuntimeTimezoneEnv } from "./env-values.js";

const DEFAULT_PORT = 7860;
const DEFAULT_HOST = "127.0.0.1";
const DEFAULT_MAX_TOOL_ROUNDS = 100;
/** The most tool rounds a Game Mode turn gets before it must narrate (MAX_TOOL_ROUNDS when lower). */
export const GAME_TURN_MAX_TOOL_ROUNDS = 4;
/** The most tool rounds an agent gets before it must answer (MAX_TOOL_ROUNDS when lower). */
export const AGENT_MAX_TOOL_ROUNDS = 16;
/** The most tool rounds a lorebook backfill run gets: it saves one entry a call, a chunk at a time, on a
 *  backend that may call one tool a round (MAX_TOOL_ROUNDS when lower). */
export const LOREBOOK_BACKFILL_MAX_TOOL_ROUNDS = 64;
const MAX_CONFIGURED_TOOL_ROUNDS = 10_000;
const DEFAULT_CUSTOM_TOOL_TIMEOUT_MS = 60_000;
export const DEFAULT_CHAT_GENERATION_TIMEOUT_MS = 300_000;
const MIN_CHAT_GENERATION_TIMEOUT_MS = 10_000;
const MAX_CHAT_GENERATION_TIMEOUT_MS = 3_600_000;
export const DEFAULT_AGENT_CALL_TIMEOUT_MS = 300_000;
export const DEFAULT_GAME_DYNAMIC_IMAGE_PROMPT_TIMEOUT_MS = 45_000;
export const DEFAULT_FALLBACK_FIRST_OUTPUT_TIMEOUT_MS = 90_000;
const MAX_TIMEOUT_MS = 2_147_483_647;

function createValidatedTimeoutGetter(envVar: string, defaultMs: number, minMs: number, maxMs: number) {
  let lastInvalid: string | null = null;
  return () => {
    const raw = normalizeEnvValue(process.env[envVar]);
    if (raw === null) return defaultMs;

    const parsed = /^\d+$/.test(raw) ? Number(raw) : Number.NaN;
    if (Number.isSafeInteger(parsed) && parsed >= minMs && parsed <= maxMs) {
      lastInvalid = null;
      return parsed;
    }

    if (lastInvalid !== raw) {
      lastInvalid = raw;
      sharedLogger.warn(
        "[runtime-config] Ignoring invalid %s=%s; expected %d-%d milliseconds, using %d",
        envVar,
        raw,
        minMs,
        maxMs,
        defaultMs,
      );
    }
    return defaultMs;
  };
}

const readChatGenerationTimeoutMs = createValidatedTimeoutGetter(
  "CHAT_GENERATION_TIMEOUT_MS",
  DEFAULT_CHAT_GENERATION_TIMEOUT_MS,
  MIN_CHAT_GENERATION_TIMEOUT_MS,
  MAX_CHAT_GENERATION_TIMEOUT_MS,
);
const readAgentCallTimeoutMs = createValidatedTimeoutGetter(
  "AGENT_CALL_TIMEOUT_MS",
  DEFAULT_AGENT_CALL_TIMEOUT_MS,
  MIN_CHAT_GENERATION_TIMEOUT_MS,
  MAX_CHAT_GENERATION_TIMEOUT_MS,
);
const readGameDynamicImagePromptTimeoutMs = createValidatedTimeoutGetter(
  "GAME_DYNAMIC_IMAGE_PROMPT_TIMEOUT_MS",
  DEFAULT_GAME_DYNAMIC_IMAGE_PROMPT_TIMEOUT_MS,
  MIN_CHAT_GENERATION_TIMEOUT_MS,
  MAX_CHAT_GENERATION_TIMEOUT_MS,
);

const readFallbackFirstOutputTimeoutMs = createValidatedTimeoutGetter(
  "FALLBACK_FIRST_OUTPUT_TIMEOUT_MS",
  DEFAULT_FALLBACK_FIRST_OUTPUT_TIMEOUT_MS,
  MIN_CHAT_GENERATION_TIMEOUT_MS,
  MAX_CHAT_GENERATION_TIMEOUT_MS,
);

/**
 * How long a model with an "If it fails" model may stay silent before its first words, before the fallback
 * answers instead. Only calls with a fallback have this limit; the rest keep
 * CHAT_GENERATION_TIMEOUT_MS. Read per request so .env hot reloads apply without a restart.
 */
export function getFallbackFirstOutputTimeoutMs() {
  return readFallbackFirstOutputTimeoutMs();
}

// Deliberately restart-only: a hot reload or a saved UI preference cannot open peer networking.
export const multiplayerAvailable = process.env.MULTIPLAYER_ENABLED === "true";

/**
 * An on/off environment variable that pins a feature switch: null when unset or blank (the saved
 * setting applies), otherwise true for 1/true/yes/on and false for anything else. Read per call.
 */
export function readEnvFlagOverride(envVar: string): boolean | null {
  const raw = normalizeEnvValue(process.env[envVar]);
  return raw === null ? null : isEnabledFlag(raw);
}

/** A poll interval in ms: the variable as a positive number cut to a whole one, else fallbackMs. Video and Atlas Cloud. */
export function readPositiveIntervalEnv(name: string, fallbackMs: number) {
  const raw = process.env[name]?.trim();
  if (!raw) return fallbackMs;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : fallbackMs;
}

/** The variable as a positive number, fractions kept, else fallback. Professor Mari's wiki client. */
export function readPositiveNumberEnv(name: string, fallback: number) {
  const parsed = Number(process.env[name]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parsePositiveIntEnv(value: string | undefined | null, fallback: number, max: number) {
  const raw = normalizeEnvValue(value);
  if (!raw || !/^\d+$/.test(raw)) return fallback;

  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed > 0 ? Math.min(parsed, max) : fallback;
}

function parseCsv(value: string | undefined | null): string[] {
  return (value ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

export function getHost() {
  return normalizeEnvValue(process.env.HOST) ?? DEFAULT_HOST;
}

export function getTrustedHosts() {
  return parseCsv(process.env.TRUSTED_HOSTS);
}

export function getPort() {
  const parsed = Number.parseInt(process.env.PORT ?? "", 10);
  return Number.isFinite(parsed) ? parsed : DEFAULT_PORT;
}

export function getNodeEnv() {
  return normalizeEnvValue(process.env.NODE_ENV) ?? "development";
}

export function getLogLevel() {
  if (isPromptConnectionLogPreset()) return "debug";
  return normalizeEnvValue(process.env.LOG_LEVEL) ?? "warn";
}

export function getLogPreset() {
  return normalizeEnvValue(process.env.LOG_PRESET)?.toLowerCase() ?? "default";
}

/** `LOG_FORMAT=pretty` or `json`; null (unset or anything else) lets the logger choose by where its output goes. */
export function getLogFormat(): "pretty" | "json" | null {
  const format = normalizeEnvValue(process.env.LOG_FORMAT)?.toLowerCase();
  return format === "pretty" || format === "json" ? format : null;
}

/**
 * Whether the `claude_subscription` provider may use the host's installed
 * Claude Code instead of the Agent SDK's bundled build. Default `true`; set
 * `CLAUDE_SUBSCRIPTION_USE_INSTALLED_CLI=false` (or `0`/`off`/`no`) to always
 * use the bundled build.
 */
export function isClaudeSubscriptionInstalledCliEnabled(value = process.env.CLAUDE_SUBSCRIPTION_USE_INSTALLED_CLI) {
  const raw = normalizeEnvValue(value);
  return raw === null || !isDisabledFlag(raw);
}

/**
 * Whether Marinara may download Claude Code when its install carries no build of its own (the packaged desktop app)
 * and the computer has no usable one. Default `true`; `CLAUDE_SUBSCRIPTION_DOWNLOAD_CLI=false` never downloads it.
 */
export function isClaudeSubscriptionDownloadEnabled(value = process.env.CLAUDE_SUBSCRIPTION_DOWNLOAD_CLI) {
  const raw = normalizeEnvValue(value);
  return raw === null || !isDisabledFlag(raw);
}

/**
 * Kill switch for the `claude_subscription` provider's resume code path.
 * Default `true`; set `CLAUDE_SUBSCRIPTION_USE_RESUME=false` (or `0`/`off`/`no`)
 * to revert to the legacy transcript-fold path. When enabled, prior turns are
 * fed to the Claude Agent SDK through its `sessionStore` resume mechanism so
 * prompt caching holds across turns; if that setup fails (e.g. a read-only
 * data directory) the provider degrades to transcript-fold for that request.
 */
export function isClaudeSubscriptionResumeEnabled() {
  const raw = normalizeEnvValue(process.env.CLAUDE_SUBSCRIPTION_USE_RESUME);
  if (raw === null) return true;
  return !isDisabledFlag(raw);
}

export function isPromptConnectionLogPreset() {
  const preset = getLogPreset().replace(/_/g, "-");
  return preset === "prompt-connections";
}

export function isRequestLoggingDisabled() {
  if (isPromptConnectionLogPreset()) return true;
  const raw = normalizeEnvValue(process.env.LOG_DISABLE_REQUEST_LOGGING);
  if (raw !== null) return isEnabledFlag(raw);
  return false;
}

export function getServerProtocol() {
  return getTlsFilePaths() ? "https" : "http";
}

/** The data folder this server started with: a reload of the .env leaves it and the store's folder alone (START_KEYS). */
export function getDataDir() {
  const raw = normalizeEnvValue(process.env.DATA_DIR);
  if (raw) return resolveFromServerRoot(raw);
  return DEFAULT_DATA_DIR;
}

/** The folder of the open store, or of the one a start will open. */
export function getFileStorageDir() {
  const raw = normalizeEnvValue(process.env.FILE_STORAGE_DIR ?? process.env.MARINARA_FILE_STORAGE_DIR);
  if (raw) return resolveFromServerRoot(raw);
  return resolvePath(getDataDir(), DATA_FOLDERS.storage);
}

export function getIpAllowlist() {
  // Explicit off-switch lets users keep their list configured but
  // temporarily disable enforcement without deleting the entries.
  if (isDisabledFlag(process.env.IP_ALLOWLIST_ENABLED)) return null;
  return normalizeEnvValue(process.env.IP_ALLOWLIST);
}

export function getBasicAuthConfig() {
  return {
    user: normalizeEnvValue(process.env.BASIC_AUTH_USER),
    pass: normalizeEnvValue(process.env.BASIC_AUTH_PASS),
    realm: normalizeEnvValue(process.env.BASIC_AUTH_REALM) ?? "Marinara Engine",
  };
}

/**
 * Opt-in switch that lets the server accept unauthenticated remote
 * connections (i.e. neither loopback nor IP_ALLOWLIST nor Basic Auth).
 * Default false — protects users who accidentally expose the port.
 */
export function isUnauthenticatedRemoteAllowed() {
  return isEnabledFlag(process.env.ALLOW_UNAUTHENTICATED_REMOTE);
}

/**
 * Explicit compatibility switch for old LAN/Tailscale/Docker convenience.
 * Default false: loopback stays passwordless; every other client needs auth.
 */
export function isUnauthenticatedPrivateNetworkAllowed() {
  return isEnabledFlag(process.env.ALLOW_UNAUTHENTICATED_PRIVATE_NETWORK);
}

/**
 * Optional override for the no-auth-lockdown private-network exemption list.
 * Comma-separated IPs / CIDRs. When set, REPLACES the built-in defaults
 * (RFC 1918, link-local, IPv6 ULA; not CGNAT). When unset, defaults are used.
 */
export function getTrustedPrivateNetworksOverride() {
  return normalizeEnvValue(process.env.TRUSTED_PRIVATE_NETWORKS);
}

/** Comma-separated IPs / CIDRs of forward-auth proxies that already log every visitor in. */
export function getTrustedAuthProxy() {
  return normalizeEnvValue(process.env.TRUSTED_AUTH_PROXY);
}

/**
 * Choose how direct Tailscale traffic may skip the IP allowlist and Basic Auth.
 *
 * Default: automatic. A Tailscale-shaped client is trusted only when its
 * connection also arrived on a 100.64.0.0/10 address of a local Tailscale interface. Set the flag to
 * true for the legacy broad range bypass, or false to disable it.
 */
export function getTailscaleBypassMode(): "auto" | "enabled" | "disabled" {
  const raw = normalizeEnvValue(process.env.BYPASS_AUTH_TAILSCALE);
  if (raw === null) return "auto";
  return isEnabledFlag(raw) ? "enabled" : "disabled";
}

/**
 * Choose how direct Docker traffic may skip the IP allowlist and Basic Auth.
 *
 * Default: automatic. Docker clients are trusted only when they match this
 * container's actual interface networks or exact default gateway. Set the
 * flag to true for the legacy broad range bypass, or false to disable it.
 */
export function getDockerBypassMode(): "auto" | "enabled" | "disabled" {
  const raw = normalizeEnvValue(process.env.BYPASS_AUTH_DOCKER);
  if (raw === null) return "auto";
  return isEnabledFlag(raw) ? "enabled" : "disabled";
}

/**
 * Require normal auth/allowlist handling for Docker bridge requests that look
 * like they were forwarded by a reverse proxy or tunnel container.
 *
 * Default: ON. Set REQUIRE_AUTH_FOR_DOCKER_PROXY=false only when every client
 * behind the Docker proxy is intentionally inside the trusted boundary.
 */
export function isDockerProxyAuthRequired() {
  return !isDisabledFlag(process.env.REQUIRE_AUTH_FOR_DOCKER_PROXY);
}

/**
 * Treat loopback requests that carry reverse-proxy forwarding headers as the
 * remote clients they represent, so a proxy or tunnel on this machine cannot
 * pass every visitor off as the local user.
 *
 * Default: ON. Set REQUIRE_AUTH_FOR_LOOPBACK_PROXY=false only when the proxy
 * itself requires a login from every client it forwards.
 */
export function isLoopbackProxyAuthRequired() {
  return !isDisabledFlag(process.env.REQUIRE_AUTH_FOR_LOOPBACK_PROXY);
}

export function isDebugAgentsEnabled() {
  const value = normalizeEnvValue(process.env.DEBUG_AGENTS);
  return value === "1" || value?.toLowerCase() === "true";
}

/** The lite build: MARINARA_LITE is exactly "true" or "1", with no trimming and no other spellings. */
export function isLiteBuild() {
  return process.env.MARINARA_LITE === "true" || process.env.MARINARA_LITE === "1";
}

export function getGifApiKey() {
  return normalizeEnvValue(process.env.GIPHY_API_KEY);
}

export function getAdminSecret() {
  return normalizeEnvValue(process.env.ADMIN_SECRET);
}

export function isAdminSecretRequiredOnLoopback() {
  return isEnabledFlag(process.env.MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK);
}

export function getCsrfTrustedOrigins() {
  return parseCsv(process.env.CSRF_TRUSTED_ORIGINS).filter((origin) => origin.toLowerCase() !== "null");
}

export function isUpdatesApplyEnabled() {
  return isEnabledFlag(process.env.UPDATES_APPLY_ENABLED);
}

/**
 * Hard refusal for server-side update application (#5646). The dev and e2e
 * launchers set UPDATES_APPLY_DISABLED so a loopback browser tab pointed at a
 * server booted from a working repo can never stash/checkout/rebuild that
 * checkout via the channel selector. Wins over UPDATES_APPLY_ENABLED and the
 * loopback channel-switch bypass.
 */
const BOOT_UPDATES_APPLY_HARD_DISABLED = isEnabledFlag(process.env.UPDATES_APPLY_DISABLED);

export function isUpdatesApplyHardDisabled() {
  // Latched at boot: the launchers set this in the environment, and a later
  // .env hot-reload writing UPDATES_APPLY_DISABLED=false must not lift a
  // guard whose whole point is protecting the checkout this process runs from.
  return BOOT_UPDATES_APPLY_HARD_DISABLED || isEnabledFlag(process.env.UPDATES_APPLY_DISABLED);
}

export function isMarinaraNoticesEnabled() {
  return !isDisabledFlag(process.env.MARINARA_NOTICES_ENABLED);
}

export function isUpdatesRemoteApplyAllowed() {
  return isEnabledFlag(process.env.UPDATES_ALLOW_REMOTE_APPLY);
}

export function isProviderLocalUrlsEnabled() {
  if (process.platform === "android" && normalizeEnvValue(process.env.PROVIDER_LOCAL_URLS_ENABLED) === null) {
    return true;
  }
  return isEnabledFlag(process.env.PROVIDER_LOCAL_URLS_ENABLED);
}

/**
 * Opt-in: keep the full text of activated lorebook entries only on the newest generated message of a chat (its row
 * and its swipes) and store older messages' scans without it. Off by default, which keeps today's storage shape.
 * Read per call, so a `.env` change applies on the next generation.
 */
export function isLorebookScanCompactionEnabled() {
  return isEnabledFlag(process.env.LOREBOOK_COMPACT_STORED_SCANS);
}

// Robustness settings. Every one is off by default, which keeps today's behaviour exactly, and each can be turned on
// by itself. Read per call unless noted, so a `.env` change applies without a restart where the code path allows it.

// LOREBOOK_STABLE_GROUP_WINNERS and PROVIDER_RETRY_TRANSIENT_ERRORS are feature switches now
// (stableLorebookGroupPicks, providerRetry): services/features/feature-settings.ts reads them with
// readEnvFlagOverride, where a set variable wins over Settings > Advanced > Features.

/** Opt-in: a storage flush skips a shard or manifest write whose content matches this process's last durable write. */
export function isStorageSkipUnchangedWritesEnabled() {
  return isEnabledFlag(process.env.STORAGE_SKIP_UNCHANGED_WRITES);
}

/**
 * On unless set to 0/false/no/off: large shards serialize and write in short slices that yield the event loop
 * instead of blocking it for the whole save (#10574).
 */
export function isStorageYieldingSerializeEnabled() {
  return !isDisabledFlag(process.env.STORAGE_YIELDING_SERIALIZE);
}

/** MARINARA_EAGER_STORAGE is exactly "1" or "true": every chat loads at startup. Read once, when the store loads. */
export function isEagerStorageEnabled() {
  return process.env.MARINARA_EAGER_STORAGE === "1" || process.env.MARINARA_EAGER_STORAGE === "true";
}

/**
 * Opt-in, Windows only: cache the writer-lease boot id probe (about 1.5 to 2 s of PowerShell on every start) for the
 * rest of the OS boot. Read once, when the storage module loads.
 */
export function isWindowsBootIdCacheEnabled() {
  return isEnabledFlag(process.env.STORAGE_CACHE_WINDOWS_BOOT_ID);
}

/** The Windows boot id cache file: inside DATA_DIR, never in a per-user application or install folder. */
export function getWindowsBootIdCachePath() {
  return resolvePath(getDataDir(), ".writer-boot-id.json");
}

/**
 * MARINARA_DOCKER is exactly "true": on Linux the writer lease proves its writer alive through a socket. Stricter than
 * isDockerRuntime(), which also takes 1, yes and on, and MARINARA_DOCKER_USER or MARINARA_DOCKER_GROUP. Read per lease.
 */
export function isWriterLeaseDockerFlagSet() {
  return process.env.MARINARA_DOCKER === "true";
}

/** Opt-in, Windows only: Ctrl+Break and closing the console window also start the graceful shutdown. */
export function isShutdownWindowsConsoleSignalsEnabled() {
  return isEnabledFlag(process.env.SHUTDOWN_WINDOWS_CONSOLE_SIGNALS);
}

/** Opt-in: a second Ctrl+C (or Ctrl+Break) more than 1.5 s after the first forces the exit. */
export function isShutdownForceExitOnRepeatEnabled() {
  return isEnabledFlag(process.env.SHUTDOWN_FORCE_EXIT_ON_REPEAT);
}

/** Opt-in: start writing pending saves as soon as a stop signal arrives, while connections are still closing. */
export function isShutdownEarlyFlushEnabled() {
  return isEnabledFlag(process.env.SHUTDOWN_EARLY_FLUSH);
}

/**
 * Opt-in budget (ms) for the runtime stops that run before the store close. 0 or unset waits for every stop, as
 * before; a positive value moves on to the store close once it has passed. Capped at 2.5 s so the 4 s connection
 * cut, the budget and the store close still fit inside the 8 s shutdown force exit.
 */
export function getShutdownRuntimeStopBudgetMs() {
  return parsePositiveIntEnv(process.env.SHUTDOWN_RUNTIME_STOP_BUDGET_MS, 0, 2_500);
}

export function getEmbeddingRequestTimeoutMs() {
  return parsePositiveIntEnv(process.env.EMBEDDING_TIMEOUT_MS, 300_000, MAX_TIMEOUT_MS);
}

/** Main-chat provider timeout. Read per request so .env hot reloads apply without a restart. */
export function getChatGenerationTimeoutMs() {
  return readChatGenerationTimeoutMs();
}

/**
 * Maximum silence before or during agent LLM requests (trackers, HTML reformatter, …).
 * Real provider data renews the timeout, so active streams can outlive this budget.
 * Bounded memory operations also use this value as their total operation budget.
 * Read per request so .env hot reloads apply without a restart.
 */
export function getAgentCallTimeoutMs() {
  return readAgentCallTimeoutMs();
}

/** Dynamic Game image-prompt LLM timeout. Read per request so .env hot reloads apply without a restart. */
export function getGameDynamicImagePromptTimeoutMs() {
  return readGameDynamicImagePromptTimeoutMs();
}

/**
 * SteamOS ships games that claim most of the Deck's 16 GiB of shared RAM, so
 * unbounded load-and-keep gets the server OOM-killed mid session (#5838). The
 * cap matches the one the Termux launcher exports, but lives engine-side so it
 * covers every launch method (start.sh, systemd units, direct node) and so an
 * explicit MARINARA_MAX_RESIDENT_CHATS - including 0 to disable - always wins
 * at boot AND on .env hot reload. A launcher export could not offer that: the
 * initial .env load never overrides inherited shell variables, while hot
 * reloads do, so the same .env line would flap between boots and reloads.
 */
const CONSTRAINED_PLATFORM_DEFAULT_MAX_RESIDENT_CHATS = 8;
/**
 * Desktop default. Load-and-keep used to be the desktop default, so every chat opened since launch,
 * and every chat a sweep such as the theme row previews touched, stayed in memory until a restart.
 * On large libraries that alone filled Node's heap (about 2 GiB on an 8 GiB Windows PC) and the
 * server died with "JavaScript heap out of memory". 32 is far more chats than anyone switches
 * between, and an evicted chat reloads from its own shard files in milliseconds.
 */
const DESKTOP_DEFAULT_MAX_RESIDENT_CHATS = 32;

let cachedSteamOsDetection: boolean | null = null;

/**
 * Android means Termux - the only way this server runs there. Its launcher
 * already exports 8 when the variable is unset, so this engine-side default
 * matters for launcher-less launches and for invalid values, which bash's
 * ${VAR:-8} substitution passes through verbatim.
 */
function constrainedPlatformDetected(): boolean {
  if (process.platform === "android") return true;
  if (cachedSteamOsDetection === null) cachedSteamOsDetection = detectSteamOs();
  return cachedSteamOsDetection;
}

/** The parameter is a test seam; production callers use the detected value. */
export function platformDefaultMaxResidentChatUnits(constrained = constrainedPlatformDetected()): number {
  return constrained ? CONSTRAINED_PLATFORM_DEFAULT_MAX_RESIDENT_CHATS : DESKTOP_DEFAULT_MAX_RESIDENT_CHATS;
}

/**
 * Resident chat-unit cap for the lazy file store (#5592).
 * When unset or invalid, the platform default applies: 8 on SteamOS (#5838)
 * and Termux, otherwise 32. An explicit 0 disables eviction entirely and
 * restores load-and-keep behavior. Read per sweep so .env hot reloads apply without a restart. The
 * floor of 2 keeps multi-chat operations (branching, cross-chat notes) from
 * thrashing their own working set.
 */
let lastInvalidMaxResidentChats: string | null = null;

export function getChatResidencyPolicy() {
  const raw = normalizeEnvValue(process.env.MARINARA_MAX_RESIDENT_CHATS);
  if (!raw) {
    lastInvalidMaxResidentChats = null;
    return { limit: platformDefaultMaxResidentChatUnits(), releaseIdle: true };
  }
  const parsed = /^\d+$/.test(raw) ? Number(raw) : Number.NaN;
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    // Warn once per distinct value. An invalid value falls back to the
    // platform default rather than to 0, because a typo silently disabling
    // eviction would remove the memory bound on exactly the constrained
    // targets - Android/Termux and SteamOS, both covered by the platform
    // default above (the Termux launcher's ${VAR:-8} only covers unset, not
    // invalid text, which it exports verbatim).
    if (lastInvalidMaxResidentChats !== raw) {
      lastInvalidMaxResidentChats = raw;
      sharedLogger.warn(
        "[runtime-config] Ignoring invalid MARINARA_MAX_RESIDENT_CHATS=%s; expected 0 (disabled) or a positive integer — using the platform default (%d)",
        raw,
        platformDefaultMaxResidentChatUnits(),
      );
    }
    return { limit: platformDefaultMaxResidentChatUnits(), releaseIdle: true };
  }
  lastInvalidMaxResidentChats = null;
  // An explicit limit keeps the previous cap-only behavior, even when it equals the default.
  return { limit: parsed === 0 ? 0 : Math.max(2, Math.min(parsed, 10_000)), releaseIdle: false };
}

export function getMaxResidentChatUnits() {
  return getChatResidencyPolicy().limit;
}

export function getMaxToolRounds() {
  return parsePositiveIntEnv(process.env.MAX_TOOL_ROUNDS, DEFAULT_MAX_TOOL_ROUNDS, MAX_CONFIGURED_TOOL_ROUNDS);
}

export function getCustomToolTimeoutMs() {
  return parsePositiveIntEnv(process.env.CUSTOM_TOOL_TIMEOUT_MS, DEFAULT_CUSTOM_TOOL_TIMEOUT_MS, MAX_TIMEOUT_MS);
}

// A getter named ...Setting returns the variable as written, or a bare Number() of it: its caller validates the value
// and supplies the default.

/** IMAGE_GEN_TIMEOUT_MS as a number, 30 minutes when unset. Not validated. */
export function getImageGenTimeoutMs() {
  return Number(process.env.IMAGE_GEN_TIMEOUT_MS ?? 1_800_000);
}

/** COMFYUI_GEN_TIMEOUT (seconds) as written: image generation and RunPod parse it differently. */
export function getComfyUiGenTimeoutSetting() {
  return process.env.COMFYUI_GEN_TIMEOUT;
}

export function getImageGenMaxResponseBytesSetting() {
  return Number(process.env.IMAGE_GEN_MAX_RESPONSE_BYTES);
}

export function getRunPodPollIntervalSetting() {
  return process.env.RUNPOD_POLL_INTERVAL_MS;
}

export function getMediaGenerationConcurrencySetting() {
  return process.env.MARINARA_MEDIA_GENERATION_CONCURRENCY;
}

export function getMediaGenerationWaitTimeoutSetting() {
  return process.env.MARINARA_MEDIA_GENERATION_WAIT_TIMEOUT_MS;
}

/** SPRITE_BACKGROUND_REMOVAL_ENGINE, else BACKGROUND_REMOVAL_ENGINE. */
export function getBackgroundRemovalEngineSetting() {
  return process.env.SPRITE_BACKGROUND_REMOVAL_ENGINE ?? process.env.BACKGROUND_REMOVAL_ENGINE;
}

export function getBackgroundRemoverCommandSetting() {
  return process.env.BACKGROUNDREMOVER_COMMAND?.trim();
}

export function getBackgroundRemoverPythonSetting() {
  return process.env.BACKGROUNDREMOVER_PYTHON?.trim();
}

export function getBackgroundRemoverTimeoutSetting() {
  return process.env.BACKGROUNDREMOVER_TIMEOUT_MS;
}

export function isBackgroundRemoverDisabled() {
  return isEnabledFlag(process.env.BACKGROUNDREMOVER_DISABLED);
}

/** SPRITE_GENERATION_TIMEOUT_MS as written; unset means sprites follow the image timeout. */
export function getSpriteGenerationTimeoutSetting() {
  return process.env.SPRITE_GENERATION_TIMEOUT_MS;
}

export function getSpriteAnimatedFfmpegTimeoutMs() {
  return Number(process.env.SPRITE_ANIMATED_FFMPEG_TIMEOUT_MS ?? 180_000);
}

/** FFMPEG_PATH, else FFMPEG_COMMAND, trimmed. */
export function getFfmpegCommandSetting() {
  return process.env.FFMPEG_PATH?.trim() || process.env.FFMPEG_COMMAND?.trim();
}

export function getVideoGenTimeoutMs() {
  return Number(process.env.VIDEO_GEN_TIMEOUT_MS ?? 1_800_000);
}

export function getVideoGenMaxResponseBytes() {
  return Number(process.env.VIDEO_GEN_MAX_RESPONSE_BYTES ?? 160 * 1024 * 1024);
}

export function getVideoReferencePublicBaseUrl() {
  return process.env.VIDEO_REFERENCE_PUBLIC_BASE_URL?.trim();
}

export function getToApisPollIntervalMs() {
  const interval = Number(process.env.TOAPIS_POLL_INTERVAL_MS || 5000);
  return Number.isFinite(interval) && interval > 0 ? interval : 5000;
}

export function getProfileExportJsonLimitSetting() {
  return Number(process.env.PROFILE_EXPORT_JSON_LIMIT_BYTES);
}

export function getProfileImportJsonLimitSetting() {
  return Number(process.env.PROFILE_IMPORT_JSON_LIMIT_BYTES);
}

export function getMarinaraNoticesUrlSetting() {
  return process.env.MARINARA_NOTICES_URL?.trim();
}

/** The iPhone app reads the official catalog whatever address is set (#11634). */
export function getAgentCatalogUrlSetting() {
  return getOfficialPackagesKey() === null ? process.env.MARINARA_AGENT_CATALOG_URL : undefined;
}

export function getDocsI18nBaseUrlSetting() {
  return process.env.DOCS_I18N_BASE_URL?.trim();
}

export function getEnvWatchSetting() {
  return process.env.MARINARA_ENV_WATCH;
}

export function getAndroidSecretSetting() {
  return process.env.MARINARA_ANDROID_SECRET?.trim();
}

export function getDecisionCudaDeviceSetting() {
  return process.env.MARINARA_DECISION_CUDA_DEVICE?.trim();
}

export function getSharedGpuHostsSetting() {
  return process.env.MARINARA_SHARED_GPU_HOSTS ?? "";
}

/** MODEL_CATALOG_REFRESH is exactly "false". */
export function isModelCatalogRefreshDisabled() {
  return process.env.MODEL_CATALOG_REFRESH === "false";
}

/** The wake-lock outcome the Termux launcher exports, or null. */
export function getWakeLockStatus() {
  return process.env.MARINARA_WAKE_LOCK_STATUS || null;
}

/** The process id of the launcher that starts a new server on exit code 75, as the launcher exports it. Read per call. */
export function getRestartSupervisorSetting() {
  return process.env.MARINARA_RESTART_SUPERVISOR;
}

/**
 * MARINARA_STOP_WITH_PARENT is exactly "true": the parent that started this server with an IPC channel (the desktop
 * app, desktop/main.mjs) asks it to stop when that channel closes.
 */
export function isStopWithParentEnabled() {
  return process.env.MARINARA_STOP_WITH_PARENT === "true";
}

/** MARINARA_GIT_COMMIT, else GitHub Actions' GITHUB_SHA. */
export function getBuildCommitSetting() {
  return process.env.MARINARA_GIT_COMMIT ?? process.env.GITHUB_SHA;
}

/** MARINARA_GIT_BRANCH, else GitHub Actions' GITHUB_REF_NAME. */
export function getBuildBranchSetting() {
  return process.env.MARINARA_GIT_BRANCH ?? process.env.GITHUB_REF_NAME;
}

export function isImageLocalUrlsEnabled() {
  return isEnabledFlag(process.env.IMAGE_LOCAL_URLS_ENABLED);
}

export function isTtsLocalUrlsEnabled() {
  return isEnabledFlag(process.env.TTS_LOCAL_URLS_ENABLED);
}

export function isSttLocalUrlsEnabled() {
  return isEnabledFlag(process.env.STT_LOCAL_URLS_ENABLED);
}

export function isDeeplxLocalUrlsEnabled() {
  return isEnabledFlag(process.env.DEEPLX_LOCAL_URLS_ENABLED);
}

export function isWebhookLocalUrlsEnabled() {
  return isEnabledFlag(process.env.WEBHOOK_LOCAL_URLS_ENABLED);
}

export function isCustomToolScriptEnabled() {
  return isEnabledFlag(process.env.CUSTOM_TOOL_SCRIPT_ENABLED);
}

/** Says that script tools are off. A phone's own Engine has a switch in Settings where a computer has a line in its .env. */
export function customToolScriptsOffMessage(onComputer: string) {
  return savePhoneSwitches
    ? "Script custom tools are off. Turn on Run custom script tools in Settings, under Advanced, only for trusted isolated script tools."
    : onComputer;
}

/** Overworld games (setting kits and generated worlds) are not ready for everyone yet: off unless set. */
export function isOverworldGamesEnabled() {
  return isEnabledFlag(process.env.MARINARA_OVERWORLD_GAMES);
}

export function isCustomAgentRepositoriesEnabled() {
  return isEnabledFlag(process.env.ENABLE_CUSTOM_AGENT_REPOS);
}

export function isExternalExtensionsEnvEnabled() {
  return isEnabledFlag(process.env.ENABLE_EXTERNAL_EXTENSIONS);
}

export function isSidecarRuntimeInstallEnabled() {
  return isEnabledFlag(process.env.SIDECAR_RUNTIME_INSTALL_ENABLED);
}

/** Either variable on: the local model's automatic runtime choice prefers the system llama.cpp. */
export function isSidecarSystemLlamaPreferred() {
  return (
    isEnabledFlag(process.env.MARINARA_SIDECAR_USE_SYSTEM_LLAMA) ||
    isEnabledFlag(process.env.MARINARA_SIDECAR_USE_SYSTEM_LLAMA_SERVER)
  );
}

export function isHapticsRemoteAllowed() {
  return isEnabledFlag(process.env.HAPTICS_ALLOW_REMOTE);
}

export function getIntifaceUrl() {
  return normalizeEnvValue(process.env.INTIFACE_URL) ?? "ws://127.0.0.1:12345";
}

export function getImportAllowedRoots() {
  return parseCsv(process.env.IMPORT_ALLOWED_ROOTS).map(resolveFromRepoRoot);
}

export function getEncryptionKeyOverride() {
  return normalizeEnvValue(process.env.ENCRYPTION_KEY);
}

export function getSpotifyRedirectUriOverride() {
  return normalizeEnvValue(process.env.SPOTIFY_REDIRECT_URI);
}

function getLoopbackFallbackRedirectUri() {
  return `http://127.0.0.1:${getPort()}/api/spotify/callback`;
}

function stripPort(host: string) {
  return host.replace(/:\d+$/, "").replace(/^\[|\]$/g, "");
}

function isLoopbackHost(host: string) {
  const hostname = stripPort(host);
  return hostname === "127.0.0.1" || hostname === "::1";
}

function firstHeaderValue(value: string | string[] | undefined): string | null {
  if (!value) return null;
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return null;
  const first = raw.split(",")[0]?.trim();
  return first ? first : null;
}

type RedirectUriRequest = {
  protocol?: string;
  hostname?: string;
  headers: Record<string, string | string[] | undefined>;
};

export function buildSpotifyRedirectUri(req: RedirectUriRequest): string {
  const override = getSpotifyRedirectUriOverride();
  if (override) return override;

  const protocol = (req.protocol ?? "http").toLowerCase();
  const hostHeader = firstHeaderValue(req.headers["host"]);
  const hostname = req.hostname ?? (hostHeader ? stripPort(hostHeader) : null);

  if (!hostname) return getLoopbackFallbackRedirectUri();
  const host = hostHeader ?? hostname;

  if (protocol === "https") return `https://${host}/api/spotify/callback`;
  if (protocol === "http" && isLoopbackHost(host)) return `http://${host}/api/spotify/callback`;
  return getLoopbackFallbackRedirectUri();
}

/**
 * Cross-origin browser frontends. None by default: Marinara's own pages are same-origin, and so is the
 * Vite dev server, which proxies /api. A default origin would let any program that serves a page on it
 * read replies with the browser's Marinara session.
 */
export function getCorsConfig(): { origin: string | string[]; credentials: boolean } {
  const origins = (normalizeEnvValue(process.env.CORS_ORIGINS) ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (origins.includes("*")) {
    return {
      origin: "*",
      credentials: false,
    };
  }

  return {
    origin: origins.length === 1 ? origins[0]! : origins,
    credentials: true,
  };
}

export function isAutoCreateDefaultConnectionDisabled(value = process.env.AUTO_CREATE_DEFAULT_CONNECTION) {
  return isDisabledFlag(value);
}

export function logStorageDiagnostics(logger: { info(...args: any[]): void } = sharedLogger) {
  logger.info("[storage] DATA_DIR=%s", getDataDir());
  logger.info("[storage] FILE_STORAGE_DIR=%s", getFileStorageDir());
}

export function getRequestTimeoutSettings(): RequestTimeoutSettings {
  return Object.fromEntries(
    Object.entries(REQUEST_TIMEOUTS).map(([key, spec]) => {
      const seconds = Number(process.env[spec.env]) / spec.unit;
      return [
        key,
        Number.isInteger(seconds) && seconds >= 10 && seconds <= spec.maxSeconds ? seconds : spec.defaultSeconds,
      ];
    }),
  ) as RequestTimeoutSettings;
}
