// Claude (Subscription) — host Claude Code install and model catalog
//
// The Agent SDK ships its own Claude Code build, which only changes when the
// SDK dependency is bumped, so newly released models fail until then. The
// native `claude` install updates itself, so prefer it when it is at least as
// new as the bundled build, and read the model list Claude Code caches for the
// signed-in account instead of relying only on the curated list.
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { access, readdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { promisify } from "node:util";
import { isClaudeSubscriptionInstalledCliEnabled } from "../../../../config/runtime-config.js";
import { logger } from "../../../../lib/logger.js";
import { catalogModels, compareVersions, parseVersion, type ClaudeCatalogModel } from "./model-catalog.js";

export { compareVersions, type ClaudeCatalogModel } from "./model-catalog.js";

export interface ClaudeCodeInstall {
  path: string;
  version: string;
}

const RESOLVE_TTL_MS = 5 * 60_000;

/** Claude Code version bundled with the installed Agent SDK, from its manifest. */
function readBundledClaudeCodeVersion(): string | null {
  try {
    const req = createRequire(import.meta.url);
    const manifest = join(dirname(req.resolve("@anthropic-ai/claude-agent-sdk")), "manifest.json");
    const version = (JSON.parse(readFileSync(manifest, "utf8")) as { version?: unknown }).version;
    return typeof version === "string" && parseVersion(version) ? version : null;
  } catch {
    return null;
  }
}

export const BUNDLED_CLAUDE_CODE_VERSION = readBundledClaudeCodeVersion();

/**
 * Read the @anthropic-ai/claude-agent-sdk version once at module load and
 * cache. Stamped on synthetic JSONL entries as `version`.
 *
 * INTENT: telemetry / forensic stamp only. The "unknown" fallback is
 * intentionally NOT a safety gate — the SDK accepts arbitrary version
 * strings on resume (validated against live sessions), and refusing to
 * resume just because we couldn't read our own package.json would punish
 * users for our packaging glitches. If a future change needs a real safety
 * check ("written by SDK vX, refuse if installed is incompatible"), it
 * should be a separate explicit comparison — not a degradation of this
 * fallback.
 *
 * Assumption: the SDK's `main` entry lives at the package root next to its
 * `package.json` (true for v0.2.x). If a future version moves the entry
 * into a subdir, this falls back cleanly to "unknown".
 */
function detectSdkVersion(): string {
  try {
    const req = createRequire(import.meta.url);
    const mainPath = req.resolve("@anthropic-ai/claude-agent-sdk");
    const pkgPath = join(dirname(mainPath), "package.json");
    const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as { version?: unknown };
    if (typeof pkg.version === "string" && pkg.version.length > 0) return pkg.version;
  } catch {
    // fall through to "unknown"
  }
  return "unknown";
}

export const SDK_VERSION: string = detectSdkVersion();

/** The native installer's location first, then `claude` on PATH. */
function candidatePaths(env: NodeJS.ProcessEnv, home: string): string[] {
  const exe = process.platform === "win32" ? "claude.exe" : "claude";
  const dirs = [join(home, ".local", "bin"), ...(env.PATH ?? "").split(delimiter).filter(Boolean)];
  return [...new Set(dirs.map((dir) => join(dir, exe)))];
}

async function probeVersion(path: string): Promise<string | null> {
  try {
    await access(path);
    const { stdout } = await promisify(execFile)(path, ["--version"], {
      timeout: 5_000,
      killSignal: "SIGKILL",
      maxBuffer: 64 * 1024,
    });
    return parseVersion(stdout)?.join(".") ?? null;
  } catch {
    return null;
  }
}

export async function findClaudeCodeInstall(
  bundledVersion: string | null = BUNDLED_CLAUDE_CODE_VERSION,
  { env = process.env, home = homedir(), probe = probeVersion, platform = process.platform } = {},
): Promise<ClaudeCodeInstall | null> {
  if (!isClaudeSubscriptionInstalledCliEnabled(env.CLAUDE_SUBSCRIPTION_USE_INSTALLED_CLI)) return null;
  // The SDK ships no build for Android (Termux), so any host install beats none there.
  const bundledRuns = platform !== "android";
  // Without the bundled version there is no safe floor, so keep the bundled build.
  if (!bundledVersion && bundledRuns) return null;
  let fallback: ClaudeCodeInstall | null = null;
  for (const path of candidatePaths(env, home)) {
    const version = await probe(path);
    if (!version) continue;
    if (bundledVersion && compareVersions(version, bundledVersion) >= 0) return { path, version };
    // An older host install could lack options this SDK sends; keep looking, then use the bundled build,
    // or on Android the first older install, since there is no bundled build to use.
    if (!bundledRuns) fallback ??= { path, version };
  }
  return fallback;
}

let cachedInstall: { at: number; value: Promise<ClaudeCodeInstall | null> } | null = null;

/** Cached for a few minutes so auto-updates are noticed without probing on every message. */
export function resolveClaudeCodeInstall(): Promise<ClaudeCodeInstall | null> {
  if (!cachedInstall || Date.now() - cachedInstall.at > RESOLVE_TTL_MS) {
    cachedInstall = { at: Date.now(), value: findClaudeCodeInstall() };
  }
  return cachedInstall.value;
}

/** SDK option pointing at the host install, or nothing to keep the bundled build. */
export async function claudeCodeExecutableOption(): Promise<{ pathToClaudeCodeExecutable?: string }> {
  const install = await resolveClaudeCodeInstall();
  // Shorten the home directory so debug logs don't carry the username.
  logger.debug(
    "[claude-subscription] Claude Code executable: %s",
    install
      ? `${install.path.replace(homedir(), "~")} (${install.version})`
      : `bundled (${BUNDLED_CLAUDE_CODE_VERSION ?? "unknown"})`,
  );
  return install ? { pathToClaudeCodeExecutable: install.path } : {};
}

/**
 * Models from Claude Code's cached catalog for the signed-in organization,
 * limited to those the Claude Code build in use can run. Empty when Claude Code
 * has not cached a catalog yet.
 */
export async function readClaudeCodeModelCatalog(
  cliVersion: string | null,
  { env = process.env, home = homedir() } = {},
): Promise<ClaudeCatalogModel[]> {
  const configDir = env.CLAUDE_CONFIG_DIR || join(home, ".claude");
  const accountFile = env.CLAUDE_CONFIG_DIR ? join(configDir, ".claude.json") : join(home, ".claude.json");
  try {
    const account = JSON.parse(await readFile(accountFile, "utf8")) as {
      oauthAccount?: { organizationUuid?: unknown };
    };
    const org = account.oauthAccount?.organizationUuid;
    // Never mix in a catalog cached for another account on the same host.
    if (typeof org !== "string" || !org) return [];
    const catalogDir = join(configDir, "cache", "model-catalog");
    const names = (await readdir(catalogDir)).filter((name) => name.startsWith(`${org}-`) && name.endsWith("-cc.json"));
    let newest: { fetchedAt: number; models: unknown[] } | null = null;
    for (const name of names) {
      try {
        const cache = JSON.parse(await readFile(join(catalogDir, name), "utf8"));
        const models = cache?.catalog?.surface === "cc" ? cache.catalog.config?.models : null;
        const fetchedAt = Number(cache?.fetchedAt) || 0;
        if (Array.isArray(models) && (!newest || fetchedAt > newest.fetchedAt)) newest = { fetchedAt, models };
      } catch {
        // A partially written cache file; try the others.
      }
    }
    return catalogModels(newest?.models ?? [], cliVersion);
  } catch {
    return [];
  }
}
