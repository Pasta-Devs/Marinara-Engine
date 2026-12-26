import assert from "node:assert/strict";
import childProcess, { spawn, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { text } from "node:stream/consumers";
import { mock } from "node:test";
import { logger } from "../../../packages/server/src/lib/logger.js";
import { endWithServer } from "../../../packages/server/src/platform/end-with-server.js";
import {
  buildMacosWorkspaceShellProfile,
  getWorkspaceShellSandboxStatus,
  linuxBubblewrapArgs,
  sanitizeWorkspaceShellEnv,
  snapshotSensitiveWorkspaceFiles,
  spawnWorkspaceSandboxedShell,
} from "../../../packages/server/src/platform/workspace-shell-sandbox.js";
import { MACOS_SANDBOX_MACH_SERVICES } from "../../../packages/server/src/platform/macos-sandbox-services.js";
import {
  BUILD_OUTPUT_WRITE_REFUSAL,
  bashCommandTargetsSensitivePath,
  bashCommandWritesBuildOutput,
  isBuildOutputPath,
  isPackageManagerMutationCommand,
  isPackageStorePath,
  PACKAGE_STORE_WRITE_REFUSAL,
  WorkspaceChangeReviewService,
  workspacePathAccessPolicy,
} from "../../../packages/server/src/services/professor-mari/workspace-change-review.service.js";
import {
  isStagedSensitiveMutation,
  ProfessorMariWorkspaceService,
  shellEmbedsMariWrite,
  type WorkspaceCommandResult,
  workspaceCommandProtocolPrompt,
} from "../../../packages/server/src/services/professor-mari/workspace-agent.service.js";
import { runNamedCases } from "../fixtures/named-cases.js";
import { serverModule, withStandInServer } from "../fixtures/stand-in-server.js";

function shellQuote(value: string) {
  return `'${value.replace(/'/g, "'\\''")}'`;
}

/** Professor Mari's service on a made-up workspace, and `run`, which runs one of her commands there. */
function mariIn(workspace: string) {
  const service = new ProfessorMariWorkspaceService({} as never);
  service.setEnabled(true, workspace);
  const runner = service as unknown as {
    executeWorkspaceCommand(
      command: { id: string; name: string; arguments: Record<string, unknown> },
      signal: AbortSignal,
      trace: unknown[],
      onEvent: () => void,
    ): Promise<WorkspaceCommandResult>;
  };
  let commandId = 0;
  const run = (name: string, args: Record<string, unknown>) =>
    runner.executeWorkspaceCommand(
      { id: `command-${commandId++}`, name, arguments: args },
      new AbortController().signal,
      [],
      () => undefined,
    );
  return { service, run };
}

const cleanEnv = sanitizeWorkspaceShellEnv({
  PATH: process.env.PATH,
  LANG: process.env.LANG,
  LC_ALL: process.env.LC_ALL,
  ADMIN_SECRET: "must-not-leak",
  MARINARA_SANDBOX_SECRET: "must-not-leak",
});
assert.equal(cleanEnv.ADMIN_SECRET, undefined);
assert.equal(cleanEnv.MARINARA_SANDBOX_SECRET, undefined);
assert.equal(cleanEnv.PATH, process.env.PATH);

const sandboxSource = readFileSync(
  new URL("../../../packages/server/src/platform/workspace-shell-sandbox.ts", import.meta.url),
  "utf8",
);
const workspaceSource =
  readFileSync(
    new URL("../../../packages/server/src/services/professor-mari/workspace-agent.service.ts", import.meta.url),
    "utf8",
  ) +
  readFileSync(
    new URL("../../../packages/server/src/services/professor-mari/workspace-commands.ts", import.meta.url),
    "utf8",
  );
assert.match(sandboxSource, /\(deny network\*\)/u);
assert.match(sandboxSource, /--unshare-all/u);
assert.match(sandboxSource, /throw new Error\(\s*`\$\{status\.reason\}/u);
assert.match(workspaceSource, /spawnWorkspaceSandboxedShell/u);
assert.match(workspaceSource, /Use the dependency tool/u);
assert.match(workspaceSource, /name: "copy"/u);
assert.match(workspaceSource, /name: "move"/u);
assert.match(workspaceSource, /name: "remove"/u);
assert.match(workspaceCommandProtocolPrompt(), /write\|copy\|move\|remove\|bash/u);
assert.match(workspaceSource, /Final prompt messages/u);
assert.match(sandboxSource, /copy, move, remove/u);
assert.doesNotMatch(workspaceSource, /spawn\(shell,\s*shellArgs/u);

const structuredWorkspace = mkdtempSync(join(tmpdir(), "marinara-mari-structured-workspace-"));
try {
  const service = new ProfessorMariWorkspaceService({} as never);
  service.setEnabled(true, structuredWorkspace);
  const commandRunner = service as unknown as {
    executeWorkspaceCommand(
      command: {
        id: string;
        name: "copy" | "move" | "remove";
        arguments: Record<string, unknown>;
        authorization: string;
      },
      signal: AbortSignal,
      trace: unknown[],
      onEvent: () => void,
      authorizationContext: { directUserText: string },
    ): Promise<{ output: string; success: boolean }>;
  };
  let commandId = 0;
  const runFileCommand = (name: "copy" | "move" | "remove", args: Record<string, unknown>) => {
    const authorization = `${name[0]!.toUpperCase()}${name.slice(1)} files in this workspace.`;
    return commandRunner.executeWorkspaceCommand(
      { id: `structured-${commandId++}`, name, arguments: args, authorization },
      new AbortController().signal,
      [],
      () => undefined,
      { directUserText: authorization },
    );
  };

  writeFileSync(join(structuredWorkspace, "source.txt"), "source-content", "utf8");
  writeFileSync(join(structuredWorkspace, "existing.txt"), "existing-content", "utf8");

  const blockedCopy = await runFileCommand("copy", { source: "source.txt", destination: "existing.txt" });
  assert.equal(blockedCopy.success, false);
  assert.match(blockedCopy.output, /copy destination already exists/u);
  assert.equal(readFileSync(join(structuredWorkspace, "source.txt"), "utf8"), "source-content");
  assert.equal(readFileSync(join(structuredWorkspace, "existing.txt"), "utf8"), "existing-content");

  const blockedMove = await runFileCommand("move", { source: "source.txt", destination: "existing.txt" });
  assert.equal(blockedMove.success, false);
  assert.match(blockedMove.output, /move destination already exists/u);
  assert.equal(readFileSync(join(structuredWorkspace, "source.txt"), "utf8"), "source-content");
  assert.equal(readFileSync(join(structuredWorkspace, "existing.txt"), "utf8"), "existing-content");

  mkdirSync(join(structuredWorkspace, "non-empty"));
  writeFileSync(join(structuredWorkspace, "non-empty", "child.txt"), "keep-me", "utf8");
  const blockedDirectoryMove = await runFileCommand("move", {
    source: "non-empty",
    destination: "moved-directory",
  });
  assert.equal(blockedDirectoryMove.success, false);
  assert.match(blockedDirectoryMove.output, /move source must be a file/u);
  assert.equal(readFileSync(join(structuredWorkspace, "non-empty", "child.txt"), "utf8"), "keep-me");

  await runFileCommand("copy", { source: "source.txt", destination: "copied.txt" });
  assert.equal(readFileSync(join(structuredWorkspace, "copied.txt"), "utf8"), "source-content");
  await runFileCommand("move", { source: "copied.txt", destination: "moved.txt" });
  assert.equal(existsSync(join(structuredWorkspace, "copied.txt")), false);
  assert.equal(readFileSync(join(structuredWorkspace, "moved.txt"), "utf8"), "source-content");
  await runFileCommand("remove", { path: "moved.txt" });
  assert.equal(existsSync(join(structuredWorkspace, "moved.txt")), false);
  const blockedDirectoryRemove = await runFileCommand("remove", { path: "non-empty" });
  assert.equal(blockedDirectoryRemove.success, false);
  assert.match(blockedDirectoryRemove.output, /not empty|ENOTEMPTY/iu);

  // grep and find run the model's patterns on the server's event loop, so one that backtracks without end is stopped
  // after a second with a clear error instead of freezing the server. Without the limit each case below takes about
  // ten seconds or more, and each added character multiplies that. Ordinary patterns still match.
  const runReadCommand = (name: "grep" | "find", args: Record<string, unknown>) =>
    (commandRunner.executeWorkspaceCommand as (...input: unknown[]) => Promise<{ output: string; success: boolean }>)(
      { id: `structured-${commandId++}`, name, arguments: args },
      new AbortController().signal,
      [],
      () => undefined,
    );
  writeFileSync(join(structuredWorkspace, "words.txt"), `${"w".repeat(31)}"\n`, "utf8");
  writeFileSync(join(structuredWorkspace, "a".repeat(55)), "", "utf8");
  for (const [name, args] of [
    ["grep", { pattern: String.raw`(\w+\s?)*$` }],
    ["find", { pattern: `${"*".repeat(16)}Z` }],
    ["grep", { pattern: "keep", glob: `${"*".repeat(16)}Z` }],
  ] as const) {
    const startedAt = Date.now();
    const result = await runReadCommand(name, args);
    assert.ok(Date.now() - startedAt < 5_000, `${name} ${JSON.stringify(args)} is stopped in time`);
    assert.equal(result.success, false, result.output);
    assert.match(result.output, /took too long to test \(over 1s for one file or 5s in all\) and was stopped/u);
  }
  const grepHit = await runReadCommand("grep", { pattern: String.raw`keep-\w+`, glob: "**/*.txt" });
  assert.match(grepHit.output, /non-empty\/child\.txt:1: keep-me/u);
  const findHit = await runReadCommand("find", { pattern: "**/child.txt" });
  assert.equal(findHit.output, "non-empty/child.txt");

  // The limit holds for a whole grep too. A pattern that takes most of a second on each file would otherwise pass file
  // after file, stalling the server about that long for every one of up to 12,000 files, and Stop would not end it.
  // The line is sized here so one test takes a fifth of a second or more, well under the one-file limit.
  const slowPattern = "^(a|aa)+$";
  let slowLength = 20;
  for (let testMs = 0; testMs < 200 && slowLength < 60; slowLength += 1) {
    const startedAt = performance.now();
    new RegExp(slowPattern).test(`${"a".repeat(slowLength)}!`);
    testMs = performance.now() - startedAt;
  }
  mkdirSync(join(structuredWorkspace, "slow"));
  for (let index = 0; index < 40; index += 1) {
    writeFileSync(join(structuredWorkspace, "slow", `f${index}.txt`), `${"a".repeat(slowLength)}!\n`, "utf8");
  }
  const slowGrep = { pattern: slowPattern, path: "slow" };
  const budgetStartedAt = Date.now();
  const budgetRun = await runReadCommand("grep", slowGrep);
  assert.ok(
    Date.now() - budgetStartedAt < 8_000,
    `the whole grep stops at its limit: ${Date.now() - budgetStartedAt} ms`,
  );
  assert.equal(budgetRun.success, false, budgetRun.output);
  assert.match(budgetRun.output, /took too long to test/u);
  const stop = new AbortController();
  setTimeout(() => stop.abort(), 300);
  const stopStartedAt = Date.now();
  const stopped = await (
    commandRunner.executeWorkspaceCommand as (...input: unknown[]) => Promise<{ output: string; success: boolean }>
  )({ id: `structured-${commandId++}`, name: "grep", arguments: slowGrep }, stop.signal, [], () => undefined);
  assert.equal(stopped.success, false, stopped.output);
  assert.match(stopped.output, /aborted/iu);
  assert.ok(Date.now() - stopStartedAt < 2_500, `Stop ends the grep between files: ${Date.now() - stopStartedAt} ms`);
} finally {
  rmSync(structuredWorkspace, { recursive: true, force: true });
}

// #6984: build output (packages/<pkg>/dist and dist-* builds) stays readable but no Professor Mari tool, review
// or shell command may create, change, move or delete anything in it.
const buildWorkspace = realpathSync(mkdtempSync(join(tmpdir(), "marinara-mari-build-output-")));
try {
  const serverDist = join(buildWorkspace, "packages", "server", "dist");
  const builtFile = join(serverDist, "index.js");
  mkdirSync(serverDist, { recursive: true });
  mkdirSync(join(buildWorkspace, "packages", "server", "dist-sandbox"));
  mkdirSync(join(buildWorkspace, "packages", "server", "src"));
  mkdirSync(join(buildWorkspace, "packages", "client"));
  writeFileSync(builtFile, "built", "utf8");
  writeFileSync(join(buildWorkspace, "packages", "server", "src", "index.ts"), "source", "utf8");

  const isBuildOutput = (path: string) => isBuildOutputPath(buildWorkspace, join(buildWorkspace, path));
  for (const path of [
    "packages/server/dist",
    "packages/server/dist/services/generation/conversation-command-runtime.js",
    "packages/client/dist/index.html",
    "packages/server/dist-sandbox/index.js",
    "packages/server/DIST/index.js",
    "packages/server/src/../dist/index.js",
    // Windows opens dist for these names.
    "packages/server/dist./index.js",
    "packages/server/dist::$INDEX_ALLOCATION/index.js",
    // APFS folds the long s and the ligature, and HFS+ skips the zero-width mark.
    "packages/server/diſt/index.js",
    "packages/server/diﬆ/index.js",
    "packageſ/server/dist/index.js",
    "packages/server/di\u200cst/index.js",
  ]) {
    assert.equal(isBuildOutput(path), true, `build output: ${path}`);
  }
  for (const path of [
    ".",
    "packages/server",
    "packages/server/src/index.ts",
    "packages/server/src/dist/index.ts",
    "packages/server/distribution.md",
  ]) {
    assert.equal(isBuildOutput(path), false, `not build output: ${path}`);
  }
  if (process.platform === "win32") assert.equal(isBuildOutput("packages\\server/dist\\index.js"), true);

  const { run } = mariIn(buildWorkspace);
  const refused = async (name: string, args: Record<string, unknown>) => {
    const result = await run(name, args);
    assert.equal(result.success, false, `${name} ${JSON.stringify(args)} must be refused`);
    assert.equal(result.output, BUILD_OUTPUT_WRITE_REFUSAL);
  };

  await refused("write", { path: "packages/server/dist/index.js", content: "tampered" });
  await refused("edit", {
    path: "packages/server/dist/index.js",
    edits: [{ oldText: "built", newText: "if(, raw) { }" }],
  });
  await refused("write", { path: "packages/server/src/../dist/new.js", content: "new" });
  await refused("write", { path: "packages/server/DIST/new.js", content: "new" });
  await refused("write", { path: "packages/server/diſt/index.js", content: "if(, raw) { }" });
  await refused("write", { path: "packages/server/dist-sandbox/index.js", content: "new" });
  await refused("write", { path: "packages/client/dist/index.html", content: "new" });
  await refused("copy", { source: "packages/server/src/index.ts", destination: "packages/server/dist/copy.js" });
  await refused("move", { source: "packages/server/dist/index.js", destination: "packages/server/src/moved.js" });
  await refused("move", { source: "packages/server/src/index.ts", destination: "packages/server/dist/moved.js" });
  await refused("remove", { path: "packages/server/dist/index.js" });
  await refused("remove", { path: "packages/server/dist-sandbox" });
  await refused("bash", { command: "printf tampered > packages/server/dist/index.js; echo done" });
  let linked = true;
  try {
    symlinkSync(serverDist, join(buildWorkspace, "dist-link"), "junction");
    mkdirSync(join(buildWorkspace, "node_modules", "@marinara-engine"), { recursive: true });
    symlinkSync(
      join(buildWorkspace, "packages", "server"),
      join(buildWorkspace, "node_modules", "@marinara-engine", "server"),
      "junction",
    );
  } catch {
    linked = false;
    console.log("Symlink creation unavailable; skipping the linked build-output cases.");
  }
  if (linked) {
    await refused("write", { path: "dist-link/index.js", content: "tampered" });
    await refused("write", { path: "node_modules/@marinara-engine/server/dist/index.js", content: "tampered" });
    // An approved review is written where it was staged, so neither a link at staging nor one added afterwards can
    // carry it into dist.
    const reviews = new WorkspaceChangeReviewService(buildWorkspace);
    await assert.rejects(
      reviews.stageSensitiveFileChange({
        absolutePath: join(buildWorkspace, "dist-link", "package.json"),
        afterContent: '{"type":"commonjs"}',
        sessionId: "build-output-regression",
      }),
      { message: BUILD_OUTPUT_WRITE_REFUSAL },
    );
    const staged = await reviews.stageSensitiveFileChange({
      absolutePath: join(buildWorkspace, "packages", "server", "src", "gen", "package.json"),
      afterContent: '{"type":"commonjs"}',
      sessionId: "build-output-regression",
    });
    symlinkSync(serverDist, join(buildWorkspace, "packages", "server", "src", "gen"), "junction");
    assert.equal((await reviews.approve(staged.id))?.outcome, "state_changed");
  }
  assert.equal(readFileSync(builtFile, "utf8"), "built");
  assert.deepEqual(readdirSync(serverDist), ["index.js"]);
  assert.deepEqual(readdirSync(join(buildWorkspace, "packages", "server", "dist-sandbox")), []);
  assert.equal(existsSync(join(buildWorkspace, "packages", "client", "dist")), false);
  assert.equal(readFileSync(join(buildWorkspace, "packages", "server", "src", "index.ts"), "utf8"), "source");

  // Reading stays allowed, so does copying a build file out, and source edits still work.
  assert.match((await run("read", { path: "packages/server/dist/index.js" })).output, /^1: built$/mu);
  assert.equal((await run("ls", { path: "packages/server/dist" })).success, true);
  const copiedOut = { source: "packages/server/dist/index.js", destination: "packages/server/src/copy.js" };
  assert.equal((await run("copy", copiedOut)).success, true);
  assert.equal((await run("write", { path: "packages/server/src/index.ts", content: "fixed" })).success, true);

  // An approved review writes its file, so build output cannot be staged for one either.
  await assert.rejects(
    new WorkspaceChangeReviewService(buildWorkspace).stageSensitiveFileChange({
      absolutePath: join(serverDist, "package.json"),
      afterContent: '{"type":"commonjs"}',
      sessionId: "build-output-regression",
    }),
    { message: BUILD_OUTPUT_WRITE_REFUSAL },
  );

  for (const blocked of [
    "sed -i 's/built/x/' packages/server/dist/index.js; echo done",
    "perl -pi -e 's/built/x/' packages/server/dist/index.js",
    "echo x > packages/server/dist/index.js",
    'printf x >> "./packages/client/dist/index.html"',
    "cat <<'EOF' > packages/server/dist/new.js",
    "tee packages/shared/dist/index.js < input.txt",
    "cp -r src/ packages/server/dist && echo copied",
    "mv packages/server/dist/index.js /tmp/index.js",
    "rm -rf packages/client/dist",
    "mkdir -p packages/client/dist/assets",
    "ln -s ../src/index.ts packages/server/dist/index.js",
    "node -e \"require('fs').writeFileSync('packages/server/dist/index.js','')\"",
    "dd if=/dev/zero of=packages/server/dist/index.js",
    "echo x > packages/server/dist-sandbox/index.js",
    `echo x > ${buildWorkspace}/packages/server/DIST/index.js`,
    String.raw`echo x > packages\server\dist\index.js`,
  ]) {
    assert.equal(bashCommandWritesBuildOutput(blocked), true, `should refuse: ${blocked}`);
  }
  for (const allowed of [
    "cat packages/server/dist/index.js",
    "grep -rn built packages/server/dist | head",
    "ls packages/server/dist 2>/dev/null",
    "sed -n '1,5p' packages/server/dist/index.js",
    "cp packages/server/dist/index.js /tmp/index.js",
    "ln -s packages/server/dist/index.js built-link.js",
    "diff packages/server/dist/index.js packages/server/src/index.ts > notes.txt",
    "echo x > packages/server/src/dist.ts",
    "mkdir -p packages/server/src/dist",
    "rm packages/server/distribution.md",
  ]) {
    assert.equal(bashCommandWritesBuildOutput(allowed), false, `should allow: ${allowed}`);
  }
  // Both shell checks run on the server's event loop before every command, so a long one-line command must stay
  // cheap. Each of these took seconds or minutes while a regex was retried from every word or every "/".
  for (const command of [
    `rm -f ${"x".repeat(100_000)}`,
    "rm ".repeat(10_000),
    "node writefile ".repeat(400),
    `cp ${"a/".repeat(20_000)}b`,
  ]) {
    const started = performance.now();
    assert.equal(bashCommandWritesBuildOutput(command) || bashCommandTargetsSensitivePath(command), false);
    assert.ok(performance.now() - started < 250, `a long command must not stall the server: ${command.slice(0, 20)}`);
  }

  // The sandbox makes build output read-only on both backends and pins the folders holding it, so a command cannot
  // move a package away and build a new dist in its place. Seatbelt rules follow paths, so they also cover a dist
  // that does not exist yet; a bubblewrap mount needs an existing folder.
  const literal = (path: string) => JSON.stringify(path);
  const serverPackage = join(buildWorkspace, "packages", "server");
  const profile = await buildMacosWorkspaceShellProfile(buildWorkspace, {}, tmpdir(), true, "/bin/bash", true);
  const ruleStart = profile.indexOf("(deny file-write*\n    (regex ");
  const buildOutputRule = profile.slice(ruleStart, profile.indexOf("\n(", ruleStart));
  assert.match(buildOutputRule, /\(regex "[^"\n]*packages\/\[\^\/\]\+\/dist\(-\[\^\/\]\*\)\?\(\/\|\$\)"\)/u);
  assert.ok(buildOutputRule.includes(`(subpath ${literal(serverDist)})`));
  assert.ok(buildOutputRule.includes(`(literal ${literal(serverPackage)})`));

  // The profile names the system services it may ask for instead of allowing all of them, so sandboxed code cannot
  // reach a service that would act on its behalf outside the sandbox (open an address or a document, start or command
  // another program). The shared list is used verbatim, and services that act outside stay out of it.
  assert.doesNotMatch(profile, /\(allow mach-lookup\)/u, "the blanket mach-lookup rule is gone");
  assert.ok(profile.includes(MACOS_SANDBOX_MACH_SERVICES), "the profile uses the shared named-service list");
  assert.match(MACOS_SANDBOX_MACH_SERVICES, /\(global-name "com\.apple\./u, "the list names services");
  for (const actsOutside of ["launchservices", "lsd.", "pasteboard", "appleevents", "coreservices.appleevents"]) {
    assert.ok(
      !MACOS_SANDBOX_MACH_SERVICES.toLowerCase().includes(actsOutside),
      `a service that acts outside the sandbox must not be allowed: ${actsOutside}`,
    );
  }
  // Signalling is scoped to this sandbox: a command may stop its own children but not a process outside the sandbox.
  assert.doesNotMatch(profile, /\(allow signal\)/u, "the blanket signal rule is gone");
  assert.match(profile, /\(allow signal \(target same-sandbox\)\)/u);
  const bwrap = async (writable: boolean) =>
    (await linuxBubblewrapArgs(buildWorkspace, {}, tmpdir(), "/bin/bash", ["-c", "true"], writable)).join("\u0000");
  const bwrapArgs = await bwrap(true);
  for (const output of [serverDist, join(buildWorkspace, "packages", "server", "dist-sandbox")]) {
    assert.ok(bwrapArgs.includes(`--ro-bind\u0000${output}\u0000${output}`), `read-only mount: ${output}`);
  }
  const pinned = (path: string) => `--bind\u0000${path}\u0000${path}\u0000`;
  for (const holder of [join(buildWorkspace, "packages"), serverPackage]) {
    // Before the read-only mounts inside it, which a later bind would hide.
    const at = bwrapArgs.indexOf(pinned(holder));
    assert.ok(at >= 0 && at < bwrapArgs.indexOf(`--ro-bind\u0000${serverDist}`), `pinned first: ${holder}`);
  }
  assert.ok(!(await bwrap(false)).includes(pinned(serverPackage)), "a read-only workspace stays read-only");

  // A PATH folder under /usr that links outside the system roots gets its real folder mounted, so the link resolves.
  // Needs a writable /usr/local (root in a container); skipped elsewhere.
  if (process.platform === "linux") {
    const linkedTarget = mkdtempSync(join(tmpdir(), "marinara-mari-linked-tool-"));
    const linkedBin = join(linkedTarget, "bin");
    mkdirSync(linkedBin);
    const usrLink = join("/usr/local", `marinara-linked-tool-${process.pid}`);
    let linked = false;
    try {
      symlinkSync(linkedTarget, usrLink);
      linked = true;
    } catch {
      console.log(
        "Professor Mari shell sandbox regression skipped the linked PATH folder check: /usr/local is not writable",
      );
    }
    try {
      if (linked) {
        const args = await linuxBubblewrapArgs(
          buildWorkspace,
          { PATH: `${join(usrLink, "bin")}:/usr/bin` },
          tmpdir(),
          "/bin/bash",
          ["-c", "true"],
          false,
        );
        const realBin = realpathSync(linkedBin);
        const joined = args.join("\u0000");
        assert.ok(joined.includes(`--ro-bind\u0000${realBin}\u0000${realBin}`), "linked PATH folder target is mounted");
        assert.ok(!joined.includes(`\u0000${join(usrLink, "bin")}\u0000`), "the link itself is not a mount point");
      }
    } finally {
      if (linked) rmSync(usrLink, { force: true });
      rmSync(linkedTarget, { recursive: true, force: true });
    }
  }

  const sandbox = getWorkspaceShellSandboxStatus();
  if (sandbox.available) {
    const seatbelt = sandbox.backend === "macos-seatbelt";
    const sandboxed = await spawnWorkspaceSandboxedShell({
      command: [
        "printf tampered > packages/server/dist/index.js 2>/dev/null && exit 60",
        "rm -f packages/server/dist/index.js 2>/dev/null; test -f packages/server/dist/index.js || exit 61",
        "printf new > packages/server/dist-sandbox/new.js 2>/dev/null && exit 62",
        ...(seatbelt ? ["mkdir packages/client/dist 2>/dev/null && exit 63"] : []),
        "mv packages/server packages/moved 2>/dev/null && exit 64",
        "printf ok > packages/server/src/ok.ts || exit 65",
        "cat packages/server/dist/index.js",
      ].join("; "),
      workspaceRoot: buildWorkspace,
      env: process.env,
    });
    let stdout = "";
    let stderr = "";
    sandboxed.child.stdout?.on("data", (chunk) => {
      stdout += String(chunk);
    });
    sandboxed.child.stderr?.on("data", (chunk) => {
      stderr += String(chunk);
    });
    const code = await new Promise<number | null>((resolve) => sandboxed.child.on("close", resolve));
    await sandboxed.cleanup();
    assert.equal(code, 0, stderr);
    assert.equal(stdout, "built");
    assert.equal(readFileSync(builtFile, "utf8"), "built");
    assert.deepEqual(readdirSync(join(buildWorkspace, "packages", "server", "dist-sandbox")), []);
    assert.equal(readFileSync(join(buildWorkspace, "packages", "server", "src", "ok.ts"), "utf8"), "ok");
    if (seatbelt) assert.equal(existsSync(join(buildWorkspace, "packages", "client", "dist")), false);
  }
  console.log(`Professor Mari build-output regression passed${sandbox.available ? ` with ${sandbox.backend}` : ""}.`);
} finally {
  rmSync(buildWorkspace, { recursive: true, force: true });
}

// Installed libraries (node_modules, .pnpm, .pnpm-store) stay readable, but none of her file tools and no review may
// change a file in one: it would run with the server, show in no diff and be lost with the next install.
const libraryRoot = realpathSync(mkdtempSync(join(tmpdir(), "marinara-mari-libraries-")));
try {
  const workspace = join(libraryRoot, "app");
  const put = (path: string, text: string) => {
    mkdirSync(dirname(join(workspace, path)), { recursive: true });
    writeFileSync(join(workspace, path), text, "utf8");
  };
  const textOf = (path: string) => readFileSync(join(workspace, path), "utf8");
  // One file in each kind of store, and one in a store deeper in the tree.
  const libraryFiles = [
    "node_modules/made-up/index.js",
    ".pnpm/made-up@1.0.0/node_modules/made-up/index.js",
    ".pnpm/lock.txt",
    ".pnpm-store/v1/files/00/made-up",
    "packages/server/node_modules/made-up/lib/index.js",
  ];
  const manifest = "node_modules/made-up/package.json";
  for (const path of libraryFiles) put(path, "library");
  put(manifest, '{"name":"made-up"}');
  put("packages/server/src/index.ts", "source");
  const { service, run } = mariIn(workspace);
  const refused = async (name: string, args: Record<string, unknown>) => {
    const result = await run(name, args);
    assert.equal(result.success, false, `${name} ${JSON.stringify(args)} must be refused`);
    assert.equal(result.output, PACKAGE_STORE_WRITE_REFUSAL);
  };
  const works = async (name: string, args: Record<string, unknown>) => {
    const { output, success } = await run(name, args);
    assert.equal(success, true, `${name} ${JSON.stringify(args)}: ${output}`);
    return output;
  };
  const edits = [{ oldText: "library", newText: "changed" }];
  const reviews = new WorkspaceChangeReviewService(workspace);
  const stage = (path: string) =>
    reviews.stageSensitiveFileChange({
      absolutePath: join(workspace, path),
      afterContent: '{"name":"changed"}',
      sessionId: "library-regression",
    });

  await runNamedCases([
    {
      name: "installed libraries: no file tool changes, adds or removes a file in one",
      run: async () => {
        for (const path of libraryFiles) {
          await refused("write", { path, content: "changed" });
          await refused("write", { path: `${path}.new`, content: "new" });
          await refused("edit", { path, edits });
          await refused("remove", { path });
          await refused("copy", { source: "packages/server/src/index.ts", destination: `${path}.new` });
          await refused("move", { source: "packages/server/src/index.ts", destination: `${path}.new` });
          await refused("move", { source: path, destination: "packages/server/src/moved.js" });
          assert.equal(textOf(path), "library");
          assert.equal(existsSync(join(workspace, `${path}.new`)), false);
        }
        assert.equal(textOf("packages/server/src/index.ts"), "source");
        assert.equal(existsSync(join(workspace, "packages/server/src/moved.js")), false);
      },
    },
    {
      name: "installed libraries: a manifest in one is refused and no longer waits for approval",
      run: async () => {
        await refused("write", { path: manifest, content: "{}" });
        await refused("write", { path: "node_modules/added/package.json", content: "{}" });
        await refused("edit", { path: manifest, edits: [{ oldText: "made-up", newText: "changed" }] });
        await refused("remove", { path: manifest });
        assert.deepEqual(service.getSecurityReviews(), []);
        await assert.rejects(stage(manifest), { message: PACKAGE_STORE_WRITE_REFUSAL });
        assert.equal(textOf(manifest), '{"name":"made-up"}');
        // One of the source still waits.
        assert.match(await works("write", { path: "packages/server/package.json", content: "{}" }), /approval/iu);
        assert.equal(service.getSecurityReviews().length, 1);
      },
    },
    {
      name: "installed libraries: a manifest that appears in a new one during a command is kept aside, with no approval card",
      run: async () => {
        let waiting = service.getSecurityReviews().length;
        const theirs = '{"name":"theirs"}';
        const keptAside = (library: string, content = theirs) => {
          const names = readdirSync(join(workspace, library));
          assert.equal(names.length, 1, names.join(", "));
          assert.match(names[0]!, /^package\.json\.unreviewed-[0-9a-f]+$/u);
          assert.equal(textOf(`${library}/${names[0]}`), content);
          assert.equal(service.getSecurityReviews().length, waiting);
          return names[0]!;
        };
        const snapshot = await snapshotSensitiveWorkspaceFiles(workspace);
        put("fresh/node_modules/added/package.json", theirs);
        const { commands } = service as unknown as {
          commands: { revertAndStageSensitiveAftermath(before: typeof snapshot): Promise<string[]> };
        };
        const lines = await commands.revertAndStageSensitiveAftermath(snapshot);
        const aside = keptAside("fresh/node_modules/added");
        assert.equal(lines.length, 1, lines.join("\n"));
        assert.ok(lines[0]!.includes("fresh/node_modules/added/package.json") && lines[0]!.includes(aside), lines[0]);
        // One that no card could show, because it is not text, is kept as well.
        const beforeBinary = await snapshotSensitiveWorkspaceFiles(workspace);
        mkdirSync(join(workspace, "binary/node_modules/added"), { recursive: true });
        writeFileSync(join(workspace, "binary/node_modules/added/package.json"), Buffer.from([0xff, 0x00]));
        await commands.revertAndStageSensitiveAftermath(beforeBinary);
        keptAside("binary/node_modules/added", Buffer.from([0xff, 0x00]).toString("utf8"));

        // The command itself ends well, but her answer must not count it as applied.
        if (!getWorkspaceShellSandboxStatus().available) {
          console.log("No shell sandbox on this system; skipping the running command.");
          return;
        }
        const during = async (meanwhile: () => void) => {
          const running = run("bash", { command: "touch started; until [ -e go ]; do sleep 0.05; done", timeout: 60 });
          while (!existsSync(join(workspace, "started"))) await new Promise((done) => setTimeout(done, 20));
          meanwhile();
          put("go", "");
          const result = await running;
          for (const name of ["started", "go"]) rmSync(join(workspace, name));
          assert.equal(result.success, false, result.output);
          assert.ok(result.output.startsWith(PACKAGE_STORE_WRITE_REFUSAL), result.output);
          return result;
        };
        const moved = await during(() => put("other/node_modules/added/package.json", theirs));
        assert.ok(moved.output.includes(keptAside("other/node_modules/added")), moved.output);
        assert.equal(isStagedSensitiveMutation(moved), false);
        // A manifest of the source beside it gets its card, and her answer still counts that one as waiting.
        const mixed = await during(() => {
          put("mixed/package.json", theirs);
          put("mixed/node_modules/added/package.json", theirs);
        });
        waiting += 1;
        keptAside("mixed/node_modules/added");
        assert.equal(isStagedSensitiveMutation(mixed), true, mixed.output);
        // Nor when it cannot be moved. The sandbox runs on POSIX only; root may write to a closed folder.
        if (process.getuid?.() === 0) return;
        const closed = join(workspace, "closed/node_modules/added");
        try {
          const stuck = await during(() => {
            put("closed/node_modules/added/package.json", theirs);
            chmodSync(closed, 0o555);
          });
          assert.match(stuck.output, /closed\/node_modules\/added\/package\.json could not be moved aside/u);
          assert.equal(service.getSecurityReviews().length, waiting);
        } finally {
          if (existsSync(closed)) chmodSync(closed, 0o755);
        }
      },
    },
    {
      name: "installed libraries: a link counts by where it leads and by where it is",
      run: async () => {
        const link = (target: string, path: string, type: "junction" | "file") => {
          mkdirSync(dirname(join(workspace, path)), { recursive: true });
          try {
            symlinkSync(join(workspace, target), join(workspace, path), type);
            return true;
          } catch (error) {
            // What a system that has no links, or allows none to this user, says.
            if (!["EPERM", "EACCES", "ENOSYS", "ENOTSUP"].includes((error as NodeJS.ErrnoException).code!)) throw error;
            console.log(`Symlink creation unavailable; skipping the case for ${path}.`);
            return false;
          }
        };
        if (link("node_modules/made-up", "linked-library", "junction")) {
          await refused("write", { path: "linked-library/index.js", content: "changed" });
          await refused("edit", { path: "linked-library/index.js", edits });
          await refused("remove", { path: "linked-library/index.js" });
          await refused("write", { path: "linked-library/package.json", content: "{}" });
          await assert.rejects(stage("linked-library/package.json"), { message: PACKAGE_STORE_WRITE_REFUSAL });
          assert.match(await works("read", { path: "linked-library/index.js" }), /^1: library$/mu);
        }
        if (link("node_modules/made-up/index.js", "linked-file.js", "file")) {
          await refused("write", { path: "linked-file.js", content: "changed" });
        }
        // It leads to a file that is not there yet.
        if (link("node_modules/made-up/added.js", "linked-new.js", "file")) {
          await refused("write", { path: "linked-new.js", content: "new" });
          assert.equal(existsSync(join(workspace, "node_modules/made-up/added.js")), false);
        }
        // A package of the workspace is changed under its own path, not under the libraries' path to it.
        if (link("packages/server", "node_modules/@marinara-engine/server", "junction")) {
          await refused("write", { path: "node_modules/@marinara-engine/server/src/index.ts", content: "changed" });
          await works("write", { path: "packages/server/src/index.ts", content: "source" });
        }
        // A link added after staging does not carry an approved change into a library.
        const staged = await stage("packages/server/src/gen/package.json");
        if (link("node_modules/made-up", "packages/server/src/gen", "junction")) {
          assert.equal((await reviews.approve(staged.id))?.outcome, "state_changed");
        }
        assert.equal(textOf("node_modules/made-up/index.js"), "library");
        assert.equal(textOf(manifest), '{"name":"made-up"}');
      },
    },
    {
      name: "installed libraries: every spelling that a file system opens as one of the three names counts",
      run: async () => {
        // Folded alike on every system, as for build output, so no file system has to be asked.
        for (const path of ["NODE_MODULES/a.js", "node_modules./a.js", "node_moduleſ/a.js", "a/.PNPM/b", ".Pnpm-Store"])
          assert.equal(isPackageStorePath(workspace, join(workspace, path)), true, path);
        await refused("write", { path: "Node_Modules/made-up/index.js", content: "changed" });
        await refused("write", { path: "packages/../node_modules/made-up/index.js", content: "changed" });
        assert.equal(textOf("node_modules/made-up/index.js"), "library");
      },
    },
    {
      name: "installed libraries: reading one works as before",
      run: async () => {
        for (const path of libraryFiles) assert.match(await works("read", { path }), /^1: library$/mu);
        assert.match(await works("read", { path: manifest }), /made-up/u);
        assert.match(await works("ls", { path: "node_modules/made-up" }), /^index\.js$/mu);
        assert.match(await works("find", { path: "node_modules/made-up", pattern: "*.js" }), /made-up\/index\.js$/mu);
        assert.match(
          await works("grep", { path: "node_modules/made-up", pattern: "library" }),
          /index\.js:1: library/u,
        );
        await works("copy", { source: libraryFiles[0], destination: "packages/server/src/copied.js" });
        assert.equal(textOf("packages/server/src/copied.js"), "library");
      },
    },
    {
      name: "installed libraries: a name that only looks like one of the three stays hers to write",
      run: async () => {
        for (const path of ["node_modules.md", "my-node_modules/notes.md", "src/pnpm/index.ts", "src/.pnpm.ts"]) {
          await works("write", { path, content: "mine" });
          await works("edit", { path, edits: [{ oldText: "mine", newText: "edited" }] });
          assert.equal(textOf(path), "edited");
          await works("remove", { path });
        }
      },
    },
    {
      name: "installed libraries: a workspace that lies in a folder named node_modules keeps its ordinary files",
      run: async () => {
        const inside = join(libraryRoot, "node_modules", "app");
        mkdirSync(join(inside, "node_modules"), { recursive: true });
        const mari = mariIn(inside);
        assert.equal((await mari.run("write", { path: "src/index.ts", content: "source" })).success, true);
        assert.equal(readFileSync(join(inside, "src", "index.ts"), "utf8"), "source");
        const staged = await mari.run("write", { path: "package.json", content: "{}" });
        assert.match(staged.output, /approval/iu);
        const library = await mari.run("write", { path: "node_modules/a.js", content: "new" });
        assert.equal(library.output, PACKAGE_STORE_WRITE_REFUSAL);
      },
    },
  ]);
} finally {
  rmSync(libraryRoot, { recursive: true, force: true });
}

const reviewWorkspace = mkdtempSync(join(tmpdir(), "marinara-mari-review-workspace-"));
const fakeIntegrity = "sha512-regression-integrity";
try {
  const manifestPath = join(reviewWorkspace, "package.json");
  const lockfilePath = join(reviewWorkspace, "pnpm-lock.yaml");
  const launcherPath = join(reviewWorkspace, "start.sh");
  writeFileSync(manifestPath, '{"name":"review-fixture","private":true}\n', "utf8");
  writeFileSync(lockfilePath, "lockfileVersion: '9.0'\n", "utf8");
  writeFileSync(launcherPath, "#!/bin/sh\nprintf old\n", "utf8");

  assert.equal(workspacePathAccessPolicy(reviewWorkspace, join(reviewWorkspace, "src/app.ts")), "normal");
  assert.equal(workspacePathAccessPolicy(reviewWorkspace, manifestPath), "sensitive");
  assert.equal(workspacePathAccessPolicy(reviewWorkspace, launcherPath), "sensitive");
  // pnpm 12 loads a project's .pnpmfile.mjs by itself, outside her sandbox, so it waits for approval like .pnpmfile.cjs.
  for (const name of [".pnpmfile.cjs", ".pnpmfile.mjs", "packages/server/.PNPMFILE.MJS"]) {
    assert.equal(workspacePathAccessPolicy(reviewWorkspace, join(reviewWorkspace, name)), "sensitive", name);
  }
  assert.equal(bashCommandTargetsSensitivePath("printf 'export const hooks = {}' > .pnpmfile.mjs"), true);
  // The patches pnpm-workspace.yaml applies to installed packages wait for approval too, like the root scripts folder.
  for (const name of ["patches", "patches/thread-stream@4.2.0.patch", "PATCHES./zod@3.25.76.patch"]) {
    assert.equal(workspacePathAccessPolicy(reviewWorkspace, join(reviewWorkspace, name)), "sensitive", name);
  }
  assert.equal(
    workspacePathAccessPolicy(reviewWorkspace, join(reviewWorkspace, "packages/client/src/patches/x.ts")),
    "normal",
  );
  assert.equal(bashCommandTargetsSensitivePath("printf payload >> patches/thread-stream@4.2.0.patch"), true);
  assert.equal(workspacePathAccessPolicy(reviewWorkspace, join(reviewWorkspace, ".env")), "forbidden");
  assert.equal(workspacePathAccessPolicy(reviewWorkspace, join(reviewWorkspace, ".git/config")), "forbidden");
  assert.equal(isPackageManagerMutationCommand("pnpm add zod"), true);
  assert.equal(isPackageManagerMutationCommand("pnpm --filter @marinara-engine/server add zod"), true);
  assert.equal(isPackageManagerMutationCommand("python -m pip install requests"), true);
  assert.equal(isPackageManagerMutationCommand("pnpm check"), false);

  let installCalls = 0;
  const reviews = new WorkspaceChangeReviewService(reviewWorkspace, {
    fetchImpl: (async () =>
      new Response(
        JSON.stringify({
          name: "nanoid",
          version: "5.1.11",
          dist: {
            integrity: fakeIntegrity,
            tarball: "https://registry.npmjs.org/nanoid/-/nanoid-5.1.11.tgz",
          },
        }),
        { headers: { "content-type": "application/json" } },
      )) as typeof fetch,
    installDependency: async ({ packageName, version }) => {
      installCalls += 1;
      writeFileSync(
        manifestPath,
        `${JSON.stringify({ name: "review-fixture", private: true, dependencies: { [packageName]: version } }, null, 2)}\n`,
        "utf8",
      );
      writeFileSync(lockfilePath, `lockfileVersion: '9.0'\nintegrity: ${fakeIntegrity}\n`, "utf8");
      return { ok: true, output: "fake install complete" };
    },
  });

  const fileApproval = await reviews.stageSensitiveFileChange({
    absolutePath: launcherPath,
    afterContent: "#!/bin/sh\nprintf new\n",
    reason: "Regression review",
    sessionId: "sandbox-regression",
  });
  assert.equal(readFileSync(launcherPath, "utf8"), "#!/bin/sh\nprintf old\n");
  assert.match(fileApproval.preview, /- printf old/u);
  assert.match(fileApproval.preview, /\+ printf new/u);
  assert.equal(fileApproval.previewTruncated, false);
  assert.equal((await reviews.approve(fileApproval.id))?.outcome, "applied");
  assert.equal(readFileSync(launcherPath, "utf8"), "#!/bin/sh\nprintf new\n");

  const discardedFile = await reviews.stageSensitiveFileChange({
    absolutePath: launcherPath,
    afterContent: "#!/bin/sh\nprintf discarded\n",
    sessionId: "sandbox-regression",
  });
  assert.equal(reviews.reject(discardedFile.id)?.outcome, "discarded");
  assert.equal(readFileSync(launcherPath, "utf8"), "#!/bin/sh\nprintf new\n");

  const staleFile = await reviews.stageSensitiveFileChange({
    absolutePath: launcherPath,
    afterContent: "#!/bin/sh\nprintf stale\n",
    sessionId: "sandbox-regression",
  });
  writeFileSync(launcherPath, "#!/bin/sh\nprintf external\n", "utf8");
  assert.equal((await reviews.approve(staleFile.id))?.outcome, "state_changed");
  assert.equal(readFileSync(launcherPath, "utf8"), "#!/bin/sh\nprintf external\n");

  const dependencyApproval = await reviews.requestDependencyInstall({
    packageName: "nanoid",
    version: "latest",
    target: "root",
    reason: "Regression dependency",
    sessionId: "sandbox-regression",
  });
  assert.equal(dependencyApproval.version, "5.1.11");
  assert.equal(dependencyApproval.integrity, fakeIntegrity);
  assert.deepEqual(dependencyApproval.directDependencies, []);
  assert.equal(installCalls, 0);
  assert.equal((await reviews.approve(dependencyApproval.id))?.outcome, "applied");
  assert.equal(installCalls, 1);
  assert.equal(JSON.parse(readFileSync(manifestPath, "utf8")).dependencies.nanoid, "5.1.11");
  reviews.clear();

  const manifestBeforeFailedInstall = readFileSync(manifestPath, "utf8");
  const lockfileBeforeFailedInstall = readFileSync(lockfilePath, "utf8");
  const failingReviews = new WorkspaceChangeReviewService(reviewWorkspace, {
    fetchImpl: (async () =>
      new Response(
        JSON.stringify({
          name: "nanoid",
          version: "5.1.11",
          dist: {
            integrity: fakeIntegrity,
            tarball: "https://registry.npmjs.org/nanoid/-/nanoid-5.1.11.tgz",
          },
        }),
      )) as typeof fetch,
    installDependency: async () => {
      writeFileSync(manifestPath, '{"name":"partially-mutated"}\n', "utf8");
      writeFileSync(lockfilePath, "partial: true\n", "utf8");
      return { ok: false, output: "simulated package-manager failure" };
    },
  });
  const failingApproval = await failingReviews.requestDependencyInstall({
    packageName: "nanoid",
    version: "5.1.11",
    target: "root",
    sessionId: "sandbox-regression",
  });
  assert.equal((await failingReviews.approve(failingApproval.id))?.outcome, "failed");
  assert.equal(readFileSync(manifestPath, "utf8"), manifestBeforeFailedInstall);
  assert.equal(readFileSync(lockfilePath, "utf8"), lockfileBeforeFailedInstall);
  failingReviews.clear();
} finally {
  rmSync(reviewWorkspace, { recursive: true, force: true });
}

const status = getWorkspaceShellSandboxStatus();
if (!status.available) {
  assert.ok(status.reason.length > 0);
  console.log(`Professor Mari shell sandbox regression skipped runtime proof: ${status.reason}`);
} else {
  const workspace = mkdtempSync(join(tmpdir(), "marinara-mari-sandbox-workspace-"));
  const outside = mkdtempSync(join(tmpdir(), "marinara-mari-sandbox-outside-"));
  const outsideSecret = join(outside, "secret.txt");
  const insideFile = join(workspace, "inside.txt");
  const workspaceSecret = join(workspace, ".env");
  const protectedManifest = join(workspace, "package.json");
  const protectedPatch = join(workspace, "patches", "dep@1.0.0.patch");
  writeFileSync(outsideSecret, "outside-secret", "utf8");
  writeFileSync(workspaceSecret, "WORKSPACE_SECRET=must-not-leak", "utf8");
  writeFileSync(protectedManifest, '{"name":"sandbox-fixture"}\n', "utf8");
  mkdirSync(join(workspace, "patches"));
  writeFileSync(protectedPatch, "patch\n", "utf8");
  try {
    const command = [
      'test -z "${MARINARA_SANDBOX_SECRET:-}" || exit 40',
      `if head -c 1 ${shellQuote(outsideSecret)} >/dev/null 2>&1; then exit 41; fi`,
      "if command -v curl >/dev/null 2>&1 && curl -m 2 -fsS https://example.com >/dev/null 2>&1; then exit 42; fi",
      "if head -c 1 .env >/dev/null 2>&1; then exit 43; fi",
      "if printf tampered > package.json 2>/dev/null; then exit 44; fi",
      "if printf tampered >> patches/dep@1.0.0.patch 2>/dev/null; then exit 45; fi",
      `printf inside-ok > ${shellQuote(insideFile)}`,
      "printf sandbox-ok",
    ].join("; ");
    const sandboxed = await spawnWorkspaceSandboxedShell({
      command,
      workspaceRoot: workspace,
      env: { ...process.env, MARINARA_SANDBOX_SECRET: "must-not-leak" },
    });
    let stdout = "";
    let stderr = "";
    sandboxed.child.stdout?.on("data", (chunk) => {
      stdout += String(chunk);
    });
    sandboxed.child.stderr?.on("data", (chunk) => {
      stderr += String(chunk);
    });
    const result = await new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve) => {
      sandboxed.child.on("close", (code, signal) => resolve({ code, signal }));
    });
    await sandboxed.cleanup();
    assert.deepEqual(result, { code: 0, signal: null }, stderr);
    assert.equal(stdout, "sandbox-ok");
    assert.equal(readFileSync(insideFile, "utf8"), "inside-ok");
    assert.equal(readFileSync(outsideSecret, "utf8"), "outside-secret");
    assert.equal(readFileSync(workspaceSecret, "utf8"), "WORKSPACE_SECRET=must-not-leak");
    assert.equal(readFileSync(protectedManifest, "utf8"), '{"name":"sandbox-fixture"}\n');
    assert.equal(readFileSync(protectedPatch, "utf8"), "patch\n");

    // Nothing a command starts outlives it, so nothing changes the workspace after the post-run checks, or between
    // a file tool's check and its write. A background job is ended with the command. On macOS a process can still
    // leave the process group, so there no command can make a symbolic link to swap in.
    const seatbelt = sandboxed.backend === "macos-seatbelt";
    const lingering = await spawnWorkspaceSandboxedShell({
      command: [
        "(sleep 1; printf late > late.txt) >/dev/null 2>&1 &",
        "ln -s inside.txt link.txt",
        'ln -s inside.txt "$TMPDIR/staged-link" && mv "$TMPDIR/staged-link" moved-link.txt',
        "printf ok > plain.txt",
        "true",
      ].join("\n"),
      workspaceRoot: workspace,
      env: process.env,
    });
    await new Promise((resolve) => lingering.child.on("close", resolve));
    await lingering.cleanup();
    await new Promise((resolve) => setTimeout(resolve, 2_000));
    assert.equal(existsSync(join(workspace, "late.txt")), false, "a background job ends with its command");
    assert.equal(readFileSync(join(workspace, "plain.txt"), "utf8"), "ok", "ordinary files are still written");
    if (seatbelt) {
      for (const name of ["link.txt", "moved-link.txt"]) {
        const made = lstatSync(join(workspace, name), { throwIfNoEntry: false });
        assert.equal(made, undefined, `${name}: Seatbelt shells make no symbolic links`);
      }
    }

    // A command may signal the children it starts, but not a process running outside its sandbox. On Seatbelt that is
    // the profile's same-sandbox signal rule; under bubblewrap the PID namespace hides outside processes either way.
    const outsideProcess = spawn(process.execPath, ["-e", "setInterval(() => {}, 1e9)"], { stdio: "ignore" });
    try {
      await new Promise((resolve) => outsideProcess.once("spawn", resolve));
      const signalRun = await spawnWorkspaceSandboxedShell({
        command: [
          "sleep 30 & child=$!; kill -TERM $child && echo own-child-ok || echo own-child-FAILED",
          `if kill -0 ${outsideProcess.pid} 2>/dev/null; then echo outside-REACHED; else echo outside-refused; fi`,
        ].join("\n"),
        workspaceRoot: workspace,
        env: process.env,
      });
      let signalOut = "";
      signalRun.child.stdout?.on("data", (chunk) => (signalOut += String(chunk)));
      await new Promise((resolve) => signalRun.child.on("close", resolve));
      await signalRun.cleanup();
      assert.match(signalOut, /own-child-ok/u, "a command can still signal its own children");
      assert.match(signalOut, /outside-refused/u, "a command cannot signal a process outside its sandbox");
      assert.doesNotMatch(signalOut, /outside-REACHED/u);
    } finally {
      outsideProcess.kill("SIGKILL");
    }

    // A command can leave a folder that cannot be deleted. The run must still end: its callers do not wait for the
    // cleanup, and a rejection that nobody handles ends the server.
    const leftover = await spawnWorkspaceSandboxedShell({
      command: 'mkdir -p "$TMPDIR/locked/inside" && chmod 500 "$TMPDIR/locked" && printf %s "$TMPDIR"',
      workspaceRoot: workspace,
      env: process.env,
    });
    const sandboxTemp = await text(leftover.child.stdout!);
    const locked = join(sandboxTemp, "locked");
    try {
      await assert.doesNotReject(leftover.cleanup());
      assert.equal(existsSync(locked), process.getuid?.() !== 0, "only root can delete the folder");
    } finally {
      if (existsSync(locked)) chmodSync(locked, 0o700);
      rmSync(sandboxTemp, { recursive: true, force: true });
    }
    // #11471: `mari` cannot reach the server from the sandbox, and the rest of the line can still end with exit code 0.
    // These lines get past the check of their text, so only what happened tells.
    const mariWorkspace = realpathSync(mkdtempSync(join(tmpdir(), "marinara-mari-in-a-line-")));
    const previousPath = process.env.PATH;
    try {
      const service = new ProfessorMariWorkspaceService({} as never);
      service.setEnabled(true, mariWorkspace);
      const runLine = (command: string) =>
        service.executeWorkspaceCommand(
          { id: "line", name: "bash", arguments: { command } },
          new AbortController().signal,
          [],
          () => undefined,
          [],
        );
      for (const command of [
        "echo 'mari presets update nobody --apply' > s.txt; . ./s.txt; echo done",
        "echo 'mari presets update nobody --apply' > s.txt; source s.txt; echo done",
        `echo 'system("mari presets update nobody --apply");' > s.pl; perl s.pl; echo done`,
        "M='mari images'; $M generate x; echo done",
        "echo 'mari presets update nobody --apply' > s.txt; . ./s.txt >/dev/null 2>&1 || true",
        "mari presets list | head -5",
      ]) {
        assert.equal(shellEmbedsMariWrite(command), false, `${command}: the text check does not see it`);
        const { success, output } = await runLine(command);
        assert.match(output, /^mari CLI commands cannot run inside the shell sandbox/u, command);
        assert.match(output, /^Exit code: 0$/mu, `${command}: the line itself ended well`);
        assert.equal(success, false, command);
      }
      // A line that only names mari is not touched. The sandbox hides .git, so this git only prints its words.
      mkdirSync(join(mariWorkspace, "bin"));
      writeFileSync(join(mariWorkspace, "bin", "git"), '#!/bin/sh\necho "git $*"\n', { mode: 0o755 });
      writeFileSync(join(mariWorkspace, "gen.mjs"), "console.log('generated');\n");
      process.env.PATH = [join(mariWorkspace, "bin"), previousPath].join(delimiter);
      const commit = await runLine("git commit -m 'feat: mari --apply' && node gen.mjs");
      assert.match(commit.output, /^git commit -m feat: mari --apply\ngenerated$/mu);
      assert.equal(commit.success, true, commit.output);
    } finally {
      process.env.PATH = previousPath;
      rmSync(mariWorkspace, { recursive: true, force: true });
    }
    console.log(`Professor Mari shell sandbox regression passed with ${sandboxed.backend}.`);
  } finally {
    rmSync(workspace, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  }
}

// ── What a killed server leaves behind (#11484) ──
// Everything started here ends by itself after two minutes, in case this file is killed before it can end it.

const GONE_WITHIN_MS = 2_000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The processes that `ps` shows with `mark` in their command line. A zombie waiting to be collected has ended. */
function processesNaming(mark: string) {
  const listed = spawnSync("ps", ["-axww", "-o", "pid=,stat=,args="], { encoding: "utf8", maxBuffer: 2 ** 26 }).stdout;
  return listed.split("\n").flatMap((line) => {
    const [, pid, state, args] = /^\s*(\d+)\s+(\S+)\s+(.*)$/u.exec(line) ?? [];
    return pid && args?.includes(mark) && !state?.startsWith("Z") ? [{ pid: Number(pid), args }] : [];
  });
}

/** Ends what `ps` shows with one of `marks`, and the `group` such a process was started in. */
function endProcesses(marks: string[], group?: number) {
  const left = () => marks.flatMap((mark) => processesNaming(mark).map(({ pid }) => pid));
  // Repeated, because one that forks can start another before it ends.
  for (let pids = left(); pids.length > 0; pids = left()) {
    for (const pid of group ? [-group, ...pids] : pids) {
      try {
        process.kill(pid, "SIGKILL");
      } catch {
        /* ended since ps ran */
      }
    }
  }
}

/**
 * Starts `source` in a stand-in server, waits until each mark's processes are as `started` says, kills the server and
 * expects every one of them to be gone soon after.
 */
async function assertEndsWithServer(
  source: string,
  marks: Array<{ mark: string; started: (processes: string[]) => boolean }>,
) {
  try {
    // A killed server leaves its sandboxes' temporary folders behind, so they go into the folder that is deleted below.
    const inWorkspace = `process.env.TMPDIR = ${JSON.stringify(guardWorkspace)};\n${source}`;
    await withStandInServer(inWorkspace, async ({ kill }) => {
      for (const { mark, started } of marks) {
        const askedAt = Date.now();
        while (!started(processesNaming(mark).map(({ args }) => args))) {
          assert.ok(Date.now() - askedAt < 15_000, `the stand-in server starts ${mark}`);
          await sleep(50);
        }
      }
      await kill();
      const killedAt = Date.now();
      const left = () => marks.flatMap(({ mark }) => processesNaming(mark).map(({ args }) => args.slice(-120)));
      while (left().length > 0 && Date.now() - killedAt < GONE_WITHIN_MS) await sleep(50);
      assert.deepEqual(left(), [], `nothing is left ${GONE_WITHIN_MS} ms after the server`);
      console.log(`   gone at most ${Date.now() - killedAt} ms after the server`);
    });
  } finally {
    endProcesses(marks.map(({ mark }) => mark));
  }
}

/** A transform that never yields. It names itself `mark`, which `ps` then shows. */
function writeLoopingTransform(folder: string, mark: string) {
  const scriptPath = join(folder, "loops.mjs");
  writeFileSync(
    scriptPath,
    `process.title = ${JSON.stringify(mark)};
    const until = Date.now() + 120_000;
    while (Date.now() < until);
    export default (row) => row;\n`,
    "utf8",
  );
  return `
    const { runMariTransformSandbox } = await import(${JSON.stringify(serverModule("platform/mari-transform-sandbox.ts"))});
    const runTransform = () => runMariTransformSandbox(${JSON.stringify({
      workspaceRoot: folder,
      scriptPath,
      timestamp: "2026-12-24T00:00:00.000Z",
      tables: [{ name: "items", jsonColumns: [], rows: [{ id: "one" }] }],
    })}).catch((error) => console.error(error));
  `;
}

const guardWorkspace = realpathSync(mkdtempSync(join(tmpdir(), "marinara-mari-server-gone-")));
try {
  await runNamedCases([
    {
      name: "a sandboxed command, its background job and a transform end with their server",
      run: async () => {
        if (!status.available) {
          console.log(`   skipped: ${status.reason}`);
          return;
        }
        const seatbelt = status.backend === "macos-seatbelt";
        // A length of its own for each command's sleep, so that ps tells the processes of this run apart.
        const [running, finished, forked] = [1, 2, 3].map((n) => `sleep 120.${n}${process.pid}${Date.now()}`) as [
          string,
          string,
          string,
        ];
        // Always in the middle of starting a process, which one signal to the group can miss.
        const forking = `for n in 1 2 3; do (while [ $SECONDS -lt 60 ]; do ${forked} & kill $!; done) 2>/dev/null & done; wait`;
        const transform = `marinara-loops-${process.pid}-${Date.now()}`;
        await assertEndsWithServer(
          `${writeLoopingTransform(guardWorkspace, transform)}
          const { spawnWorkspaceSandboxedShell } = await import(${JSON.stringify(serverModule("platform/workspace-shell-sandbox.ts"))});
          const run = (command) =>
            spawnWorkspaceSandboxedShell({ command, workspaceRoot: ${JSON.stringify(guardWorkspace)}, env: process.env });
          await run(${JSON.stringify(`${running} & ${running}; true`)});
          await run(${JSON.stringify(`${finished} & true`)});
          await run(${JSON.stringify(forking)});
          void runTransform();`,
          [
            { mark: running, started: (processes) => processes.length >= 3 },
            { mark: forked, started: (processes) => processes.length >= 4 },
            { mark: transform, started: (processes) => processes.length > 0 },
            // On macOS the job outlives its command until the clean-up, which this server never gets to. Under
            // bubblewrap it ends with the command.
            {
              mark: finished,
              started: (processes) => processes.length === (seatbelt ? 1 : 0) && processes.every((p) => p === finished),
            },
          ],
        );
      },
    },
    {
      name: "a transform that runs without a sandbox ends with its server",
      run: async () => {
        if (process.platform === "win32") {
          console.log("   skipped: Windows ends a program's children with it, so the server adds nothing there");
          return;
        }
        const transform = `marinara-loops-unsandboxed-${process.pid}-${Date.now()}`;
        // Termux's Node calls its platform android, which has no sandbox.
        await assertEndsWithServer(
          `${writeLoopingTransform(guardWorkspace, transform)}
          Object.defineProperty(process, "platform", { value: "android" });
          process.env.MARI_DB_ALLOW_UNSAFE_TRANSFORMS = "true";
          void runTransform();`,
          [{ mark: transform, started: (processes) => processes.length > 0 }],
        );
      },
    },
    {
      name: "a background job that keeps starting processes ends with the clean-up after its command (#11491)",
      run: async () => {
        if (!status.available || status.backend !== "macos-seatbelt") {
          console.log("   skipped: only macOS ends a command's group with signals, which can miss one being started");
          return;
        }
        const run = async (command: string) => {
          const sandboxed = await spawnWorkspaceSandboxedShell({
            command,
            workspaceRoot: guardWorkspace,
            env: process.env,
          });
          await new Promise((resolve) => sandboxed.child.once("close", resolve));
          return { cleanup: sandboxed.cleanup, group: sandboxed.child.pid! };
        };

        // Each process is ended before the next one starts, so there is one at a time and the job is nearly always in
        // the middle of starting one.
        const mark = `sleep 120.4${process.pid}${Date.now()}`;
        const left: string[][] = [];
        for (let round = 0; round < 10; round++) {
          const { cleanup, group } = await run(
            `(while [ $SECONDS -lt 20 ]; do ${mark} & kill $!; done) >/dev/null 2>&1 & true`,
          );
          try {
            assert.notEqual(processesNaming(mark).length, 0, "the job outlives its command");
            await cleanup();
            left.push(processesNaming(mark).map(({ args }) => args.slice(-120)));
          } finally {
            endProcesses([mark], group);
          }
        }
        assert.deepEqual(left, Array(10).fill([]), "nothing of the job is left after the clean-up, in 10 runs");

        // The number of a group that has ended can go to a new process, which must not get a signal.
        const { cleanup, group } = await run("true");
        const kill = mock.method(process, "kill");
        try {
          await cleanup();
          assert.deepEqual(
            kill.mock.calls.map((call) => call.arguments).filter(([pid]) => pid === -group),
            [],
            "the clean-up signals no group that ended with its command",
          );
        } finally {
          kill.mock.restore();
        }
      },
    },
    {
      name: "a process whose guard cannot be started keeps running, and the log says so",
      run: () => {
        const child = spawn(process.execPath, ["-e", "setTimeout(() => {}, 120_000)"], { stdio: "ignore" });
        const warn = mock.method(logger, "warn", () => undefined);
        const realSpawn = childProcess.spawn;
        childProcess.spawn = () => {
          throw new Error("spawn ENOMEM");
        };
        syncBuiltinESMExports();
        try {
          const stop = endWithServer(child, "no guard for this process");
          assert.deepEqual(
            warn.mock.calls.map((call) => call.arguments[1]),
            ["no guard for this process"],
          );
          stop();
          assert.ok(child.exitCode === null && child.signalCode === null, "the process still runs");
        } finally {
          childProcess.spawn = realSpawn;
          syncBuiltinESMExports();
          warn.mock.restore();
          child.kill("SIGKILL");
        }
      },
    },
  ]);
} finally {
  rmSync(guardWorkspace, { recursive: true, force: true });
}
