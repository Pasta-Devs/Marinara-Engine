// Claude (Subscription) — which Claude Code runs, and the model catalog
//
// The Agent SDK ships its own Claude Code build, which only changes when the
// SDK dependency is bumped, so newly released models fail until then. The
// native `claude` install updates itself, so prefer it when it is at least as
// new as the bundled build, and read the model list Claude Code caches for the
// signed-in account instead of relying only on the curated list. An install
// without the bundled build (the packaged desktop app, #11270) downloads the
// same build the first time a person tests or uses the connection.
import type { ClaudeCodeStatus, SidecarDownloadProgress } from "@marinara-engine/shared";
import { delimiter, join } from "../../../../platform/host-path.js";
import {
  isClaudeSubscriptionDownloadEnabled,
  isClaudeSubscriptionInstalledCliEnabled,
} from "../../../../config/runtime-config.js";
import { logger } from "../../../../lib/logger.js";
import { createAsyncContext } from "../../../../platform/async-context.js";
import { linkCapabilityNativeDependencies } from "../../../../platform/capability-native-dependencies.service.js";
import {
  bundledClaudeCodeExecutable,
  readAgentSdkPackageFile,
  readCommandVersionOutput,
} from "../../../../platform/claude-code-cli.js";
import {
  claudeCodeBuild,
  downloadClaudeCodeBuild,
  downloadedClaudeCode,
  type ClaudeCodeBuild,
} from "../../../../platform/claude-code-download.js";
import { dataPath } from "../../../../platform/data-layout.js";
import { listFolder, readTextFile } from "../../../../platform/files.js";
import { homeDirectory } from "../../../../platform/host-machine.js";
import { DATA_DIR } from "../../../../utils/data-dir.js";
import { catalogModels, compareVersions, parseVersion, type ClaudeCatalogModel } from "./model-catalog.js";

export { compareVersions } from "./model-catalog.js";

export interface ClaudeCodeInstall {
  path: string;
  version: string;
}

const RESOLVE_TTL_MS = 5 * 60_000;

/** Claude Code version bundled with the installed Agent SDK, from its manifest. */
function readBundledClaudeCodeVersion(): string | null {
  try {
    const version = (readAgentSdkPackageFile("manifest.json") as { version?: unknown }).version;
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
    const pkg = readAgentSdkPackageFile("package.json") as { version?: unknown };
    if (typeof pkg.version === "string" && pkg.version.length > 0) return pkg.version;
  } catch {
    // fall through to "unknown"
  }
  return "unknown";
}

export const SDK_VERSION: string = detectSdkVersion();

/**
 * The native installer's location first, then `claude` on PATH. On macOS and Linux, then the folders other installers
 * put it in, since an app started from the Dock or a desktop menu gets a short PATH without them: Homebrew's
 * prefixes, npm's per-user prefix, Volta and Bun. Windows apps get the person's full PATH.
 */
function candidatePaths(env: NodeJS.ProcessEnv, home: string, platform: string): string[] {
  const exe = process.platform === "win32" ? "claude.exe" : "claude";
  const dirs = [join(home, ".local", "bin"), ...(env.PATH ?? "").split(delimiter).filter(Boolean)];
  if (platform === "darwin" || platform === "linux") {
    dirs.push(
      "/opt/homebrew/bin",
      "/usr/local/bin",
      "/home/linuxbrew/.linuxbrew/bin",
      join(home, ".npm-global", "bin"),
      join(env.VOLTA_HOME || join(home, ".volta"), "bin"),
      join(env.BUN_INSTALL || join(home, ".bun"), "bin"),
    );
  }
  return [...new Set(dirs.map((dir) => join(dir, exe)))];
}

async function probeVersion(path: string): Promise<string | null> {
  try {
    return parseVersion(await readCommandVersionOutput(path))?.join(".") ?? null;
  } catch {
    return null;
  }
}

