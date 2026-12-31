// The phone build's off switches (#11270): the web versions in packages/server/src/platform-web/ of the platform
// modules whose features need a computer. Each is loaded here in Node, as plain TypeScript. A question gets the answer
// a computer without the feature gives, an action refuses with the shared error and its code, and a stop or clean-up
// returns without touching the data folder. Importing them starts no timer and leaves nothing open. The constants and
// helpers a web version repeats are compared with the platform module's own, and the ones it shares with it through a
// Node-free file must be the very same values.
import assert from "node:assert/strict";
import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { runNamedCases } from "../fixtures/named-cases.ts";
import { makeTempStore } from "../fixtures/temp-store.ts";

const store = makeTempStore("web-core-off-switches");
process.env.LOG_LEVEL = "silent";

const SERVER_SRC = "../../../packages/server/src/";
// The repository, a git checkout with a package.json, which the computer's versions would read.
const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
type Module = Record<string, any>;

// What a web version may share with core code: loaded first, so the import check below sees only the web versions.
const shared = await import("../../../packages/shared/dist/index.js");
const { dataPath } = await import(`${SERVER_SRC}platform/data-layout.js`);
const { getDataDir } = await import(`${SERVER_SRC}utils/data-dir.js`);
const { logger } = await import(`${SERVER_SRC}lib/logger.js`);
const coreHelpers: Record<string, Module> = {
  fetch: await import(`${SERVER_SRC}services/sidecar/sidecar-fetch.js`),
  verdict: await import(`${SERVER_SRC}services/sidecar/sidecar-footprint-verdict.js`),
  voices: await import(`${SERVER_SRC}services/sidecar/builtin-tts-voices.js`),
  priority: await import(`${SERVER_SRC}services/sidecar/local-model-priority.js`),
};
await import(`${SERVER_SRC}platform-web/host-path.js`);

const MODULES = [
  "background-remover",
  "capability-native-dependencies.service",
  "capability-runtime-snapshots",
  "claude-code-cli",
  "claude-code-download",
  "codex-auth-file",
  "compress-json",
  "desktop-shell",
  "ffmpeg-gif",
  "grok-cli",
  "import-folders",
  "local-music-folder",
  "mari-db-files",
  "mari-transform-sandbox",
  "open-folder-in-file-manager",
  "personal-extension-sandbox",
  "process",
  "runtime-memory",
  "server-restart",
  "session-postmortem",
  "shutdown-deadline",
  "update-checkout",
  "workspace-change-files",
  "workspace-paths",
  "workspace-shell-sandbox",
  "multiplayer/peer-client",
  "multiplayer/peer-server",
  ...[
    "builtin-embedding.service",
    "builtin-tts.service",
    "decision-preflight",
    "decision-process.service",
    "decision-runtime.service",
    "decision-server-runtimes",
    "local-embedder",
    "local-emotion-model",
    "local-model-memory",
    "mlx-runtime.service",
    "sidecar-download",
    "sidecar-footprint",
    "sidecar-model-files",
    "sidecar-model-folder",
    "sidecar-process.service",
    "sidecar-runtime.service",
    "sidecar-speech.service",
    "utility-sidecar.service",
  ].map((name) => `local-models/${name}`),
];

// Importing the web versions, watched: every timer their code sets, every line it logs or prints, and what stays
// open. Only calls with a web version on the stack count: the module loader sets a timer of its own when it compiles a
// changed file.
const counted = { timers: 0, logs: 0, writes: 0 };
const FROM_WEB_VERSION = /[\\/]platform-web[\\/]/u;
// Timers and open handles. A file read still in flight is the module loader's own (tsx caches what it compiles).
const openResources = () =>
  process
    .getActiveResourcesInfo()
    .filter((type) => !type.startsWith("FSReq"))
    .sort();
const resourcesBefore = openResources();
const restore: Array<() => void> = [];
const watch = (target: any, name: string, count: keyof typeof counted) => {
  const original = target[name];
  target[name] = function (this: unknown, ...args: unknown[]) {
    if (FROM_WEB_VERSION.test(new Error().stack ?? "")) counted[count] += 1;
    return original.apply(this, args);
  };
  restore.push(() => (target[name] = original));
};
for (const name of ["setTimeout", "setInterval", "setImmediate"]) watch(globalThis, name, "timers");
for (const name of ["fatal", "error", "warn", "info", "debug", "trace"]) watch(logger, name, "logs");
watch(process.stdout, "write", "writes");
watch(process.stderr, "write", "writes");
const notAvailable = await import(`${SERVER_SRC}platform-web/not-available.js`);
const web: Record<string, Module> = {};
try {
  for (const name of MODULES) web[name] = await import(`${SERVER_SRC}platform-web/${name}.js`);
} finally {
  for (const undo of restore) undo();
}
const resourcesAfter = openResources();

// A data folder holding what a computer's version would find, read, remove or start from, so a web version that did
// the computer's work would give a different answer or change it.
const sentinels = {
  emotionModel: dataPath(store.dir, "models", "avatar-emotion", "config.json"),
  localModelSettings: dataPath(store.dir, "models", "local-models.json"),
  grokPrompt: join(store.dir, "grok-prompt.txt"),
  music: join(store.dir, "music", "song.mp3"),
  claudeCode: join(store.dir, "claude-code", "claude-agent-sdk-darwin-arm64-1.0.0", "package.json"),
  runtimeSnapshot: join(dataPath(store.dir, "capabilityRuntimeSnapshots"), "pkg-1.0.0-copy", "server.mjs"),
  workspaceFile: join(store.dir, "workspace", "notes.txt"),
};
for (const file of Object.values(sentinels)) {
  mkdirSync(join(file, ".."), { recursive: true });
  writeFileSync(file, "{}", "utf8");
}
// Each file's size too, so a version that emptied a file it should have left alone is caught.
const listStore = () =>
  readdirSync(store.dir, { recursive: true, withFileTypes: true })
    .map((entry) => {
      const path = join(entry.parentPath, entry.name);
      const name = relative(store.dir, path).split(sep).join("/");
      return entry.isFile() ? `${name} (${statSync(path).size} bytes)` : name;
    })
    .sort();
