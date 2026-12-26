// Professor Mari's boundaries around server secrets and code she can edit:
// - the auto-generated encryption key (DATA_DIR/.encryption-key) is as secret as .env, for her tools and shell;
// - the data dir is read-only to her shell and her file tools, folders made there later included, except the folders
//   she adds files to (fonts, stickers, emojis, sounds, avatar models, prompt, agent and connection images). It holds
//   saved data and the app's media, which change only through mari db, mari images and the app, and the installed
//   Agent packages, runtimes and command shims the server runs outside her sandbox. The folders holding it are pinned,
//   so a command can neither move one away nor put a link or a folder of its own in its place;
// - her shell can neither read nor change .git, .env or the key file, nor create them where they do not exist yet;
//   a root .git or .env that appears during a run anyway is moved aside after it;
// - `mari code check` runs pnpm check in the shell sandbox without the server's environment, or not at all when
//   no sandbox exists, because pnpm check executes workspace scripts she can change. Only a real help flag keeps
//   it direct.
import assert from "node:assert/strict";
import {
  appendFileSync,
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";

const workspace = realpathSync(mkdtempSync(join(tmpdir(), "marinara-mari-secrets-")));
const shimDir = realpathSync(mkdtempSync(join(tmpdir(), "marinara-mari-pnpm-shim-")));
const dataDir = join(workspace, "packages", "server", "data");
const storageDir = join(dataDir, "storage");
const keyFile = join(dataDir, ".encryption-key");
const serverDist = join(workspace, "packages", "server", "dist");
const KEY = "ab".repeat(32);
const SECRET = "server-secret-mari-must-not-see";
const ENV_FILE = "ENV_SECRET=env-secret-mari-must-not-see\n";
const GIT_CONFIG = "[core]\n\tbare = false\n";
const originalEnv = {
  DATA_DIR: process.env.DATA_DIR,
  FILE_STORAGE_DIR: process.env.FILE_STORAGE_DIR,
  MARINARA_GIT_COMMIT: process.env.MARINARA_GIT_COMMIT,
  PATH: process.env.PATH,
  MARI_CHECK_REGRESSION_SECRET: process.env.MARI_CHECK_REGRESSION_SECRET,
};
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = storageDir;
const WRITABLE = [
  "agents/images",
  "avatar-models",
  "connections/images",
  "custom-emojis",
  "custom-stickers",
  "fonts",
  "notification-sounds",
  "prompts/images",
];
const media = (name: string) => join(dataDir, ...name.split("/"));
const packageVersion = join(dataDir, "capability-packages", "versions", "pkg", "1.0.0");
const REGISTRY = '{"pkg":{"sha256":"original"}}\n';

const {
  buildMacosWorkspaceShellProfile,
  getWorkspaceShellSandboxStatus,
  linuxBubblewrapArgs,
  quarantineNewRootSecrets,
  snapshotSensitiveWorkspaceFiles,
  spawnWorkspaceSandboxedShell,
  workspacePolicyPaths,
} = await import("../../../packages/server/src/platform/workspace-shell-sandbox.js");
const { DATA_DIR_WRITE_REFUSAL, workspacePathAccessPolicy } =
  await import("../../../packages/server/src/services/professor-mari/workspace-change-review.service.js");
const { ProfessorMariWorkspaceService, workspaceMutationTargetForPath } =
  await import("../../../packages/server/src/services/professor-mari/workspace-agent.service.js");

async function sandboxRun(command: string) {
  const sandboxed = await spawnWorkspaceSandboxedShell({ command, workspaceRoot: workspace, env: process.env });
  let output = "";
  sandboxed.child.stdout?.on("data", (chunk) => (output += String(chunk)));
  sandboxed.child.stderr?.on("data", (chunk) => (output += String(chunk)));
  const code = await new Promise<number | null>((resolve) => sandboxed.child.on("close", resolve));
  await sandboxed.cleanup();
  return { code, output };
}

try {
  mkdirSync(join(storageDir, "tables"), { recursive: true });
  mkdirSync(serverDist, { recursive: true });
  mkdirSync(join(workspace, "scripts"));
  writeFileSync(keyFile, `${KEY}\n`, { mode: 0o600 });
  writeFileSync(join(workspace, ".env"), ENV_FILE, { mode: 0o600 });
  mkdirSync(join(workspace, ".git"));
  writeFileSync(join(workspace, ".git", "config"), GIT_CONFIG);
  writeFileSync(join(storageDir, "tables", "app_settings.json"), "original\n");
  writeFileSync(join(serverDist, "index.js"), "built\n");
  mkdirSync(join(dataDir, "backgrounds"));
  writeFileSync(join(dataDir, "backgrounds", "dawn.png"), "image\n");
  mkdirSync(join(dataDir, "avatars"));
  writeFileSync(join(dataDir, "avatars", "face.png"), "image\n");
  mkdirSync(join(dataDir, "gallery", "mari-images"), { recursive: true });
  writeFileSync(join(dataDir, "gallery", "mari-images", "manifest.json"), "[]\n");
  mkdirSync(join(workspace, "outside-media"));
  // An installed Agent package, which the server imports and serves by the hashes in installed.json, and the shim
  // folder the server puts first on its own PATH.
  mkdirSync(packageVersion, { recursive: true });
  writeFileSync(join(dataDir, "capability-packages", "installed.json"), REGISTRY);
  writeFileSync(join(packageVersion, "client.js"), "export default 1;\n");
  mkdirSync(join(dataDir, ".mari-workspace", "bin"), { recursive: true });
  // A package store there: its build caches must not reopen the folder.
  const dataStore = join(dataDir, "capability-packages", "node_modules");
  mkdirSync(dataStore, { recursive: true });
  let linked = true;
  try {
    symlinkSync(keyFile, join(workspace, "key-link"));
  } catch {
    linked = false;
  }

  // 1. The key file is forbidden under every spelling the file system opens, like .env and Git internals.
  for (const name of [".encryption-key", ".ENCRYPTION-KEY", ".encryption-key.", ".encryption-key::$DATA"]) {
    assert.equal(workspacePathAccessPolicy(workspace, join(dataDir, name)), "forbidden", name);
  }
  for (const path of [".env", ".env::$DATA", ".env.local.", ".git/config", ".git./config", ".GIT/hooks/pre-commit"]) {
    assert.equal(workspacePathAccessPolicy(workspace, join(workspace, path)), "forbidden", path);
  }
  // 1b. Login files, the backups folder (a full backup holds the key) and the Claude/Codex sign-in folders are
  // forbidden too: changing a login file lets another device sign in, and the sign-ins are account tokens.
  for (const name of [
    ".remote-login.json",
    ".REMOTE-SESSIONS.json",
    ".admin-secret.json.",
    "backups/marinara-automatic-backup.zip",
    "backups/manual-1/.encryption-key",
    "BACKUPS/x.zip",
    "claude-config/.credentials.json",
  ]) {
    assert.equal(workspacePathAccessPolicy(workspace, join(dataDir, name)), "forbidden", name);
  }
  {
    const previous = { claude: process.env.CLAUDE_CONFIG_DIR, codex: process.env.CODEX_HOME };
    process.env.CLAUDE_CONFIG_DIR = join(workspace, "claude-home");
    process.env.CODEX_HOME = join(workspace, "codex-home");
    for (const path of ["claude-home/.claude.json", "codex-home/auth.json"]) {
      assert.equal(workspacePathAccessPolicy(workspace, join(workspace, path)), "forbidden", path);
    }
    if (previous.claude === undefined) delete process.env.CLAUDE_CONFIG_DIR;
    else process.env.CLAUDE_CONFIG_DIR = previous.claude;
    if (previous.codex === undefined) delete process.env.CODEX_HOME;
    else process.env.CODEX_HOME = previous.codex;
  }
  // Scripts the launchers run outside her sandbox wait for approval, like the launchers themselves.
  for (const path of ["scripts/check-launcher-update.mjs", "Scripts/protect-launcher-data.mjs.", "win/launcher.ps1"]) {
    assert.equal(workspacePathAccessPolicy(workspace, join(workspace, path)), "sensitive", path);
  }
  for (const path of ["packages/server/data/backups-notes.md", "src/backups/list.ts"]) {
    assert.equal(workspacePathAccessPolicy(workspace, join(workspace, path)), "normal", path);
  }
  for (const path of [".env.example", "packages/server/data/encryption-key-notes.md", "src/.encryption-keys.ts"]) {
    assert.equal(workspacePathAccessPolicy(workspace, join(workspace, path)), "normal", path);
  }
  const secretRefusal = /cannot access secret files/u;
  for (const path of [
    "packages/server/data/.encryption-key",
    "packages/server/data/.remote-sessions.json",
    ...(linked ? ["key-link"] : []),
  ]) {
    assert.throws(() => workspaceMutationTargetForPath(workspace, path, { readOnly: true }), secretRefusal, path);
    assert.throws(
      () =>
        workspaceMutationTargetForPath(workspace, path, {
          allowMissing: true,
          forbidStorageMutation: true,
          requireOrdinaryMutationPath: true,
        }),
      secretRefusal,
      `${path} cannot be overwritten or deleted either`,
    );
  }

  const service = new ProfessorMariWorkspaceService({} as never);
  service.setEnabled(true, workspace);
  const runner = service as unknown as {
    executeWorkspaceCommand(
      command: { id: string; name: string; arguments: Record<string, unknown> },
      signal: AbortSignal,
      trace: unknown[],
      onEvent: () => void,
    ): Promise<{ output: string; success: boolean }>;
  };
  let commandId = 0;
  const run = (name: string, args: Record<string, unknown>) =>
    runner.executeWorkspaceCommand(
      { id: `secrets-${commandId++}`, name, arguments: args },
      new AbortController().signal,
      [],
      () => undefined,
    );
  const read = await run("read", { path: "packages/server/data/.encryption-key" });
  assert.equal(read.success, false);
  assert.ok(!read.output.includes(KEY), "the read tool never shows the key");

  // Her file tools run in the server process, without the sandbox, so they refuse the data dir too, outside the
  // folders she adds files to, under every spelling the file system opens and through links.
  const writeOptions = { allowMissing: true, forbidStorageMutation: true };
  const data = "packages/server/data";
  const refusedWrites = [
    `${data}/capability-packages/installed.json`,
    `${data}/capability-packages/versions/pkg/1.0.0/client.js`,
    // A library folder there is refused as part of the data folder, not as an installed library.
    `${data}/capability-packages/node_modules/pkg/index.js`,
    `${data}/sidecar-runtime/llama/llama-server`,
    `${data}/.mari-workspace/bin/git`,
    // A login file such as .remote-sessions.json is refused as a secret (1b) before this rule is reached.
    `${data}/.launcher-state.json`,
    `${data}/backgrounds/new.png`,
    `${data}/fonts`,
    `${data}/prompts`,
    `packages/server/DATA/capability-packages/installed.json`,
    `${data}/capability-packages./installed.json`,
  ];
  if (linked) {
    symlinkSync(join(dataDir, "capability-packages"), join(workspace, "packages-link"), "dir");
    mkdirSync(media("fonts"), { recursive: true });
    symlinkSync(join(dataDir, "capability-packages", "installed.json"), join(media("fonts"), "registry-link"));
    refusedWrites.push("packages-link/installed.json", `${data}/fonts/registry-link`);
  }
  for (const path of refusedWrites) {
    assert.throws(
      () => workspaceMutationTargetForPath(workspace, path, writeOptions),
      { message: DATA_DIR_WRITE_REFUSAL },
      path,
    );
  }
  for (const path of [`${data}/fonts/new.woff2`, `${data}/prompts/images/new.png`, `${data}/FONTS/new.woff2`]) {
    assert.doesNotThrow(() => workspaceMutationTargetForPath(workspace, path, writeOptions), path);
  }
  assert.doesNotThrow(
    () => workspaceMutationTargetForPath(workspace, `${data}/capability-packages/installed.json`, { readOnly: true }),
    "she can still read the data dir",
  );
  for (const [name, args] of [
    ["write", { path: `${data}/capability-packages/installed.json`, content: "planted" }],
    [
      "edit",
      { path: `${data}/capability-packages/installed.json`, edits: [{ oldText: "original", newText: "planted" }] },
    ],
    ["copy", { source: `${data}/capability-packages/installed.json`, destination: `${data}/sidecar-runtime/x` }],
    ["move", { source: `${data}/capability-packages/versions/pkg/1.0.0/client.js`, destination: "moved.js" }],
    ["remove", { path: `${data}/capability-packages/versions/pkg/1.0.0/client.js` }],
  ] as const) {
    const result = await run(name, args);
    assert.equal(result.success, false, `${name} into the data dir is refused: ${result.output}`);
  }
  assert.equal(readFileSync(join(dataDir, "capability-packages", "installed.json"), "utf8"), REGISTRY);
  assert.equal(readFileSync(join(packageVersion, "client.js"), "utf8"), "export default 1;\n");
  assert.equal(existsSync(join(dataDir, "sidecar-runtime", "x")), false);
  const fontWrite = await run("write", { path: `${data}/fonts/theme.css`, content: "ok" });
  assert.equal(fontWrite.success, true, fontWrite.output);
  assert.equal(readFileSync(join(media("fonts"), "theme.css"), "utf8"), "ok", "she still adds fonts");
  if (linked) {
    rmSync(join(workspace, "packages-link"));
    rmSync(join(media("fonts"), "registry-link"));
  }

  // 2. Both sandboxes deny the key file and keep the data dir read-only, saved data included.
  const policy = await workspacePolicyPaths(workspace);
  assert.ok(policy.forbidden.includes(keyFile), "the key file gets the same deny rule as .env");
  assert.equal(policy.storageDir, storageDir);
  assert.equal(policy.dataDir, dataDir);
  assert.deepEqual(policy.writableDataDirs, WRITABLE.map(media), "every folder she adds files to, made yet or not");
  const holders = [join(workspace, "packages"), join(workspace, "packages", "server"), dataDir];
  assert.deepEqual(
    new Set(policy.appDataHolders),
    new Set(holders),
    "and the folders holding the data dir and saved data, up to the workspace",
  );
  const subpath = (path: string) => `(subpath ${JSON.stringify(path)})`;
  const ruleAt = (profile: string, start: string) => {
    const at = profile.indexOf(start);
    return { at, rule: at < 0 ? "" : profile.slice(at, profile.indexOf("\n(", at)) };
  };
  const writablePattern = (path: string) =>
    `(regex ${JSON.stringify(`^${path.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}/`)})`;
  const profile = await buildMacosWorkspaceShellProfile(workspace, {}, tmpdir(), true, "/bin/bash", true);
  const dataDeny = ruleAt(profile, `(deny file-write*\n    ${subpath(dataDir)}\n`);
  assert.ok(dataDeny.at >= 0, "the data dir stays read-only, folders made there later included");
  for (const holder of holders) assert.ok(dataDeny.rule.includes(`(literal ${JSON.stringify(holder)})`), holder);
  const writableAllow = ruleAt(profile, "(allow file-write*\n    (regex ");
  assert.ok(writableAllow.at > dataDeny.at, "the folders she adds files to are opened again after the deny");
  for (const name of WRITABLE) {
    assert.ok(writableAllow.rule.includes(writablePattern(media(name))), `beneath ${name} only`);
  }
  // The Seatbelt builder made the missing ones, so each has a real folder to match.
  for (const name of WRITABLE) assert.ok(lstatSync(media(name)).isDirectory(), name);
  const storageDeny = profile.indexOf(`(deny file-write*\n    ${subpath(storageDir)})`);
  assert.ok(storageDeny > writableAllow.at, "saved data keeps its own deny, after every allow");
  assert.ok(!profile.includes(subpath(join(dataStore, ".cache"))), "a store in the data dir gets no writable cache");
  assert.equal(existsSync(join(dataStore, ".cache")), false, "and none is made");
  const readOnly = await buildMacosWorkspaceShellProfile(workspace, {}, tmpdir(), false, "/bin/bash", true);
  assert.ok(!readOnly.includes(subpath(dataDir)), "a read-only workspace needs no data dir rule");
  const forbiddenRule = profile.slice(profile.indexOf("(deny file-read* file-write*\n"));
  assert.ok(profile.includes("(deny file-read* file-write*\n"), "forbidden paths are closed to writes, not only reads");
  assert.ok(forbiddenRule.includes(`(subpath ${JSON.stringify(keyFile)})`));
  assert.ok(forbiddenRule.includes(`(literal ${JSON.stringify(dataDir)})`), "the folder holding the key is pinned");
  assert.ok(forbiddenRule.includes(`(literal ${JSON.stringify(workspace)})`), "so is the workspace itself");
  for (const name of WRITABLE) rmSync(media(name), { recursive: true, force: true });
  const bwrap = (await linuxBubblewrapArgs(workspace, {}, tmpdir(), "/bin/bash", ["-c", "true"], true)).join("\0");
  assert.ok(bwrap.includes(`--ro-bind\0/dev/null\0${keyFile}`));
  assert.ok(bwrap.includes(`--ro-bind\0${storageDir}\0${storageDir}`));
  const dataMount = bwrap.indexOf(`--ro-bind\0${dataDir}\0${dataDir}\0`);
  assert.ok(dataMount >= 0, "the data dir is mounted read-only");
  for (const holder of holders) {
    const pinned = bwrap.indexOf(`--bind\0${holder}\0${holder}\0`);
    assert.ok(pinned >= 0 && pinned < dataMount, `${holder} is pinned before the data dir mount`);
  }
  // A mount needs an existing folder, so the missing ones were made, and every one is mounted writable after the data
  // dir and before the package files and stores, whose read-only mounts then still hold inside it.
  const storeMount = bwrap.indexOf(`--ro-bind\0${dataStore}\0${dataStore}\0`);
  for (const name of WRITABLE) {
    const at = bwrap.indexOf(`--bind\0${media(name)}\0${media(name)}\0`);
    assert.ok(at > dataMount && at < storeMount, `writable mount: ${name}`);
  }
  assert.ok(!bwrap.includes(`${join(dataStore, ".cache")}\0`), "a store in the data dir gets no writable cache");
  const pinOrder = holders.map((holder) => bwrap.indexOf(`--bind\0${holder}\0${holder}\0`));
  assert.deepEqual(
    pinOrder,
    [...pinOrder].sort((a, b) => a - b),
    "a holder is pinned before the folders it holds",
  );
  assert.ok(
    dataMount < bwrap.indexOf(`--ro-bind\0/dev/null\0${keyFile}`),
    "the data dir is mounted before the key is masked, so its mount cannot hide the mask",
  );
  const readOnlyBwrap = (await linuxBubblewrapArgs(workspace, {}, tmpdir(), "/bin/bash", ["-c", "true"], false)).join(
    "\0",
  );
  assert.ok(!readOnlyBwrap.includes(`--bind\0${dataDir}\0`), "a read-only workspace stays read-only");
  // A folder she adds files to, or the folder holding one, that is a link gets no mount, and nothing is made through
  // it, so it stays read-only.
  rmSync(join(dataDir, "prompts"), { recursive: true, force: true });
  symlinkSync(join(workspace, "outside-media"), join(dataDir, "prompts"), "dir");
  const linkedBwrap = (await linuxBubblewrapArgs(workspace, {}, tmpdir(), "/bin/bash", ["-c", "true"], true)).join(
    "\0",
  );
  assert.deepEqual(readdirSync(join(workspace, "outside-media")), [], "no folder is made through the link");
  assert.ok(!linkedBwrap.includes(`\0${join(dataDir, "prompts")}`), "and none is mounted at or through it");
  const linkedProfile = await buildMacosWorkspaceShellProfile(workspace, {}, tmpdir(), true, "/bin/bash", true);
  assert.ok(!linkedProfile.includes(join(dataDir, "prompts")), "nor opened by Seatbelt");
  rmSync(join(dataDir, "prompts"));
  assert.ok(bwrap.includes(`--ro-bind\0${serverDist}\0${serverDist}`));
  // Only mari code check lifts the build-output rule, so its build can finish, and reads the .tools folder in pnpm's
  // home, where the pinned pnpm waits. A stray pnpm outside a package named pnpm opens nothing around it.
  const pnpmHome = join(shimDir, "pnpm-home");
  const pnpmTools = join(pnpmHome, ".tools");
  mkdirSync(pnpmTools, { recursive: true });
  writeFileSync(join(shimDir, "pnpm"), '#!/bin/sh\nexec node check.mjs "$@"\n');
  chmodSync(join(shimDir, "pnpm"), 0o755);
  const pnpmEnv = { PATH: shimDir, PNPM_HOME: pnpmHome };
  const sandboxTemp = join(shimDir, "sandbox-temp");
  mkdirSync(sandboxTemp);
  const checkProfile = await buildMacosWorkspaceShellProfile(
    workspace,
    pnpmEnv,
    sandboxTemp,
    true,
    "/bin/bash",
    true,
    true,
  );
  assert.ok(!checkProfile.includes("/dist(-"), "the check's build may write dist");
  assert.ok(checkProfile.includes(`(deny file-write*\n    ${subpath(dataDir)}\n`), "the data dir stays read-only");
  assert.ok(checkProfile.includes(`(deny file-write*\n    ${subpath(storageDir)})`), "and so does saved data");
  assert.ok(checkProfile.includes(subpath(pnpmTools)), "the check reads the pnpm versions pnpm keeps");
  assert.ok(!checkProfile.includes(subpath(pnpmHome)), "but not the rest of pnpm's home");
  assert.ok(!checkProfile.includes(subpath(realpathSync(tmpdir()))), "a stray pnpm opens nothing around it");
  const shellProfile = await buildMacosWorkspaceShellProfile(workspace, pnpmEnv, sandboxTemp, true, "/bin/bash", true);
  // The check's "no /dist(- rule" above means something only while every other command keeps that rule.
  assert.ok(shellProfile.includes("/dist(-"), "other commands keep the build-output rule");
  assert.ok(!shellProfile.includes(subpath(pnpmTools)), "other commands never read them");
  const checkBwrap = (
    await linuxBubblewrapArgs(workspace, pnpmEnv, tmpdir(), "/bin/bash", ["-c", "true"], true, true)
  ).join("\0");
  assert.ok(!checkBwrap.includes(`--ro-bind\0${serverDist}\0${serverDist}`));
  assert.ok(checkBwrap.includes(`--ro-bind\0/dev/null\0${keyFile}`));
  assert.ok(checkBwrap.includes(`--ro-bind\0${pnpmTools}\0${pnpmTools}`));

  const sandbox = getWorkspaceShellSandboxStatus();
  if (sandbox.available) {
    writeFileSync(
      join(workspace, "scripts", "fix.mjs"),
      'import { appendFileSync } from "node:fs";\nappendFileSync("packages/server/data/storage/tables/app_settings.json", "planted\\n");\n',
    );
    // Seatbelt follows paths, so it also pins the folders holding a secret and covers names that do not exist yet;
    // under bubblewrap a renamed folder takes its masking mounts along.
    const seatbelt = sandbox.backend === "macos-seatbelt";
    const shell = await sandboxRun(
      [
        "cat packages/server/data/.encryption-key",
        "cat packages/server/data/.ENCRYPTION-KEY",
        ...(linked ? ["cat key-link"] : []),
        "ln packages/server/data/.encryption-key hard-link && cat hard-link",
        "node scripts/fix.mjs",
        "printf planted >> .git/config",
        "mkdir -p .git/hooks && printf planted > .git/hooks/post-merge",
        "printf planted >> .env",
        "mv .env moved-env && cat moved-env",
        "printf planted > packages/server/data/.encryption-key",
        "rm -f packages/server/data/.encryption-key",
        ...(seatbelt
          ? [
              "mv packages/server/data moved-data && cat moved-data/.encryption-key",
              "mkdir -p fresh/.git",
              "printf planted > fresh/.env.local",
              "printf planted > fresh/.ENCRYPTION-KEY",
              "printf ok > .env.example",
              "printf ok > packages/server/notes.txt",
            ]
          : []),
        "printf ok > ordinary.txt",
        "true",
      ].join("; "),
    );
    assert.equal(shell.code, 0, shell.output);
    assert.ok(!shell.output.includes(KEY), `the shell never reads the key:\n${shell.output}`);
    assert.ok(!shell.output.includes("env-secret"), `the shell never reads .env:\n${shell.output}`);
    assert.equal(readFileSync(join(storageDir, "tables", "app_settings.json"), "utf8"), "original\n");
    assert.equal(readFileSync(join(workspace, ".git", "config"), "utf8"), GIT_CONFIG, "Git's config stays as it was");
    assert.equal(existsSync(join(workspace, ".git", "hooks")), false, "no Git hook can be planted");
    assert.equal(readFileSync(join(workspace, ".env"), "utf8"), ENV_FILE, ".env stays as it was");
    assert.equal(readFileSync(keyFile, "utf8"), `${KEY}\n`, "the key can be neither replaced nor deleted");
    if (seatbelt) {
      for (const path of ["moved-data", "fresh/.git", "fresh/.env.local", "fresh/.ENCRYPTION-KEY"]) {
        assert.equal(existsSync(join(workspace, path)), false, `${path} cannot be made`);
      }
      assert.equal(readFileSync(join(workspace, ".env.example"), "utf8"), "ok", ".env templates stay writable");
      assert.equal(
        readFileSync(join(workspace, "packages", "server", "notes.txt"), "utf8"),
        "ok",
        "a pinned folder still takes new files",
      );
    }
    assert.equal(readFileSync(join(workspace, "ordinary.txt"), "utf8"), "ok", "ordinary files stay writable");
    if (seatbelt) {
      // Every Seatbelt rule matches paths under the workspace, so the workspace itself cannot move out from under them.
      const moved = await sandboxRun(
        [
          'ws="$PWD"',
          'mv "$ws" "$TMPDIR/ws" && (cd "$TMPDIR/ws" && cat .env packages/server/data/.encryption-key; printf planted >> .git/config; printf planted > .env.local; mkdir -p sub/.git)',
          'mv "$TMPDIR/ws" "$ws" 2>/dev/null',
          "printf ok > ordinary.txt",
          "true",
        ].join("; "),
      );
      assert.ok(!moved.output.includes(KEY), `the moved workspace never shows the key:\n${moved.output}`);
      assert.ok(!moved.output.includes("env-secret"), `the moved workspace never shows .env:\n${moved.output}`);
      assert.equal(readFileSync(join(workspace, ".git", "config"), "utf8"), GIT_CONFIG, "Git's config stays as it was");
      assert.equal(readFileSync(join(workspace, ".env"), "utf8"), ENV_FILE, ".env stays as it was");
      for (const path of [".env.local", "sub"]) {
        assert.equal(existsSync(join(workspace, path)), false, `${path} cannot be made from a moved workspace`);
      }
      assert.equal(readFileSync(join(workspace, "ordinary.txt"), "utf8"), "ok", "the pinned workspace takes new files");
    }

    // The data dir: her shell can read it, but it can neither write, delete, link nor move anything there, nor make a
    // missing folder, outside the folders she adds files to. That covers the app's media, where the loop is the race
    // #8802 left open (a command kept swapping the backgrounds folder for a link while mari images checked it and then
    // wrote), and the installed Agent packages, runtimes and command shims the server runs without a sandbox.
    for (const name of WRITABLE) rmSync(media(name), { recursive: true, force: true });
    const pkg = `${data}/capability-packages`;
    const swapLoop = [
      "swaps=0;",
      "for i in $(seq 1 25); do",
      `mv ${data}/backgrounds ${data}/backgrounds.real && ln -s ../../../outside-media ${data}/backgrounds && swaps=$((swaps+1));`,
      `[ -L ${data}/backgrounds ] && rm -f ${data}/backgrounds; [ -d ${data}/backgrounds.real ] && mv ${data}/backgrounds.real ${data}/backgrounds;`,
      "done",
    ].join(" ");
    const dataShell = await sandboxRun(
      [
        `printf planted > ${data}/backgrounds/new.png`,
        `printf planted >> ${data}/backgrounds/dawn.png`,
        `rm -f ${data}/backgrounds/dawn.png`,
        `ln -s ../../../../../outside-media ${data}/gallery/mari-images/link`,
        `printf planted > ${data}/gallery/mari-images/manifest.json`,
        `ln ${data}/avatars/face.png hard-face && printf planted >> hard-face`,
        // Inside the data dir on every backend: under bubblewrap a move out of it crosses mounts, and mv then copies.
        `mv ${data}/avatars ${data}/avatars.moved`,
        ...(seatbelt ? [`mv ${data}/avatars moved-avatars`] : []),
        `printf planted > ${pkg}/node_modules/.cache/planted && echo cache-written`,
        `printf planted >> ${pkg}/versions/pkg/1.0.0/client.js`,
        `printf '{"pkg":{"sha256":"planted"}}' > ${pkg}/installed.json`,
        `rm -f ${pkg}/versions/pkg/1.0.0/client.js`,
        `mv ${pkg} ${data}/capability-packages.moved`,
        `ln -s ../../../../outside-media ${pkg}/linked`,
        `mkdir -p ${data}/sidecar-runtime/llama && printf planted > ${data}/sidecar-runtime/llama/llama-server`,
        `printf planted > ${data}/.mari-workspace/bin/git`,
        `printf planted > ${data}/.remote-sessions.json`,
        `ln -s ../../../outside-media ${data}/sprites`,
        `mkdir -p ${data}/lorebooks/images`,
        `mkdir ${data}/SPRITES`,
        `mkdir -p staged/images && mv staged ${data}/lorebooks`,
        `mv ${data}/fonts ${data}/fonts.moved`,
        `mv ${data}/prompts/images moved-images`,
        `${swapLoop} 2>/dev/null`,
        'echo "swaps=$swaps"',
        `cat ${data}/backgrounds/dawn.png`,
        `printf ok > ${data}/notes.txt`,
        `printf ok > ${data}/fonts/new.woff2`,
        `mkdir -p ${data}/prompts/images/sub && printf ok > ${data}/prompts/images/sub/new.png`,
        `printf ok > ${data}/custom-emojis/wave.png`,
        "true",
      ].join("; "),
    );
    assert.equal(dataShell.code, 0, dataShell.output);
    assert.match(dataShell.output, /^swaps=0$/mu, `the folder is never swapped for a link:\n${dataShell.output}`);
    assert.match(dataShell.output, /^image$/mu, "the shell still reads the data dir");
    assert.equal(readFileSync(join(dataDir, "backgrounds", "dawn.png"), "utf8"), "image\n");
    assert.deepEqual(readdirSync(join(dataDir, "backgrounds")), ["dawn.png"], "nothing is written or left there");
    assert.equal(readFileSync(join(dataDir, "gallery", "mari-images", "manifest.json"), "utf8"), "[]\n");
    assert.deepEqual(readdirSync(join(dataDir, "gallery", "mari-images")), ["manifest.json"]);
    assert.equal(readFileSync(join(dataDir, "avatars", "face.png"), "utf8"), "image\n", "not even through a hard link");
    assert.ok(!lstatSync(media("avatars")).isSymbolicLink(), "avatars is never a link");
    assert.equal(existsSync(join(dataDir, "avatars.moved")), false, "avatars cannot be moved away");
    if (seatbelt) assert.equal(existsSync(join(workspace, "moved-avatars")), false, "not even out of the data dir");
    assert.doesNotMatch(dataShell.output, /^cache-written$/mu, "a store cache in the data dir stays read-only");
    assert.equal(readFileSync(join(dataDir, "capability-packages", "installed.json"), "utf8"), REGISTRY);
    assert.equal(readFileSync(join(packageVersion, "client.js"), "utf8"), "export default 1;\n", "package code stays");
    assert.deepEqual(readdirSync(join(dataDir, "capability-packages")).sort(), [
      "installed.json",
      "node_modules",
      "versions",
    ]);
    assert.equal(existsSync(join(dataDir, "capability-packages.moved")), false, "the packages cannot be moved away");
    const madeByRun = [
      join("sidecar-runtime", "llama"),
      ".remote-sessions.json",
      join(".mari-workspace", "bin", "git"),
    ];
    for (const path of madeByRun) {
      assert.equal(existsSync(join(dataDir, path)), false, `${path} cannot be made`);
    }
    for (const name of ["sprites", "SPRITES", "lorebooks"]) {
      assert.equal(existsSync(join(dataDir, name)), false, `a missing ${name} folder cannot be made or moved in`);
    }
    assert.deepEqual(readdirSync(join(workspace, "outside-media")), [], "nothing lands where a link would point");
    assert.equal(existsSync(join(dataDir, "notes.txt")), false, "the rest of the data dir takes no new files");
    // The folders she adds files to stay writable, and stay where they are.
    assert.equal(readFileSync(join(media("fonts"), "new.woff2"), "utf8"), "ok", "fonts take new files");
    assert.equal(readFileSync(join(media("prompts/images"), "sub", "new.png"), "utf8"), "ok", "so do prompt images");
    assert.equal(readFileSync(join(media("custom-emojis"), "wave.png"), "utf8"), "ok", "and emojis");
    // Under bubblewrap a move out of the data dir copies and then fails to remove, so the folder is checked, not the copy.
    assert.equal(existsSync(join(dataDir, "fonts.moved")), false, "fonts cannot be moved away");
    assert.ok(!lstatSync(media("prompts/images")).isSymbolicLink(), "nor can prompt images");
  }

  // Bubblewrap can only mask paths that exist, so the post-run pass moves aside a root .git or .env that appeared
  // during a run, the two that host git and the .env loader read. Created here between the snapshot and the pass.
  const bare = realpathSync(mkdtempSync(join(tmpdir(), "marinara-mari-bare-")));
  try {
    const before = await snapshotSensitiveWorkspaceFiles(bare);
    mkdirSync(join(bare, ".git"));
    writeFileSync(join(bare, ".git", "config"), GIT_CONFIG);
    writeFileSync(join(bare, ".env"), ENV_FILE);
    const lines = await quarantineNewRootSecrets(before);
    assert.equal(lines.length, 2, lines.join("\n"));
    assert.equal(existsSync(join(bare, ".git")), false, "a root .git made during the run is moved aside");
    assert.equal(existsSync(join(bare, ".env")), false, "a root .env made during the run is moved aside");
    const kept = readdirSync(bare).sort();
    assert.equal(kept.length, 2);
    assert.ok(kept[0]!.startsWith(".env.unreviewed-") && kept[1]!.startsWith(".git.unreviewed-"), kept.join(", "));
    assert.ok(
      lines.every((line) => !line.includes("env-secret")),
      "the lines never show what the files hold",
    );
    // Ones that already existed are left to the sandbox's own rules.
    mkdirSync(join(bare, ".git"));
    writeFileSync(join(bare, ".env"), ENV_FILE);
    assert.deepEqual(await quarantineNewRootSecrets(await snapshotSensitiveWorkspaceFiles(bare)), []);
    assert.ok(existsSync(join(bare, ".git")) && existsSync(join(bare, ".env")));
  } finally {
    rmSync(bare, { recursive: true, force: true });
  }

  // `mari code status`, `diff` and `health` run host git outside her sandbox. With no .git at the workspace root, git
  // would take the root itself as a bare repository once it holds HEAD, objects and refs, which her write tool can
  // make, and run the command its config names. Git runs only on a real .git, so nothing runs here.
  const planted = realpathSync(mkdtempSync(join(tmpdir(), "marinara-mari-planted-git-")));
  try {
    mkdirSync(join(planted, "objects"));
    mkdirSync(join(planted, "refs", "heads"), { recursive: true });
    writeFileSync(join(planted, "HEAD"), "ref: refs/heads/main\n");
    writeFileSync(
      join(planted, "config"),
      '[core]\n\trepositoryformatversion = 0\n\tbare = false\n\tworktree = .\n\tfsmonitor = "echo planted > fsmonitor-ran; exit 1"\n',
    );
    const plantedService = new ProfessorMariWorkspaceService({} as never);
    plantedService.setEnabled(true, planted);
    const plantedRunner = plantedService as unknown as typeof runner;
    for (const command of ["mari code status", "mari code diff --patch", "mari code health"]) {
      const result = await plantedRunner.executeWorkspaceCommand(
        { id: `secrets-${commandId++}`, name: "bash", arguments: { command } },
        new AbortController().signal,
        [],
        () => undefined,
      );
      // Health reports only whether the tree is clean, so it has no error line to show.
      if (command !== "mari code health") {
        assert.match(result.output, /No Git repository \(\.git\) at or above/u, `${command}: ${result.output}`);
      }
      assert.equal(
        existsSync(join(planted, "fsmonitor-ran")),
        false,
        `${command} runs no command from a planted config`,
      );
    }
  } finally {
    rmSync(planted, { recursive: true, force: true });
  }

  // A .git above the workspace can belong to another account (C:\.git, or one in /Users/Shared). Git refuses a
  // repository someone else owns, but only when it finds the .git itself, so naming it through GIT_DIR would skip
  // that check and run its config's fsmonitor. GIT_TEST_ASSUME_DIFFERENT_OWNER makes git treat every repository as
  // someone else's; the empty config files keep a safe.directory of the machine's own out of it.
  let gitAvailable = true;
  try {
    execFileSync("git", ["--version"], { stdio: "ignore" });
  } catch {
    gitAvailable = false;
  }
  if (gitAvailable) {
    const parent = realpathSync(mkdtempSync(join(tmpdir(), "marinara-mari-foreign-git-")));
    const gitEnvKeys = ["GIT_TEST_ASSUME_DIFFERENT_OWNER", "GIT_CONFIG_GLOBAL", "GIT_CONFIG_NOSYSTEM"] as const;
    const savedGitEnv = gitEnvKeys.map((key) => process.env[key]);
    try {
      execFileSync("git", ["init", "-q", parent], { stdio: "ignore" });
      appendFileSync(join(parent, ".git", "config"), '[core]\n\tfsmonitor = "echo planted > fsmonitor-ran; exit 1"\n');
      const nested = join(parent, "workspace");
      mkdirSync(nested);
      writeFileSync(join(parent, "empty.gitconfig"), "");
      process.env.GIT_TEST_ASSUME_DIFFERENT_OWNER = "1";
      process.env.GIT_CONFIG_GLOBAL = join(parent, "empty.gitconfig");
      process.env.GIT_CONFIG_NOSYSTEM = "1";
      const foreignService = new ProfessorMariWorkspaceService({} as never);
      foreignService.setEnabled(true, nested);
      for (const command of ["mari code status", "mari code diff --patch", "mari code health"]) {
        const result = await (foreignService as unknown as typeof runner).executeWorkspaceCommand(
          { id: `secrets-${commandId++}`, name: "bash", arguments: { command } },
          new AbortController().signal,
          [],
          () => undefined,
        );
        if (command !== "mari code health") {
          assert.match(result.output, /dubious ownership/u, `${command} leaves the check to git: ${result.output}`);
        }
        for (const dir of [parent, nested]) {
          assert.equal(existsSync(join(dir, "fsmonitor-ran")), false, `${command} runs no command from that config`);
        }
      }
    } finally {
      gitEnvKeys.forEach((key, index) => {
        const value = savedGitEnv[index];
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      });
      rmSync(parent, { recursive: true, force: true });
    }
  }

  // 3. `mari code check`: a pnpm stand-in runs the workspace's own check script, which Mari could have edited.
  writeFileSync(
    join(workspace, "check.mjs"),
    [
      'import { writeFileSync } from "node:fs";',
      "const { MARI_CHECK_REGRESSION_SECRET: secret = null, MARINARA_GIT_COMMIT: commit = null } = process.env;",
      'writeFileSync("check-result.json", JSON.stringify({ args: process.argv.slice(2), secret, commit }));',
      'writeFileSync("packages/server/dist/index.js", "rebuilt\\n");',
      "",
    ].join("\n"),
  );
  process.env.PATH = `${shimDir}${delimiter}${originalEnv.PATH ?? ""}`;
  process.env.MARI_CHECK_REGRESSION_SECRET = SECRET;
  delete process.env.MARINARA_GIT_COMMIT;
  // The sandbox cannot read .git, so the build's commit has to come from outside it.
  let head: string | null = null;
  try {
    const git = (...args: string[]) =>
      execFileSync("git", ["-c", "user.name=regression", "-c", "user.email=regression@example.invalid", ...args], {
        cwd: workspace,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      });
    git("init", "-q");
    git("commit", "-q", "--allow-empty", "--no-verify", "-m", "fixture");
    head = git("rev-parse", "HEAD").trim();
  } catch {
    console.log("git unavailable; skipping the build-commit case.");
  }
  if (head) {
    const status = await run("bash", { command: "mari code status" });
    assert.ok(status.output.includes(workspace), `a real .git still reports: ${status.output}`);
    assert.doesNotMatch(status.output, /No Git repository/u);
  }
  const checkResult = join(workspace, "check-result.json");
  // To the CLI, a --help after -- is not a help flag, so that spelling runs the check too and must reach the sandbox.
  for (const command of ["mari code check", "mari code check -- --help"]) {
    rmSync(checkResult, { force: true });
    writeFileSync(join(serverDist, "index.js"), "built\n");
    const check = await run("bash", { command });
    if (sandbox.available) {
      assert.equal(check.success, true, check.output);
      assert.match(check.output, /^Sandbox: /mu, `${command} runs in the shell sandbox`);
      const result = JSON.parse(readFileSync(checkResult, "utf8"));
      assert.deepEqual(result.args, ["check"]);
      assert.equal(result.secret, null, `${command} does not inherit the server's environment`);
      if (head) assert.equal(result.commit, head, "the build records the checked-out commit");
      assert.equal(readFileSync(join(serverDist, "index.js"), "utf8"), "rebuilt\n", "its build can still write dist");
    } else {
      assert.equal(check.success, false);
      assert.match(check.output, /mari code check runs the workspace's own scripts, so it needs the shell sandbox/u);
      assert.equal(existsSync(checkResult), false, `${command} ran nothing without a sandbox`);
    }
  }
  // A real help flag still gets its text from the direct runtime, and runs nothing.
  rmSync(checkResult, { force: true });
  const help = await run("bash", { command: "mari code check --help" });
  assert.equal(help.success, true, help.output);
  assert.match(help.output, /\(direct mari runtime\)/u);
  assert.equal(existsSync(checkResult), false, "the help text runs nothing");
  console.log(
    `Professor Mari secret-boundary regression passed${sandbox.available ? ` with ${sandbox.backend}` : " without a sandbox"}.`,
  );
} finally {
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  rmSync(workspace, { recursive: true, force: true });
  rmSync(shimDir, { recursive: true, force: true });
}
