// The callers of the phone build's off switches (#11270). The route table, the error handler and the services that
// call a platform module whose web version refuses are built through the phone build's switch, as the phone builds
// them, and run on the host router: a refused action answers 501 with its reason, /api/health answers without the
// memory it cannot read, a refused write keeps nothing in memory, and nothing in the saved data is switched off or
// rolled back because the device lacks a feature. None of it logs a warning or an error. The phone's files
// (platform-web/device-files.ts) run on an in-memory backend that starts with this test's data folder; the platform
// modules without a web version stay Node's and use that folder on disk.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, posix, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { bundleWithSwitch } from "../../web-core-switch.mjs";
import { MemoryBackend } from "../fixtures/device-files-backend.ts";
import { runNamedCases } from "../fixtures/named-cases.ts";
import { loadPhoneBundle } from "../fixtures/phone-bundle.ts";

// The phone's paths are POSIX paths (platform-web/node/path.ts), which cannot name a Windows data folder.
if (sep !== "/") {
  console.info("web-core-refused-callers: skipped, the phone build's POSIX paths cannot name a Windows data folder");
  process.exit(0);
}

const root = fileURLToPath(new URL("../../../", import.meta.url));
// Its real path: the phone's files hold no links, so both sides must name the folder the same way.
const dir = realpathSync(mkdtempSync(join(tmpdir(), "web-core-refused-callers-")));
const dataDir = join(dir, "data");
// The Node modules the bundle loads read this process's settings, and the phone gets the same folder.
process.env.DATA_DIR = dataDir;
process.env.LOG_LEVEL = "silent";

type Plugin = { name: string; setup: (build: never) => void };
type Any = any;

/** A module the build imports first, which hands the phone's settings over as the app does before it loads the core. */
function handOver(settings: Record<string, string>): Plugin {
  return {
    name: "host-hand-over",
    setup(build: {
      onResolve: (options: object, run: () => object) => void;
      onLoad: (options: object, run: () => object) => void;
    }) {
      build.onResolve({ filter: /^host-hand-over$/ }, () => ({ path: "host-hand-over", namespace: "host-hand-over" }));
      build.onLoad({ filter: /.*/, namespace: "host-hand-over" }, () => ({
        contents:
          'import { provideHostSettings } from "./packages/server/src/platform-web/host-settings.ts";\n' +
          `provideHostSettings(${JSON.stringify(settings)});\n`,
        resolveDir: root,
        loader: "js",
      }));
    },
  };
}

/**
 * `files` (paths under packages/server/src) built for a phone, with `settings` handed over first. As the app starts:
 * the settings, the logger and the phone's files load with the bundle, and `loadCore()` loads `core` once the files
 * are open. The platform modules without a web version stay Node's: the bundle imports them from their files. The
 * bundle is written to a file, so a module that finds its own folder from import.meta.url gets a file URL.
 */
async function buildForPhone(
  settings: Record<string, string>,
  files: Record<string, string>,
  core: Record<string, string>,
) {
  const source = (file: string) => JSON.stringify(`./packages/server/src/${file}`);
  const entry = [
    'import "host-hand-over";',
    ...Object.entries(files).map(([name, file]) => `export * as ${name} from ${source(file)};`),
    "export const loadCore = async () => ({",
    ...Object.entries(core).map(([name, file]) => `  ${name}: await import(${source(file)}),`),
    "});",
  ];
  const { result } = await bundleWithSwitch(
    {
      stdin: { contents: entry.join("\n"), resolveDir: root, sourcefile: "phone.ts", loader: "ts" },
      bundle: true,
      write: false,
      format: "esm",
      platform: "browser",
      logLevel: "silent",
      plugins: [handOver(settings)],
    },
    { root, mode: "probe" },
  );
  const text = result.outputFiles[0]!.text.replace(/"platform:([^"]+)"/gu, (_whole, module: string) =>
    JSON.stringify(pathToFileURL(posix.join(root, module)).href),
  );
  return loadPhoneBundle<any>(text);
}

