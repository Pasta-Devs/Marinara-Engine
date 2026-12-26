// Every answer config/runtime-config.ts and platform/env.ts give, read the same way from a computer's modules and from
// the phone build's (#11270), so web-core-host-facts.regression.ts can compare them. It runs in a child process for the
// computer's side, so it imports nothing.

/** Arguments for the exports that take some. Every other function is called with none. */
const ARGUMENTS: Record<string, unknown[]> = {
  readEnvFlagOverride: ["MULTIPLAYER_ENABLED"],
  readPositiveIntervalEnv: ["MARINARA_TEST_INTERVAL_MS", 1234],
  readPositiveNumberEnv: ["MARINARA_TEST_NUMBER", 7],
  customToolScriptsOffMessage: ["Set it in your .env."],
  buildSpotifyRedirectUri: [{ protocol: "http", hostname: "192.168.1.5", headers: { host: "192.168.1.5:7860" } }],
  logStorageDiagnostics: [{ info() {} }],
  resolveFromRepoRoot: ["data/a.json"],
  resolveFromServerRoot: ["data/a.json"],
  resolvePath: ["data", "a.json"],
};
/** They write a file, on a computer or a phone; web-core-file-features.regression.ts covers them. */
const NOT_READ = new Set(["saveRequestTimeoutSettings", "savePhoneSwitches"]);

export type Reading = { value: unknown } | { threw: string; code?: string };

/** A value as JSON can hold it, with what JSON drops written out. */
function plain(value: unknown): unknown {
  if (value === undefined) return "(undefined)";
  if (typeof value === "function") return `(function ${value.name})`;
  if (value instanceof RegExp) return `(regexp ${String(value)})`;
  if (value instanceof Set) return { set: [...value].map(plain) };
  if (value instanceof Map) return { map: [...value].map(([key, entry]) => [plain(key), plain(entry)]) };
  if (Array.isArray(value)) return value.map(plain);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, plain(entry)]));
  }
  return value;
}

function outcome(run: () => unknown): Reading {
  try {
    return { value: plain(run()) };
  } catch (error) {
    const { name, code } = error as { name: string; code?: string };
    return { threw: name, ...(code ? { code } : {}) };
  }
}

/** Each export's answer, under "<module>.<name>": a constant's value, or what a call returns or throws. */
export function readSettings(modules: Record<string, Record<string, unknown>>): Record<string, Reading> {
  const readings: Record<string, Reading> = {};
  for (const [moduleName, module] of Object.entries(modules)) {
    for (const name of Object.keys(module).sort()) {
      if (NOT_READ.has(name)) continue;
      const exported = module[name];
      readings[`${moduleName}.${name}`] =
        typeof exported === "function"
          ? outcome(() => (exported as (...args: unknown[]) => unknown)(...(ARGUMENTS[name] ?? [])))
          : { value: plain(exported) };
    }
  }
  return readings;
}
