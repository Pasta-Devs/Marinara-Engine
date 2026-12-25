// The callers of the phone build's off switches (#11270). The route table, the error handler and the services that
// call a platform module whose web version refuses are built through the phone build's switch, as the phone builds
// them, and run on the host router: a refused action answers 501 with its reason, /api/health answers without the
// memory it cannot read, a refused write keeps nothing in memory, and nothing in the saved data is switched off or
// rolled back because the device lacks a feature. Third-party extensions are refused with the client's own sentence
// about where they work, and a browser extension of Professor Mari's runs. None of it logs a warning or an error. The
// phone's files (platform-web/device-files.ts) run on an in-memory backend that starts with this test's data folder;
// the platform modules without a web version stay Node's and use that folder on disk.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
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
    importSecurity: "services/backup/profile-import-security.ts",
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

const computer = await import("../../../packages/server/src/services/professor-mari/workspace-agent.service.js");
const { INSTALLED_APP_COMMAND_REFUSAL, MARI_WRITABLE_DATA_FOLDERS } =
  await import("../../../packages/server/src/services/professor-mari/workspace-change-policy.js");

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

/** One step of Professor Mari's on the phone: what she reads back, the saved trace and the live event. */
async function mariStep(name: string, args: object) {
  const service = phone.workspace.getProfessorMariWorkspaceService(app);
  const trace: Any[] = [];
  const events: Any[] = [];
  const call = { id: `step-${name}`, name, arguments: args };
  const signal = new AbortController().signal;
  const onEvent = (event: Any) => events.push(event);
  const result = await service.commands.executeWorkspaceCommand(call, signal, trace, onEvent);
  return { result, step: phone.workspace.sanitizeTraceForStorage(trace).at(-1).tool, ended: events.at(-1).data };
}

/** What Node's own build answers in the installed desktop app, which sets MARINARA_PACKAGED_APP. */
function inInstalledApp<T>(read: () => T): T {
  process.env.MARINARA_PACKAGED_APP = "true";
  try {
    return read();
  } finally {
    delete process.env.MARINARA_PACKAGED_APP;
  }
}