// A package with server code, installed at 2.0.0 over 1.0.0: on a computer whose package code fails, it would roll
// back to 1.0.0. Written before the core loads, so the package manager reads it as it reads a profile at start-up.
const PACKAGE_ID = "phone-server-code";
function packageVersion(version: string) {
  const source = "export function activate() {}\n";
  const manifest = {
    schemaVersion: 1,
    id: PACKAGE_ID,
    name: PACKAGE_ID,
    version,
    description: "A package with server code",
    engine: { min: "2.3.0", maxExclusive: "3.0.0" },
    kind: ["agent"],
    entrypoints: { server: "server.mjs" },
    permissions: [],
    restartRequired: false,
    files: [
      {
        path: "server.mjs",
        bytes: Buffer.byteLength(source),
        sha256: createHash("sha256").update(source).digest("hex"),
      },
    ],
  };
  const folder = join(dataDir, "capability-packages", "versions", PACKAGE_ID, version);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "server.mjs"), source, "utf8");
  writeFileSync(join(folder, "manifest.json"), JSON.stringify(manifest), "utf8");
  return manifest;
}
const previousManifest = packageVersion("1.0.0");
const currentManifest = packageVersion("2.0.0");
writeFileSync(
  join(dataDir, "capability-packages", "installed.json"),
  JSON.stringify({
    schemaVersion: 1,
    packages: [
      {
        id: PACKAGE_ID,
        version: "2.0.0",
        manifest: currentManifest,
        installedAt: new Date().toISOString(),
        status: "active",
        readiness: "ready",
        error: null,
        legacy: false,
        previousVersion: "1.0.0",
        previousManifest,
      },
    ],
  }),
  "utf8",
);
// The game assets folder, which the phone's start-up fills (app.ts) and platform/game-asset-folder.ts, still Node's,
// reads on this disk.
mkdirSync(join(dataDir, "game-assets"));

// The phone's logger writes through the console (pino's browser build), whose methods it keeps when it is made, so
// they are replaced before the build loads. While a case's phone work runs, every warning and error is kept here
// instead of printed.
let logged: string[] | null = null;
for (const level of ["warn", "error"] as const) {
  const print = console[level].bind(console);
  console[level] = (...args: unknown[]) => {
    if (!logged) return print(...args);
    logged.push(`${level}: ${args.map((arg) => (typeof arg === "string" ? arg : JSON.stringify(arg))).join(" ")}`);
  };
}

// The notices route's background fetch is switched off: the test hands the phone no HTTP and reaches no network.
const shell = await buildForPhone(
  {
    DATA_DIR: dataDir,
    LOG_LEVEL: "warn",
    NODE_ENV: "production",
    MULTIPLAYER_ENABLED: "true",
    MARINARA_NOTICES_ENABLED: "false",
  },
  { log: "lib/logger.ts", deviceFiles: "platform-web/device-files.ts" },
  {
    router: "host-router/index.ts",
    errors: "middleware/error-handler.ts",
    routes: "routes/index.ts",
    health: "routes/health.routes.ts",
    db: "db/connection.ts",
    gameAssets: "services/game/asset-manifest.service.ts",
    characters: "services/storage/characters.storage.ts",
    connections: "services/storage/connections.storage.ts",
    mariDb: "services/mari-db/mari-db.service.ts",
    workspace: "services/professor-mari/workspace-agent.service.ts",
    quickEdit: "services/professor-mari/quick-edit-proposal.ts",
    packages: "services/capability-packages/package-manager.service.ts",
    packageRuntime: "services/capability-packages/capability-module-runtime.service.ts",
    extensions: "services/extensions/personal-extension-storage.service.ts",
    extensionRuntime: "services/extensions/personal-server-extension-runtime.ts",
  },
);
await shell.deviceFiles.openDeviceFiles(MemoryBackend.fromFolder(dataDir), dataDir);
const phone = { ...shell, ...(await shell.loadCore()) };

