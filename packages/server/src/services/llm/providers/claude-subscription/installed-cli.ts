// Claude (Subscription) — which Claude Code runs, and the model catalog
//
// The Agent SDK ships its own Claude Code build, which only changes when the
// SDK dependency is bumped, so newly released models fail until then. The
// native `claude` install updates itself, so prefer it when it is at least as
// new as the bundled build, and read the model list Claude Code caches for the
// signed-in account instead of relying only on the curated list. An install
// without the bundled build (the packaged desktop app, #11270) downloads the
// same build the first time a person tests or uses the connection. The desktop
// app also signs in to Claude with that Claude Code from the connection window.
import type { ClaudeCodeStatus, ClaudeSignInStatus, SidecarDownloadProgress } from "@marinara-engine/shared";
import { delimiter, join } from "../../../../platform/host-path.js";
import {
  isClaudeSubscriptionDownloadEnabled,
  isClaudeSubscriptionInstalledCliEnabled,
  isPackagedDesktopApp,
} from "../../../../config/runtime-config.js";
import { logger } from "../../../../lib/logger.js";
import { createAsyncContext } from "../../../../platform/async-context.js";
import { linkCapabilityNativeDependencies } from "../../../../platform/capability-native-dependencies.service.js";
import {
  bundledClaudeCodeExecutable,
  readAgentSdkPackageFile,
  readCommandVersionOutput,
  runClaudeCodeCommand,
  type ClaudeCodeCommand,
} from "../../../../platform/claude-code-cli.js";
import {
  claudeCodeBuild,
  downloadClaudeCodeBuild,
  downloadedClaudeCode,
  type ClaudeCodeBuild,
} from "../../../../platform/claude-code-download.js";
import { dataPath } from "../../../../platform/data-layout.js";
import { listFolder, pathExists, readTextFile } from "../../../../platform/files.js";
import { homeDirectory } from "../../../../platform/host-machine.js";
import { getHostCapabilities } from "../../../../platform/host.js";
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

const exe = process.platform === "win32" ? "claude.exe" : "claude";

/**
 * The native installer's location first, then `claude` on PATH. On macOS and Linux, then the folders other installers
 * put it in, since an app started from the Dock or a desktop menu gets a short PATH without them: Homebrew's
 * prefixes, npm's per-user prefix, Volta and Bun. The packaged desktop app, which would download a Claude Code instead,
 * looks in versionManagerPaths too. Windows apps get the person's full PATH.
 */
async function* candidatePaths(
  env: NodeJS.ProcessEnv,
  home: string,
  platform: string,
  packagedApp: boolean,
): AsyncGenerator<string> {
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
  const paths = new Set(dirs.map((dir) => join(dir, exe)));
  yield* paths;
  if (!packagedApp || (platform !== "darwin" && platform !== "linux")) return;
  for await (const path of versionManagerPaths(env, home, platform)) {
    if (!paths.has(path) && pathExists(path)) yield path;
  }
}

/**
 * Where npm puts `claude` under a Node version manager, for each Node version, newest first: nvm, fnm and asdf, each in
 * the folder its own variable names or else its default ones. Then pnpm's global folder. A manager that is not there
 * costs one look at a missing folder.
 *
 * What npm and pnpm install has been a native program since Claude Code 2.1.113, below any version this SDK takes, so
 * a find runs without the Node it was installed under. From pnpm it is the program itself in the global folder (`v11`
 * holds a folder for each install of pnpm 11 and 12, `5` is the one of pnpm 10 and older), not the script beside it
 * for the command line: up to pnpm 11.0 that one starts the program and waits, so stopping it would leave the program
 * running.
 */