const storeBefore = listStore();

/** The call refuses with the shared error: thrown at once, or as the rejection of the promise it returns. */
async function refuses(call: () => unknown) {
  const isRefusal = (error: any) => {
    assert.ok(error instanceof notAvailable.NotAvailableOnDeviceError, `not the shared error: ${error}`);
    assert.equal(error.code, "ERR_NOT_AVAILABLE_ON_DEVICE");
    assert.match(error.message, /^.+ is not available on this device\.$/u);
    return true;
  };
  let result: unknown;
  try {
    result = call();
  } catch (error) {
    isRefusal(error);
    return;
  }
  assert.ok(result instanceof Promise, `it gave ${JSON.stringify(result)} instead of refusing`);
  await assert.rejects(result, isRefusal);
}

// One check per export, and per member of an exported service: what each must do on a phone.
type Check = (value: any, name: string) => unknown;
/** Called with `args`, it answers `expected` (or resolves to it). */
const asks =
  (expected: unknown, ...args: unknown[]): Check =>
  async (value) =>
    assert.deepEqual(await value(...args), expected);
/** Called with `args`, it refuses. */
const acts =
  (...args: unknown[]): Check =>
  (value) =>
    refuses(() => value(...args));
/** Called with `args`, it returns (or resolves) nothing. The data folder is checked once all have run. */
const quiet =
  (...args: unknown[]): Check =>
  async (value) =>
    assert.equal(await value(...args), undefined);
/** A value used as it is, checked against the platform module in the cases at the end. */
const repeated: Check = () => {};
/** The platform module's own value, both builds loading it from one Node-free file: checked in the cases at the end. */
const same: Check = () => {};
/** The same function as the Node-free core file's, which the platform module re-exports too. */
const from =
  (helpers: string): Check =>
  (value, name) =>
    assert.equal(value, coreHelpers[helpers]![name], `${name} is not the core file's own`);
/** A service: each member checked by its own table. */
const service =
  (members: Record<string, Check>): Check =>
  async (value, name) => {
    const prototype = Object.getPrototypeOf(value);
    const own = new Set(Object.keys(value));
    if (prototype !== Object.prototype) for (const member of Object.getOwnPropertyNames(prototype)) own.add(member);
    own.delete("constructor");
    assert.deepEqual([...own].sort(), Object.keys(members).sort(), `${name}'s members and the table differ`);
    for (const [member, check] of Object.entries(members)) {
      await check(typeof value[member] === "function" ? value[member].bind(value) : value[member], member);
    }
  };
/** A class whose instances answer like the module's own instance `instance`. */
const offClass =
  (module: string, instance: string): Check =>
  (value, name) => {
    const made = new value();
    assert.equal(Object.getPrototypeOf(made), Object.getPrototypeOf(web[module]![instance]));
    assert.deepEqual(made.getStatus(), web[module]![instance].getStatus(), `${name} instances answer like ${instance}`);
  };

const dataDir = getDataDir();
const MODEL = { id: "decision-model", label: "Decision", artifacts: [], runtime: "llama_systemone", platforms: [] };
const unknownSession = { status: "unknown", reason: "this device keeps no session heartbeat" };
const noGpu = { vendor: null, devices: [], pending: false, error: "no_nvidia_gpu" };
const refusalOf = (feature: string) => `${feature} is not available on this device.`;
/** A request or reply that fails the check when anything of it is read. */
const untouchable = (label: string) =>
  new Proxy({}, { get: (_target, key) => assert.fail(`${label}.${String(key)} was read`) }) as any;
// A Claude Code build the computer's version would find downloaded in the sentinel folder.
const CLAUDE_CODE_BUILD = {
  name: "@anthropic-ai/claude-agent-sdk-darwin-arm64",
  version: "1.0.0",
  integrity: "sha512-AAAA",
  program: "package.json",
  sizeBytes: null,
};
const SERVER_NODE_MODULES = join(ROOT, "packages", "server", "node_modules");
// What a sandboxed command's snapshot holds when nothing was found, for the calls that take one.
const EMPTY_SNAPSHOT = {
  files: new Map(),
  storeLinks: [],
  absentRootSecrets: [],
  unscannable: [],
  entryCapExceeded: false,
};

