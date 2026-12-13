// Plain parsing of environment values, shared by config/runtime-config.ts and platform/env.ts (#10605). It imports no
// Node built-in, so it stays when a native build supplies its own platform/env.ts.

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