/** Runs `work` and fails if the phone logged a warning or an error meanwhile. */
async function quietly(work: () => Promise<void>) {
  logged = [];
  try {
    await work();
  } finally {
    const lines = logged;
    logged = null;
    assert.deepEqual(lines, [], "nothing is logged for a feature that is off");
  }
}

const db = await phone.db.getDB();
const app = new phone.router.HostRouter({ bodyLimit: 1024 * 1024 });
app.setErrorHandler(phone.errors.errorHandler);
app.decorate("db", db);
await phone.routes.registerRoutes(app);
phone.health.registerHealthRoute(app);
await app.ready();

async function ask(method: string, url: string, payload?: unknown) {
  const response = await app.inject({
    method,
    url,
    remoteAddress: "127.0.0.1",
    headers: payload === undefined ? {} : { "content-type": "application/json" },
    payload: payload === undefined ? undefined : JSON.stringify(payload),
  });
  return { status: response.statusCode, json: response.body ? JSON.parse(response.body) : undefined };
}

/** A refusal's answer: 501, the feature's name in the reason, and the code a client tests for. */
function assertRefused(answer: { status: number; json: Any }, feature: string) {
  assert.deepEqual(answer, {
    status: 501,
    json: { error: `${feature} is not available on this device.`, code: "ERR_NOT_AVAILABLE_ON_DEVICE" },
  });
}

const tinyPng = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
const invite = (() => {
  const invitation = {
    version: 1,
    origin: "https://192.0.2.1:8443/",
    roomId: "phone-room-1",
    invite: "i".repeat(43),
    fingerprint: "a".repeat(64),
    expiresAt: new Date(Date.now() + 60 * 60_000).toISOString(),
  };
  return `ME1.${Buffer.from(JSON.stringify(invitation)).toString("base64url")}`;
})();

