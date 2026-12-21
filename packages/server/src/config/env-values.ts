// Plain parsing of environment values, shared by config/runtime-config.ts and platform/env.ts (#10605). It also reads the
// settings of files that cannot import runtime-config.ts because runtime-config.ts imports them, such as the logger's
// redaction, or that read a setting when they load without loading .env, such as the rate limiter. It imports nothing,
// so it stays when a native build supplies its own platform/env.ts.

/**
 * Node interprets an explicitly empty TZ as Etc/Unknown (UTC), which is not
 * equivalent to leaving TZ unset. Treat whitespace-only values as absent so
 * schedules continue to inherit the host timezone.
 */
export function normalizeRuntimeTimezoneEnv(env: NodeJS.ProcessEnv = process.env): boolean {
  if (!("TZ" in env) || env.TZ?.trim()) return false;
  delete env.TZ;
  return true;
}

export function normalizeEnvValue(value: string | undefined | null) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export function isDisabledFlag(value: string | undefined | null) {
  return ["0", "false", "no", "off"].includes((value ?? "").trim().toLowerCase());
}

export function isEnabledFlag(value: string | undefined | null) {
  return ["1", "true", "yes", "on"].includes((value ?? "").trim().toLowerCase());
}

export function isDockerRuntime() {
  return (
    isEnabledFlag(process.env.MARINARA_DOCKER) ||
    normalizeEnvValue(process.env.MARINARA_DOCKER_USER) !== null ||
    normalizeEnvValue(process.env.MARINARA_DOCKER_GROUP) !== null
  );
}

/** Whether the log keeps inline media whole (`LOG_INLINE_MEDIA=full`). Read per line, so a .env reload applies. */
export function isFullInlineMediaLogging() {
  return process.env.LOG_INLINE_MEDIA?.trim().toLowerCase() === "full";
}

/** MARINARA_E2E_DISABLE_RATE_LIMIT is exactly "true": the browser tests turn the rate limiter off. */
export function isE2ERateLimitDisabledSetting() {
  return process.env.MARINARA_E2E_DISABLE_RATE_LIMIT === "true";
}

/** The packaged desktop app started the server: its shell (desktop/main.mjs) sets MARINARA_PACKAGED_APP to "true". */
export function isPackagedDesktopApp() {
  return process.env.MARINARA_PACKAGED_APP === "true";
}