export async function findClaudeCodeInstall(
  bundledVersion: string | null = BUNDLED_CLAUDE_CODE_VERSION,
  { env = process.env, home = homeDirectory(), probe = probeVersion, platform = process.platform } = {},
): Promise<ClaudeCodeInstall | null> {
  if (!isClaudeSubscriptionInstalledCliEnabled(env.CLAUDE_SUBSCRIPTION_USE_INSTALLED_CLI)) return null;
  // The SDK ships no build for Android (Termux), so any host install beats none there.
  const bundledRuns = platform !== "android";
  // Without the bundled version there is no safe floor, so keep the bundled build.
  if (!bundledVersion && bundledRuns) return null;
  let fallback: ClaudeCodeInstall | null = null;
  for (const path of candidatePaths(env, home, platform)) {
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

const personAction = createAsyncContext<true>();

/**
 * Runs `work` as a person's own action on a Claude (Subscription) connection: a test, or a message they sent. Only
 * such an action may download Claude Code. Start-up and background work, such as the usage meter, never do.
 */
export function asPersonAction<T>(work: () => T): T {
  return personAction.run(true, work);
}

/** Runs `work`, started by a person's action but outliving it, as background work that never downloads. */
export function outsidePersonAction<T>(work: () => T): T {
  return personAction.exit(work);
}

const INSTALL_IT = "install Claude Code yourself (npm i -g @anthropic-ai/claude-code)";
const DOWNLOAD_OFF = `Claude Code is not on this computer, and CLAUDE_SUBSCRIPTION_DOWNLOAD_CLI=false stops Marinara from downloading it. Please ${INSTALL_IT}.`;

/** Where the Claude Code to run can come from. The regression replaces each one. */
export interface ClaudeCodeSources {
  /** Whether this install carries the SDK's own build for this system (checkouts and Docker do). */
  carries: () => boolean;
  /** The computer's own Claude Code, when it may be used and is new enough. */
  findInstall: () => Promise<ClaudeCodeInstall | null>;
  /** The package to download for this system, or why there is none. */
  build: () => ClaudeCodeBuild | string;
  /** The program of a build downloaded earlier, or null. */
  downloaded: (build: ClaudeCodeBuild) => string | null;
  /** Downloads the build and returns its program. */
  download: (build: ClaudeCodeBuild, onProgress: (progress: SidecarDownloadProgress) => void) => Promise<string>;
  downloadEnabled: () => boolean;
  /** Runs after a download, before anyone uses the new build. */
  onDownloaded?: () => Promise<void>;
  /** Drops a cached `findInstall` answer, so the next one looks again. */
  forgetInstall?: () => void;
  platform?: string;
}

/**
 * Picks the Claude Code to run. An install that carries the SDK's build behaves as before: the computer's own Claude
 * Code when it is at least as new, otherwise the bundled one. Without the bundled build: the computer's own when new
 * enough, then a build downloaded earlier, then a download, which only a person's action starts. Android has no build
 * to download and keeps its old behaviour.
 */
export function createClaudeCodeResolver(sources: ClaudeCodeSources) {
  const platform = sources.platform ?? process.platform;
  let inFlight: Promise<string> | null = null;
  let progress = { downloaded: 0, total: 0 };
  let failure: string | null = null;

  /** One download at a time; a second caller gets the first one's promise. */
  function start(build: ClaudeCodeBuild): Promise<string> {
    if (inFlight) return inFlight;
    failure = null;
    progress = { downloaded: 0, total: 0 };
    logger.info("[claude-subscription] Downloading Claude Code (%s@%s)", build.name, build.version);
    inFlight = sources
      .download(build, (update) => {
        progress = { downloaded: update.downloaded, total: update.total };
      })
      .then(
        async (program) => {
          logger.info("[claude-subscription] Claude Code %s@%s is ready", build.name, build.version);
          await sources.onDownloaded?.().catch((error: unknown) => {
            logger.warn(error, "[claude-subscription] Could not link the downloaded Claude Code for packages");
          });
          return program;
        },
        (error: unknown) => {
          failure = error instanceof Error ? error.message : String(error);
          logger.warn(error, "[claude-subscription] Claude Code download failed");
          throw new Error(`Marinara could not download Claude Code (${failure}). Try again, or ${INSTALL_IT}.`);
        },
      )
      .finally(() => {
        inFlight = null;
      });
    return inFlight;
  }

  /** The computer's own Claude Code, looked for afresh, so one installed by hand after a failed download is found. */
  async function lookAgain(): Promise<ClaudeCodeInstall | null> {
    sources.forgetInstall?.();
    return sources.findInstall();
  }

  /** The downloaded build's program; a person's action downloads it first when it is not here. */
  async function downloadedProgram(): Promise<string> {
    const build = sources.build();
    if (typeof build === "string") throw new Error(`${build} Please ${INSTALL_IT}.`);
    const program = sources.downloaded(build);
    if (program) return program;
    if (!sources.downloadEnabled()) throw new Error(DOWNLOAD_OFF);
    if (personAction.getStore()) {
      if (inFlight) return inFlight;
      const install = await lookAgain();
      if (install) return install.path;
      // Another caller may have finished the download while this one looked; start() joins one still running.
      return sources.downloaded(build) ?? start(build);
    }
    throw new Error(
      inFlight
        ? "Marinara is still downloading Claude Code. Try again when it finishes."
        : `Claude Code is not on this computer yet. Test this connection under Connections and Marinara downloads it, or ${INSTALL_IT}.`,
    );
  }

  return {
    /** SDK option pointing at the Claude Code to run, or nothing for the build this install carries. */
    async executableOption(): Promise<{ pathToClaudeCodeExecutable?: string }> {
      const install = await sources.findInstall();
      if (install) return { pathToClaudeCodeExecutable: install.path };
      if (sources.carries() || platform === "android") return {};
      return { pathToClaudeCodeExecutable: await downloadedProgram() };
    },

    async status(): Promise<ClaudeCodeStatus> {
      const none = { sizeBytes: null, downloadedBytes: 0, totalBytes: 0, error: null };
      if (sources.carries() || (await sources.findInstall())) return { ...none, state: "ready" };
      const build = sources.build();
      if (typeof build === "string") return { ...none, state: "unavailable", error: build };
      const sized = { ...none, sizeBytes: build.sizeBytes };
      if (inFlight) {
        return { ...sized, state: "downloading", downloadedBytes: progress.downloaded, totalBytes: progress.total };
      }
      if (sources.downloaded(build)) return { ...sized, state: "ready" };
      if (failure) return { ...sized, state: "failed", error: failure };
      if (!sources.downloadEnabled()) return { ...sized, state: "unavailable", error: DOWNLOAD_OFF };
      return { ...sized, state: "missing" };
    },

    /** Try again in the connection editor: looks for Claude Code again, then starts the download. */
    async retry(): Promise<void> {
      if (inFlight) return;
      if (await lookAgain()) {
        failure = null;
        return;
      }
      const build = sources.build();
      if (typeof build === "string" || sources.downloaded(build) || !sources.downloadEnabled()) return;
      start(build).catch(() => undefined);
    },
  };
}

let carries: boolean | undefined;

const resolver = createClaudeCodeResolver({
  carries: () => (carries ??= bundledClaudeCodeExecutable() !== null),
  findInstall: resolveClaudeCodeInstall,
  build: () => claudeCodeBuild(),
  downloaded: (build) => downloadedClaudeCode(build),
  download: (build, onProgress) => downloadClaudeCodeBuild(build, { onProgress }),
  downloadEnabled: () => isClaudeSubscriptionDownloadEnabled(),
  // Package code that bundles the SDK finds the platform package beside its runtime copies.
  onDownloaded: () => linkCapabilityNativeDependencies(dataPath(DATA_DIR, "capabilityRuntimeSnapshots")),
  forgetInstall: () => {
    cachedInstall = null;
  },
});

/** Whether Claude (Subscription) has a Claude Code to run here, for the connection editor. */
export const claudeCodeStatus = () => resolver.status();

/** The connection editor's Try again. */
export const retryClaudeCodeDownload = () => resolver.retry();

/** SDK option pointing at the Claude Code to run, or nothing to keep the bundled build. */
export async function claudeCodeExecutableOption(): Promise<{ pathToClaudeCodeExecutable?: string }> {
  const option = await resolver.executableOption();
  // Shorten the home directory so debug logs don't carry the username.
  logger.debug(
    "[claude-subscription] Claude Code executable: %s",
    option.pathToClaudeCodeExecutable?.replace(homeDirectory(), "~") ??
      `bundled (${BUNDLED_CLAUDE_CODE_VERSION ?? "unknown"})`,
  );
  return option;
}

/**
 * Models from Claude Code's cached catalog for the signed-in organization,
 * limited to those the Claude Code build in use can run. Empty when Claude Code
 * has not cached a catalog yet.
 */
export async function readClaudeCodeModelCatalog(
  cliVersion: string | null,
  { env = process.env, home = homeDirectory() } = {},
): Promise<ClaudeCatalogModel[]> {
  const configDir = env.CLAUDE_CONFIG_DIR || join(home, ".claude");
  const accountFile = env.CLAUDE_CONFIG_DIR ? join(configDir, ".claude.json") : join(home, ".claude.json");
  try {
    const account = JSON.parse(await readTextFile(accountFile)) as {
      oauthAccount?: { organizationUuid?: unknown };
    };
    const org = account.oauthAccount?.organizationUuid;
    // Never mix in a catalog cached for another account on the same host.
    if (typeof org !== "string" || !org) return [];
    const catalogDir = join(configDir, "cache", "model-catalog");
    const names = (await listFolder(catalogDir)).filter(
      (name) => name.startsWith(`${org}-`) && name.endsWith("-cc.json"),
    );
    let newest: { fetchedAt: number; models: unknown[] } | null = null;
    for (const name of names) {
      try {
        const cache = JSON.parse(await readTextFile(join(catalogDir, name)));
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
