// Professor Mari in the installed desktop app with source mode on (#11632): her workspace is the app's own copy of the
// source, which is no checkout. She has a checkout's tools and rules there, less `dependency` and Git, and she still
// adds files to the data folder's folders. Nothing beside the copy is in her reach: the app keeps its record of it, the
// list it was checked against and pnpm there. `mari source` only asks the app's shell, and the app restarts the Engine
// after her run has ended. With source mode off, and in a checkout, see direct-mari-file-flags.regression.ts; the phone
// is in server/web-core-refused-callers.regression.ts.
// regression-layout: source-path the paths are those of a small made-up copy, which her tools read and change.
import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { runNamedCases } from "../fixtures/named-cases.js";

const root = realpathSync(mkdtempSync(join(tmpdir(), "marinara-mari-source-mode-")));
const dataDir = join(root, "data");
const copy = join(root, "source", "3.0.0-01234567");
const own = `${copy}.tools`;
const OWN_SECRET = "the-apps-own-record";
const KEYS = ["DATA_DIR", "FILE_STORAGE_DIR", "MARINARA_ENV_FILE", "MARINARA_PACKAGED_APP"];
const originalEnv = Object.fromEntries(KEYS.map((key) => [key, process.env[key]]));
const channel = {
  send: Object.getOwnPropertyDescriptor(process, "send"),
  connected: Object.getOwnPropertyDescriptor(process, "connected"),
};
const put = (path: string, text: string) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};
put(join(copy, "package.json"), '{ "name": "marinara-engine", "version": "3.0.0" }\n');
put(join(copy, "packages/server/src/index.ts"), 'export const greeting = "hello";\n');
put(join(copy, "packages/server/dist/index.js"), "built\n");
put(join(own, "copy.json"), JSON.stringify({ version: "3.0.0", commit: "0123456789", state: "ready", OWN_SECRET }));
put(join(own, "source-files.json"), JSON.stringify([OWN_SECRET]));
put(join(own, "pnpm"), OWN_SECRET);
put(join(dataDir, "capability-packages/installed.json"), "{}\n");
put(join(dataDir, "logs/server.log"), OWN_SECRET);
put(join(dataDir, ".env"), "");
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.MARINARA_ENV_FILE = join(dataDir, ".env");
process.env.MARINARA_PACKAGED_APP = "true";
// The built-in Engine runs because the copy would not start: she repairs it from there.
process.env.MARINARA_IDLE_SOURCE_COPY = copy;

