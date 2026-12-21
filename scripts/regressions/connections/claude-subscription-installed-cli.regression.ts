import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { gzipSync } from "node:zlib";
import { logger } from "../../../packages/server/src/lib/logger.js";
import {
  bundledClaudeCodeExecutable,
  claudeCodePlatformPackages,
  claudeCodeProgramName,
} from "../../../packages/server/src/platform/claude-code-cli.js";
import {
  claudeCodeBuild,
  downloadClaudeCodeBuild,
  downloadedClaudeCode,
  type ClaudeCodeBuild,
} from "../../../packages/server/src/platform/claude-code-download.js";
import {
  __setSdkForTesting,
  ClaudeSubscriptionProvider,
} from "../../../packages/server/src/services/llm/providers/claude-subscription.provider.js";
import {
  asPersonAction,
  outsidePersonAction,
  compareVersions,
  createClaudeCodeResolver,
  findClaudeCodeInstall,
  readClaudeCodeModelCatalog,
  type ClaudeCodeInstall,
} from "../../../packages/server/src/services/llm/providers/claude-subscription/installed-cli.js";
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

  // Model catalog: only the signed-in organization's newest catalog, gated by CLI version.
  const org = "11111111-2222-3333-4444-555555555555";
  const catalogDir = join(home, ".claude", "cache", "model-catalog");
  await mkdir(catalogDir, { recursive: true });
  assert.deepEqual(await readClaudeCodeModelCatalog("2.1.294", { env: {}, home }), [], "no account, no catalog");
  await writeFile(join(home, ".claude.json"), JSON.stringify({ oauthAccount: { organizationUuid: org } }));
  const catalog = (fetchedAt: number, models: unknown[]) =>
    JSON.stringify({ fetchedAt, catalog: { surface: "cc", config: { models } } });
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

console.log("claude-subscription installed CLI regression passed");
