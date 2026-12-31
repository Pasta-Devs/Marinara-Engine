// Simple `mari ...` commands run in the server process, outside the shell sandbox, and --json-file, --file and
// --css-file read the file they name, as does a `mari images` source given as a file. Those paths follow the read
// tool's rule: inside the workspace, and never .env, the encryption key or Git internals. Ordinary workspace payload
// files, and image sources given as an asset id, app URL or data URL, keep working. An asset id or app URL names a file
// in an app folder, and is read only while its real path stays inside that folder (no link out of it).
//
// The installed desktop app (#11270) has no program files: its folder holds the build, and every update replaces it.
// There her workspace is the data folder, which sits outside the app's folder, and her file tools and these flags reach
// only the folders she adds files to there. Raw shell commands, mari code, mari db transform and dependency are off,
// she is told so up front, and app_data, the guides and a mari command sent alone keep working. A checkout keeps all
// of it as before. While the app's shell is there, her rules in the installed app also say how to ask for source mode
// (#11632), which source-mode.regression.ts covers once it is on.
import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, sep } from "node:path";
import { runNamedCases } from "../fixtures/named-cases.js";

const root = realpathSync(mkdtempSync(join(tmpdir(), "marinara-mari-file-flags-")));
const workspace = join(root, "workspace");
const dataDir = join(root, "data");
const KEY = "cd".repeat(32);
const ENV_SECRET = "env-secret-mari-must-not-see";
const OUTSIDE_SECRET = "outside-secret-mari-must-not-see";
const shellPath = (path: string) => path.split(sep).join("/");
const originalEnv = {
  DATA_DIR: process.env.DATA_DIR,
  FILE_STORAGE_DIR: process.env.FILE_STORAGE_DIR,
  MARINARA_PACKAGED_APP: process.env.MARINARA_PACKAGED_APP,
};
delete process.env.MARINARA_PACKAGED_APP;
mkdirSync(join(workspace, "packages", "server", "data"), { recursive: true });
mkdirSync(join(workspace, "payloads"), { recursive: true });
mkdirSync(join(dataDir, "storage"), { recursive: true });
// DATA_DIR is reached through a link, as on a host where it sits behind one: real app images must still load.
symlinkSync(dataDir, join(root, "data-link"), "dir");
process.env.DATA_DIR = join(root, "data-link");
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");

const { createFileNativeDB } = await import("../../../packages/server/src/db/file-backed-store.js");
const { ProfessorMariWorkspaceService } =
  await import("../../../packages/server/src/services/professor-mari/workspace-agent.service.js");