async function* versionManagerPaths(env: NodeJS.ProcessEnv, home: string, platform: string): AsyncGenerator<string> {
  const dataHome = env.XDG_DATA_HOME || join(home, ".local", "share");
  const nvm = env.NVM_DIR
    ? [env.NVM_DIR]
    : [...(env.XDG_CONFIG_HOME ? [join(env.XDG_CONFIG_HOME, "nvm")] : []), join(home, ".nvm")];
  const fnm = env.FNM_DIR
    ? [env.FNM_DIR]
    : [
        join(dataHome, "fnm"),
        join(home, ".fnm"),
        ...(platform === "darwin" ? [join(home, "Library", "Application Support", "fnm")] : []),
      ];
  const managers = [
    ...nvm.map((root) => ({ versions: join(root, "versions", "node"), bin: ["bin"] })),
    ...fnm.map((root) => ({ versions: join(root, "node-versions"), bin: ["installation", "bin"] })),
    { versions: join(env.ASDF_DATA_DIR || join(home, ".asdf"), "installs", "nodejs"), bin: ["bin"] },
  ];
  for (const { versions, bin } of managers) {
    const names = await listFolder(versions).catch(() => []);
    for (const name of names.filter(parseVersion).sort((a, b) => compareVersions(b, a))) {
      yield join(versions, name, ...bin, exe);
    }
  }
  const pnpm =
    env.PNPM_HOME ||
    (platform === "darwin" && !env.XDG_DATA_HOME ? join(home, "Library", "pnpm") : join(dataHome, "pnpm"));
  const program = ["node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe"];
  const installs = await listFolder(join(pnpm, "global", "v11")).catch(() => []);
  for (const install of installs) yield join(pnpm, "global", "v11", install, ...program);
  yield join(pnpm, "global", "5", ...program);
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
  {
    env = process.env,
    home = homeDirectory(),
    probe = probeVersion,
    platform = process.platform,
    packagedApp = isPackagedDesktopApp(),
  } = {},
): Promise<ClaudeCodeInstall | null> {
  if (!isClaudeSubscriptionInstalledCliEnabled(env.CLAUDE_SUBSCRIPTION_USE_INSTALLED_CLI)) return null;
  // The SDK ships no build for Android (Termux), so any host install beats none there.
  const bundledRuns = platform !== "android";
  // Without the bundled version there is no safe floor, so keep the bundled build.
  if (!bundledVersion && bundledRuns) return null;
  let fallback: ClaudeCodeInstall | null = null;
  for await (const path of candidatePaths(env, home, platform, packagedApp)) {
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

const SIGN_IN_TIME_LIMIT_MS = 10 * 60_000;
const ACCOUNT_CACHE_MS = 30_000;
const STATUS_TIME_LIMIT_MS = 15_000;
const SHUTDOWN_WAIT_MS = 2_000;
const START_FAILED = "Marinara could not start Claude Code to sign in.";

/** Where a sign-in gets its Claude Code and how it runs it. The regression replaces both. */
export interface ClaudeSignInSources {
  /** The Claude Code the chat runs. A call made as a person's action downloads it first when it is not here. */
  program: () => Promise<string>;
  /** Runs Claude Code without a terminal. */
  run: typeof runClaudeCodeCommand;
  /** How long the sign-in waits for the browser. */
  timeLimitMs?: number;
  /** How long a signed-in answer is reused. */
  cacheMs?: number;
}

type ClaudeAccount = ClaudeSignInStatus["account"];

/** A sign-in failure whose message may be shown: Marinara's own words, or Claude Code's with the addresses removed. */
class SignInFailure extends Error {}

/**
 * Claude Code's reason for a failed sign-in, safe to show: without any word that holds an address, a query, an email,
 * a path or a terminal code, and without long tokens such as one-time codes. Its last 300 characters.
 */
export function safeSignInReason(stderr: string): string {
  const text = stderr
    .split(/\s+/u)
    .filter(
      (word) =>
        word &&
        !/[/\\?=@]/u.test(word) &&
        !/[\w+.~%-]{20,}/u.test(word) &&
        ![...word].some((char) => char.charCodeAt(0) < 32),
    )
    .join(" ");
  return text.length > 300 ? `…${text.slice(-300)}` : text;
}

/** `loggedIn` from `claude auth status --json`, the only field read; the rest (the account's email and organization) is dropped. */
function readLoggedIn(stdout: string): ClaudeAccount {
  try {
    const loggedIn: unknown = (JSON.parse(stdout) as { loggedIn?: unknown } | null)?.loggedIn;
    return loggedIn === true ? "signed_in" : loggedIn === false ? "signed_out" : "unknown";
  } catch {
    return "unknown";
  }
}

/**
 * Signing in to Claude from the connection window (#11270): `claude auth login` of the Claude Code the chat runs, which
 * opens the browser itself and waits for its answer. One at a time; a second start joins the first. Whether Claude Code
 * has a login is asked only when the window asks, kept for a short while, and dropped when a sign-in ends.
 */
export function createClaudeSignIn(sources: ClaudeSignInSources) {
  const timeLimitMs = sources.timeLimitMs ?? SIGN_IN_TIME_LIMIT_MS;
  const cacheMs = sources.cacheMs ?? ACCOUNT_CACHE_MS;
  type Run = { state: "starting" | "waiting"; cancelled: boolean; command?: ClaudeCodeCommand };
  let current: Run | null = null;
  let failure: string | null = null;
  let account: { at: number; value: Promise<ClaudeAccount> } | null = null;
  let lastAccount: ClaudeAccount = "unknown";
  /** Settles once every cancelled sign-in's Claude Code has exited; the next login waits for it. */
  let stopping: Promise<unknown> = Promise.resolve();

  /** Asks Claude Code whether it has a login. Never throws. A sign-in's own check is the run's command, for Cancel. */
  async function check(program: string, run?: Run): Promise<ClaudeAccount> {
    if (run?.cancelled) return "unknown";
    let command: ClaudeCodeCommand;
    try {
      command = sources.run(program, ["auth", "status", "--json"], { readStdout: true });
    } catch {
      return "unknown";
    }
    if (run) run.command = command;
    const timer = setTimeout(() => command.stop(), STATUS_TIME_LIMIT_MS);
    try {
      return readLoggedIn((await command.ended).stdout);
    } catch {
      return "unknown";
    } finally {
      clearTimeout(timer);
    }
  }

  function readAccount(): Promise<ClaudeAccount> {
    if (!account || Date.now() - account.at > cacheMs) {
      // Without a person's action the program is not downloaded: no Claude Code yet reads as unknown.
      const value: Promise<ClaudeAccount> = sources
        .program()
        .then(check, () => "unknown" as const)
        .then((answer) => {
          // A read that a sign-in dropped from the cache says nothing about that sign-in.
          if (account?.value === value) lastAccount = answer;
          return answer;
        });
      account = { at: Date.now(), value };
    }
    return account.value;
  }

  async function signIn(run: Run): Promise<void> {
    // The resolver's errors (download failed or turned off) are Marinara's own words.
    const program = await sources.program();
    if (run.cancelled) return;
    // Someone may have signed in another way meanwhile.
    if ((await check(program, run)) === "signed_in" || run.cancelled) return;
    // A cancelled sign-in's Claude Code may still be exiting.
    await stopping;
    if (run.cancelled) return;
    let command: ClaudeCodeCommand;
    try {
      command = sources.run(program, ["auth", "login"]);
    } catch {
      throw new SignInFailure(START_FAILED);
    }
    run.command = command;
    run.state = "waiting";
    logger.info("[claude-subscription] Signing in to Claude: waiting for the browser");
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      command.stop();
    }, timeLimitMs);
    let code: number | null;
    let stderr: string;
    try {
      ({ code, stderr } = await command.ended);
    } catch {
      throw new SignInFailure(START_FAILED);
    } finally {
      clearTimeout(timer);
    }
    if (run.cancelled) return;
    if (timedOut) {
      throw new SignInFailure(
        `The sign-in was not finished within ${Math.round(timeLimitMs / 60_000)} minutes. Try again.`,
      );
    }
    if (code !== 0) throw new SignInFailure(safeSignInReason(stderr) || `Claude Code stopped (exit code ${code}).`);
    if ((await check(program, run)) !== "signed_in") {
      throw new SignInFailure("Claude Code finished, but it reports no login. Try again.");
    }
    logger.info("[claude-subscription] Signed in to Claude");
  }

  function cancel(): void {
    failure = null;
    const run = current;
    if (!run) return;
    run.cancelled = true;
    if (run.command) {
      // A command cancelled before this one may still be exiting, so the next login waits for both.
      stopping = Promise.all([stopping, run.command.ended.catch(() => undefined)]);
      run.command.stop();
    }
    current = null;
    account = null;
    logger.info("[claude-subscription] Sign-in to Claude cancelled");
  }

  return {
    async status(): Promise<ClaudeSignInStatus> {
      let answer: ClaudeAccount | null = null;
      while (!current) {
        const read = readAccount();
        answer = await read;
        // A sign-in that started meanwhile dropped this read. Report it, or read again once it is over.
        if (current || account?.value === read) break;
      }
      const run = current;
      if (run) return { account: lastAccount, state: run.state, error: null };
      return { account: answer ?? lastAccount, state: failure ? "failed" : "idle", error: failure };
    },

    /** Starts the sign-in, or joins the one running. Run it as a person's action, so Claude Code may download. */
    start(): void {
      if (current) return;
      failure = null;
      account = null;
      const run: Run = { state: "starting", cancelled: false };
      current = run;
      signIn(run)
        .catch((error: unknown) => {
          if (run.cancelled) return;
          failure = error instanceof Error && error.message ? error.message : START_FAILED;
          logger.warn("[claude-subscription] Sign-in to Claude failed: %s", failure);
        })
        .finally(() => {
          if (current === run) current = null;
          account = null;
        });
    },

    cancel,

    /** Stops a running sign-in for the server's shutdown, and waits a moment for Claude Code to exit. */
    async shutdown(): Promise<void> {
      const ended = current?.command?.ended;
      cancel();
      if (!ended) return;
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([
        ended.catch(() => undefined),
        new Promise((done) => (timer = setTimeout(done, SHUTDOWN_WAIT_MS))),
      ]);
      clearTimeout(timer);
    },
  };
}

