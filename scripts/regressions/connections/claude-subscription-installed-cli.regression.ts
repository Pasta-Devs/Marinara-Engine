// First: the server takes the desktop app's window secret from the environment when it loads.
import { windowSecret } from "../fixtures/app-window-secret.js";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, stat, writeFile } from "node:fs/promises";
import { createRequire, registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { gzipSync } from "node:zlib";
import { WINDOW_SECRET_ENV, WINDOW_SECRET_HEADER } from "../../../desktop/window-secret.mjs";
import { logger } from "../../../packages/server/src/lib/logger.js";
import { appWindowHook } from "../../../packages/server/src/middleware/app-window.js";
import { showsClaudeSignIn } from "../../../packages/shared/src/types/connection.js";
import {
  bundledClaudeCodeExecutable,
  claudeCodePlatformPackages,
  claudeCodeProgramName,
  readCommandVersionOutput,
  runClaudeCodeCommand,
} from "../../../packages/server/src/platform/claude-code-cli.js";
import {
  claudeCodeBuild,
  downloadClaudeCodeBuild,
  downloadedClaudeCode,
  type ClaudeCodeBuild,
} from "../../../packages/server/src/platform/claude-code-download.js";
import { diagnoseClaudeSubscription } from "../../../packages/server/src/services/connections/connection-tests.js";
import {
  __setSdkForTesting,
  ClaudeSubscriptionProvider,
} from "../../../packages/server/src/services/llm/providers/claude-subscription.provider.js";
import {
  asPersonAction,
  outsidePersonAction,
  claudeSignInAdvice,
  compareVersions,
  createClaudeCodeResolver,
  createClaudeSignIn,
  findClaudeCodeInstall,
  readClaudeCodeModelCatalog,
  type ClaudeCodeInstall,
  type ClaudeSignInSources,
} from "../../../packages/server/src/services/llm/providers/claude-subscription/installed-cli.js";
import { fetchClaudePlanUsage } from "../../../packages/server/src/services/llm/providers/claude-subscription/plan-usage.js";
import { runNamedCases } from "../fixtures/named-cases.js";

assert.ok(compareVersions("2.1.294", "2.1.282") > 0);
assert.equal(compareVersions("2.1.282 (Claude Code)", "2.1.282"), 0);
assert.ok(compareVersions("2.1.9", "2.1.10") < 0, "compare numerically, not as text");

const home = await mkdtemp(join(tmpdir(), "marinara-claude-cli-"));
try {
  // Host install: the native location wins, an older build is skipped for a newer one on PATH.
  const native = join(home, ".local", "bin", process.platform === "win32" ? "claude.exe" : "claude");
  const onPath = join(home, "bin", process.platform === "win32" ? "claude.exe" : "claude");
  const versions = new Map([[native, "2.1.294"]]);
  const probe = async (path: string) => versions.get(path) ?? null;
  const env = { PATH: join(home, "bin") };
  const platform = "linux" as const; // the bundled build runs here; Android is covered below
  assert.deepEqual(await findClaudeCodeInstall("2.1.282", { env, home, probe, platform }), {
    path: native,
    version: "2.1.294",
  });
  versions.set(native, "2.1.200");
  assert.equal(
    await findClaudeCodeInstall("2.1.282", { env, home, probe, platform }),
    null,
    "never downgrade the bundled build",
  );
  versions.set(onPath, "2.1.300");
  assert.deepEqual(await findClaudeCodeInstall("2.1.282", { env, home, probe, platform }), {
    path: onPath,
    version: "2.1.300",
  });
  assert.equal(
    await findClaudeCodeInstall(null, { env, home, probe, platform }),
    null,
    "unknown bundled version keeps it",
  );
  const optedOut = { ...env, CLAUDE_SUBSCRIPTION_USE_INSTALLED_CLI: "false" };
  assert.equal(
    await findClaudeCodeInstall("2.1.282", { env: optedOut, home, probe, platform }),
    null,
    "env opt-out keeps bundled",
  );
  const android = { env, home, probe, platform: "android" as const };
  assert.deepEqual(
    await findClaudeCodeInstall("2.1.282", android),
    { path: onPath, version: "2.1.300" },
    "Android still prefers a current install over an older one found first",
  );
  assert.equal(
    await findClaudeCodeInstall("2.1.282", { ...android, env: optedOut }),
    null,
    "env opt-out holds on Android",
  );
  versions.set(onPath, "2.1.100");
  assert.deepEqual(
    await findClaudeCodeInstall("2.1.282", android),
    { path: native, version: "2.1.200" },
    "Android has no bundled build to fall back to",
  );
  assert.deepEqual(await findClaudeCodeInstall(null, android), { path: native, version: "2.1.200" });
  versions.clear();
  assert.equal(await findClaudeCodeInstall("2.1.282", { env, home, probe, platform }), null);

  // An app started from the Dock or a desktop menu has a short PATH: the folders installers use are looked in too,
  // after PATH, and an install there still has to be new enough. Windows apps get the full PATH and look nowhere else.
  const exe = process.platform === "win32" ? "claude.exe" : "claude";
  const shortPath = { PATH: ["/usr/bin", "/bin"].join(delimiter) };
  const probed: string[] = [];
  const recordingProbe = async (path: string) => (probed.push(path), versions.get(path) ?? null);
  versions.set(join("/usr/local/bin", exe), "2.1.200");
  versions.set(join(home, ".bun", "bin", exe), "2.1.300");
  assert.deepEqual(
    await findClaudeCodeInstall("2.1.282", { env: shortPath, home, probe: recordingProbe, platform: "darwin" }),
    { path: join(home, ".bun", "bin", exe), version: "2.1.300" },
    "a newer install in Bun's folder is found with a short PATH; an older one in /usr/local/bin is passed over",
  );
  versions.set(join("/opt/homebrew/bin", exe), "2.1.290");
  assert.deepEqual(
    await findClaudeCodeInstall("2.1.282", { env: shortPath, home, probe: recordingProbe, platform: "linux" }),
    { path: join("/opt/homebrew/bin", exe), version: "2.1.290" },
  );
  assert.deepEqual(
    await findClaudeCodeInstall("2.1.282", {
      env: { ...shortPath, VOLTA_HOME: join(home, "volta") },
      home,
      probe: async (path) => (path === join(home, "volta", "bin", exe) ? "2.1.300" : null),
      platform: "darwin",
    }),
    { path: join(home, "volta", "bin", exe), version: "2.1.300" },
    "VOLTA_HOME moves Volta's folder",
  );
  probed.length = 0;
  assert.equal(
    await findClaudeCodeInstall("2.1.282", { env: shortPath, home, probe: recordingProbe, platform: "win32" }),
    null,
  );
  assert.deepEqual(
    probed,
    [join(home, ".local", "bin", exe), join("/usr/bin", exe), join("/bin", exe)],
    "Windows looks only in the native installer's folder and on PATH",
  );
  versions.clear();

  // The packaged app looks under Node version managers and in pnpm's folder too, last, the newest Node version first.
  // It takes no version there without a Claude Code in it, and each manager's own variable moves its folder.
  const layout = async (...folders: string[][]) => {
    const placed = folders.map((parts) => join(...parts));
    for (const path of placed) {
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, "", "utf8");
    }
    return placed;
  };
  const pnpmProgram = ["node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe"];
  const newPnpm = ["global", "v11", "d485-18f3f5483715ae10-0", ...pnpmProgram];
  const oldPnpm = ["global", "5", ...pnpmProgram];
  const managersHome = join(home, "managers");
  const defaults = await layout(
    [managersHome, ".nvm", "versions", "node", "v24.9.0", "bin", exe],
    [managersHome, ".nvm", "versions", "node", "v22.11.0", "bin", exe],
    [managersHome, ".nvm", "versions", "node", "v9.11.2", "bin", exe],
    [managersHome, ".local", "share", "fnm", "node-versions", "v24.1.0", "installation", "bin", exe],
    [managersHome, ".fnm", "node-versions", "v20.0.0", "installation", "bin", exe],
    [managersHome, ".asdf", "installs", "nodejs", "24.2.0", "bin", exe],
    [managersHome, ".asdf", "installs", "nodejs", "22.0.0", "bin", exe],
  );
  const [macFnm, macPnpm, macOldPnpm, linuxPnpm, linuxOldPnpm] = await layout(
    [managersHome, "Library", "Application Support", "fnm", "node-versions", "v18.0.0", "installation", "bin", exe],
    [managersHome, "Library", "pnpm", ...newPnpm],
    [managersHome, "Library", "pnpm", ...oldPnpm],
    [managersHome, ".local", "share", "pnpm", ...newPnpm],
    [managersHome, ".local", "share", "pnpm", ...oldPnpm],
  );
  const moved = join(home, "moved");
  const movedPaths = await layout(
    [moved, "nvm", "versions", "node", "v24.0.0", "bin", exe],
    [moved, "fnm", "node-versions", "v24.0.0", "installation", "bin", exe],
    [moved, "asdf", "installs", "nodejs", "24.0.0", "bin", exe],
    [moved, "pnpm", ...newPnpm],
  );
  // Not a Claude Code to run: a newer Node version without one, an alias, asdf's shims and pnpm's scripts, which may
  // start the program without passing a stop on to it.
  await mkdir(join(managersHome, ".nvm", "versions", "node", "v26.0.0", "bin"), { recursive: true });
  await mkdir(join(managersHome, ".nvm", "versions", "node", "lts"), { recursive: true });
  await layout(
    [managersHome, ".asdf", "shims", exe],
    [managersHome, "Library", "pnpm", exe],
    [managersHome, "Library", "pnpm", "bin", exe],
    [managersHome, ".local", "share", "pnpm", "bin", exe],
  );
  /** Every path a search that finds nothing asks for its version. */
  const searched = async (platform: "darwin" | "linux" | "win32" | "android", packagedApp: boolean, extra = {}) => {
    probed.length = 0;
    const environment = { ...shortPath, ...extra };
    const search = { env: environment, home: managersHome, probe: recordingProbe, platform, packagedApp };
    assert.equal(await findClaudeCodeInstall("2.1.282", search), null);
    return [...probed];
  };
  for (const [platform, own] of [
    ["darwin", [...defaults.slice(0, 5), macFnm!, ...defaults.slice(5), macPnpm!, macOldPnpm!]],
    ["linux", [...defaults, linuxPnpm!, linuxOldPnpm!]],
  ] as const) {
    const before = await searched(platform, false);
    assert.ok(before.includes(join(managersHome, ".bun", "bin", exe)), "a checkout looks where it did before");
    assert.ok(![...own].some((path) => before.includes(path)), "and nowhere under a version manager");
    assert.deepEqual(await searched(platform, true), [...before, ...own], `${platform}: today's folders, then these`);
    const variables = {
      NVM_DIR: join(moved, "nvm"),
      FNM_DIR: join(moved, "fnm"),
      ASDF_DATA_DIR: join(moved, "asdf"),
      PNPM_HOME: join(moved, "pnpm"),
    };
    assert.deepEqual(await searched(platform, true, variables), [...before, ...movedPaths], `${platform}: variables`);
    const onPath = { PATH: [shortPath.PATH, dirname(defaults[0]!)].join(delimiter) };
    const once = await searched(platform, true, onPath);
    assert.equal(once.filter((path) => path === defaults[0]).length, 1, "a folder that is on PATH is asked once");
  }
  for (const platform of ["win32", "android"] as const) {
    assert.deepEqual(await searched(platform, true), await searched(platform, false), `${platform}: nothing more`);
  }
  versions.set(defaults[1]!, "2.1.300");
  versions.set(defaults[3]!, "2.1.301");
  assert.deepEqual(
    await findClaudeCodeInstall("2.1.282", {
      env: shortPath,
      home: managersHome,
      probe: recordingProbe,
      platform: "darwin",
      packagedApp: true,
    }),
    { path: defaults[1], version: "2.1.300" },
    "the first one that is new enough is taken",
  );
  versions.clear();

  // Model catalog: only the signed-in organization's newest catalog, gated by CLI version.
  const org = "11111111-2222-3333-4444-555555555555";
  const catalogDir = join(home, ".claude", "cache", "model-catalog");
  await mkdir(catalogDir, { recursive: true });
  assert.deepEqual(await readClaudeCodeModelCatalog("2.1.294", { env: {}, home }), [], "no account, no catalog");
  await writeFile(join(home, ".claude.json"), JSON.stringify({ oauthAccount: { organizationUuid: org } }));
  const now = Date.now();
  const catalog = (order: number, models: unknown[]) =>
    JSON.stringify({ fetchedAt: now + order, catalog: { surface: "cc", config: { models } } });
  await writeFile(join(catalogDir, `${org}-old-cc.json`), catalog(1, [{ id: "claude-old", name: "Old" }]));
  await writeFile(
    join(catalogDir, `${org}-new-cc.json`),
    catalog(2, [
      { id: "claude-haiku-5-5", name: "Haiku 5.5" },
      { id: "claude-next", name: "Next", min_claude_code_version: "2.1.300" },
      { id: "bad id; rm -rf", name: "Bad" },
    ]),
  );
  await writeFile(join(catalogDir, `other-org-cc.json`), catalog(3, [{ id: "claude-other", name: "Other" }]));
  await writeFile(join(catalogDir, `${org}-new-ccd.json`), catalog(4, [{ id: "claude-desktop", name: "Desktop" }]));
  assert.deepEqual(await readClaudeCodeModelCatalog("2.1.294", { env: {}, home }), [
    { id: "claude-haiku-5-5", name: "Claude Haiku 5.5" },
  ]);
  assert.deepEqual(
    (await readClaudeCodeModelCatalog("2.1.300", { env: {}, home })).map((m) => m.id),
    ["claude-haiku-5-5", "claude-next"],
  );

  // CLAUDE_CONFIG_DIR keeps the account file inside the config directory.
  const configDir = join(home, "custom");
  await mkdir(join(configDir, "cache", "model-catalog"), { recursive: true });
  await writeFile(join(configDir, ".claude.json"), JSON.stringify({ oauthAccount: { organizationUuid: org } }));
  await writeFile(
    join(configDir, "cache", "model-catalog", `${org}-x-cc.json`),
    catalog(1, [{ id: "claude-custom", name: "Custom" }]),
  );
  assert.deepEqual(
    (await readClaudeCodeModelCatalog(null, { env: { CLAUDE_CONFIG_DIR: configDir }, home })).map((m) => m.id),
    ["claude-custom"],
  );

  // Claude Code no longer refreshes the catalog when Marinara starts it (#11629), so one from more than two weeks ago,
  // or without a usable date, gives way to the built-in list.
  const day = 24 * 60 * 60_000;
  for (const [fetchedAt, used] of [
    [now - 13 * day, true],
    [now - 15 * day, false],
    [now + 15 * day, false],
    [undefined, false],
    [null, false],
    ["yesterday", false],
  ] as const) {
    const dated = join(home, `dated-${String(fetchedAt)}`);
    await mkdir(join(dated, "cache", "model-catalog"), { recursive: true });
    await writeFile(join(dated, ".claude.json"), JSON.stringify({ oauthAccount: { organizationUuid: org } }), "utf8");
    await writeFile(
      join(dated, "cache", "model-catalog", `${org}-x-cc.json`),
      JSON.stringify({ fetchedAt, catalog: { surface: "cc", config: { models: [{ id: "claude-dated" }] } } }),
      "utf8",
    );
    assert.deepEqual(
      (await readClaudeCodeModelCatalog(null, { env: { CLAUDE_CONFIG_DIR: dated }, home })).map((m) => m.id),
      used ? ["claude-dated"] : [],
      `a catalog dated ${String(fetchedAt)}, read at ${now}`,
    );
  }
} finally {
  await rm(home, { recursive: true, force: true });
}