const CHECKS: Record<string, Record<string, Check>> = {
  "background-remover": {
    // node itself is on PATH, so the computer's version finds it.
    findExecutableOnPath: asks(null, "node"),
    getBackgroundRemoverStatus: asks({
      engine: "auto",
      installed: false,
      command: null,
      source: null,
      runtimeDir: dataPath(dataDir, "backgroundRemover"),
      reason: refusalOf("The AI background remover"),
    }),
    tryRemoveBackgroundWithBackgroundRemover: async (value) => {
      assert.equal(await value(Buffer.alloc(4)), null);
      assert.equal(await value(Buffer.alloc(4), { required: false }), null);
      await refuses(() => value(Buffer.alloc(4), { required: true }));
    },
  },
  "capability-native-dependencies.service": {
    CapabilityHostDependencyError: same,
    linkCapabilityNativeDependencies: acts(dataPath(store.dir, "capabilityRuntimeSnapshots")),
    linkCapabilityPackageDependencies: quiet(dataPath(store.dir, "capabilityPackages"), SERVER_NODE_MODULES),
    linkCapabilitySnapshotDependencies: acts(join(sentinels.runtimeSnapshot, ".."), SERVER_NODE_MODULES),
  },
  "capability-runtime-snapshots": {
    // The computer's version removes the copy left in the sentinel folder.
    sweepCapabilityRuntimeSnapshots: asks({ removed: 0, bytes: 0 }, dataPath(store.dir, "capabilityRuntimeSnapshots")),
    linkCapabilityRuntimeDependencies: quiet(),
    // A package with a phone server file runs there: capability-packages/package-files-and-web-routes.regression.ts.
    createVerifiedRuntimeSnapshot: acts(
      { id: "pkg", version: "1.0.0", manifest: { name: "Pkg", entrypoints: { server: "server.mjs" } } },
      { entrypoint: "server.mjs", files: new Map([["server.mjs", new Uint8Array(1)]]) },
    ),
    importRuntimeEntrypoint: (value) => assert.rejects(value(sentinels.runtimeSnapshot), /No phone server file waits/u),
    // An install of a version without a phone server file: web-core-first-boot.regression.ts.
    packageServerIssue: asks("Pkg 1.0.0 has no phone version yet, so it can't be installed on this device.", {
      name: "Pkg",
      version: "1.0.0",
      entrypoints: { server: "server.mjs" },
    }),
  },
  "claude-code-cli": {
    CLAUDE_CODE_DOWNLOADS: repeated,
    // The Agent SDK is installed here, and node answers --version.
    readAgentSdkPackageFile: acts("package.json"),
    readCommandVersionOutput: acts(process.execPath),
    runClaudeCodeCommand: acts(process.execPath, ["--version"]),
    claudeCodeProgramName: acts(),
    claudeCodePlatformPackages: acts(),
    bundledClaudeCodeExecutable: asks(null),
    downloadedClaudeCodeFolder: asks(
      null,
      "@anthropic-ai/claude-agent-sdk-darwin-arm64",
      "1.0.0",
      join(sentinels.claudeCode, "..", ".."),
    ),
  },
  "claude-code-download": {
    claudeCodeBuild: asks(refusalOf("Claude Code")),
    downloadedClaudeCode: asks(null, CLAUDE_CODE_BUILD, join(sentinels.claudeCode, "..", "..")),
    downloadClaudeCodeBuild: acts(CLAUDE_CODE_BUILD, {
      root: join(store.dir, "claude-code-downloads"),
      request: async () => assert.fail("a phone never downloads Claude Code"),
    }),
  },
  "codex-auth-file": {
    getCodexAuthFilePath: acts(),
    readCodexAuthFileText: acts(sentinels.localModelSettings),
    writeCodexAuthFile: acts(join(store.dir, "codex", "auth.json"), "{}"),
  },
  "compress-json": {
    // The route's own value, without a look at the request or the reply.
    prepareJsonResponse: async (value) => {
      const body = { chats: [{ id: "a", name: "x".repeat(8_192) }] };
      assert.equal(await value(untouchable("request"), untouchable("reply"), body), body);
    },
    compressJsonHook: (value) => {
      const calls: unknown[][] = [];
      const payload = JSON.stringify({ text: "x".repeat(8_192) });
      const done = (...args: unknown[]) => calls.push(args);
      assert.equal(value(untouchable("request"), untouchable("reply"), payload, done), undefined);
      assert.deepEqual(calls, [[null, payload]]);
    },
  },
  "desktop-shell": {
    hasDesktopShell: asks(false),
    askDesktopShell: asks("not-available", "source-mode:state", undefined, 10_000),
    saidToDesktopShell: quiet("an id"),
  },
  "ffmpeg-gif": {
    resolveFfmpegCommand: acts(),
    convertMp4ToGif: acts(new Uint8Array(8), { width: 64, fps: 8 }),
  },
  "grok-cli": {
    getGrokScratchDir: acts(),
    runGrokCliCommand: acts(["models"], { timeoutMs: 1_000, timeoutLabel: "models" }),
    writeGrokPromptFile: acts("Hello"),
    removeGrokPromptFile: quiet(sentinels.grokPrompt),
  },
  "import-folders": {
    homeFolder: acts(),
    realPathOrSelf: asks("folder/../elsewhere", "folder/../elsewhere"),
    isFolder: acts(store.dir),
    subfolderNames: acts(store.dir),
    pickFolder: acts(),
  },
  "local-music-folder": {
    normalizeExternalMusicFolder: (value) => {
      for (const blank of [undefined, null, 3, "", "   "]) assert.equal(value(blank), null);
      assert.equal(value("  /music/rock  "), "/music/rock");
    },
    collectExternalLocalMusicTracks: asks([], join(sentinels.music, "..")),
    pickMusicFolder: acts(),
    openUnchangedMusicFile: asks(null, sentinels.music, async (path: string) => path),
  },
  "mari-db-files": {
    // The repository has git, a package.json with a version and a file to read. The journal, history and review files
    // are platform/mari-journal-files.ts's, which a phone runs unchanged (web-core-file-features.regression.ts).
    runProcess: acts(process.execPath, ["--version"], { cwd: ROOT, timeoutMs: 1_000 }),
    runGit: acts(["--version"], ROOT),
    readPackageVersion: asks(null, ROOT),
    mariCodeCwd: acts(),
    mariCommandCwd: acts(),
    resolveMariCommandPath: acts(ROOT, "package.json"),
    readMariCommandFile: acts(ROOT, "package.json"),
  },
  "mari-transform-sandbox": {
    runMariTransformSandbox: acts({
      workspaceRoot: store.dir,
      scriptPath: join(store.dir, "transform.mjs"),
      timestamp: new Date().toISOString(),
      tables: [],
    }),
  },
  "open-folder-in-file-manager": { openFolderInFileManager: acts(store.dir) },
  "personal-extension-sandbox": {
    // macOS has its sandbox, which the computer's version reports.
    getPersonalExtensionSandboxStatus: asks({
      available: false,
      backend: null,
      reason: refusalOf("Running an extension's server code"),
    }),
    spawnSandboxedPersonalExtension: acts(),
  },
  process: {
    allocateLoopbackPort: acts(),
    gitOutputSync: acts(["--version"], ROOT),
    nodeProgram: acts(),
    nodeProgramFiles: acts({ executable: process.execPath, env: {}, electron: false }),
  },
  "runtime-memory": {
    getRuntimeMemorySnapshot: acts(),
    startRuntimeMemoryMonitor: (value) => assert.equal(value()(), undefined),
  },
  "server-restart": {
    setRestartHandler: quiet(() => assert.fail("a phone never restarts the server")),
    restartExitCode: asks(null),
    isRestartPending: asks(false),
    scheduleRestart: acts(75),
  },
  "session-postmortem": {
    HEARTBEAT_INTERVAL_MS: repeated,
    heartbeatMemorySnapshot: acts(),
    readBootId: asks(null),
    processIsAlive: acts(process.pid),
    isValidHeartbeat: acts({}),
    classifyPreviousSession: acts(null, null, new Date().toISOString()),
    readUncleanExitHistory: acts([]),
    noteSessionExitKind: quiet("crash"),
    finalizeSessionExit: quiet(1),
    startSessionPostmortem: asks(unknownSession),
    getPreviousSessionStatus: asks(unknownSession),
    getUncleanExitHistory: asks([]),
  },
  "shutdown-deadline": {
    SHUTDOWN_CONNECTION_DEADLINE_MS: same,
    SHUTDOWN_FORCE_EXIT_DEADLINE_MS: same,
    // The computer's version leaves a timer that holds the process open, which the check for open handles below finds.
    armShutdownDeadline: quiet(
      { server: { closeAllConnections: () => assert.fail("a phone has no connections to sever") } },
      "regression",
      { connectionDeadlineMs: 60_000, forceExitDeadlineMs: 60_000, exitCode: 3 },
    ),
  },
  "update-checkout": {
    UPDATE_REMOTE: repeated,
    UPDATE_CHANNELS: repeated,
    // A phone follows no branch: the two built-in channels, and no list read from GitHub.
    getUpdateChannels: async (value) =>
      assert.deepEqual(
        (value() as Array<{ id: string }>).map((channel) => channel.id),
        ["stable", "staging"],
      ),
    refreshUpdateChannels: async (value) => {
      const realFetch = globalThis.fetch;
      let reads = 0;
      globalThis.fetch = (async () => {
        reads += 1;
        throw new Error("no network in this regression");
      }) as typeof fetch;
      try {
        assert.deepEqual(
          ((await value()) as Array<{ id: string }>).map((channel) => channel.id),
          ["stable", "staging"],
        );
      } finally {
        globalThis.fetch = realFetch;
      }
      assert.equal(reads, 0, "a phone reads no list of channels from GitHub");
    },
    findUpdateChannel: async (value) => {
      assert.equal((value("staging") as { id: string } | null)?.id, "staging");
      assert.equal(value("overhaul"), null);
    },
    DEFAULT_PNPM_DESCRIPTOR: repeated,
    STALE_SOURCE_CLEAN_PATHS: repeated,
    // This regression runs in a git checkout, which the computer's version would read.
    isGitInstall: asks(false),
    getInstallType: (value) => {
      assert.equal(value(true), "git");
      assert.equal(value(false), "standalone");
    },
    getUpdateChannelForCheckout: async (value) => {
      assert.equal((await value(ROOT, "staging")).id, "staging");
      assert.equal((await value(ROOT, "main")).id, "stable");
      assert.equal((await value(ROOT, null)).id, "stable");
    },
    // A phone has no checkout, so nothing it followed can be dropped from the list.
    isDelistedCheckout: asks(false, ROOT, "ui/kolacheee"),
    // Nothing to remember, so the list may be refreshed.
    rememberFollowedBranch: asks(true, ROOT),
    resolveGitRef: asks(null, ROOT, "HEAD"),
    getCommitsBehind: asks(null),
    checkTargetStorageFormat: asks(
      { compatible: false, verified: false, onDiskFormat: null, targetFormat: null },
      ROOT,
      "HEAD",
    ),
    targetSupportsLauncher: asks(null, ROOT, "HEAD", "start.sh"),
    getPinnedPnpmDescriptor: async (value) =>
      assert.equal(value(ROOT), web["update-checkout"]!.DEFAULT_PNPM_DESCRIPTOR),
    getPinnedPnpmVersion: async (value) =>
      assert.equal(value(ROOT), web["update-checkout"]!.DEFAULT_PNPM_DESCRIPTOR.split("+")[0]),
    runningBuildIsCheckout: asks(false, ROOT),
    getCurrentBranch: acts(ROOT),
    fetchUpdateRef: acts(ROOT),
    runPinnedPnpm: acts(ROOT, ["--version"], 1_000),
    runPinnedBuild: acts(ROOT),
    moveCheckoutToUpdateTarget: acts(ROOT, { branch: "main" }, "main", "a", "b"),
  },
  "workspace-change-files": {
    PUBLIC_NPM_REGISTRY: same,
    resolveWorkspacePath: repeated,
    normalizeRelativePath: acts("./a/b"),
    workspacePathAccessPolicy: acts(ROOT, join(ROOT, ".env")),
    isProtectedDataPath: acts(store.dir, join(store.dir, "storage")),
    isMariDataFolderPath: acts(store.dir, join(store.dir, "fonts")),
    isBuildOutputPath: acts(ROOT, join(ROOT, "packages", "server", "dist", "index.js")),
    isPackageStorePath: acts(ROOT, join(ROOT, "node_modules", "left-pad", "index.js")),
    workspaceRelativePath: acts(ROOT, join(ROOT, "package.json")),
    realWriteTarget: acts(sentinels.workspaceFile),
    realWorkspacePath: acts(ROOT),
    readOptionalText: acts(sentinels.workspaceFile),
    readWorkspaceText: acts(sentinels.workspaceFile),
    writeWorkspaceText: acts(sentinels.workspaceFile, "changed"),
    removeWorkspaceFile: acts(sentinels.workspaceFile),
    writeApprovedFile: acts(sentinels.workspaceFile, "review1", "changed"),
    runPnpmDependencyInstall: acts({
      workspaceRoot: join(sentinels.workspaceFile, ".."),
      target: "root",
      packageName: "left-pad",
      version: "1.3.0",
      integrity: "sha512-AAAA",
      dev: false,
    }),
  },
  "workspace-paths": {
    prependPathEntry: acts({ PATH: "/usr/bin" }, "/opt/mari/bin"),
    // Windows' answer is a message about its cmd shell; every other system's is null.
    windowsShellCompatibilityIssue: asks(null, "cat notes.txt | grep mari"),
    isWithin: acts("/data", "/data/fonts"),
    workspacePlaceOf: acts(ROOT, join(ROOT, "package.json")),
    workspaceMutationTargetForPath: acts(ROOT, "package.json", { readOnly: true }),
  },
  "workspace-shell-sandbox": {
    // macOS has its sandbox, which the computer's version reports.
    getWorkspaceShellSandboxStatus: asks({
      available: false,
      backend: null,
      reason: refusalOf("Professor Mari's shell"),
    }),
    // The computer's version signals the child it is given.
    killSandboxedProcessTree: quiet(
      { pid: undefined, kill: () => assert.fail("a phone has no process to stop") },
      "SIGTERM",
    ),
    sanitizeWorkspaceShellEnv: acts({ PATH: "/usr/bin", SECRET: "x" }),
    workspaceShellRefusal: acts("Professor Mari shell commands are disabled."),
    packageStoreCacheCarveouts: acts([join(store.dir, "workspace", "node_modules")]),
    workspacePolicyPaths: acts(ROOT),
    snapshotSensitiveWorkspaceFiles: acts(join(sentinels.workspaceFile, "..")),
    restoreReplacedStoreLinks: acts(EMPTY_SNAPSHOT),
    quarantineByRename: acts(sentinels.workspaceFile),
    quarantineNewRootSecrets: acts(EMPTY_SNAPSHOT),
    detectUnreviewedSensitiveChanges: acts(join(sentinels.workspaceFile, ".."), EMPTY_SNAPSHOT),
    buildMacosWorkspaceShellProfile: acts(ROOT, {}, store.dir),
    linuxBubblewrapArgs: acts(ROOT, {}, store.dir, "/bin/bash", ["-c", "true"], false),
    spawnWorkspaceSandboxedProcess: acts({
      executable: process.execPath,
      args: ["--version"],
      workspaceRoot: join(sentinels.workspaceFile, ".."),
      env: {},
    }),
    spawnWorkspaceSandboxedShell: acts({
      command: "true",
      workspaceRoot: join(sentinels.workspaceFile, ".."),
      env: {},
    }),
  },
  "multiplayer/peer-client": {
    requestMultiplayerPeer: acts(
      { version: 1, roomId: "room", origin: "https://127.0.0.1:9", fingerprint: "a".repeat(64) },
      { version: 1, type: "preview", roomId: "room" },
    ),
  },
  "multiplayer/peer-server": {
    MULTIPLAYER_PEER_SERVER_LIMITS: same,
    multiplayerPeerSocketKey: same,
    startMultiplayerPeerServer: acts({
      tls: { cert: Buffer.from("cert"), key: Buffer.from("key") },
      port: 0,
      host: "127.0.0.1",
      enabled: () => true,
      handle: async () => assert.fail("a phone hosts no room"),
    }),
  },
  "local-models/builtin-embedding.service": {
    BuiltinEmbeddingService: offClass("local-models/builtin-embedding.service", "builtinEmbeddingService"),
    builtinEmbeddingService: service({
      isSupported: asks(false),
      getActiveModel: asks(null),
      readsPictures: asks(false),
      getStatus: asks({
        supported: false,
        models: [...shared.BUILTIN_EMBEDDING_MODELS],
        installed: {},
        activeModelId: null,
        device: "auto",
        runtimeInstalled: false,
        readsPictures: false,
        running: false,
        starting: false,
        pid: null,
        memoryBytes: null,
        error: null,
        download: null,
      }),
      startDownload: acts(shared.BUILTIN_EMBEDDING_MODELS[0]!.id),
      downloadModel: acts(shared.BUILTIN_EMBEDDING_MODELS[0]!.id),
      cancelDownload: quiet(),
      useModel: acts(shared.BUILTIN_EMBEDDING_MODELS[0]!.id),
      removeModel: quiet(shared.BUILTIN_EMBEDDING_MODELS[0]!.id),
      setDevice: acts("cpu"),
      ensureRunning: acts(),
      isLoaded: asks(false),
      placement: asks("cpu"),
      footprintBytes: asks(null),
      stop: quiet(),
      embed: async (value) => {
        assert.deepEqual(await value([]), []);
        await refuses(() => value(["a sentence"]));
      },
      embedPictures: async (value) => {
        assert.deepEqual(await value([]), []);
        await refuses(() => value([{ prefix: "", picture: "data:image/png;base64," }]));
      },
    }),
    findBuiltinEmbeddingModel: acts(shared.BUILTIN_EMBEDDING_MODELS[0]!.id),
    pictureEmbeddingContent: repeated,
  },
  "local-models/builtin-tts.service": {
    BUILTIN_TTS_IDLE_MS: repeated,
    builtinTtsVoiceModel: from("voices"),
    normalizeBuiltinTtsVoice: from("voices"),
    builtinTtsService: service({
      isSupported: asks(false),
      unsupportedText: asks(
        "This device can't run the local model for this. Choose a connection to a voice service instead.",
      ),
      getActiveModel: asks(null),
      isDownloaded: asks(false),
      getStatus: asks({
        supported: false,
        models: shared.BUILTIN_TTS_MODELS,
        installed: [],
        activeModelId: null,
        loaded: false,
        loading: false,
        error: null,
        download: null,
        voices: shared.BUILTIN_TTS_VOICES,
        blends: [],
        settings: { language: "auto", latinLanguage: "en" },
      }),
      startDownload: acts(shared.BUILTIN_TTS_MODELS[0]!.id),
      cancelDownload: quiet(),
      useModel: acts(shared.BUILTIN_TTS_MODELS[0]!.id),
      setSettings: acts({ language: "auto" }),
      ensureLoaded: acts(),
      speak: acts("Hello", "af_bella"),
      unload: quiet(),
      remove: quiet(shared.BUILTIN_TTS_MODELS[0]!.id),
      saveBlend: acts("Mix", "af_bella:50+af_sky:50"),
      deleteBlend: acts("af_bella:50+af_sky:50"),
    }),
  },
  "local-models/decision-preflight": {
    configuredCudaIndex: asks(0),
    preflightDecisionModel: asks(
      {
        modelId: MODEL.id,
        assessment: {
          verdict: "unsupported",
          totalBytes: 0,
          capacityBytes: null,
          headroomBytes: null,
          reason: refusalOf("Running decision models"),
        },
        reason: refusalOf("Running decision models"),
        installable: false,
      },
      MODEL,
    ),
  },
  "local-models/decision-process.service": {
    measuredDecisionSpeed: asks(null, MODEL.id),
    decisionModelFilePath: asks(null, MODEL),
    decisionProjectorFilePath: asks(null, MODEL),
    decisionPlacement: acts(MODEL),
    ggufLaunch: acts(MODEL, "/model.gguf", { variant: "cpu", directory: "/", script: null }, 8080, false),
    describeEarlyExit: acts(MODEL, { code: 132, signal: null }),
    decisionProcessService: service({
      getStatus: asks({ running: false, baseUrl: null, modelId: null, error: null, pid: null }),
      getLogPath: asks(dataPath(dataDir, "decisionRuntime", "server.log")),
      ensureRunning: asks(null, MODEL),
      measuredMsPerToken: asks(null),
      placement: asks("gpu"),
      isLoaded: asks(false),
      footprintBytes: asks(null),
      stop: quiet(),
    }),
  },
  "local-models/decision-runtime.service": {
    isDecisionRuntimeSupported: asks(false),
    decisionRuntimeInstalled: asks(false),
    decisionRuntimeNeedsUpdate: asks(false),
    inheritedEnv: acts(),
    artifactSnapshotPath: acts({ repoId: "owner/repo", revision: "main" }),
    DecisionRuntimeService: (value) => {
      const made = new value();
      assert.equal(made.modelDownloaded(MODEL), false);
      return refuses(() => made.ensureInstalled());
    },
    decisionRuntimeService: service({
      getPaths: acts(),
      cancel: quiet(),
      remove: quiet(),
      ensureInstalled: acts(),
      downloadModel: acts(MODEL),
      modelDownloaded: asks(false, MODEL),
      removeModelFiles: quiet(MODEL, []),
    }),
  },
  "local-models/decision-server-runtimes": {
    DECISION_SERVER_RUNTIMES: repeated,
    VALEN_ONNX_SCRIPT: (value) => assert.equal(value, ""),
    // Every computer has llama_letters and most have a llama_systemone build.
    decisionServerAsset: asks(null, "llama_systemone"),
    hasDecisionServerBuild: asks(false, "llama_letters"),
    decisionServerInstall: asks(null, "llama_letters"),
    decisionServerDownloadBytes: asks(0, "llama_systemone"),
    installDir: acts("llama_systemone", { variant: "linux-x64-cpu" }),
    decisionServerRuntimeService: service({
      cancel: quiet(),
      ensureInstalled: acts("llama_systemone"),
      remove: quiet(),
      diskBytes: asks(0),
    }),
  },
  "local-models/local-embedder": {
    resolveOnnxRuntimeBindingPath: asks(null),
    smallModelsUnsupportedReason: asks("device"),
    smallModelsUnsupportedText: (value) => {
      assert.equal(value("Use a service."), "This device can't run the local model for this. Use a service.");
    },
    localEmbed: async (value) => {
      assert.deepEqual(await value([]), []);
      assert.equal(await value(["a sentence"]), null);
    },
    isLocalEmbedderAvailable: asks(false),
  },
  "local-models/local-emotion-model": {
    AVATAR_EMOTION_MODEL_ID: repeated,
    AVATAR_EMOTION_MODEL_REVISION: repeated,
    AVATAR_EMOTION_MODEL_BYTES: repeated,
    AVATAR_EMOTION_MODEL_MIN_MEMORY_BYTES: repeated,
    localEmotionModelUnsupportedReason: asks("lite"),
    isLocalEmotionModelDownloaded: asks(false),
    removeLocalEmotionModel: quiet(),
    downloadLocalEmotionModel: acts(() => {}),
    startLocalEmotionModel: acts(),
  },
  "local-models/local-model-memory": {
    readLocalModelSettingsText: asks(null),
    writeLocalModelSettingsText: acts("{}"),
    systemTotalBytes: acts(),
    isAppleSilicon: asks(false),
    readMemoryFor: asks(null, "cpu"),
    readMemoryNow: asks(null, "cpu"),
    parseVmStat: repeated,
  },
  "local-models/mlx-runtime.service": {
    mlxRuntimeService: service({
      getStatus: asks({
        installed: false,
        build: null,
        variant: null,
        backend: "mlx",
        source: "bundled",
        systemPath: null,
      }),
      hasModelCache: asks(false, "mlx-community/model"),
      cancelInstall: quiet(),
      resetRuntime: quiet(),
      clearModelCache: quiet(),
      ensureInstalled: acts(),
      downloadModel: acts("mlx-community/model", "Model", null),
    }),
  },
  "local-models/sidecar-download": {
    fetchJson: from("fetch"),
    isAbortError: from("fetch"),
    retry: from("fetch"),
    downloadFileWithProgress: acts({
      url: "http://127.0.0.1:9/model.gguf",
      destPath: join(store.dir, "model.gguf"),
      progress: { phase: "model", label: "Model" },
    }),
  },
  "local-models/sidecar-footprint": {
    ...Object.fromEntries(
      [
        "assessSidecarLoad",
        "compareDriverVersions",
        "estimateSlotBytes",
        "KV_CACHE_BYTES_PER_TOKEN",
        "meetsComputeCapability",
        "parseNvidiaSmi",
        "parseNvidiaSmiApps",
        "resolveSharedDevice",
      ].map((name) => [name, from("verdict")]),
    ),
    getGpuProbe: asks(noGpu),
    awaitGpuProbe: asks(noGpu, { fresh: true }),
    getMeasuredProcessBytes: asks(null, process.pid),
  },
  "local-models/sidecar-model-files": {
    validateLocalGgufPath: acts(join(store.dir, "model.gguf")),
    isLikelyMmprojModelPath: repeated,
    isSupportedLlamaCppModelFilename: repeated,
    assertSupportedLlamaCppModelPath: repeated,
  },
  "local-models/sidecar-model-folder": {
    MODELS_DIR: repeated,
    CUSTOM_MODELS_DIR: repeated,
    CONFIG_PATH: repeated,
    LEGACY_RUNTIME_STAMP_PATH: repeated,
    resolveModelPath: repeated,
    isSafeRelativeModelPath: repeated,
    customModelRelativePath: repeated,
    modelFileName: repeated,
    isAbsoluteModelPath: repeated,
  },
  "local-models/sidecar-process.service": {
    sidecarProcessService: service({
      turns: (value) => {
        assert.ok(value instanceof coreHelpers.priority!.LocalModelTurns);
        assert.equal(value.snapshot().capacity, 1);
      },
      getGpuMemory: asks(null),
      isReady: asks(false),
      getProcessId: asks(null),
      getStartupError: asks(null),
      getFailedRuntimeVariant: asks(null),
      ensureReady: acts({ forceStart: true }),
      syncForCurrentConfig: acts({ suppressKnownFailure: true, allowRuntimeInstall: false }),
      restart: acts(),
      installRuntime: acts(),
      reinstallRuntime: acts(),
      unload: quiet(),
      unloadToFreeMemory: quiet(),
      stop: quiet(),
      killCurrentChildForProcessExit: quiet(),
      isIdleUnloaded: asks(false),
      getEffectiveParallelJobs: asks(1),
      resolveParallel: asks({ jobs: 1, reason: "One at a time on a phone or tablet" }),
      placement: asks("cpu"),
      footprintBytes: asks(null),
    }),
  },
  "local-models/sidecar-runtime.service": {
    isLlamaRuntimeRecordCurrent: acts({
      assetName: "",
      assetSha256: "",
      build: "",
      dependencyAssetSha256: [],
      variant: "",
    }),
    dependencyAssetDigestsMatch: acts([], []),
    sidecarRuntimeService: service({
      start: quiet(),
      getLogPath: asks(dataPath(dataDir, "sidecarRuntime", "server.log")),
      cancelInstall: quiet(),
      getStatus: asks({
        installed: false,
        build: null,
        variant: null,
        backend: "llama_cpp",
        source: null,
        systemPath: null,
      }),
      getDiagnostics: asks({
        gpuVendors: [],
        preferCuda: false,
        preferHip: false,
        preferRocm: false,
        preferSycl: false,
        preferVulkan: false,
        systemLlamaPath: null,
        launchCommand: null,
        launchBackend: null,
      }),
      setLaunchDiagnostics: acts("llama-server", "llama_cpp"),
      getCurrentInstall: asks(null),
      isGpuVariant: acts("linux-x64-vulkan"),
      ensureInstalled: acts(),
      resetRuntime: quiet(),
    }),
  },
  "local-models/sidecar-speech.service": {
    sidecarSpeechService: service({
      getStatus: (value) => {
        const status = value();
        assert.deepEqual(
          { ...status, runtime: { ...status.runtime } },
          {
            status: "not_downloaded",
            config: { modelId: null },
            available: false,
            modelDownloaded: false,
            modelDisplayName: null,
            modelSize: null,
            models: shared.SIDECAR_SPEECH_MODELS,
            downloadProgress: null,
            error: null,
            platform: process.platform,
            arch: process.arch,
            runtime: {
              packageFound: false,
              bindingFound: false,
              expectedBindingPath: null,
              installedBindingArchs: [],
              platform: process.platform,
              arch: process.arch,
              nodeVersion: "",
              nodeExecPath: "",
              liteMode: true,
            },
          },
        );
      },
      download: acts(),
      deleteModel: quiet(),
      deleteAllModels: quiet(),
      transcribeWav: acts(Buffer.alloc(44)),
    }),
  },
  "local-models/utility-sidecar.service": {
    utilitySlotServesAgent: acts({ activeModelId: null, models: {}, runtimeInstalled: false }, "tracker"),
    compareModelVersions: acts("a", "b"),
    UtilitySidecarService: offClass("local-models/utility-sidecar.service", "utilitySidecarService"),
    utilitySidecarService: service({
      getConfig: asks({ ...shared.UTILITY_SIDECAR_DEFAULT_CONFIG, models: {} }),
      isLoaded: asks(false),
      placement: asks("cpu"),
      footprintBytes: asks(null),
      getProcessId: asks(null),
      getStatus: asks({
        configured: false,
        activeModelId: null,
        models: {},
        ready: false,
        baseUrl: null,
        error: null,
        runtimeInstalled: false,
        settings: {
          contextSize: shared.UTILITY_SIDECAR_DEFAULT_CONFIG.contextSize,
          gpuLayers: shared.UTILITY_SIDECAR_DEFAULT_CONFIG.gpuLayers,
          maxParallelJobs: shared.UTILITY_SIDECAR_DEFAULT_CONFIG.maxParallelJobs,
        },
        decisionThinking: shared.UTILITY_SIDECAR_DEFAULT_CONFIG.decisionThinking,
      }),
      servesAgent: asks(false, "tracker"),
      installModel: acts({ modelId: "m", repo: "owner/repo", file: "m.gguf" }),
      checkForUpdate: acts("m"),
      removeModel: quiet("m"),
      updateSettings: acts({ contextSize: 4096 }),
      setDecisionThinking: acts("off"),
      setActiveModel: acts("m"),
      ensureRunning: acts(),
      stop: quiet(),
    }),
  },
};