const db = await createFileNativeDB();
try {
  writeFileSync(join(workspace, "packages", "server", "data", ".encryption-key"), `${KEY}\n`);
  writeFileSync(join(workspace, ".env"), `SECRET=${ENV_SECRET}\n`);
  const outsideCss = join(root, "outside.css");
  const outsideJson = join(root, "outside.json");
  writeFileSync(outsideCss, `body { --leak: "${OUTSIDE_SECRET}"; }\n`);
  writeFileSync(outsideJson, JSON.stringify({ name: OUTSIDE_SECRET }));
  writeFileSync(join(workspace, "payloads", "theme.css"), "body { color: rebeccapurple; }\n");

  const service = new ProfessorMariWorkspaceService({ db } as never);
  service.setEnabled(true, workspace);
  const runner = service as unknown as {
    executeWorkspaceCommand(
      command: { id: string; name: string; arguments: Record<string, unknown> },
      signal: AbortSignal,
      trace: unknown[],
      onEvent: () => void,
      roundCalls: unknown[],
    ): Promise<{ output: string; success: boolean }>;
  };
  let commandId = 0;
  const bash = (command: string) =>
    runner.executeWorkspaceCommand(
      { id: `file-flags-${commandId++}`, name: "bash", arguments: { command } },
      new AbortController().signal,
      [],
      () => undefined,
      [],
    );

  const refused: Array<[string, RegExp, string]> = [
    ["mari themes create --name t --css-file packages/server/data/.encryption-key", /cannot access secret files/u, KEY],
    ["mari themes create --name t --css-file=packages/server/data/.encryption-key", /cannot access secret files/u, KEY],
    ["mari db insert characters --file .env", /cannot access secret files/u, ENV_SECRET],
    // #11723: the CLI takes a path that starts with dashes, so the check reads it too.
    [
      "mari themes create --name t --css-file --x/../packages/server/data/.encryption-key",
      /cannot access secret files/u,
      KEY,
    ],
    [
      `mari presets create --json-file --x/../${shellPath(relative(workspace, outsideJson))}`,
      /escapes the workspace/u,
      OUTSIDE_SECRET,
    ],
    // Her shell treats `\` as an escape, so Windows paths are written with `/` (which Windows accepts too).
    [`mari themes create --name t --css-file=${shellPath(outsideCss)}`, /escapes the workspace/u, OUTSIDE_SECRET],
    [`mari presets create --json-file ${shellPath(outsideJson)}`, /escapes the workspace/u, OUTSIDE_SECRET],
  ];
  for (const [command, refusal, secret] of refused) {
    const result = await bash(command);
    assert.equal(result.success, false, `${command}\n${result.output}`);
    assert.match(result.output, refusal, command);
    assert.ok(!result.output.includes(secret), `${command} never shows the file:\n${result.output}`);
  }

  const allowed = await bash("mari themes create --name Purple --css-file payloads/theme.css");
  assert.equal(allowed.success, true, allowed.output);
  assert.match(allowed.output, /rebeccapurple/u, "a payload file inside the workspace is still read");

  // `mari images` --source, --source-image and --from take an asset id, an app URL, a data URL or a file. Only the
  // file form reads a path Mari names, so only it follows the same rule.
  const PNG = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
    "base64",
  );
  const previewDir = join(dataDir, "gallery", "mari-images");
  mkdirSync(join(dataDir, "backgrounds"), { recursive: true });
  mkdirSync(previewDir, { recursive: true });
  writeFileSync(join(root, "outside.png"), PNG);
  writeFileSync(join(workspace, "payloads", "pixel.png"), PNG);
  writeFileSync(join(dataDir, "backgrounds", "dusk.png"), PNG);
  writeFileSync(join(previewDir, "preview-1.png"), PNG);
  // Links planted in the app folders: a file linked out of its folder, and an app subfolder that is itself a link.
  mkdirSync(join(root, "outside-sprites"));
  mkdirSync(join(dataDir, "sprites"), { recursive: true });
  writeFileSync(join(root, "outside-sprites", "smile.png"), PNG);
  symlinkSync(join(root, "outside.png"), join(dataDir, "backgrounds", "linked.png"), "file");
  symlinkSync(
    join(workspace, "packages", "server", "data", ".encryption-key"),
    join(dataDir, "backgrounds", "key.png"),
  );
  symlinkSync(join(root, "outside-sprites"), join(dataDir, "sprites", "linked-owner"), "dir");
  symlinkSync(join(root, "outside.png"), join(previewDir, "preview-linked.png"), "file");
  const previewAsset = (id: string) => ({
    id,
    filename: `${id}.png`,
    filePath: `mari-images/${id}.png`,
    url: `/api/gallery/file/mari-images/${id}.png`,
  });
  writeFileSync(
    join(previewDir, "manifest.json"),
    JSON.stringify([previewAsset("preview-1"), previewAsset("preview-linked")]),
  );
  const assign = "mari images assign --target background";
  const refusedImages: Array<[string, RegExp]> = [
    [`${assign} --source ${shellPath(join(root, "outside.png"))}`, /escapes the workspace/u],
    [`${assign} --source-image=../outside.png`, /escapes the workspace/u],
    [`${assign} --from .env`, /cannot access secret files/u],
    [`${assign} --source packages/server/data/.encryption-key`, /cannot access secret files/u],
    [`${assign} --source /api/backgrounds/file/linked.png`, /escapes the allowed directory/u],
    [`${assign} --source /api/backgrounds/file/key.png`, /escapes the allowed directory/u],
    [`${assign} --source /api/sprites/linked-owner/file/smile.png`, /escapes the allowed directory/u],
    [`${assign} --asset preview-linked`, /escapes the allowed directory/u],
  ];
  for (const [command, refusal] of refusedImages) {
    const result = await bash(command);
    assert.equal(result.success, false, `${command}\n${result.output}`);
    assert.match(result.output, refusal, command);
  }
  const allowedImages: Array<[string, string]> = [
    [`${assign} --source payloads/pixel.png`, '"source": "payloads/pixel.png"'],
    [`${assign} --source /api/backgrounds/file/dusk.png`, '"source": "background:dusk.png"'],
    [`${assign} --source data:image/png;base64,${PNG.toString("base64")}`, '"source": "data-url"'],
    [`${assign} --asset preview-1`, '"source": "asset:preview-1"'],
  ];
  for (const [command, source] of allowedImages) {
    const result = await bash(command);
    assert.equal(result.success, true, `${command}\n${result.output}`);
    assert.ok(result.output.includes(source), `${command} reads its image:\n${result.output}`);
  }

  // The installed app (#11270). The host decides from MARINARA_PACKAGED_APP, which the desktop app sets.
  const { getMonorepoRoot } = await import("../../../packages/server/src/config/runtime-config.js");
  const { setSkillGateEnabled } =
    await import("../../../packages/server/src/services/professor-mari/workspace-commands.js");
  const { getMariDbService } = await import("../../../packages/server/src/services/mari-db/mari-db.service.js");
  const {
    INSTALLED_APP_COMMAND_REFUSAL,
    INSTALLED_APP_FILE_REFUSAL,
    INSTALLED_APP_TRANSFORM_REFUSAL,
    MARI_WRITABLE_DATA_FOLDERS,
  } = await import("../../../packages/server/src/services/professor-mari/workspace-change-policy.js");
  const {
    buildMariSystemPrompt,
    workspaceCommandProtocolPrompt,
    workspaceToolDefinitions,
    WORKSPACE_TOOL_DEFINITIONS,
  } = await import("../../../packages/server/src/services/professor-mari/workspace-agent.service.js");
  type Service = InstanceType<typeof ProfessorMariWorkspaceService>;
  const runOn =
    (target: Service) =>
    (name: string, args: Record<string, unknown>, actionResults: Array<{ reviewId?: string }> = []) =>
      (target as unknown as typeof runner).executeWorkspaceCommand(
        { id: `file-flags-${commandId++}`, name, arguments: args },
        new AbortController().signal,
        [],
        () => undefined,
        actionResults,
      );
  type Commands = {
    commandDependency(args: Record<string, unknown>): Promise<string>;
    ensureMariCliShim(): Promise<string | null>;
  };
  const commandsOf = (target: Service) => (target as unknown as { commands: Commands }).commands;
  // The tool-call gate turns every dependency call away before it runs (it has no case for it), so the tool itself
  // is called here.
  const dependencyOn = (target: Service, args: Record<string, unknown>) =>
    commandsOf(target)
      .commandDependency(args)
      .then(
        (output) => ({ output, success: true }),
        (err: Error) => ({ output: err.message, success: false }),
      );
  const installFolder = getMonorepoRoot();
  const programFile = join(installFolder, "packages", "server", "package.json");
  const programText = readFileSync(programFile, "utf8");
  const REGISTRY = '{"pkg":{"sha256":"original"}}\n';
  mkdirSync(join(dataDir, "capability-packages"), { recursive: true });
  writeFileSync(join(dataDir, "capability-packages", "installed.json"), REGISTRY);
  writeFileSync(join(dataDir, ".env"), `SECRET=${ENV_SECRET}\n`);
  writeFileSync(join(dataDir, ".encryption-key"), `${KEY}\n`);
  const shimDir = join(dataDir, ".mari-workspace", "bin");
  const EVERY_TOOL =
    "docs_search docs_read read grep find ls edit write copy move remove bash dependency app_data package_service".split(
      " ",
    );
  // Lines about `mari` commands that a checkout and the installed app share.
  const CLI_RULES = [
    "\n- `mari images`: image-generation connections, HITL image prompt previews, generated, edited and adjusted preview assets, looking at images yourself (`mari images look <ref>`), and assignment/deletion for avatars, personas, lorebooks, sprites, backgrounds, galleries and theme pictures.",
    "\n- `mari wiki`: read-only Fandom and Wikipedia/MediaWiki discovery and page reads.",
    "\nBuilt-in help:\nUse `mari --help`, `mari <group> --help`, or `mari <group> <command> --help` for exact syntax.",
  ];
  const refusedWith = (result: { output: string; success: boolean }, message: string, what: string) => {
    assert.equal(result.success, false, `${what} is refused:\n${result.output}`);
    assert.ok(result.output.includes(message), `${what} gets the installed app's refusal:\n${result.output}`);
  };

  process.env.MARINARA_PACKAGED_APP = "true";
  const installed = new ProfessorMariWorkspaceService({ db } as never);
  installed.setEnabled(true);
  const runInstalled = runOn(installed);
  await runNamedCases([
    {
      name: "the installed app: her workspace is the data folder, outside the app's folder",
      run: async () => {
        const status = await installed.status();
        assert.equal(status.workspace, join(root, "data-link"));
        // On Windows, another drive gives an absolute path.
        const fromApp = relative(installFolder, dataDir);
        assert.ok(fromApp.startsWith("..") || isAbsolute(fromApp), "the data folder is outside the app's folder");
        assert.equal(status.sourceCheckout, false, "the Context panel learns there are no program files");
        assert.ok(!status.tools.includes("dependency"), status.tools.join(", "));
      },
    },
    {
      name: "the installed app: every program-file tool call is refused, and nothing is read or written",
      run: async () => {
        const calls: Array<[string, Record<string, unknown>]> = [
          ["read", { path: programFile }],
          ["read", { path: "packages/server/dist/index.js" }],
          ["ls", { path: "packages" }],
          ["ls", {}],
          ["find", { pattern: "**/*.ts" }],
          ["grep", { pattern: "marinara", path: programFile }],
          ["write", { path: "packages/server/dist/planted.js", content: "planted" }],
          ["write", { path: join(installFolder, "planted.ts"), content: "planted" }],
          ["edit", { path: programFile, edits: [{ oldText: '"name"', newText: '"planted"' }] }],
          ["copy", { source: programFile, destination: "fonts/package-copy.json" }],
          ["move", { source: programFile, destination: "fonts/moved.json" }],
          ["remove", { path: programFile }],
        ];
        for (const [name, args] of calls) {
          const result = await runInstalled(name, args);
          refusedWith(result, INSTALLED_APP_FILE_REFUSAL, `${name} ${JSON.stringify(args)}`);
          assert.ok(!result.output.includes("@marinara-engine/server"), `${name} shows no program file`);
        }
        const flag = await runInstalled("bash", {
          command: `mari themes create --name t --css-file ${shellPath(programFile)}`,
        });
        refusedWith(flag, INSTALLED_APP_FILE_REFUSAL, "a mari file flag naming a program file");
        assert.equal(readFileSync(programFile, "utf8"), programText, "the program file is unchanged");
        for (const path of [
          join(installFolder, "planted.ts"),
          join(dataDir, "packages"),
          join(dataDir, "fonts", "package-copy.json"),
        ]) {
          assert.equal(existsSync(path), false, `${path} was not written`);
        }
      },
    },
    {
      name: "the installed app: she still adds files where she adds them today, in the data folder",
      run: async () => {
        const write = await runInstalled("write", { path: "fonts/theme.css", content: "body { color: teal; }\n" });
        assert.equal(write.success, true, write.output);
        assert.equal(readFileSync(join(dataDir, "fonts", "theme.css"), "utf8"), "body { color: teal; }\n");
        for (const [name, args, expected] of [
          ["read", { path: "fonts/theme.css" }, "color: teal"],
          ["ls", { path: "fonts" }, "theme.css"],
          ["grep", { pattern: "teal", path: "fonts" }, "fonts/theme.css"],
          ["copy", { source: "fonts/theme.css", destination: "custom-stickers/theme.css" }, "Copied"],
          ["remove", { path: "custom-stickers/theme.css" }, "Removed"],
        ] as const) {
          const result = await runInstalled(name, args);
          assert.equal(result.success, true, `${name}: ${result.output}`);
          assert.ok(result.output.includes(expected), `${name}: ${result.output}`);
        }
        const theme = await runInstalled("bash", {
          command: "mari themes create --name Teal --css-file fonts/theme.css",
        });
        assert.equal(theme.success, true, theme.output);
        assert.match(theme.output, /color: teal/u, "a mari file flag still reads a file she added");
      },
    },
    {
      name: "the installed app: the rest of the data folder stays closed, and its secrets stay refused",
      run: async () => {
        for (const [name, args] of [
          ["write", { path: "capability-packages/installed.json", content: "planted" }],
          ["write", { path: "notes.txt", content: "planted" }],
          ["write", { path: "backgrounds/new.png", content: "planted" }],
          ["read", { path: "capability-packages/installed.json" }],
          ["ls", { path: "storage" }],
          ["read", { path: ".env" }],
          ["read", { path: ".encryption-key" }],
          ["write", { path: ".env", content: "planted" }],
          // Her folders' names count exactly: on a case-sensitive volume these are other folders.
          ["write", { path: "FONTS/caps.css", content: "planted" }],
          ["write", { path: "fonts./dot.css", content: "planted" }],
          ["write", { path: "fonts:evil/colon.css", content: "planted" }],
          ["read", { path: "FONTS/theme.css" }],
        ] as const) {
          const result = await runInstalled(name, args);
          refusedWith(result, INSTALLED_APP_FILE_REFUSAL, `${name} ${args.path}`);
          assert.ok(!result.output.includes(ENV_SECRET) && !result.output.includes(KEY), `${name} shows no secret`);
        }
        const nested = await runInstalled("write", { path: "fonts/.env", content: "planted" });
        assert.equal(nested.success, false, nested.output);
        assert.match(nested.output, /cannot access secret files/u, "a secret name stays refused in her folders");
        assert.equal(readFileSync(join(dataDir, "capability-packages", "installed.json"), "utf8"), REGISTRY);
        assert.equal(readFileSync(join(dataDir, ".env"), "utf8"), `SECRET=${ENV_SECRET}\n`);
        for (const path of [
          "notes.txt",
          join("backgrounds", "new.png"),
          join("fonts", ".env"),
          join("FONTS", "caps.css"),
          join("fonts", "caps.css"),
          join("fonts.", "dot.css"),
          join("fonts", "dot.css"),
          join("fonts", "colon.css"),
        ]) {
          assert.equal(existsSync(join(dataDir, path)), false, `${path} was not written`);
        }
      },
    },
    {
      name: "the installed app: raw shell commands, mari code, mari db transform and dependency are off",
      run: async () => {
        for (const command of [
          "ls",
          "cat .env",
          "npm install left-pad",
          "mari code status",
          "mari code check",
          "mari code --help",
          "mari db tables | head",
        ]) {
          refusedWith(await runInstalled("bash", { command }), INSTALLED_APP_COMMAND_REFUSAL, command);
        }
        refusedWith(
          await dependencyOn(installed, { packageName: "left-pad", target: "server" }),
          INSTALLED_APP_COMMAND_REFUSAL,
          "dependency",
        );
        refusedWith(
          await runInstalled("bash", { command: "mari db transform characters fonts/transform.mjs" }),
          INSTALLED_APP_TRANSFORM_REFUSAL,
          "mari db transform",
        );
        const lone = await runInstalled("bash", { command: "mari db tables" });
        assert.equal(lone.success, true, lone.output);
        assert.match(lone.output, /\(direct mari runtime\)/u, "a mari command sent alone still runs");
      },
    },
    {
      name: "the installed app: app_data saves with a change card and Undo, and the guides and package actions answer",
      run: async () => {
        setSkillGateEnabled(false);
        try {
          const actionResults: Array<{ reviewId?: string; resource?: { id: string } }> = [];
          const created = await runInstalled(
            "app_data",
            {
              action: "character.create",
              data: { name: "Installed App Card" },
              reason: "A card made in the installed app",
              apply: true,
            },
            actionResults,
          );
          assert.equal(created.success, true, created.output);
          const { reviewId, resource } = actionResults[0] ?? {};
          assert.ok(reviewId && resource?.id, "the change gets a card with an Undo");
          assert.equal((await runInstalled("app_data", { action: "character.get", id: resource.id })).success, true);
          const restored = await getMariDbService(db).restoreAppliedReview(reviewId);
          assert.ok(restored && !("outcome" in restored), "Undo puts it back");
          const gone = await runInstalled("app_data", { action: "character.get", id: resource.id });
          assert.equal(gone.success, false, "the card Undo removed is gone");
        } finally {
          setSkillGateEnabled(true);
        }
        const search = await runInstalled("docs_search", { query: "Professor Mari" });
        assert.equal(search.success, true, search.output);
        assert.match(search.output, /docs\/home\/professor-mari\.md/u, "the guides come from the app's own folder");
        const guide = await runInstalled("docs_read", { path: "README.md" });
        assert.equal(guide.success, true, guide.output);
        assert.match(guide.output, /^Source: README\.md/u);
        const packages = await runInstalled("package_service", {});
        assert.equal(packages.success, true, packages.output);
      },
    },
    {
      name: "the installed app: she is told up front, and no mari shim is written",
      run: async () => {
        const tools = workspaceToolDefinitions();
        // A phone's own Engine offers and tells her the same, less what needs a file, the shell or sharp:
        // web-core-refused-callers.regression.ts holds the phone's to this one.
        assert.deepEqual(
          tools.map((tool) => tool.name),
          EVERY_TOOL.filter((name) => name !== "dependency"),
          "every tool but dependency",
        );
        const bashTool = tools.find((tool) => tool.name === "bash");
        assert.equal(
          bashTool?.description,
          "Run a `mari ...` command sent alone (no ; | && or redirection) against the app, so `mari ... --apply` writes are yours to run. Prefer structured tools. The installed app has no program files, so raw shell commands and `mari code` are off.",
        );
        assert.deepEqual(
          tools.filter((tool) => tool !== bashTool),
          WORKSPACE_TOOL_DEFINITIONS.filter((tool) => tool.name !== "bash" && tool.name !== "dependency"),
          "the other tools as written",
        );
        const protocol = workspaceCommandProtocolPrompt();
        assert.ok(!protocol.includes("|dependency|"), "the command schema names no dependency tool");
        assert.ok(!protocol.includes("Run a simple shell command"), "nor the raw shell");
        const rules = buildMariSystemPrompt("catalog");
        for (const line of [
          `\n- This is the installed app: it has no program files to read or change. Your workspace is the data folder, and your file tools reach only its ${MARI_WRITABLE_DATA_FOLDERS.join(", ")} folders. Raw shell commands, \`mari code\`, \`mari db transform\` and the \`dependency\` tool are off; a \`mari\` command sent alone still runs.\n`,
          ...CLI_RULES,
          "\n- Use Mari CLI commands for images, wiki reads, agents, tools, raw DB work, or anything `app_data` does not cover. Only write raw files when no CLI/helper path fits.\n",
        ]) {
          assert.ok(rules.includes(line), `the rules say: ${line}`);
        }
        for (const line of [
          "Use the `dependency` tool",
          "Ordinary source files can still be edited",
          "- `mari code`:",
          "code/workspace tasks",
          "Inspect source only when",
          "Use other workspace files",
        ]) {
          assert.ok(!rules.includes(line), `the rules leave out: ${line}`);
        }
        assert.match(rules, /answer questions about internals from the guides/u, "the guides answer internals");
        assert.match(rules, /use `docs_search` and then `docs_read`/u);
        const path = process.env.PATH;
        assert.equal(await commandsOf(installed).ensureMariCliShim(), null);
        assert.equal(existsSync(shimDir), false, "no shim is installed where nothing can run it");
        assert.equal(process.env.PATH, path, "and the server's PATH is left alone");
      },
    },
    {
      name: "the installed app: with the desktop app's shell there, her rules say how to ask for source mode",
      run: async () => {
        const without = buildMariSystemPrompt("catalog");
        const none = await runInstalled("bash", { command: "mari source request --reason Blue" });
        assert.match(none.output, /Source mode is for the installed desktop app/u);
        const [send, connected] = ["send", "connected"].map((key) => Object.getOwnPropertyDescriptor(process, key));
        Object.defineProperty(process, "send", { value: () => true, configurable: true });
        Object.defineProperty(process, "connected", { value: true, configurable: true });
        try {
          const lone = "`dependency` tool are off; a `mari` command sent alone still runs.";
          assert.equal(without.split(lone).length, 2);
          assert.equal(
            buildMariSystemPrompt("catalog"),
            without.replace(
              lone,
              () =>
                `${lone} A change to Marinara Engine's own code needs source mode: run \`mari source request --reason "<the change, in one plain sentence for the user>"\` alone, and the app asks the user whether to download the source and restart the Engine from it. If they accept, say that the app is getting the source ready, and ask them to write to you once the Engine is back. If they decline, say that you can't make that change in the installed app, and don't ask again unless they bring it up.`,
            ),
            "added after today's sentences, and nothing else changes",
          );
          assert.ok((await runInstalled("bash", { command: "mari --help" })).output.includes("mari source request"));
          refusedWith(await runInstalled("bash", { command: "ls" }), INSTALLED_APP_COMMAND_REFUSAL, "a raw shell");
        } finally {
          for (const [key, was] of Object.entries({ send, connected })) {
            if (was) Object.defineProperty(process, key, was);
            else delete (process as unknown as Record<string, unknown>)[key];
          }
        }
      },
    },
  ]);

  // A checkout, Docker and Termux keep everything.
  delete process.env.MARINARA_PACKAGED_APP;
  const runCheckout = runOn(service);
  await runNamedCases([
    {
      name: "a checkout: program files, the shell, mari code and dependency are as before",
      run: async () => {
        assert.equal((await service.status()).sourceCheckout, true);
        assert.equal(workspaceToolDefinitions(), WORKSPACE_TOOL_DEFINITIONS, "every tool, as written");
        assert.deepEqual(
          WORKSPACE_TOOL_DEFINITIONS.map((tool) => tool.name),
          EVERY_TOOL,
        );
        const rules = buildMariSystemPrompt("catalog");
        for (const line of [
          "Use the `dependency` tool",
          "- `mari code`:",
          "code/workspace tasks",
          "Inspect source only when",
          "Use other workspace files",
        ]) {
          assert.ok(rules.includes(line), `the rules keep: ${line}`);
        }
        for (const line of [
          ...CLI_RULES,
          "\n- Use Mari CLI commands for images, wiki reads, code/workspace tasks, agents, tools, raw DB work, or anything `app_data` does not cover. Only write raw files when no CLI/helper path fits.\n",
        ]) {
          assert.ok(rules.includes(line), `the rules say: ${line}`);
        }
        assert.ok(!rules.includes("installed app"));
        const source = await runCheckout("bash", { command: "mari source request --reason Blue" });
        assert.match(source.output, /Source mode is for the installed desktop app/u);
        assert.ok(!(await runCheckout("bash", { command: "mari --help" })).output.includes("mari source"));
        assert.ok(workspaceCommandProtocolPrompt().includes("|remove|bash|dependency|app_data|"));
        const read = await runCheckout("read", { path: "payloads/theme.css" });
        assert.equal(read.success, true, read.output);
        const write = await runCheckout("write", { path: "src/new.ts", content: "export {};\n" });
        assert.equal(write.success, true, write.output);
        const outside = await runCheckout("read", { path: shellPath(programFile) });
        assert.match(outside.output, /escapes the workspace/u, "a path outside the checkout says so, as before");
        for (const command of ["ls", "mari code status"]) {
          const result = await runCheckout("bash", { command });
          assert.ok(!result.output.includes(INSTALLED_APP_COMMAND_REFUSAL), `${command}: ${result.output}`);
        }
        const dependency = await dependencyOn(service, { packageName: "Not A Name!", target: "server" });
        assert.match(dependency.output, /Use a valid public npm package name/u, "dependency reaches its review");
        const env = { ...process.env };
        try {
          const bin = await commandsOf(service).ensureMariCliShim();
          assert.equal(bin, join(root, "data-link", ".mari-workspace", "bin"));
          assert.ok(existsSync(join(shimDir, "mari")), "the shim her shell uses is still written");
        } finally {
          for (const key of Object.keys(process.env)) if (!(key in env)) delete process.env[key];
          Object.assign(process.env, env);
        }
      },
    },
  ]);
  console.log("Professor Mari direct mari file-flag regression passed.");
} finally {
  await db._fileStore.close();
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  rmSync(root, { recursive: true, force: true });
}