// Claude Code runs with permission checks off, so claude.ai connectors (MCP servers or tools) reported at
// startup stop the request before the model turn is read, for chat and the connection test alike.
{
  let init: Record<string, unknown> = {};
  let controller: AbortController | undefined;
  let modelTurnRead = false;
  const stopLogs: Array<Record<string, unknown>> = [];
  const originalError = logger.error;
  logger.error = ((data: Record<string, unknown>) => {
    stopLogs.push(data);
  }) as typeof logger.error;
  __setSdkForTesting({
    query: ((args: { options: { abortController: AbortController } }) => {
      controller = args.options.abortController;
      return (async function* () {
        yield { type: "system", subtype: "init", tools: [], mcp_servers: [], skills: [], slash_commands: [], ...init };
        modelTurnRead = true;
        yield {
          type: "stream_event",
          event: { type: "content_block_delta", delta: { type: "text_delta", text: "OK" } },
        };
        yield { type: "result", subtype: "success", result: "OK", usage: { input_tokens: 3, output_tokens: 1 } };
      })();
    }) as never,
  });
  const provider = new ClaudeSubscriptionProvider("", "");
  const run = async (stream: boolean) => {
    let text = "";
    for await (const chunk of provider.chat([{ role: "user", content: "Reply with OK." }], {
      model: "claude-opus-5",
      maxTokens: 32,
      stream,
    })) {
      text += chunk;
    }
    return text;
  };
  try {
    const platform = Object.getOwnPropertyDescriptor(process, "platform")!;
    for (const [stream, reported, android] of [
      [true, { mcp_servers: [{ name: "claude.ai Gmail", status: "connected" }] }, false],
      [false, { tools: ["mcp__claude_ai_Gmail__search_threads"], claude_code_version: "2.1.200" }, false],
      [true, { mcp_servers: [{ name: "claude.ai Gmail", status: "connected" }] }, true],
    ] as const) {
      init = reported;
      modelTurnRead = false;
      stopLogs.length = 0;
      if (android) Object.defineProperty(process, "platform", { ...platform, value: "android" });
      try {
        await assert.rejects(run(stream), (err: Error) => {
          assert.match(
            err.message,
            /claude\.ai connectors \((claude\.ai Gmail|mcp__claude_ai_Gmail__search_threads)\)/,
          );
          // Android has no bundled copy, so it is only told to update.
          if (android) assert.match(err.message, /update it\.$/);
          else assert.match(err.message, /update it, or set CLAUDE_SUBSCRIPTION_USE_INSTALLED_CLI=false/);
          return true;
        });
      } finally {
        Object.defineProperty(process, "platform", platform);
      }
      assert.equal(modelTurnRead, false, "the model turn is never read once connectors are reported");
      assert.equal(controller?.signal.aborted, true, "Claude Code is aborted");
      assert.equal(stopLogs.length, 1, "the stop is logged");
    }
    init = {};
    modelTurnRead = false;
    stopLogs.length = 0;
    assert.equal(await run(true), "OK", "no connectors reported: the request runs normally");
    assert.equal(modelTurnRead, true);
    assert.equal(controller?.signal.aborted, false);
    assert.deepEqual(stopLogs, []);
  } finally {
    logger.error = originalError;
    __setSdkForTesting(null);
  }
}