/**
 * Inputs the repeated helpers get on both sides. Paths use "/", which both read the same; on Windows the computer's
 * version follows Windows' own rules, which a phone never needs, so the path rules are compared only off Windows.
 */
const SAMPLES: Record<string, unknown[][]> = {
  pictureEmbeddingContent: [
    ["", "data:image/png;base64,AA"],
    ["  Describe  ", "data:image/png;base64,AA", "  a cat "],
    ["Prefix", "https://example.com/a.png", "   "],
  ],
  parseVmStat: [
    [""],
    ["no page size here"],
    [
      [
        "Mach Virtual Memory Statistics: (page size of 16384 bytes)",
        "Pages free:                               12345.",
        "Pages active:                            999999.",
        "Pages inactive:                           23456.",
        "Pages speculative:                         3456.",
        "Pages purgeable:                            456.",
      ].join("\n"),
    ],
  ],
  isLikelyMmprojModelPath: [
    "models/mmproj-f16.gguf",
    "a/b/model-mm-proj.gguf",
    "vision.projector.gguf",
    "model.gguf",
  ].map((path) => [path]),
  isSupportedLlamaCppModelFilename: ["models/a.GGUF", "models/mmproj.gguf", "models/a.bin", "a.gguf.part"].map(
    (path) => [path],
  ),
  assertSupportedLlamaCppModelPath: [["models/a.gguf"], ["models/mmproj-a.gguf"]],
  resolveModelPath: [["custom/a.gguf"], ["a.gguf"], ["../outside.gguf"], ["custom/../../outside.gguf"]],
  isSafeRelativeModelPath: [
    ["custom/a.gguf"],
    [""],
    ["."],
    [".."],
    ["..hidden/a.gguf"],
    ["custom/../../a.gguf"],
    ["a/../b.gguf"],
  ],
  customModelRelativePath: [["owner--repo", "a.gguf"]],
  modelFileName: [["models/custom/a.gguf"], ["models/custom/a.gguf", ".gguf"], ["a"]],
  isAbsoluteModelPath: [["/models/a.gguf"], ["models/a.gguf"]],
  // Her workspace folder is always absolute, read from the data folder's setting.
  resolveWorkspacePath: [
    ["/data"],
    ["/data", "storage"],
    ["/data/../etc", "x"],
    ["/a", "/b", "c"],
    ["/a/./b/"],
    ["/a", ".."],
  ],
};
const POSIX_PATH_RULES = new Set([
  "resolveModelPath",
  "isSafeRelativeModelPath",
  "isAbsoluteModelPath",
  "resolveWorkspacePath",
]);