/** What the client says of third-party extensions on a phone, from its catalog, with the labels it puts in. */
const catalog = JSON.parse(readFileSync(join(root, "packages/client/src/localization/locales/en.json"), "utf8"));
const extensionsOnPhone: string = catalog["settings.externalExtensions.onPhone"]
  .replace("{{section}}", catalog["settings.sections.appEngine.title"])
  .replace("{{control}}", catalog["settings.sections.appEngine.connect"]);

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
        assert.deepEqual(names, ["docs_search", "docs_read", "bash", "app_data", "package_service"]);
        assert.ok(phone.workspace.workspaceCommandProtocolPrompt().includes(`"name": "${names.join("|")}"`));
        // Her tools are the installed desktop app's, the shell that runs a mari command sent alone among them.
        const installed = inInstalledApp(() => ({
          tools: computer.workspaceToolDefinitions(),
          rules: computer.buildMariSystemPrompt("catalog"),
        }));
        assert.deepEqual(
          phone.workspace.workspaceToolDefinitions(),
          installed.tools.filter((tool) => names.includes(tool.name)),
        );
        // So are her rules, word for word, but for the three pieces that name her files or need sharp.
        let expected = installed.rules;
        for (const left of [
          ` Your workspace is the data folder, and your file tools reach only its ${MARI_WRITABLE_DATA_FOLDERS.join(", ")} folders.`,
          " Only write raw files when no CLI/helper path fits.",
          "looking at images yourself (`mari images look <ref>`), ",
        ]) {
          assert.equal(expected.split(left).length, 2, `the installed app's rules say once: ${left}`);
          expected = expected.replace(left, "");
        }
        const rules: string = phone.workspace.buildMariSystemPrompt("catalog");
        assert.equal(rules, expected);
        assert.ok(rules.includes("tool are off; a `mari` command sent alone still runs."));
      },
    },
    {
      name: "every group of Professor Mari's mari commands runs on a phone, and takes its values in the command itself",
      run: () =>
        quietly(async () => {
          const picture = `--source data:image/png;base64,${tinyPng}`;
          for (const command of [
            "mari --help",
            "mari themes list",
            // An operator inside quotes is text.
            "mari themes create --name Inline --css 'body > p { color: teal; }'",
            "mari characters list",
            `mari characters create --json '{"name":"Inline card","description":"Tea | cake ; it\\"s < both"}'`,
            "mari personas list",
            "mari lorebooks list",
            "mari presets list",
            "mari chats list",
            "mari db tables",
            `mari db insert custom_tools --json '{"name":"inline_tool","description":"Inline","sortOrder":0}'`,
            "mari wiki help",
            "mari images help",
            "mari images connections",
            "mari images styles",
            "mari images list assets",
            `mari images assign --target background --name dusk --tags evening --apply ${picture}`,
            // The tags of the first one are still there to be read and kept when the second is written.
            `mari images assign --target background --name dawn --tags morning --apply ${picture}`,
          ]) {
            const { result, step } = await mariStep("bash", { command });
            assert.equal(result.success, true, `${command}\n${result.output}`);
            assert.match(result.output, /\(direct mari runtime\)/u, command);
            assert.equal("notOnDevice" in step, false, command);
          }
          const backgrounds = await mariStep("bash", { command: "mari images list backgrounds" });
          for (const tag of ["evening", "morning"]) assert.ok(backgrounds.result.output.includes(`"${tag}"`), tag);
          // The one command no host has.
          const storage = await mariStep("bash", { command: "mari storage tx" });
          assert.match(storage.result.output, /reserved for a later hot-reload repair phase/u);
        }),
    },
    {
      name: "a mari command that changes something waits for Plan and Manual mode on a phone, whatever name it uses",
      run: () =>
        quietly(async () => {
          const service = phone.workspace.getProfessorMariWorkspaceService(app);
          const usual = service.activeRunPermissionsMode;
          try {
            for (const command of [
              "mari characters delete some-id --apply",
              "mari theme set-active none --apply",
              "mari lorebooks delete-entry some-id --apply",
              "mari preset delete-section some-id '--apply'",
              "mari presets update some-id --json '{}' --apply=true",
              "mari images clear --target background --apply",
              "mari media generate --prompt dusk",
              "mari image edit --prompt dusk",
            ]) {
              service.activeRunPermissionsMode = "plan";
              const plan = await mariStep("bash", { command });
              assert.match(plan.result.output, /^Plan mode is active/u, command);
              service.activeRunPermissionsMode = "manual";
              service.activeRoundManualSilentMutationBlocked = true;
              const manual = await mariStep("bash", { command });
              assert.match(manual.result.output, /^Manual mode is active/u, command);
              service.activeRoundManualSilentMutationBlocked = false;
            }
            service.activeRunPermissionsMode = "plan";
            for (const command of [
              "mari themes active",
              "mari presets list",
              "mari image styles",
              "mari characters search 'body > p'",
            ]) {
              const read = await mariStep("bash", { command });
              assert.equal(read.result.success, true, `${command}\n${read.result.output}`);
            }
          } finally {
            service.activeRunPermissionsMode = usual;
            service.activeRoundManualSilentMutationBlocked = false;
          }
        }),
    },
    {
      name: "a step of Professor Mari's that a phone lacks says so in its trace, and a Server Extension is not saved",
      run: () =>
        quietly(async () => {
          const storage = phone.extensions.createPersonalExtensionsStorage(db);
          const before = (await storage.list()).length;
          const run = mariStep;
          const server = { action: "personal_extension.create", name: "Clock", runtime: "server", serverJs: "1;" };
          const noFiles =
            "Reading a file is not available on this device: give JSON or CSS in the command itself (--json, --css) " +
            "and name a picture by its asset ID or app URL.";
          const off = (feature: string) => `${feature} is not available on this device.`;
          for (const [name, args, message] of [
            // The shell and the source: the installed app's words.
            ["bash", { command: "ls" }, INSTALLED_APP_COMMAND_REFUSAL],
            ["bash", { command: "mari code status" }, INSTALLED_APP_COMMAND_REFUSAL],
            // A script file and a program to run it.
            ["bash", { command: "mari db transform characters tidy.mjs" }, off("Professor Mari's workspace")],
            // A file a command names.
            ["bash", { command: "mari themes create --name t --css-file theme.css" }, noFiles],
            ["bash", { command: "mari characters create --json-file=card.json" }, noFiles],
            ["bash", { command: "mari images assign --target background --source dusk.png" }, noFiles],
            // sharp.
            ["bash", { command: `mari images look data:image/png;base64,${tinyPng}` }, off("Looking at images")],
            ["read", { path: "README.md" }, off("Professor Mari's workspace")],
            ["app_data", { ...server, apply: true }, off("Running an extension's server code")],
          ] as const) {
            const { result, step, ended } = await run(name, args);
            const what = JSON.stringify(args).slice(0, 80);
            assert.equal(result.success, false, what);
            assert.equal(result.output, message, what);
            assert.equal(step.notOnDevice, true, `${what}: the saved step`);
            assert.equal(ended.notOnDevice, true, `${what}: the live step`);
          }
          // A mari command mixed with other shell text gets the same words, and is one she may send again alone.
          for (const command of [
            "mari db tables | head",
            "mari themes get 'a > b' > \"theme.css\"",
            "mari characters search 'a > b'; mari themes list",
          ]) {
            const mixed = await run("bash", { command });
            assert.equal(mixed.result.success, false, command);
            assert.equal(mixed.result.output, INSTALLED_APP_COMMAND_REFUSAL, command);
            assert.equal("notOnDevice" in mixed.step, false, command);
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
      name: "third-party extensions are refused on a phone with where they work, in the client's words",
      run: () =>
        quietly(async () => {
          assert.doesNotMatch(extensionsOnPhone, /\{\{|\.env/u);
          const refusal = {
            status: 501,
            json: { error: extensionsOnPhone, code: "ERR_NOT_AVAILABLE_ON_DEVICE" },
          };
          const extensions = "/api/personal-extensions";
          const policy = `${extensions}/policy/external`;
          assert.deepEqual(await ask("PATCH", policy, { enabled: true }), refusal);
          assert.deepEqual(await ask("POST", extensions, { name: "Third party", js: "1;" }), refusal);
          const storage = phone.extensions.createPersonalExtensionsStorage(db);
          const external = await storage.create({ name: "Third party", runtime: "client", js: "1;" });
          assert.deepEqual(
            await ask("POST", `${extensions}/${external.id}/approve`, {
              contentHash: external.contentHash,
              acknowledgeSandboxedCode: true,
            }),
            refusal,
          );
          assert.equal((await storage.getById(external.id)).enabled, false);
          assert.equal(
            (await ask("GET", extensions)).json.some((one: Any) => one.id === external.id),
            false,
          );
          // Both gates are as they were, and closing the one a person has still answers.
          const closed = await ask("PATCH", policy, { enabled: false });
          assert.equal(closed.status, 200);
          assert.equal(closed.json.externalExtensionsEnvEnabled, false);
          assert.equal(closed.json.externalExtensionsEnabled, false);
          // A backup's extensions count as third-party ones, so the import says it too.
          const warnings: Any[] = [];
          phone.importSecurity.addProfileImportSecurityWarnings(warnings, {
            connectionsQuarantined: 0,
            customToolsQuarantined: 0,
            mariInstructionsQuarantined: 0,
            personalExtensionsQuarantined: 2,
            customThemesQuarantined: 0,
          });
          assert.deepEqual(
            warnings.map((warning) => warning.message),
            [`2 personal extensions will be imported disabled and count as third-party ones. ${extensionsOnPhone}`],
          );
        }),
    },
    {
      name: "a browser extension Professor Mari made is approved, listed and served on a phone",
      run: () =>
        quietly(async () => {
          const made = await mariStep("app_data", {
            action: "personal_extension.create",
            name: "Panel",
            runtime: "client",
            js: "marinara.log.info('hi');",
            apply: true,
          });
          assert.equal(made.result.success, true, made.result.output);
          const extensions = "/api/personal-extensions";
          const draft = (await ask("GET", extensions)).json.find((one: Any) => one.name === "Panel");
          assert.equal(draft.enabled, false);
          const approved = await ask("POST", `${extensions}/${draft.id}/approve`, {
            contentHash: draft.contentHash,
            acknowledgeSandboxedCode: true,
          });
          assert.equal(approved.status, 200, JSON.stringify(approved.json));
          assert.equal(approved.json.enabled, true);
          const [running] = (await ask("GET", `${extensions}/runtime/client`)).json;
          assert.equal(running.id, draft.id);
          const page = await app.inject({ method: "GET", url: running.runtimeUrl, remoteAddress: "127.0.0.1" });
          assert.equal(page.statusCode, 200);
          assert.match(page.body, /marinara\.log\.info/u);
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