// Marinara starts Claude Code with its usage statistics, error reports and update checks off (#11629): one switch for
// every start but the plan usage read, which that switch would leave without limits and so gets three narrower ones. A
// value the person set themselves stays, an empty one (which means on) included.
const ALL_TRAFFIC = "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC";
const SWITCHES = [ALL_TRAFFIC, "DISABLE_TELEMETRY", "DISABLE_ERROR_REPORTING", "DISABLE_AUTOUPDATER"];
/** Runs `work` in a server environment that has only `own` of the four switches. */
async function withOwnSwitches<T>(own: Record<string, string>, work: () => Promise<T>): Promise<T> {
  const before = SWITCHES.map((name) => [name, process.env[name]] as const);
  for (const name of SWITCHES) delete process.env[name];
  Object.assign(process.env, own);
  try {
    return await work();
  } finally {
    for (const [name, value] of before) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}
{
  let started: NodeJS.ProcessEnv | undefined;
  let limits: unknown = { five_hour: { utilization: 58, resets_at: null } };
  const query = ({ options }: { options: { env: NodeJS.ProcessEnv } }) => {
    started = options.env;
    const messages = (async function* () {
      yield { type: "system", subtype: "init", tools: [], mcp_servers: [], skills: [], slash_commands: [] };
      yield { type: "result", subtype: "success", result: "OK", usage: {} };
    })();
    return Object.assign(messages, {
      usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET: async () => ({
        subscription_type: "max",
        rate_limits_available: limits !== null,
        rate_limits: limits,
      }),
    });
  };
  // The diagnosis loads the SDK itself, not through the provider.
  const shared = globalThis as { marinaraFakeClaudeQuery?: unknown };
  shared.marinaraFakeClaudeQuery = query;
  const fakeSdk = "data:text/javascript,export const query = (args) => globalThis.marinaraFakeClaudeQuery(args);";
  const hooks = registerHooks({
    resolve: (specifier, context, nextResolve) =>
      specifier === "@anthropic-ai/claude-agent-sdk" && /\/connection-tests\.[jt]s/u.test(context.parentURL ?? "")
        ? { url: fakeSdk, shortCircuit: true }
        : nextResolve(specifier, context),
  });
  __setSdkForTesting({ query: query as never });

  /** The environment that `work` starts Claude Code with through the SDK. */
  const bySdk = (work: () => Promise<unknown>) => async () => {
    started = undefined;
    await work();
    assert.ok(started, "Claude Code was started");
    return started;
  };
  const chat = (key: string) => () =>
    new ClaudeSubscriptionProvider("", key).chatComplete([{ role: "user", content: "Hi" }], { model: "claude-opus-5" });
  const diagnose = (apiKey: string) => async () => {
    const diagnosis = await diagnoseClaudeSubscription({ model: "claude-opus-5", apiKey } as never);
    assert.deepEqual(diagnosis.errors, []);
  };
  const temporary = await mkdtemp(join(tmpdir(), "marinara-claude-env-"));
  const printEnvironment = "process.stdout.write(JSON.stringify(process.env))";
  const noConnectors = { ENABLE_CLAUDEAI_MCP_SERVERS: "false" };
  const withKey = { ...noConnectors, ANTHROPIC_API_KEY: "sk-made-up" };
  const starts: { name: string; adds: Record<string, string>; environment: () => Promise<NodeJS.ProcessEnv> }[] = [
    { name: "chat", adds: noConnectors, environment: bySdk(chat("")) },
    { name: "chat with a saved key", adds: withKey, environment: bySdk(chat("sk-made-up")) },
    { name: "the diagnosis", adds: noConnectors, environment: bySdk(diagnose("")) },
    { name: "the diagnosis with a saved key", adds: withKey, environment: bySdk(diagnose("sk-made-up")) },
    { name: "plan usage", adds: noConnectors, environment: bySdk(fetchClaudePlanUsage) },
    {
      name: "a sign-in command",
      adds: {},
      environment: async () => {
        const { stdout } = await runClaudeCodeCommand(process.execPath, ["-e", printEnvironment], { readStdout: true })
          .ended;
        return JSON.parse(stdout) as NodeJS.ProcessEnv;
      },
    },
  ];
  if (process.platform === "win32") {
    console.log("skipped - the version check's environment: Windows cannot run a script as a fake Claude Code");
  } else {
    const fake = join(temporary, "claude");
    await writeFile(fake, `#!${process.execPath}\n${printEnvironment};\n`, { encoding: "utf8", mode: 0o755 });
    starts.push({
      name: "the version check",
      adds: {},
      environment: async () => JSON.parse(await readCommandVersionOutput(fake)) as NodeJS.ProcessEnv,
    });
  }

  const allOff = { [ALL_TRAFFIC]: "1" };
  const narrowOff = { DISABLE_TELEMETRY: "1", DISABLE_ERROR_REPORTING: "1", DISABLE_AUTOUPDATER: "1" };
  const ownNarrow = { DISABLE_TELEMETRY: "", DISABLE_AUTOUPDATER: "0" };
  try {
    // As when the server was started from the Claude desktop app.
    process.env.CLAUDE_CODE_ENTRYPOINT = "claude-desktop";
    await runNamedCases([
      ...[
        { own: {}, expected: allOff, planUsage: narrowOff },
        ...["1", "0", ""].map((value) => {
          const own = { [ALL_TRAFFIC]: value };
          return { own, expected: own, planUsage: own };
        }),
        { own: ownNarrow, expected: { ...allOff, ...ownNarrow }, planUsage: { ...narrowOff, ...ownNarrow } },
      ].flatMap(({ own, expected, planUsage }) =>
        starts.map(({ name, adds, environment }) => ({
          name: `${name} with ${JSON.stringify(own)} set by the person`,
          run: () =>
            withOwnSwitches(own, async () => {
              const actual = await environment();
              const wanted = name === "plan usage" ? planUsage : expected;
              const switches = Object.fromEntries(
                SWITCHES.filter((key) => actual[key] !== undefined).map((key) => [key, actual[key]]),
              );
              assert.deepEqual(switches, wanted);
              // Everything else is the server's own environment and what this start always added. The system may add
              // a variable of its own to a real process.
              const { CLAUDE_CODE_ENTRYPOINT: _startedBy, ...passedOn } = process.env;
              for (const [key, value] of Object.entries({ ...passedOn, ...adds, ...wanted })) {
                assert.equal(actual[key], value, `${key} is passed on`);
              }
              assert.equal(actual.CLAUDE_CODE_ENTRYPOINT, undefined, "the program that started the server is left out");
              if (!("ANTHROPIC_API_KEY" in adds)) assert.equal(actual.ANTHROPIC_API_KEY, process.env.ANTHROPIC_API_KEY);
            }),
        })),
      ),
      {
        name: "missing plan limits name the person's own switch when that is why, and the login otherwise",
        run: async () => {
          limits = null;
          for (const value of ["1", "0"]) {
            await withOwnSwitches({ [ALL_TRAFFIC]: value }, () =>
              assert.rejects(fetchClaudePlanUsage(), {
                message:
                  "Claude Code does not ask for the plan limits while CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC is set on the computer that runs Marinara. Remove the variable to see plan usage.",
              }),
            );
          }
          for (const own of [{}, { [ALL_TRAFFIC]: "" }, { DISABLE_TELEMETRY: "1" }]) {
            await withOwnSwitches(own, () =>
              assert.rejects(fetchClaudePlanUsage(), {
                message:
                  "Claude reported no plan limits for this login. Run `claude login` with a Pro or Max account as the same OS user as the Marinara server.",
              }),
            );
          }
        },
      },
    ]);
  } finally {
    hooks.deregister();
    delete shared.marinaraFakeClaudeQuery;
    __setSdkForTesting(null);
    await rm(temporary, { recursive: true, force: true });
  }
}

// Without the SDK's platform package (the packaged desktop app, #11270), Claude Code comes from the computer's own
// install or a download that only a person's action starts. Nothing here reaches the network: the registry is a
// stand-in that serves a tiny archive made below.
const program = claudeCodeProgramName();
const NAME = "@anthropic-ai/claude-agent-sdk-test-platform";

/** One ustar entry: `type` "0" is a regular file, "2" a symbolic link. */
function tarEntry(name: string, body: string, type = "0", linkName = ""): Buffer {
  const data = Buffer.from(body, "utf8");
  const header = Buffer.alloc(512);
  header.write(name, 0, 100, "utf8");
  header.write("0000755\0", 100);
  header.write("0000000\0", 108);
  header.write("0000000\0", 116);
  header.write(`${data.length.toString(8).padStart(11, "0")}\0`, 124);
  header.write("00000000000\0", 136);
  header.write("        ", 148);
  header.write(type, 156);
  header.write(linkName, 157, 100, "utf8");
  header.write("ustar\u000000", 257);
  let sum = 0;
  for (const byte of header) sum += byte;
  header.write(`${sum.toString(8).padStart(6, "0")}\0 `, 148);
  return Buffer.concat([header, data, Buffer.alloc((512 - (data.length % 512)) % 512)]);
}
const tgz = (...entries: Buffer[]) => gzipSync(Buffer.concat([...entries, Buffer.alloc(1024)]));
const packageJson = tarEntry("package/package.json", JSON.stringify({ name: NAME, version: "9.9.9" }));
const goodArchive = tgz(packageJson, tarEntry(`package/${program}`, "claude 9.9.9\n"));
const buildOf = (archive: Buffer): ClaudeCodeBuild => ({
  name: NAME,
  version: "9.9.9",
  integrity: `sha512-${createHash("sha512").update(archive).digest("base64")}`,
  program,
  sizeBytes: 1234,
});

/** A resolver over a temporary downloads folder whose registry serves `archive`, after `gate` when given. */
function setup(
  root: string,
  options: {
    carries?: boolean;
    install?: ClaudeCodeInstall | null;
    archive?: Buffer;
    build?: ClaudeCodeBuild;
    gate?: Promise<void>;
    downloadEnabled?: boolean;
    findInstall?: () => Promise<ClaudeCodeInstall | null>;
    forgetInstall?: () => void;
  } = {},
) {
  const archive = options.archive ?? goodArchive;
  const build = options.build ?? buildOf(archive);
  const requests: string[] = [];
  const resolver = createClaudeCodeResolver({
    carries: () => options.carries ?? false,
    findInstall: options.findInstall ?? (async () => options.install ?? null),
    build: () => build,
    downloaded: (wanted) => downloadedClaudeCode(wanted, root),
    download: (wanted, onProgress) =>
      downloadClaudeCodeBuild(wanted, {
        root,
        onProgress,
        request: async (url) => {
          requests.push(url);
          await options.gate;
          return new Response(new Uint8Array(archive), { headers: { "content-length": String(archive.length) } });
        },
      }),
    downloadEnabled: () => options.downloadEnabled ?? true,
    forgetInstall: options.forgetInstall,
    platform: "linux",
  });
  return { resolver, requests, build };
}

/** Runs `check` with a fresh temporary downloads folder. */
async function withDownloads(check: (root: string) => Promise<void>) {
  const root = await mkdtemp(join(tmpdir(), "marinara-claude-code-"));
  try {
    await check(join(root, "claude-code"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}
const entries = async (root: string) => (await readdir(root).catch(() => [] as string[])).sort();
const asPerson = (resolver: ReturnType<typeof setup>["resolver"]) => asPersonAction(() => resolver.executableOption());

await runNamedCases([
  {
    name: "an install that carries the build runs it as before and never downloads",
    run: () =>
      withDownloads(async (root) => {
        const { resolver, requests } = setup(root, { carries: true });
        assert.deepEqual(await asPerson(resolver), {}, "the bundled build, as today");
        assert.deepEqual(await resolver.executableOption(), {});
        assert.equal((await resolver.status()).state, "ready");
        const host = setup(root, { carries: true, install: { path: "/opt/claude", version: "2.1.400" } });
        assert.deepEqual(await asPerson(host.resolver), { pathToClaudeCodeExecutable: "/opt/claude" });
        assert.deepEqual([...requests, ...host.requests], []);
        assert.deepEqual(await entries(root), []);
      }),
  },
  {
    name: "without the build, the computer's own Claude Code runs when it is new enough",
    run: () =>
      withDownloads(async (root) => {
        const { resolver, requests } = setup(root, { install: { path: "/opt/claude", version: "2.1.400" } });
        assert.deepEqual(await asPerson(resolver), { pathToClaudeCodeExecutable: "/opt/claude" });
        assert.equal((await resolver.status()).state, "ready");
        assert.deepEqual(requests, []);
      }),
  },
  {
    name: "without either, a person's action downloads the pinned package, and later calls reuse it",
    run: () =>
      withDownloads(async (root) => {
        const { resolver, requests } = setup(root);
        const old = join(root, "claude-agent-sdk-test-platform-1.0.0");
        await mkdir(old, { recursive: true });
        await writeFile(join(old, "package.json"), "{}");
        assert.deepEqual(await resolver.status(), {
          state: "missing",
          sizeBytes: 1234,
          downloadedBytes: 0,
          totalBytes: 0,
          error: null,
        });
        const option = await asPerson(resolver);
        const expected = join(root, "claude-agent-sdk-test-platform-9.9.9", program);
        assert.deepEqual(option, { pathToClaudeCodeExecutable: expected });
        assert.equal(await readFile(expected, "utf8"), "claude 9.9.9\n");
        if (process.platform !== "win32") assert.equal((await stat(expected)).mode & 0o111, 0o111, "executable");
        assert.deepEqual(requests, [
          "https://registry.npmjs.org/@anthropic-ai/claude-agent-sdk-test-platform/-/claude-agent-sdk-test-platform-9.9.9.tgz",
        ]);
        assert.deepEqual(await entries(root), ["claude-agent-sdk-test-platform-9.9.9"], "the old build is gone");
        assert.deepEqual(await resolver.executableOption(), option, "a background call uses the downloaded build");
        assert.equal((await resolver.status()).state, "ready");
        assert.equal(requests.length, 1);
      }),
  },
  {
    name: "a download with the wrong hash is refused and leaves nothing behind",
    run: () =>
      withDownloads(async (root) => {
        const old = join(root, "claude-agent-sdk-test-platform-1.0.0");
        await mkdir(old, { recursive: true });
        await writeFile(join(old, "package.json"), "{}");
        // The computer's own Claude Code, looked up through a cache like the real five-minute one.
        let installed: ClaudeCodeInstall | null = null;
        let cached: ClaudeCodeInstall | null | undefined;
        const { resolver, requests } = setup(root, {
          build: buildOf(tgz(packageJson)),
          findInstall: async () => (cached === undefined ? (cached = installed) : cached),
          forgetInstall: () => (cached = undefined),
        });
        await assert.rejects(asPerson(resolver), /SHA-512 mismatch.*Try again, or install Claude Code yourself/su);
        assert.deepEqual(await entries(root), ["claude-agent-sdk-test-platform-1.0.0"], "only what was there before");
        const status = await resolver.status();
        assert.equal(status.state, "failed", "the editor's read caches 'no Claude Code here' again");
        assert.match(status.error ?? "", /SHA-512 mismatch/u);
        await resolver.retry();
        assert.equal((await resolver.status()).state, "downloading", "Try again has started when it answers");
        while ((await resolver.status()).state === "downloading") await new Promise((done) => setTimeout(done, 5));
        assert.equal((await resolver.status()).state, "failed");
        installed = { path: "/opt/claude", version: "2.1.400" };
        assert.deepEqual(
          await asPerson(resolver),
          { pathToClaudeCodeExecutable: "/opt/claude" },
          "a Claude Code installed by hand after the failure runs on the next test",
        );
        assert.equal(requests.length, 2, "Try again downloaded once more; the hand install needs no download");
      }),
  },
  {
    name: "an archive entry that leaves the folder, or a link, is refused",
    run: () =>
      withDownloads(async (root) => {
        const escaping = tgz(packageJson, tarEntry("package/../../escaped", "x"));
        await assert.rejects(asPerson(setup(root, { archive: escaping }).resolver), /escapes the allowed directory/u);
        assert.equal(existsSync(join(root, "escaped")), false);
        assert.equal(existsSync(join(dirname(root), "escaped")), false);
        const linked = tgz(packageJson, tarEntry(`package/${program}`, "", "2", "/bin/sh"));
        await assert.rejects(asPerson(setup(root, { archive: linked }).resolver), /only regular files are unpacked/u);
        assert.deepEqual(await entries(root), []);
      }),
  },
  {
    name: "a background caller never starts a download, nor does anyone when downloads are off",
    run: () =>
      withDownloads(async (root) => {
        const { resolver, requests } = setup(root);
        await assert.rejects(resolver.executableOption(), /not on this computer yet\. Test this connection/u);
        await assert.rejects(
          asPersonAction(() => outsidePersonAction(() => resolver.executableOption())),
          /not on this computer yet/u,
          "work a person's action leaves behind, such as automatic translation, is background work",
        );
        assert.equal((await resolver.status()).state, "missing");
        const off = setup(root, { downloadEnabled: false });
        await assert.rejects(asPerson(off.resolver), /CLAUDE_SUBSCRIPTION_DOWNLOAD_CLI=false/u);
        assert.equal((await off.resolver.status()).state, "unavailable");
        assert.deepEqual([...requests, ...off.requests], []);
        assert.deepEqual(await entries(root), []);
      }),
  },
  {
    name: "two callers at once share one download",
    run: () =>
      withDownloads(async (root) => {
        let release!: () => void;
        const { resolver, requests } = setup(root, { gate: new Promise<void>((done) => (release = done)) });
        const first = asPerson(resolver);
        const second = asPerson(resolver);
        await new Promise((done) => setTimeout(done, 20));
        assert.equal((await resolver.status()).state, "downloading");
        await assert.rejects(resolver.executableOption(), /still downloading/u);
        release();
        const [a, b] = await Promise.all([first, second]);
        assert.deepEqual(a, b);
        assert.equal(requests.length, 1);

        // A caller still looking for an installed Claude Code while another caller's whole download runs uses it.
        let fresh = false;
        let looking: (() => void) | undefined;
        let holdLook = true;
        const late = setup(join(dirname(root), "late"), {
          forgetInstall: () => (fresh = true),
          findInstall: async () => {
            if (fresh && holdLook) await new Promise<void>((done) => (looking = done));
            fresh = false;
            return null;
          },
        });
        const slow = asPerson(late.resolver);
        while (!looking) await new Promise((done) => setTimeout(done, 1));
        holdLook = false;
        const done = await asPerson(late.resolver);
        looking();
        assert.deepEqual(await slow, done);
        assert.equal(late.requests.length, 1, "no second download");
      }),
  },
  {
    name: "the install's own build is found the way the SDK finds it, and its absence throws nothing",
    run: () =>
      withDownloads(async (root) => {
        const sdk = join(root, "node_modules", "@anthropic-ai", "claude-agent-sdk");
        await mkdir(sdk, { recursive: true });
        await writeFile(join(sdk, "package.json"), JSON.stringify({ name: "@anthropic-ai/claude-agent-sdk" }));
        await writeFile(join(sdk, "sdk.mjs"), "export {};\n");
        assert.equal(bundledClaudeCodeExecutable(join(sdk, "sdk.mjs")), null);
        const platformPackage = join(root, "node_modules", claudeCodePlatformPackages()[0]!);
        await mkdir(platformPackage, { recursive: true });
        await writeFile(join(platformPackage, "package.json"), "{}");
        await writeFile(join(platformPackage, program), "");
        assert.equal(
          await realpath(bundledClaudeCodeExecutable(join(sdk, "sdk.mjs")) ?? ""),
          await realpath(join(platformPackage, program)),
        );
      }),
  },
  {
    name: "the hash comes from the file the server build writes, for the version the SDK pins",
    run: () =>
      withDownloads(async (root) => {
        await mkdir(root, { recursive: true });
        const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
        const sdkPackage = join(dirname(requireServer.resolve("@anthropic-ai/claude-agent-sdk")), "package.json");
        const pinned = JSON.parse(await readFile(sdkPackage, "utf8")).optionalDependencies as Record<string, string>;
        const name = claudeCodePlatformPackages().find((candidate) => pinned[candidate]);
        const file = join(root, "claude-code-integrity.json");
        assert.match(claudeCodeBuild(file) as string, /no Claude Code checksums/u, "no file, no download");
        if (!name) return console.log("skip - the Agent SDK has no Claude Code build for this system");
        const integrity = `sha512-${"A".repeat(86)}==`;
        await writeFile(file, JSON.stringify({ [`${name}@0.0.0`]: integrity }));
        assert.match(claudeCodeBuild(file) as string, /no Claude Code build for this system/u, "another version");
        await writeFile(file, JSON.stringify({ [`${name}@${pinned[name]}`]: integrity }));
        assert.deepEqual(
          { ...(claudeCodeBuild(file) as ClaudeCodeBuild), sizeBytes: null },
          { name, version: pinned[name], integrity, program, sizeBytes: null },
        );
      }),
  },
]);

// Signing in from the connection window (#11270) runs `claude auth status` and `claude auth login`. A fake Claude Code
// stands in: a Node script run by this Node, so it works on Windows too, that records each call and its pid. Its
// account fields and one-time values must never reach a status answer, a failure message or the log.
const SECRET_EMAIL = "secret.person@example.test";
const SECRET_ORG = "Secret Org Name";
const ONE_TIME = "q1W2e3R4t5Y6u7I8o9P0aSdFgHjKlZxCvBnMqWeRtYu";
const FAKE_CLAUDE = `import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const dir = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
appendFileSync(join(dir, "calls.log"), args.join(" ") + "\\n", "utf8");
appendFileSync(join(dir, "traffic.log"), args.join(" ") + "=" + process.env.${ALL_TRAFFIC} + "\\n", "utf8");
if (args[0] === "auth" && args[1] === "status") {
  const loggedIn = existsSync(join(dir, "signed-in"));
  // With slow-status, the first status check answers three seconds late.
  if (existsSync(join(dir, "slow-status"))) {
    try {
      writeFileSync(join(dir, "slow-claimed"), String(process.pid), { flag: "wx" });
      await new Promise((done) => setTimeout(done, 3000));
    } catch {}
  }
  // With hold-status, every status check waits until that file is gone.
  while (existsSync(join(dir, "hold-status"))) await new Promise((done) => setTimeout(done, 20));
  process.stdout.write(JSON.stringify({ loggedIn, authMethod: loggedIn ? "claude.ai" : "none",
    email: ${JSON.stringify(SECRET_EMAIL)}, orgName: ${JSON.stringify(SECRET_ORG)}, subscriptionType: "max" }));
  process.exitCode = loggedIn ? 0 : 1;
} else if (args[0] === "auth" && args[1] === "login") {
  writeFileSync(join(dir, "login.pid"), String(process.pid), "utf8");
  process.stdout.write("If the browser didn't open, visit:\\nhttps://claude.ai/oauth/authorize?${ONE_TIME}\\n");
  const mode = readFileSync(join(dir, "mode"), "utf8").trim();
  if (mode === "succeed") {
    setTimeout(() => { writeFileSync(join(dir, "signed-in"), "", "utf8"); process.exit(0); }, 300);
  } else if (mode === "fail") {
    process.stderr.write("Couldn't log in: the code ${ONE_TIME} was refused at " +
      "https://platform.claude.com/oauth/code/callback?code=${ONE_TIME}&state=${ONE_TIME} for ${SECRET_EMAIL}\\n");
    process.exit(1);
  } else {
    // Windows ends a process outright, so there this exits at once.
    if (mode === "slow-stop") process.on("SIGTERM", () => setTimeout(() => process.exit(143), 800));
    setInterval(() => {}, 60_000);
  }
}
`;
const signedOutReady = { state: "ready", sizeBytes: null, downloadedBytes: 0, totalBytes: 0, error: null } as const;
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
};
async function until(check: () => boolean | Promise<boolean>, what: string, ms = 10_000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) if (await check()) return;
  assert.fail(`timed out waiting until ${what}`);
}

/**
 * A sign-in over a fresh fake Claude Code; `mode` is what its `auth login` does: succeed, fail or hang (slow-stop:
 * hang, and take a moment to exit when asked to stop).
 */
async function withFakeClaude(
  mode: "succeed" | "fail" | "hang" | "slow-stop",
  check: (fake: {
    signIn: ReturnType<typeof createClaudeSignIn>;
    calls: (prefix: string) => Promise<number>;
    loginPid: () => Promise<number>;
    dir: string;
  }) => Promise<void>,
  options: Partial<ClaudeSignInSources> = {},
) {
  const dir = await mkdtemp(join(tmpdir(), "marinara-claude-sign-in-"));
  const script = join(dir, "fake-claude.mjs");
  await writeFile(script, FAKE_CLAUDE, "utf8");
  await writeFile(join(dir, "mode"), mode, "utf8");
  const signIn = createClaudeSignIn({
    program: async () => script,
    run: (fake, args, runOptions) => runClaudeCodeCommand(process.execPath, [fake, ...args], runOptions),
    ...options,
  });
  const calls = async (prefix: string) =>
    (await readFile(join(dir, "calls.log"), "utf8").catch(() => "")).split("\n").filter((l) => l.startsWith(prefix))
      .length;
  const readPid = async () => Number(await readFile(join(dir, "login.pid"), "utf8").catch(() => "0"));
  // The fake writes its pid once Node has started it.
  const loginPid = async () => {
    await until(async () => (await readPid()) > 0, "the sign-in command starts");
    return readPid();
  };
  try {
    await check({ signIn, calls, loginPid, dir });
  } finally {
    await signIn.shutdown();
    const pid = await readPid();
    if (pid && alive(pid)) process.kill(pid, "SIGKILL");
    await rm(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}
const settled = (signIn: ReturnType<typeof createClaudeSignIn>) => async () =>
  !["starting", "waiting"].includes((await signIn.status()).state);
const waiting = (signIn: ReturnType<typeof createClaudeSignIn>) => async () =>
  (await signIn.status()).state === "waiting";

// Everything the sign-in logs, to check that nothing from Claude Code's answers is in it.
const logged: string[] = [];
const levels = ["debug", "info", "warn", "error"] as const;
const originalLog = Object.fromEntries(levels.map((level) => [level, logger[level]]));
for (const level of levels) {
  logger[level] = ((...args: unknown[]) => {
    logged.push(JSON.stringify(args, (_key, value) => (value instanceof Error ? value.message : value)));
  }) as never;
}
const packagedBefore = process.env.MARINARA_PACKAGED_APP;
const serverRequire = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = serverRequire("fastify") as typeof import("fastify").default;
const { claudeCodeRoutes } = await import("../../../packages/server/src/routes/connections.routes.js");
/** What the shell adds to its window's requests. */
const fromWindow = { [WINDOW_SECRET_HEADER]: windowSecret };
/** The sign-in routes behind the hook that app.ts puts first. */
function signInApp(signIn: ReturnType<typeof createClaudeSignIn>) {
  const app = Fastify();
  app.addHook("onRequest", appWindowHook);
  claudeCodeRoutes(app, { status: async () => signedOutReady, retry: async () => {}, signIn });
  return app;
}
try {
  await runNamedCases([
    {
      name: "signed out, a press signs in once; a second press joins it; a clean exit and a login end signed in",
      run: () =>
        withFakeClaude("succeed", async ({ signIn, calls }) => {
          assert.deepEqual(await signIn.status(), { account: "signed_out", state: "idle", error: null });
          signIn.start();
          signIn.start();
          await until(waiting(signIn), "the browser waits");
          signIn.start();
          await until(settled(signIn), "the sign-in ends");
          assert.deepEqual(await signIn.status(), { account: "signed_in", state: "idle", error: null });
          assert.equal(await calls("auth login"), 1, "one sign-in command for three presses");
        }),
    },
    {
      name: "Cancel stops the sign-in command and nothing is left running",
      run: () =>
        withFakeClaude("hang", async ({ signIn, loginPid }) => {
          signIn.start();
          await until(waiting(signIn), "the browser waits");
          const pid = await loginPid();
          assert.ok(alive(pid));
          signIn.cancel();
          assert.deepEqual(await signIn.status(), { account: "signed_out", state: "idle", error: null });
          await until(() => !alive(pid), "the sign-in command exits");
        }),
    },
    {
      name: "a press right after Cancel starts no second sign-in command until the cancelled one has exited",
      run: () =>
        withFakeClaude("slow-stop", async ({ signIn, calls, loginPid }) => {
          signIn.start();
          await until(waiting(signIn), "the browser waits");
          const first = await loginPid();
          signIn.cancel();
          signIn.start();
          while (alive(first)) {
            // The first one may exit while the count is read; only a second call while it still runs counts.
            if ((await calls("auth login")) > 1) assert.ok(!alive(first), "no second command while the first runs");
            await sleep(20);
          }
          await until(async () => (await calls("auth login")) === 2, "the second sign-in command starts");
          await until(waiting(signIn), "the browser waits again");
        }),
    },
    {
      name: "a second Cancel while the first cancelled command still exits keeps the next press waiting for it",
      run: () =>
        withFakeClaude("slow-stop", async ({ signIn, calls, loginPid, dir }) => {
          signIn.start();
          await until(waiting(signIn), "the browser waits");
          const first = await loginPid();
          signIn.cancel();
          // The second press is cancelled during its status check, which waits until then, so it starts no login.
          await writeFile(join(dir, "hold-status"), "", "utf8");
          signIn.start();
          await until(async () => (await calls("auth status")) === 2, "the second press checks the login");
          signIn.cancel();
          await rm(join(dir, "hold-status"));
          signIn.start();
          while (alive(first)) {
            if ((await calls("auth login")) > 1) assert.ok(!alive(first), "no second command while the first runs");
            await sleep(20);
          }
          await until(async () => (await calls("auth login")) === 2, "the next sign-in command starts");
          await until(waiting(signIn), "the browser waits again");
        }),
    },
    {
      name: "Cancel during the sign-in's first status check stops that check too",
      run: () =>
        withFakeClaude("hang", async ({ signIn, dir }) => {
          await writeFile(join(dir, "slow-status"), "", "utf8");
          const claimed = async () => Number(await readFile(join(dir, "slow-claimed"), "utf8").catch(() => "0"));
          signIn.start();
          await until(async () => (await claimed()) > 0, "the status check starts");
          const pid = await claimed();
          signIn.cancel();
          await until(() => !alive(pid), "the status check exits", 1_500);
        }),
    },
    {
      name: "a status read that overlaps a press reports the sign-in, not idle",
      run: () =>
        withFakeClaude("hang", async ({ signIn }) => {
          const read = signIn.status();
          signIn.start();
          assert.notEqual((await read).state, "idle");
        }),
    },
    {
      name: "a status read that a whole sign-in overtakes does not answer with the login from before it",
      run: () =>
        withFakeClaude("succeed", async ({ signIn, calls, dir }) => {
          await writeFile(join(dir, "slow-status"), "", "utf8");
          const read = signIn.status();
          await until(async () => (await calls("auth status")) === 1, "the slow status check starts");
          signIn.start();
          await until(settled(signIn), "the sign-in ends");
          assert.notDeepEqual(await read, { account: "signed_out", state: "idle", error: null });
        }),
    },
    {
      name: "the login status and the sign-in start Claude Code with its background traffic off",
      run: () =>
        withOwnSwitches({}, () =>
          withFakeClaude("succeed", async ({ signIn, dir }) => {
            signIn.start();
            await until(settled(signIn), "the sign-in ends");
            const commands = (await readFile(join(dir, "traffic.log"), "utf8")).trim().split("\n");
            assert.deepEqual([...new Set(commands)].sort(), ["auth login=1", "auth status --json=1"]);
          }),
        ),
    },
    {
      name: "a cut stderr tail drops the piece of a word at its start",
      run: async () => {
        const script = "process.stderr.write('x'.repeat(5000) + ' the reason')";
        const { stderr } = await runClaudeCodeCommand(process.execPath, ["-e", script]).ended;
        assert.equal(stderr.trim(), "the reason");
      },
    },
    {
      name: "the error advice names the Sign in button only in the desktop app, and not for a connection with its own key",
      run: () => {
        try {
          process.env.MARINARA_PACKAGED_APP = "true";
          assert.match(claudeSignInAdvice("run claude login", false), /press Sign in$/u);
          assert.equal(claudeSignInAdvice("run claude login", true), "run claude login");
          delete process.env.MARINARA_PACKAGED_APP;
          assert.equal(claudeSignInAdvice("run claude login", false), "run claude login");
        } finally {
          delete process.env.MARINARA_PACKAGED_APP;
        }
      },
    },
    {
      name: "the time limit stops the sign-in command and ends as failed",
      run: () =>
        withFakeClaude(
          "hang",
          async ({ signIn, loginPid }) => {
            signIn.start();
            await until(waiting(signIn), "the browser waits");
            const pid = await loginPid();
            await until(settled(signIn), "the time limit ends the sign-in");
            const status = await signIn.status();
            assert.equal(status.state, "failed");
            assert.match(status.error ?? "", /was not finished within/u);
            await until(() => !alive(pid), "the sign-in command exits");
          },
          { timeLimitMs: 400 },
        ),
    },
    {
      name: "the server's shutdown stops the sign-in command",
      run: () =>
        withFakeClaude("hang", async ({ signIn, loginPid }) => {
          process.env.MARINARA_PACKAGED_APP = "true";
          const app = signInApp(signIn);
          const pressed = await app.inject({ method: "POST", url: "/claude-code/sign-in", headers: fromWindow });
          assert.equal(pressed.statusCode, 200);
          await until(waiting(signIn), "the browser waits");
          const pid = await loginPid();
          await app.close();
          await until(() => !alive(pid), "the sign-in command exits");
        }),
    },
    {
      name: "a failing sign-in ends as failed, and its message holds no address and no one-time value",
      run: () =>
        withFakeClaude("fail", async ({ signIn }) => {
          signIn.start();
          await until(settled(signIn), "the sign-in ends");
          const status = await signIn.status();
          assert.equal(status.state, "failed");
          assert.match(status.error ?? "", /^Couldn't log in: the code was refused at for$/u);
          for (const secret of ["http", "claude.ai", "claude.com", ONE_TIME, "code=", "state=", SECRET_EMAIL]) {
            assert.ok(!status.error?.includes(secret), `the message leaves out ${secret}`);
          }
        }),
    },
    {
      name: "the signed-in check runs once for many status reads inside its cache time, and never unasked",
      run: () =>
        withFakeClaude(
          "hang",
          async ({ signIn, calls }) => {
            await sleep(100);
            assert.equal(await calls("auth status"), 0, "nothing runs before the window asks");
            await Promise.all([signIn.status(), signIn.status(), signIn.status()]);
            await signIn.status();
            assert.equal(await calls("auth status"), 1);
            await sleep(400);
            await signIn.status();
            assert.equal(await calls("auth status"), 2, "asked again once the answer is old");
          },
          { cacheMs: 300 },
        ),
    },
    {
      name: "only signed in or not is kept from Claude Code's answer: not in a status answer, not in the log",
      run: () =>
        withFakeClaude("succeed", async ({ signIn }) => {
          logged.length = 0;
          const answers = [JSON.stringify(await signIn.status())];
          signIn.start();
          await until(settled(signIn), "the sign-in ends");
          answers.push(JSON.stringify(await signIn.status()));
          assert.ok(logged.length > 0, "the sign-in logs its steps");
          for (const text of [...answers, ...logged]) {
            for (const secret of [SECRET_EMAIL, SECRET_ORG, ONE_TIME, "max"]) assert.ok(!text.includes(secret), text);
          }
        }),
    },
    {
      name: "the window's secret leaves the environment as the server loads, so no program it starts inherits it",
      run: async () => {
        assert.ok(!(WINDOW_SECRET_ENV in process.env));
        const { stdout } = await runClaudeCodeCommand(
          process.execPath,
          ["-e", "console.log(JSON.stringify(process.env))"],
          { readStdout: true },
        ).ended;
        assert.ok(stdout.includes("PATH") || stdout.includes("Path"), "the program got an environment");
        assert.ok(!stdout.includes(windowSecret));
      },
    },
    {
      name: "outside the desktop app, from another computer, through a proxy on this one, or without the window's secret, each sign-in route refuses",
      run: () =>
        withFakeClaude("hang", async ({ signIn, calls }) => {
          const app = signInApp(signIn);
          // A proxy on this computer gives itself away by a forwarding header, or by a Host or a browser page that
          // names another computer. It is refused even where its visitors may skip the login.
          const proxied = [
            { "x-forwarded-for": "203.0.113.9" },
            { host: "marinara.example.com" },
            { host: "localhost", origin: "https://marinara.example.com" },
          ];
          const refusals: {
            packaged?: string;
            remoteAddress: string;
            headers: Record<string, string>;
            proxyLogin: string;
          }[] = [
            { remoteAddress: "127.0.0.1", headers: fromWindow, proxyLogin: "true" },
            { packaged: "true", remoteAddress: "192.168.1.20", headers: fromWindow, proxyLogin: "true" },
            ...proxied.flatMap((headers) =>
              ["true", "false"].map((proxyLogin) => ({
                packaged: "true",
                remoteAddress: "127.0.0.1",
                headers: { ...headers, ...fromWindow },
                proxyLogin,
              })),
            ),
            // Another program on this computer, or a proxy here that gives itself away by nothing.
            ...[
              {},
              { [WINDOW_SECRET_HEADER]: "" },
              { [WINDOW_SECRET_HEADER]: "wrong" },
              { [WINDOW_SECRET_HEADER]: windowSecret.replace(/^./u, (first) => (first === "A" ? "B" : "A")) },
              { [WINDOW_SECRET_HEADER]: `${windowSecret}, ${windowSecret}` },
            ].map((headers) => ({ packaged: "true", remoteAddress: "127.0.0.1", headers, proxyLogin: "true" })),
          ];
          const proxyLoginBefore = process.env.REQUIRE_AUTH_FOR_LOOPBACK_PROXY;
          try {
            for (const { packaged, remoteAddress, headers, proxyLogin } of refusals) {
              if (packaged) process.env.MARINARA_PACKAGED_APP = packaged;
              else delete process.env.MARINARA_PACKAGED_APP;
              process.env.REQUIRE_AUTH_FOR_LOOPBACK_PROXY = proxyLogin;
              const from = `${remoteAddress} ${JSON.stringify(headers)} proxy login ${proxyLogin}`;
              const read = await app.inject({ method: "GET", url: "/claude-code", remoteAddress, headers });
              assert.deepEqual(read.json(), signedOutReady, `${from}: no sign-in offered`);
              for (const url of ["/claude-code/sign-in", "/claude-code/sign-in/cancel"]) {
                const refused = await app.inject({ method: "POST", url, remoteAddress, headers });
                assert.equal(refused.statusCode, 403, `${url} from ${from}`);
                assert.match(refused.json().error, /only in the desktop app/u);
              }
            }
            assert.equal(await calls("auth"), 0, "a refused request runs no Claude Code");
            process.env.MARINARA_PACKAGED_APP = "true";
            const offered = await app.inject({ method: "GET", url: "/claude-code", headers: fromWindow });
            assert.deepEqual(offered.json().signIn, { account: "signed_out", state: "idle", error: null });
            const cancel = { method: "POST", url: "/claude-code/sign-in/cancel", headers: fromWindow } as const;
            const cancelled = await app.inject(cancel);
            assert.equal(cancelled.statusCode, 200);
            assert.ok(cancelled.json().signIn, "the window may cancel, too");
          } finally {
            if (proxyLoginBefore === undefined) delete process.env.REQUIRE_AUTH_FOR_LOOPBACK_PROXY;
            else process.env.REQUIRE_AUTH_FOR_LOOPBACK_PROXY = proxyLoginBefore;
            await app.close();
          }
        }),
    },
    {
      name: "no route or package reads the window's secret off a request, right or wrong",
      run: async () => {
        const app = Fastify();
        app.addHook("onRequest", appWindowHook);
        app.get("/headers", async ({ headers, raw }) => ({
          headers,
          distinct: raw.headersDistinct,
          list: raw.rawHeaders,
        }));
        // Over a real connection: only there are all three Node's own.
        const url = `${await app.listen({ port: 0, host: "127.0.0.1" })}/headers`;
        for (const sent of [windowSecret, "a-wrong-one"]) {
          const headers = { [WINDOW_SECRET_HEADER]: sent };
          const seen = await (await fetch(url, { headers: { ...headers, "x-kept": "1" } })).json();
          assert.equal(seen.headers["x-kept"], "1");
          assert.deepEqual(seen.distinct["x-kept"], ["1"]);
          assert.equal(seen.list[seen.list.indexOf("x-kept") + 1], "1");
          assert.ok(!(WINDOW_SECRET_HEADER in seen.headers));
          assert.ok(!JSON.stringify(seen).includes(sent), "Node's own lists do not hold it either");
        }
        await app.close();
      },
    },
    {
      name: "a connection with its own key, or a signed-in Claude Code, is not offered the sign-in",
      run: () => {
        const offered = (account: "signed_in" | "signed_out" | "unknown") => ({
          ...signedOutReady,
          signIn: { account, state: "idle" as const, error: null },
        });
        assert.equal(showsClaudeSignIn(offered("signed_out"), false), true);
        assert.equal(showsClaudeSignIn(offered("unknown"), false), true);
        assert.equal(showsClaudeSignIn(offered("signed_out"), true), false, "the connection's own key bills the API");
        assert.equal(showsClaudeSignIn(offered("signed_in"), false), false);
        assert.equal(showsClaudeSignIn(signedOutReady, false), false, "not offered here");
      },
    },
  ]);
} finally {
  for (const level of levels) logger[level] = originalLog[level] as never;
  if (packagedBefore === undefined) delete process.env.MARINARA_PACKAGED_APP;
  else process.env.MARINARA_PACKAGED_APP = packagedBefore;
}

console.log("claude-subscription installed CLI regression passed");