const slashes = (value: unknown) => (typeof value === "string" ? value.split("\\").join("/") : value);
/** What a call gives: its value, or the message of what it throws, with paths written with "/". */
const outcome = (call: () => unknown) => {
  try {
    return { value: slashes(call()) };
  } catch (error) {
    return { threw: slashes((error as Error).message) };
  }
};

try {
  await runNamedCases([
    {
      name: "importing the web versions sets no timer, logs and prints nothing, and leaves nothing open",
      run: () => {
        assert.deepEqual(counted, { timers: 0, logs: 0, writes: 0 });
        assert.deepEqual(resourcesAfter, resourcesBefore);
      },
    },
    {
      name: "not-available.ts: one refusal, with the feature's name and a code a caller can test",
      run: async () => {
        assert.deepEqual(Object.keys(notAvailable).sort(), [
          "NOT_AVAILABLE_ON_DEVICE",
          "NotAvailableOnDeviceError",
          "refuse",
        ]);
        assert.equal(notAvailable.NOT_AVAILABLE_ON_DEVICE, "ERR_NOT_AVAILABLE_ON_DEVICE");
        assert.deepEqual(
          outcome(() => notAvailable.refuse("Claude Code")),
          {
            threw: "Claude Code is not available on this device.",
          },
        );
        await refuses(() => notAvailable.refuse("Claude Code"));
        const made = new notAvailable.NotAvailableOnDeviceError("ffmpeg");
        assert.equal(made.name, "NotAvailableOnDeviceError");
        assert.equal(made.feature, "ffmpeg");
        assert.ok(made instanceof Error);
      },
    },
    ...MODULES.map((name) => ({
      name: `${name}: every export answers, refuses or does nothing as a phone needs`,
      run: async () => {
        const checks = CHECKS[name]!;
        assert.deepEqual(
          Object.keys(web[name]!).sort(),
          Object.keys(checks).sort(),
          "the exports and the table differ",
        );
        for (const [exported, check] of Object.entries(checks)) {
          try {
            await check(web[name]![exported], exported);
          } catch (error) {
            throw new Error(`${name}.${exported}: ${(error as Error).message}`, { cause: error });
          }
        }
      },
    })),
    {
      name: "the calls above left the data folder as it was and nothing open",
      run: () => {
        assert.deepEqual(listStore(), storeBefore);
        assert.deepEqual(openResources(), resourcesBefore);
      },
    },
    {
      name: "the shared constants, helpers and classes are the platform modules' own",
      run: async () => {
        for (const name of MODULES) {
          const sameNames = Object.entries(CHECKS[name]!)
            .filter(([, check]) => check === same)
            .map(([exported]) => exported);
          if (sameNames.length === 0) continue;
          const platform = await import(`${SERVER_SRC}platform/${name}.js`);
          for (const exported of sameNames) {
            assert.ok(platform[exported] !== undefined, `${name}.${exported} is missing from the platform module`);
            assert.equal(
              web[name]![exported],
              platform[exported],
              `${name}.${exported} is not the platform module's own`,
            );
          }
        }
      },
    },
    {
      name: "the repeated constants and helpers equal the platform modules' own",
      run: async () => {
        for (const name of MODULES) {
          const repeatedNames = Object.entries(CHECKS[name]!)
            .filter(([, check]) => check === repeated)
            .map(([exported]) => exported);
          if (repeatedNames.length === 0) continue;
          const platform = await import(`${SERVER_SRC}platform/${name}.js`);
          for (const exported of repeatedNames) {
            const mine = web[name]![exported];
            const theirs = platform[exported];
            if (typeof theirs !== "function") {
              assert.deepEqual(slashes(mine), slashes(theirs), `${name}.${exported}`);
              continue;
            }
            if (process.platform === "win32" && POSIX_PATH_RULES.has(exported)) {
              console.log(`skip ${name}.${exported}: a phone's path rules are POSIX, Windows' are its own`);
              continue;
            }
            const samples = SAMPLES[exported];
            assert.ok(samples, `${name}.${exported} has no samples`);
            for (const args of samples) {
              assert.deepEqual(
                outcome(() => mine(...args)),
                outcome(() => theirs(...args)),
                `${name}.${exported}(${JSON.stringify(args)})`,
              );
            }
          }
        }
      },
    },
  ]);
} finally {
  rmSync(store.dir, { recursive: true, force: true });
}