const { closeDB, getDB } = await import("../../../packages/server/src/db/connection.js");
const { getHostCapabilities } = await import("../../../packages/server/src/platform/host.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { buildMariSystemPrompt, isMutatingWorkspaceCommand, ProfessorMariWorkspaceService, workspaceToolDefinitions } =
  await import("../../../packages/server/src/services/professor-mari/workspace-agent.service.js");
const { SOURCE_MODE_CHECK_REFUSAL, SOURCE_MODE_DEPENDENCY_REFUSAL, SOURCE_MODE_FILE_REFUSAL, SOURCE_MODE_NO_GIT } =
  await import("../../../packages/server/src/services/professor-mari/workspace-change-policy.js");
const { SOURCE_MODE_APPROVAL_REFUSAL, SOURCE_MODE_BUILDING_REFUSAL } =
  await import("../../../packages/server/src/services/professor-mari/source-mode-cli.js");
const { getMariDbService } = await import("../../../packages/server/src/services/mari-db/mari-db.service.js");

type Sent = { type: string; id: string; name?: string; values?: unknown };
const sent: Sent[] = [];
let reply: (name: string) => unknown = () => undefined;
/** What the app is doing with the copy, which her file tools ask first. */
let work: "rebuilding" | null = null;
Object.defineProperty(process, "connected", { value: true, configurable: true });
Object.defineProperty(process, "send", {
  configurable: true,
  value: (message: Sent) => {
    sent.push(message);
    const idle = message.name === "source-mode:state" ? { available: true, on: true, work } : undefined;
    const value = message.type === "marinara:request" ? (reply(message.name!) ?? idle) : undefined;
    if (value) process.emit("message", { type: "marinara:answer", id: message.id, value }, undefined);
    return true;
  },
});

/** Waits for something that no promise here tells of. */
async function until(check: () => boolean, what: string) {
  for (let tries = 0; !check(); tries++) {
    assert.ok(tries < 1000, what);
    await sleep(10);
  }
}

const db = await getDB();
try {
  const service = new ProfessorMariWorkspaceService({ db } as never);
  service.setEnabled(true);
  let commandId = 0;
  const run = (name: string, args: Record<string, unknown>, signal = new AbortController().signal) =>
    (
      service as unknown as {
        executeWorkspaceCommand(...args: unknown[]): Promise<{ output: string; success: boolean }>;
      }
    ).executeWorkspaceCommand({ id: `source-${commandId++}`, name, arguments: args }, signal, [], () => {}, []);
  const bash = (command: string, signal?: AbortSignal) => run("bash", { command }, signal);
  const works = async (name: string, args: Record<string, unknown>) => {
    const result = await run(name, args);
    assert.equal(result.success, true, `${name} ${JSON.stringify(args)}: ${result.output}`);
    return result.output;
  };
  const refused = async (name: string, args: Record<string, unknown>, message: string | RegExp) => {
    const { success, output } = await run(name, args);
    const what = `${name} ${JSON.stringify(args)}: ${output}`;
    assert.equal(success, false, what);
    if (typeof message === "string") assert.ok(output.includes(message), what);
    else assert.match(output, message, what);
    assert.ok(!output.includes(OWN_SECRET), what);
  };
  const read = (...path: string[]) => readFileSync(join(root, ...path), "utf8");
  const changes = (command: string) =>
    isMutatingWorkspaceCommand({ id: "x", name: "bash", arguments: { command } } as never);
  const inCheckout = <T>(look: () => T): T => {
    delete process.env.MARINARA_PACKAGED_APP;
    try {
      return look();
    } finally {
      process.env.MARINARA_PACKAGED_APP = "true";
    }
  };

  await runNamedCases([
    {
      name: "source mode: she has a checkout's tools without dependency, and the app is still no checkout",
      run: async () => {
        const { engineSource, sourceCheckout } = getHostCapabilities();
        assert.deepEqual([engineSource, sourceCheckout], [true, false]);
        const status = await service.status();
        assert.deepEqual([status.workspace, status.sourceCheckout, status.sourceMode], [copy, false, true]);
        const checkout = inCheckout(() => workspaceToolDefinitions());
        assert.deepEqual(
          workspaceToolDefinitions(),
          checkout.filter((tool) => tool.name !== "dependency"),
          "each as written for a checkout",
        );
      },
    },
    {
      name: "source mode: she reads a checkout's rules, led by what is different here",
      run: () => {
        const checkout = inCheckout(() => buildMariSystemPrompt("catalog"));
        let expected = checkout;
        for (const [was, is] of [
          [
            "\n- Raw `bash` commands run in an OS sandbox",
            "\n- This is the installed app in source mode: your workspace is the app's own copy of Marinara Engine's source. The `dependency` tool is off here, so a change can't add a library. After you change source files, run `mari source rebuild` alone: the app builds the copy and restarts the Engine, so finish what you are saying first. A build that fails leaves the Engine running and tells you what failed.\n- Raw `bash` commands run in an OS sandbox",
          ],
          [
            "\n- Use the `dependency` tool when a source change needs a public npm package. Raw package-manager installs are blocked. The tool resolves an exact version and integrity, then waits for the user to approve installation with lifecycle scripts disabled.",
            "",
          ],
          [
            "\n- `mari code`: workspace status, diffs, checks, health, reload, and continuation.\n- `dependency`: request an exact public npm package for root, client, server, or shared. The package is not installed until the user approves the resolved version and registry integrity.",
            "\n- `mari code`: workspace status, health, and reload.",
          ],
        ]) {
          assert.equal(expected.split(was).length, 2, `a checkout's rules say once: ${was}`);
          expected = expected.replace(was, is);
        }
        assert.equal(buildMariSystemPrompt("catalog"), expected);
      },
    },
    {
      name: "source mode: her file tools reach the copy, with the separate review and the build output as in a checkout",
      run: async () => {
        assert.match(await works("read", { path: "packages/server/src/index.ts" }), /greeting = "hello"/u);
        const edits = [{ oldText: '"hello"', newText: '"hi"' }];
        assert.match(await works("edit", { path: "packages/server/src/index.ts", edits }), /packages\/server\/src/u);
        assert.match(read("source", "3.0.0-01234567", "packages/server/src/index.ts"), /"hi"/u);
        assert.match(await works("grep", { pattern: "greeting", glob: "**/*.ts" }), /^packages\/server\/src/mu);
        const staged = await works("write", { path: "package.json", content: "{}\n" });
        assert.match(staged, /approval/iu);
        assert.match(read("source", "3.0.0-01234567", "package.json"), /marinara-engine/u, "and it is not changed");
        // The restart after a build would lose the change that waits.
        sent.length = 0;
        await refused("bash", { command: "mari source rebuild" }, SOURCE_MODE_APPROVAL_REFUSAL);
        assert.deepEqual(sent, []);
        for (const { id } of service.getSecurityReviews()) service.rejectSecurityReview(id);
        const built = { path: "packages/server/dist/index.js", content: "planted" };
        await refused("write", built, "Build files are generated");
      },
    },
    {
      name: "source mode: she still adds files to the data folder's folders, under the names they have there",
      run: async () => {
        const content = "body { color: teal; }\n";
        await works("write", { path: "fonts/one.css", content });
        await works("write", { path: join(dataDir, "fonts", "two.css"), content });
        await works("write", { path: "packages/server/data/fonts/three.css", content });
        assert.deepEqual(readdirSync(join(dataDir, "fonts")).sort(), ["one.css", "three.css", "two.css"]);
        assert.deepEqual(readdirSync(copy).sort(), ["package.json", "packages"], "nothing of it is in the copy");
        assert.equal(existsSync(join(copy, "packages/server/data")), false);
        assert.match(await works("grep", { pattern: "teal", path: "fonts" }), /^fonts\/one\.css/mu);
        await works("copy", { source: "fonts/one.css", destination: "packages/server/src/one.css" });
        await works("remove", { path: "packages/server/src/one.css" });
        // The CLI reads the file that was checked, not one of that name in the copy.
        put(join(copy, "fonts/one.css"), "from the copy");
        const theme = await bash("mari themes create --name Teal --css-file fonts/one.css");
        rmSync(join(copy, "fonts"), { recursive: true });
        assert.match(theme.output, /color: teal/u);
        for (const path of ["capability-packages/installed.json", "logs/server.log", ".encryption-key", "new.txt"]) {
          await refused("write", { path: join(dataDir, path), content }, SOURCE_MODE_FILE_REFUSAL);
          await refused("read", { path: `packages/server/data/${path}` }, SOURCE_MODE_FILE_REFUSAL);
        }
      },
    },
    {
      name: "source mode: nothing beside the copy is in her reach, by name or through a link",
      run: async () => {
        const before = readdirSync(own);
        const names = ["copy.json", "source-files.json", "pnpm"];
        const paths = names.flatMap((name) => [join(own, name), `../3.0.0-01234567.tools/${name}`]);
        for (const path of [...paths, own, "..", root, join(root, "source", "other.txt")]) {
          for (const [tool, args] of [
            ["read", { path }],
            ["ls", { path }],
            ["find", { path, pattern: "*" }],
            ["grep", { path, pattern: "." }],
            ["write", { path, content: "planted" }],
            ["remove", { path }],
            ["copy", { source: path, destination: "packages/stolen.json" }],
            ["move", { source: "packages/server/src/index.ts", destination: path }],
          ] as const)
            await refused(tool, args, SOURCE_MODE_FILE_REFUSAL);
          const file = path.split(sep).join("/");
          const { output, success } = await bash(`mari themes create --name t --css-file ${file}`);
          assert.ok(!success && output.includes(SOURCE_MODE_FILE_REFUSAL) && !output.includes(OWN_SECRET), output);
        }
        // Her shell on Linux can make links in the copy.
        symlinkSync(own, join(copy, "packages", "linked"), "junction");
        symlinkSync(own, join(dataDir, "fonts", "linked"), "junction");
        try {
          await refused("read", { path: "packages/linked/copy.json" }, /escapes the workspace/u);
          await refused("write", { path: "packages/linked/pnpm", content: "planted" }, /escapes the workspace/u);
          await refused("read", { path: "fonts/linked/copy.json" }, /escapes the workspace/u);
        } finally {
          rmSync(join(copy, "packages", "linked"), { recursive: true });
          rmSync(join(dataDir, "fonts", "linked"), { recursive: true });
        }
        assert.deepEqual([readdirSync(own), read("source", "3.0.0-01234567.tools", "pnpm")], [before, OWN_SECRET]);
      },
    },
    {
      name: "source mode: while the app builds the copy, she reads it but changes nothing in it",
      run: async () => {
        const before = read("source", "3.0.0-01234567", "packages/server/src/index.ts");
        work = "rebuilding";
        try {
          const path = "packages/server/src/index.ts";
          await works("read", { path });
          for (const [name, args] of [
            ["write", { path, content: "half\n" }],
            ["edit", { path, edits: [{ oldText: "greeting", newText: "half" }] }],
            ["copy", { source: path, destination: "packages/server/src/copy.ts" }],
            ["move", { source: path, destination: "packages/server/src/moved.ts" }],
            ["remove", { path }],
          ] as const)
            await refused(name, args, SOURCE_MODE_BUILDING_REFUSAL);
          // Where this computer has no sandbox, that is what a shell command hears.
          await refused("bash", { command: "echo half > packages/server/src/half.ts" }, /building the copy|sandbox/iu);
          assert.equal(read("source", "3.0.0-01234567", path), before);

          // Stopped while the app is asked how source mode is, she changes nothing either.
          work = null;
          const stop = new AbortController();
          reply = () => void stop.abort(new Error("stopped"));
          assert.equal((await run("write", { path, content: "half\n" }, stop.signal)).success, false);
          assert.equal(read("source", "3.0.0-01234567", path), before);
        } finally {
          work = null;
          reply = () => undefined;
        }
      },
    },
    {
      name: "source mode: mari code says what it cannot do without Git and pnpm, and dependency stays off",
      run: async () => {
        // A .git above the copy, as in a home folder that is a repository, is not the copy's.
        mkdirSync(join(root, ".git"));
        const status = (await bash("mari code status")).output;
        assert.ok(status.includes(SOURCE_MODE_NO_GIT) && status.includes('"packageVersion": "3.0.0"'), status);
        assert.match((await bash("mari code health")).output, /"git": null/u);
        for (const [command, message] of [
          ["mari code diff --patch", SOURCE_MODE_NO_GIT],
          ["mari code check", SOURCE_MODE_CHECK_REFUSAL],
          ["pnpm add left-pad", SOURCE_MODE_DEPENDENCY_REFUSAL],
        ])
          await refused("bash", { command }, message);
        const { commands } = service as unknown as { commands: { commandDependency(args: object): Promise<string> } };
        await assert.rejects(commands.commandDependency({ packageName: "left-pad", target: "server" }), {
          message: SOURCE_MODE_DEPENDENCY_REFUSAL,
        });
      },
    },
    {
      name: "mari source asks the app, and says in plain words what came of it",
      run: async () => {
        const asked = async (command: string, answer: unknown) => {
          sent.length = 0;
          reply = () => answer;
          const { output } = await bash(command);
          return { output, request: sent.find((message) => message.type === "marinara:request") };
        };
        const reason = 'Make the \\"Send\\" button blue; then restart';
        const accepted = await asked(`mari source request --reason "${reason}"`, { answer: "accepted" });
        assert.deepEqual(
          [accepted.request?.name, accepted.request?.values],
          ["source-mode:ask", { reason: 'Make the "Send" button blue; then restart' }],
        );
        assert.match(accepted.output, /accepted: .*ask the user to write to you once the Engine is back/u);
        for (const [answer, expected] of [
          ["declined", /declined: nothing was downloaded/u],
          ["busy", /busy: .*The user was not asked/u],
          ["on", /on already/u],
          ["not-available", /not available: Source mode is for the installed desktop app/u],
        ] as const)
          assert.match((await asked("mari source request --reason Blue", { answer })).output, expected);
        const nameless = await asked("mari source request", { answer: "accepted" });
        assert.ok(!nameless.request && nameless.output.includes("needs --reason"), "without a reason it asks nothing");

        // A name of a file in the copy that swallows the flag after it: held as a build, and run as one.
        put(join(copy, "x -h"), "");
        for (const command of [
          "mari source rebuild",
          "mari code reload request --kind server",
          "mari source rebuild --file x -h",
          "mari code reload request --file x -h",
        ]) {
          assert.equal(changes(command), true, command);
          const { request, output } = await asked(command, { answer: "accepted" });
          assert.equal(request?.name, "source-mode:rebuild", command);
          assert.match(output, /once you have finished this reply, and then restarts the Engine/u);
        }
        assert.ok(!(await asked("mari source rebuild --help", { answer: "accepted" })).request);
        const message = "The changed source would save your data in another way.";
        const other = await asked("mari source rebuild", { answer: "refused", message });
        assert.match(other.output, /refused: nothing was built, and the Engine runs on\. The changed source/u);

        const problem = { reason: "build", message: "It could not be built.", detail: `${"x".repeat(9_000)}TS2322` };
        const state = { available: true, on: true, running: false, work: null, folder: copy, problem };
        const { output } = await asked("mari source status", state);
        for (const part of ["the built-in Engine", "It could not be built.", "TS2322"])
          assert.ok(output.includes(part), `${part} in ${output}`);
        assert.ok(output.length < 6_000, "what failed is bounded");
        assert.ok(!output.includes("leftOut"), "nothing was left out");
        // After an update of the app: the changes that did not fit are in a folder of the copy, for her to make again.
        const leftOut = join(copy, "left-out-changes");
        const after = (await asked("mari source status", { ...state, running: true, problem: null, leftOut })).output;
        assert.equal(JSON.parse(after.slice(after.indexOf("{"), after.lastIndexOf("}") + 1)).leftOut.folder, leftOut);
        assert.match(after, /did not fit this one\..*`files\.json` says .*Make each change again/u);

        // Not through the route that a terminal's `mari` and other programs use.
        sent.length = 0;
        const elsewhere = await getMariDbService(db).executeCli({ argv: ["source", "request", "--reason", "Blue"] });
        assert.match(String(elsewhere.error), /only Professor Mari's own commands/u);
        assert.deepEqual(sent, []);
      },
    },
    {
      name: "a build waits for the user as the edit does, and a request for source mode does not",
      run: () => {
        for (const command of ["mari source rebuild", "mari code reload request --reason done"])
          assert.equal(changes(command), true, command);
        for (const command of [
          'mari source request --reason "Install a touch bar, and rm the old one"',
          "mari source status",
          "mari source rebuild --help",
          "mari code status",
        ])
          assert.equal(changes(command), false, command);
        const reload = "mari code reload request --reason done";
        assert.equal(
          inCheckout(() => changes(reload)),
          false,
          "in a checkout it changes nothing, as before",
        );
      },
    },
    {
      name: "the app hears that it may restart the Engine once her run is over and saved, or stopped",
      run: async () => {
        const chats = createChatsStorage(db);
        const chat = await chats.create({ name: "Source mode", mode: "conversation", characterIds: [] });
        const kinds = () => sent.map(({ type }) => type);
        const scripted = new ProfessorMariWorkspaceService({ db } as never);
        scripted.setEnabled(true);
        Object.assign(scripted, {
          resolveConnection: async () => ({ id: "c", name: "Fake", provider: "custom", model: "m", maxContext: 32768 }),
          resolvePermissionsMode: async () => ({ mode: "auto", defaultMode: "auto", source: "default" }),
          buildPromptMessages: async () => ({ messages: [], manualApprovalArmed: false, heldCalls: [] }),
          runPiRuntime: async (args: { state: { assistantText: string }; signal: AbortSignal; commands: never }) => {
            const call = { id: "rebuild", name: "bash", arguments: { command: "mari source rebuild" } };
            const target = scripted as unknown as { executeWorkspaceCommand(...args: unknown[]): Promise<unknown> };
            await target.executeWorkspaceCommand(call, args.signal, [], () => {}, []);
            assert.deepEqual(kinds(), ["marinara:request"], "not while she is still speaking");
            args.state.assistantText = "The app builds it now.";
          },
        });
        sent.length = 0;
        reply = () => ({ answer: "accepted" });
        await scripted.prompt({ chatId: chat.id, text: "Make it blue", onEvent: () => {} });
        assert.deepEqual(kinds(), ["marinara:request", "marinara:said"]);
        assert.equal(sent[1].id, sent[0].id);
        assert.match(JSON.stringify(await chats.listMessages(chat.id)), /The app builds it now/u);

        // A run that ends after a newer one has begun speaks only for itself.
        const { commands } = service as unknown as { commands: { runEnded(signal: AbortSignal): void } };
        const [older, newer] = [new AbortController(), new AbortController()];
        sent.length = 0;
        await bash("mari source rebuild", newer.signal);
        commands.runEnded(older.signal);
        assert.deepEqual(kinds(), ["marinara:request"]);
        commands.runEnded(newer.signal);
        assert.deepEqual(kinds(), ["marinara:request", "marinara:said"]);

        // Stopped while the question is open: the app hears that nobody waits, but only once the run is over and saved.
        sent.length = 0;
        reply = () => undefined;
        const stop = new AbortController();
        const waiting = bash("mari source request --reason Blue", stop.signal);
        await until(() => sent.length === 1, "the question is asked");
        stop.abort(new Error("stopped"));
        assert.equal((await waiting).success, false);
        const answer = { type: "marinara:answer", id: sent[0].id, value: { answer: "accepted" } };
        process.emit("message", answer, undefined);
        await sleep(0);
        assert.deepEqual(kinds(), ["marinara:request"]);
        commands.runEnded(stop.signal);
        assert.deepEqual([sent[1].type, sent[1].id, sent.length], ["marinara:said", sent[0].id, 2]);
      },
    },
  ]);
} finally {
  await closeDB();
  for (const key of ["send", "connected"] as const) {
    const was = channel[key];
    if (was) Object.defineProperty(process, key, was);
    else delete (process as unknown as Record<string, unknown>)[key];
  }
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  rmSync(root, { recursive: true, force: true });
}