/** The Claude Code the chat runs: the resolver's choice, or the build this install carries. */
async function claudeCodeProgram(): Promise<string> {
  const program = (await resolver.executableOption()).pathToClaudeCodeExecutable ?? bundledClaudeCodeExecutable();
  if (!program) throw new Error(`There is no Claude Code on this computer to sign in with. Please ${INSTALL_IT}.`);
  return program;
}

/** The connection window's sign-in, for the routes. */
export const claudeSignIn = createClaudeSignIn({ program: claudeCodeProgram, run: runClaudeCodeCommand });

/**
 * Advice on signing in for an error text, without its full stop: the button that the desktop app's own window shows,
 * `elsewhere` (a `claude login` hint) otherwise. A connection with its own key gets no button, so `elsewhere` too.
 */
export function claudeSignInAdvice(elsewhere: string, ownKey: boolean): string {
  return getHostCapabilities().browserSignIn && !ownKey
    ? "If Claude Code is not signed in, open this connection in the desktop app's own window and press Sign in"
    : elsewhere;
}

/**
 * How old Claude Code's cached catalog may be. Claude Code refreshes it when a person runs it by hand, but not when
 * Marinara starts it (process-env.ts). Without a limit, a person who only uses it through Marinara would keep an old
 * list for good and never see the models a new release adds to the built-in one.
 */
const MODEL_CATALOG_MAX_AGE_MS = 14 * 24 * 60 * 60_000;

/**
 * Models from Claude Code's cached catalog for the signed-in organization,
 * limited to those the Claude Code build in use can run. Empty when Claude Code
 * has not cached a catalog in the last two weeks.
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
        // A missing date reads as 1970. A date far ahead, from a wrong clock, would never get old.
        if (Math.abs(Date.now() - fetchedAt) > MODEL_CATALOG_MAX_AGE_MS) continue;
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