try {
  await runNamedCases([
    {
      name: "a warning or an error the phone logs fails the quiet check",
      run: async () => {
        for (const level of ["warn", "error"] as const) {
          await assert.rejects(
            quietly(async () => phone.log.logger[level]("A line the check must catch")),
            /nothing is logged/u,
          );
        }
      },
    },
    {
      name: "/api/health answers with what a phone knows and leaves out the memory it cannot read",
      run: () =>
        quietly(async () => {
          const answer = await ask("GET", "/api/health");
          assert.equal(answer.status, 200, JSON.stringify(answer.json));
          assert.equal(answer.json.status, "ok");
          assert.equal(typeof answer.json.version, "string", "the full answer, not the signed-out one");
          assert.ok("storage" in answer.json);
          assert.equal("memory" in answer.json, false);
        }),
    },
    {
      name: "a refused action answers 501 with its reason through routes that catch their own errors",
      run: () =>
        quietly(async () => {
          assertRefused(await ask("POST", "/api/fonts/open-folder"), "Opening a folder in the file manager");
          // Start-up makes the game assets folder (app.ts).
          phone.gameAssets.ensureAssetDirs();
          assertRefused(await ask("POST", "/api/game-assets/open-folder"), "Opening a folder in the file manager");
          assertRefused(
            await ask("POST", "/api/sprites/cleanup", {
              cells: [{ expression: "neutral", base64: tinyPng }],
              engine: "backgroundremover",
            }),
            "The AI background remover",
          );
          const video = await phone.connections
            .createConnectionsStorage(db)
            .create({ name: "Video", provider: "video_generation", model: "clip", baseUrl: "https://192.0.2.1/" });
          assertRefused(
            await ask("POST", "/api/sprites/generate-animated-expressions", {
              connectionId: video.id,
              appearance: "A small fox",
              expressions: ["neutral"],
            }),
            "Turning video clips into GIFs with ffmpeg",
          );
          assert.equal((await ask("PUT", "/api/multiplayer/settings", { enabled: true, consent: true })).status, 200);
          assertRefused(
            await ask("POST", "/api/multiplayer/preview", { inviteCode: invite }),
            "Joining a multiplayer room",
          );
          assertRefused(
            await ask("POST", "/api/multiplayer/join", {
              inviteCode: invite,
              password: "a long enough room password",
              displayName: "Phone guest",
              persona: { name: "Phone guest", description: "" },
              consent: true,
            }),
            "Joining a multiplayer room",
          );
        }),
    },
    {
      name: "a refused local-model settings write keeps the old value",
      run: () =>
        quietly(async () => {
          const before = (await ask("GET", "/api/local-models")).json.settings.idleUnloadMinutes;
          const other = before === 5 ? 30 : 5;
          assertRefused(
            await ask("PATCH", "/api/local-models/settings", { idleUnloadMinutes: other }),
            "Running local models",
          );
          assert.equal((await ask("GET", "/api/local-models")).json.settings.idleUnloadMinutes, before);
        }),
    },
    {
      name: "Professor Mari's help answers, a command of hers that runs git refuses, and a dry run is in her history",
      run: () =>
        quietly(async () => {
          const help = await ask("POST", "/api/professor-mari/workspace/db/command", { argv: ["db", "help"] });
          assert.equal(help.status, 200);
          assert.equal(help.json.ok, true, JSON.stringify(help.json));
          assert.match(help.json.output, /^Usage: mari db <command>/u);
          assert.match(help.json.output, /Journal directory: /u);
          // A command that runs git answers with the refusal, not as a failed command.
          assertRefused(
            await ask("POST", "/api/professor-mari/workspace/db/command", { argv: ["code", "status"] }),
            "Professor Mari's workspace",
          );

          const character = await phone.characters
            .createCharactersStorage(db)
            .create({ name: "Phone character", description: "As saved." });
          const mari = phone.mariDb.getMariDbService(db);
          const dryRun = await mari.executeAction({
            action: "character.update",
            id: character.id,
            patch: { description: "Not saved." },
            apply: false,
            reason: "A dry run records history",
            sessionId: "phone",
          });
          assert.equal(dryRun.ok, true, JSON.stringify(dryRun));
          const [entry, ...others] = await mari.getHistory();
          assert.equal(entry.reason, "A dry run records history");
          assert.deepEqual(others, []);
          const kept = await phone.characters.createCharactersStorage(db).getById(character.id);
          assert.equal(JSON.parse(kept.data).description, "As saved.");
        }),
    },
    {
      name: "Professor Mari is offered only the tools a phone has, and her rules send her to no others",
      run: () => {
        const names = phone.workspace.workspaceToolDefinitions().map((tool: Any) => tool.name);
        assert.deepEqual(names, ["docs_search", "docs_read", "app_data", "package_service"]);
        assert.ok(phone.workspace.workspaceCommandProtocolPrompt().includes(`"name": "${names.join("|")}"`));
        const rules: string = phone.workspace.buildMariSystemPrompt("catalog");
        const off = "Raw shell commands, `mari code`, `mari db transform` and the `dependency` tool are off.";
        assert.ok(rules.includes(`it has no program files to read or change. ${off}`));
        const others = rules.replace(off, "");
        for (const absent of ["`mari ", "`bash`", "`read`", "`dependency`", "file tools", "CLI", "undefined"]) {
          assert.ok(!others.includes(absent), `her rules on a phone name: ${absent}`);
        }
        assert.match(rules, /\n- `app_data`: no-shell structured actions/u);
        assert.match(rules, /\n\nRaw DB row contracts:\n- /u);
      },
    },
    {
      name: "a step of Professor Mari's that a phone lacks says so in its trace, and a Server Extension is not saved",
      run: () =>
        quietly(async () => {
          const service = phone.workspace.getProfessorMariWorkspaceService(app);
          const storage = phone.extensions.createPersonalExtensionsStorage(db);
          const before = (await storage.list()).length;
          const run = async (name: string, args: object) => {
            const trace: Any[] = [];
            const events: Any[] = [];
            const signal = new AbortController().signal;
            const call = { id: `step-${name}`, name, arguments: args };
            const result = await service.commands.executeWorkspaceCommand(call, signal, trace, (event: Any) =>
              events.push(event),
            );
            const step = phone.workspace.sanitizeTraceForStorage(trace).at(-1).tool;
            return { result, step, ended: events.at(-1).data };
          };
          const server = { action: "personal_extension.create", name: "Clock", runtime: "server", serverJs: "1;" };
          for (const [name, args, feature] of [
            ["bash", { command: "mari images list" }, "Professor Mari's workspace"],
            ["read", { path: "README.md" }, "Professor Mari's workspace"],
            ["app_data", { ...server, apply: true }, "Running an extension's server code"],
          ] as const) {
            const { result, step, ended } = await run(name, args);
            assert.equal(result.success, false, name);
            assert.equal(result.output, `${feature} is not available on this device.`);
            assert.equal(step.notOnDevice, true, `${name}: the saved step`);
            assert.equal(ended.notOnDevice, true, `${name}: the live step`);
          }
          assert.equal((await storage.list()).length, before, "no draft that could never run");
          // Another failure is one she may try again.
          const missing = await run("docs_read", { path: "docs/none.md" });
          assert.equal(missing.result.success, false);
          assert.equal("notOnDevice" in missing.step, false);
        }),
    },
    {
      name: "a Quick Prof. Mari apply saves on a phone and leaves a review to undo",
      run: () =>
        quietly(async () => {
          const character = await phone.characters
            .createCharactersStorage(db)
            .create({ name: "Quick character", description: "Before." });
          const proposals: Map<string, unknown> =
            phone.workspace.getProfessorMariWorkspaceService(app).quickEditProposals;
          const id = "quick-proposal-1";
          proposals.set(id, {
            id,
            resource: { kind: "character", id: character.id },
            fieldId: "description",
            fieldLabel: "Description",
            before: "Before.",
            after: "After.",
            fingerprint: phone.quickEdit.quickEditFingerprint("Before."),
            expiresAt: new Date(Date.now() + 60_000).toISOString(),
          });
          const applied = await ask("POST", `/api/professor-mari/quick/proposals/${id}/apply`);
          assert.equal(applied.status, 200, JSON.stringify(applied.json));
          const description = async () => {
            const saved = await phone.characters.createCharactersStorage(db).getById(character.id);
            return JSON.parse(saved.data).description;
          };
          assert.equal(await description(), "After.");
          const mari = phone.mariDb.getMariDbService(db);
          const reviews = await mari.getPendingApprovals();
          assert.equal(reviews.length, 1);
          await mari.restoreAppliedReview(reviews[0].id);
          assert.equal(await description(), "Before.");
        }),
    },
    {
      name: "a package with server code keeps its version and state when the phone refuses its code",
      run: () =>
        quietly(async () => {
          await phone.packageRuntime.capabilityModuleRuntime.start(app);
          const [stored] = await phone.packages.capabilityPackageManager.installed();
          assert.equal(stored.version, "2.0.0", "not rolled back");
          assert.equal(stored.previousVersion, "1.0.0");
          assert.equal(stored.status, "active");
          assert.notEqual(stored.readiness, "error");
          assert.equal(stored.error, null);
        }),
    },
    {
      name: "an enabled server extension stays enabled in storage on a phone, which starts none",
      run: () =>
        quietly(async () => {
          const storage = phone.extensions.createPersonalExtensionsStorage(db);
          const draft = await storage.create(
            { name: "Server helper", runtime: "server", serverJs: "export default {};" },
            { source: "professor_mari" },
          );
          assert.equal((await storage.approve(draft.id, draft.contentHash)).enabled, true);
          const runtime = phone.extensionRuntime.personalServerExtensionRuntime;
          await runtime.start(db);
          const kept = await storage.getById(draft.id);
          assert.equal(kept.enabled, true, "still on, for a computer that can run it");
          assert.equal(runtime.withRuntimeStatus(kept).serverStatus, "error");
          await runtime.reloadExtension(draft.id);
          assert.equal((await storage.getById(draft.id)).enabled, true);
          await runtime.stop();
        }),
    },
  ]);
} finally {
  await app.close();
  rmSync(dir, { recursive: true, force: true });
}
