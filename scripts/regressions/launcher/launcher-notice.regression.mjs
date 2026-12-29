// Version 3.0 is the last for the ways of installing that start.bat, start.sh and start-termux.sh run (#11682).
//   - the notice each of them prints fits a phone's terminal and names the files a release really has,
//   - the update guard refuses a target without the start script, or with a stub that carries the marker, and only for
//     a start script: the installers and the Termux APK, which name none, see no new answer,
//   - the real scripts, run in a made-up checkout, print the notice, tell the server which of them started it, finish
//     the run that updates, and start the version they have when the update target dropped them,
//   - every script a launcher runs also works when the install is opened through a folder link (#11741, #11747),
//   - a checkout on a branch that release-channels.json lists updates from that branch, and one on any other from main.
// Windows runs start.bat, the other systems the two shell scripts. run-launcher-regressions.mjs names this file, so
// Platform Artifact Checks run it on Windows and macOS too.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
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
import { delimiter, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { formatUpdateReminder, LATEST_RELEASE_URL } from "../../check-launcher-update.mjs";
import { launcherNotice, launcherReplacement, MOVE_GUIDE_URL } from "../../launcher-notice.mjs";
import { LAUNCHERS, targetSupportsLauncher } from "../../protect-launcher-data.mjs";
import { runNamedCases } from "../fixtures/named-cases.ts";
import { installerName } from "../../../desktop/updates.mjs";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const launcherBytes = (name) => readFileSync(join(repositoryRoot, name));

// ── The notice ──

const COMPUTERS = [
  ["win32", "x64", ["exe"]],
  ["darwin", "arm64", ["dmg"]],
  ["darwin", "x64", ["dmg"]],
  ["linux", "x64", ["deb", "AppImage"]],
];
const CONTAINER_GUIDE = "/docs/installation/containers.md";
function checkNotices() {
  for (const retired of [false, true]) {
    const notices = [
      launcherNotice({ launcher: "start-termux.sh", version: "3.0.0", retired, platform: "android", arch: "arm64" }),
      launcherNotice({ launcher: "start.sh", version: "3.0.0", retired, platform: "linux", arch: "arm64" }),
      ...COMPUTERS.map(([platform, arch]) =>
        launcherNotice({
          launcher: platform === "win32" ? "start.bat" : "start.sh",
          version: "3.0.0",
          retired,
          platform,
          arch,
        }),
      ),
    ];
    for (const lines of notices) {
      for (const line of lines) {
        if (!line.startsWith("  https://")) assert.ok(line.length <= 40, `"${line}" is wider than a phone's terminal`);
        assert.match(line, /^[\x20-\x7e]*$/u, "a Windows console may not have other characters");
      }
      const text = lines.join(" ").replace(/\s+/gu, " ");
      assert.match(text, /Marinara Engine is an app now\. Please switch to it\./u);
      assert.match(text, /desktop app/u);
      assert.match(text, /Android app/u);
      assert.match(text, /iPhone app/u);
      assert.match(text, /Docker/u);
      assert.match(text, /Running it headless, for example on a server, stays supported with Docker[.:]/u);
      assert.match(text, /Your data moves with you\./u);
      assert.ok(text.includes(MOVE_GUIDE_URL));
      if (retired) assert.match(text, /no longer run from start[^ ]* so this copy stays on version 3\.0\.0/u);
      else assert.match(text, /Updates for this way of installing end after version 3\.0\./u);
    }
    const [phone, ...computers] = notices.map((lines) => lines.join(" "));
    assert.ok(!phone.includes(CONTAINER_GUIDE), "Termux cannot run Docker");
    for (const text of computers)
      assert.equal(text.split(CONTAINER_GUIDE).length, 2, "a computer gets the container guide's address once");
    assert.ok(phone.indexOf("Android app") < phone.indexOf("desktop app"), "Termux names the Android app first");
  }
  for (const [platform, arch, extensions] of COMPUTERS) {
    const { files } = launcherReplacement("start.sh", platform, arch);
    const released = extensions.map((extension) => installerName("3.1.0", extension, platform, arch));
    assert.equal(files.length, released.length);
    files.forEach((file, index) =>
      assert.ok(released[index].endsWith(`-${file}`), `${released[index]} ends in ${file}`),
    );
  }
}

// ── The start scripts' own files ──

// cmd.exe reads a batch file by byte position. The block that moves the checkout ends at this byte in every start.bat
// of this branch, so a run that updates from one of them goes on at this byte of the new file. (9811 in staging's
// start.bat, which has no block for test branches.)
const START_BAT_RESUMES_AT = 11234;

function checkStartScripts() {
  for (const name of LAUNCHERS) {
    assert.ok(
      !launcherBytes(name).includes("MARINARA_LAUNCHER_RETIRED"),
      `${name} still starts the Engine, so it must not carry the marker that makes other installs refuse this version`,
    );
  }
  const startBat = launcherBytes("start.bat").toString("utf8").replace(/\r?\n/gu, "\r\n");
  assert.equal(
    Buffer.from(startBat)
      .subarray(START_BAT_RESUMES_AT - 2)
      .toString("utf8")
      .split("\r\n")[1],
    'if not "!UPDATED_TO_TARGET!"=="1" (',
    "start.bat: keep the byte count above the end of the update, or the run that updates goes on inside another line",
  );
}

// ── A made-up project with the real start scripts ──

const temporary = realpathSync.native(mkdtempSync(join(tmpdir(), "marinara-launcher-notice-")));
const PNPM = "12.0.0";
const bash = (() => {
  if (process.platform !== "win32") return "bash";
  const execPath = execFileSync("git", ["--exec-path"], { encoding: "utf8" }).trim();
  return resolve(execPath, "../../..", "bin", "bash.exe");
})();
const pathKey = Object.keys(process.env).find((key) => key.toUpperCase() === "PATH") ?? "PATH";
const bin = join(temporary, "bin");
const environment = {
  ...process.env,
  [pathKey]: [bin, dirname(process.execPath), process.env[pathKey]].join(delimiter),
  HOME: temporary,
  TMPDIR: temporary,
  GIT_CONFIG_GLOBAL: join(temporary, "gitconfig"),
  GIT_CONFIG_NOSYSTEM: "1",
  AUTO_OPEN_BROWSER: "false",
};
for (const key of [
  "MARINARA_LAUNCHER",
  "MARINARA_ANDROID_SECRET",
  "MARINARA_ANDROID_SECRET_FILE",
  "MARINARA_ENV_FILE",
  "AUTO_UPDATE_ENABLED",
  "BACKGROUNDREMOVER_AUTO_INSTALL",
  "DATA_DIR",
  "FILE_STORAGE_DIR",
  "MARINARA_FILE_STORAGE_DIR",
  "NODE_OPTIONS",
  "SSL_CERT",
  "SSL_KEY",
])
  delete environment[key];

const git = (cwd, ...args) =>
  execFileSync("git", args, { cwd, env: environment, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const write = (root, path, content) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
};
/** Commits what `change` does to the project on `branch`, and returns the commit. */
const commit = (branch, change) => {
  git(project, "checkout", "--quiet", branch);
  change();
  git(project, "add", "--all");
  git(project, "commit", "--quiet", "--allow-empty", "-m", "change");
  return git(project, "rev-parse", "HEAD");
};

// Builds nothing: it writes the files a build leaves, for the commit it runs in.
const FAKE_COREPACK = `
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
const args = process.argv.slice(2);
if (args.includes("--version")) console.log("${PNPM}");
if (args.includes("build")) {
  const commit = execFileSync("git", ["rev-parse", "--short=12", "HEAD"], { encoding: "utf8" }).trim();
  const { version } = JSON.parse(readFileSync("package.json", "utf8"));
  for (const [path, content] of [
    ["packages/shared/dist/constants/defaults.js", "exports.APP_VERSION = " + JSON.stringify(version) + ";"],
    ["packages/server/dist/config/build-meta.json", JSON.stringify({ commit })],
    ["packages/server/dist/index.js", ""],
    ["packages/client/dist/index.html", ""],
  ]) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
}
`;
const project = join(temporary, "project");

/** Runs an install's start script to the end, and returns what it printed. */
function start(install, launcher) {
  const script = join(install, launcher);
  const options = {
    cwd: install,
    env: environment,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 60_000,
  };
  const result =
    process.platform === "win32"
      ? spawnSync("cmd.exe", ["/d", "/s", "/c", `""${script}""`], { ...options, windowsVerbatimArguments: true })
      : spawnSync(bash, [script], options);
  const output = `${result.stdout}${result.stderr}`.replace(/\r\n/gu, "\n");
  assert.equal(result.status, 0, `${launcher} ended with ${result.status ?? result.signal}:\n${output}`);
  return output;
}

try {
  writeFileSync(
    environment.GIT_CONFIG_GLOBAL,
    "[user]\n\tname = Fixture\n\temail = fixture@example.invalid\n[init]\n\tdefaultBranch = main\n",
  );
  mkdirSync(bin);
  writeFileSync(join(bin, "corepack.mjs"), FAKE_COREPACK);
  writeFileSync(join(bin, "corepack.cmd"), `@"${process.execPath}" "%~dp0corepack.mjs" %*\r\n`);
  // dpkg and pkg: start-termux.sh asks them for git, and must install nothing here.
  for (const [name, body] of [
    ["corepack", `exec "${process.execPath}" "${join(bin, "corepack.mjs")}" "$@"`],
    ["dpkg", "exit 0"],
    ["pkg", "exit 1"],
  ]) {
    writeFileSync(join(bin, name), `#!/bin/sh\n${body}\n`);
    chmodSync(join(bin, name), 0o755);
  }

  mkdirSync(project);
  git(project, "init", "--quiet");
  git(project, "commit", "--quiet", "--allow-empty", "-m", "first");
  write(project, ".gitattributes", "* -text\n");
  write(project, ".gitignore", "node_modules/\ndist/\n");
  write(project, "package.json", JSON.stringify({ version: "3.0.0", packageManager: `pnpm@${PNPM}+sha512.0` }));
  for (const name of ["shared", "server", "client"]) {
    write(project, `packages/${name}/package.json`, "{}");
    write(project, `packages/${name}/src/index.ts`, "");
  }
  for (const name of [
    "protect-launcher-data.mjs",
    "launcher-notice.mjs",
    "read-launcher-env.mjs",
    "launcher-channel.mjs",
  ])
    cpSync(join(repositoryRoot, "scripts", name), join(project, "scripts", name));
  cpSync(join(repositoryRoot, "desktop/channel-names.mjs"), join(project, "desktop/channel-names.mjs"));
  write(
    project,
    "release-channels.json",
    JSON.stringify({ channels: [{ id: "listed", branch: "ui/listed", label: "Listed" }] }),
  );
  for (const name of ["check-port-available.mjs", "check-workspace-install.mjs", "check-client-build.mjs"])
    write(project, `scripts/${name}`, "");
  write(project, "scripts/run-server.mjs", 'console.log("SERVER STARTED BY " + process.env.MARINARA_LAUNCHER);\n');
  const current = Object.fromEntries(
    LAUNCHERS.map((name) => {
      let text = launcherBytes(name).toString("utf8").replace(/\r\n/gu, "\n");
      // macOS ships bash 3.2, where the lower-case form Termux's bash 5 has is a syntax error.
      if (name === "start-termux.sh")
        text = text.replace("${AUTO_OPEN_BROWSER_VALUE,,}", '$(printf %s "$AUTO_OPEN_BROWSER_VALUE" | tr A-Z a-z)');
      return [name, name.endsWith(".bat") ? text.replace(/\n/gu, "\r\n") : text];
    }),
  );
  const startServer = "\r\n:start_server\r\n";
  /** Writes a start script to the project, changed from the current one. */
  const writeChanged = (name, change) => {
    const next = change(current[name]);
    assert.notEqual(next, current[name], `the fixture must change ${name}`);
    write(project, name, next);
  };
  // An install from before 3.0: its start.bat names itself nowhere and prints no notice. Its bytes above the end of the
  // update stay where they are, as in every start.bat since 2.4.4.
  const before = commit("main", () => {
    for (const name of LAUNCHERS) write(project, name, current[name]);
    writeChanged("start.bat", (text) => {
      const name = 'set "MARINARA_LAUNCHER=start.bat"\r\n';
      const [above, below] = text.split(startServer);
      const notice = below.slice(0, below.indexOf("echo.\r\n"));
      assert.ok(above.includes(name) && notice.includes(name) && notice.includes("launcher-notice.mjs"));
      const unnamed = above.replace(name, `${"::".padEnd(name.length - 2, "-")}\r\n`);
      return `${unnamed}${startServer}\r\n${below.slice(notice.length)}`;
    });
  });
  git(project, "branch", "staging");
  const first = commit("main", () => write(project, "start.bat", current["start.bat"]));
  const ordinary = commit("main", () => {
    // Everything below the first line moves, as in a real release. start.bat may only change below the update.
    for (const name of ["start.sh", "start-termux.sh"])
      writeChanged(name, (text) => text.replace("\n", "\n# A newer line.\n"));
    writeChanged("start.bat", (text) => text.replace(startServer, `${startServer}:: A newer line.\r\n`));
  });
  const deleted = commit("main", () => {
    for (const name of LAUNCHERS) rmSync(join(project, name));
  });
  const stubs = commit("staging", () => {
    for (const name of LAUNCHERS) write(project, name, "MARINARA_LAUNCHER_RETIRED\nMarinara Engine is an app now.\n");
  });
  // A listed channel and an unlisted branch, each one commit past the release that the stable channel then dropped.
  git(project, "branch", "ui/listed", ordinary);
  const listedTip = commit("ui/listed", () => write(project, "listed.txt", "listed\n"));
  git(project, "branch", "ui/unlisted", ordinary);
  const unlistedTip = commit("ui/unlisted", () => write(project, "unlisted.txt", "unlisted\n"));
  git(project, "checkout", "--quiet", "--detach", first);

  // ── The guard ──

  const checkGuard = () => {
    for (const launcher of LAUNCHERS) {
      const supports = (targetRef) => targetSupportsLauncher({ root: project, targetRef, launcher });
      assert.equal(supports(before), true, "a target from before this change has the file and no marker");
      assert.equal(supports(ordinary), true);
      assert.equal(supports(deleted), false, "a target without the file cannot be started");
      assert.equal(supports(stubs), false, "a stub with the marker only says where to go");
      assert.equal(supports("staging"), false, "a channel's name works as well as a commit");
      assert.equal(supports("0123456789abcdef0123456789abcdef01234567"), null, "a git failure is not 'gone'");
    }

    const storage = join(temporary, "format-1000");
    write(storage, "manifest.json", JSON.stringify({ version: 1000 }));
    const checkTarget = (targetRef, env = {}) => {
      const result = spawnSync(
        process.execPath,
        [join(project, "scripts/protect-launcher-data.mjs"), "check-target", targetRef],
        {
          cwd: project,
          env: { ...environment, ...env },
          encoding: "utf8",
        },
      );
      return { status: result.status, output: `${result.stdout}${result.stderr}` };
    };
    const named = { MARINARA_LAUNCHER: "start.sh" };
    assert.equal(checkTarget(ordinary, named).status, 0);
    for (const target of [deleted, stubs]) {
      const refused = checkTarget(target, named);
      assert.equal(refused.status, 3);
      assert.match(refused.output, /Not updating/u);
      assert.match(refused.output, /longer run from start\.sh/u);
      assert.equal(checkTarget(target).status, 0, "the installers and the Termux APK name no start script");
      assert.equal(checkTarget(target, { MARINARA_LAUNCHER: "start-local.bat" }).status, 0);
      assert.equal(checkTarget(target, { ...named, FILE_STORAGE_DIR: storage }).status, 2, "older storage comes first");
    }
    const unreadable = checkTarget("0123456789abcdef0123456789abcdef01234567", named);
    assert.equal(unreadable.status, 1);
    assert.match(unreadable.output, /Could not verify/u);
  };

  // ── The real start scripts ──

  /** A built install at the commit `at` of `branch`, whose channel has moved on to `target`. */
  let installs = 0;
  const install = (branch, at, target) => {
    const folder = join(temporary, `install ${(installs += 1)}`);
    git(project, "branch", "--force", branch, target);
    git(temporary, "clone", "--quiet", "--branch", branch, project, folder);
    git(folder, "reset", "--quiet", "--hard", at);
    mkdirSync(join(folder, "node_modules"));
    execFileSync(process.execPath, [join(bin, "corepack.mjs"), "build"], { cwd: folder, env: environment });
    return folder;
  };

  /** Opens an install through a folder link: a junction on Windows, which needs no special rights. */
  const linkTo = (folder) => {
    const link = `${folder} link`;
    symlinkSync(folder, link, "junction");
    return link;
  };

  const checkStart = (launcher) => {
    const noticeAt = (output, retired) => {
      const notice = launcherNotice({ launcher, version: "3.0.0", retired }).join("\n");
      const at = output.indexOf(notice);
      assert.ok(at >= 0, `${launcher} must print the notice${retired ? " for a refused update" : ""}:\n${output}`);
      assert.equal(output.split("Marinara Engine is an app now.").length, 2, "the notice is printed once");
      const server = output.indexOf(`SERVER STARTED BY ${launcher}`);
      assert.ok(server > at, `the server must start after the notice and know ${launcher}:\n${output}`);
    };

    // The run that updates goes on in the newer file (start.bat) or in the one it opened (bash), and starts the server.
    const updating = install("main", before, ordinary);
    noticeAt(start(updating, launcher), false);
    assert.equal(git(updating, "rev-parse", "HEAD"), ordinary, `${launcher} must still update to an ordinary target`);

    // A listed channel follows its own branch. Any other branch follows its own copy on GitHub too.
    const listed = install("ui/listed", ordinary, listedTip);
    start(listed, launcher);
    assert.equal(
      git(listed, "rev-parse", "HEAD"),
      listedTip,
      `${launcher} must update a listed channel from its branch`,
    );
    // One whose branch cannot fast-forward, here for a commit made in the install, is reset to it, as main and staging are.
    const diverged = install("ui/listed", ordinary, listedTip);
    git(
      diverged,
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.com",
      "commit",
      "--quiet",
      "--allow-empty",
      "-m",
      "local",
    );
    start(diverged, launcher);
    assert.equal(
      git(diverged, "rev-parse", "HEAD"),
      listedTip,
      `${launcher} must reset a listed channel that diverged`,
    );
    const unlisted = install("ui/unlisted", first, unlistedTip);
    start(unlisted, launcher);
    assert.equal(
      git(unlisted, "rev-parse", "HEAD"),
      unlistedTip,
      `${launcher} must follow an unlisted branch's own copy`,
    );

    // Refused: the target dropped the script (stable channel) or left a stub with the marker (staging channel).
    for (const [branch, retiredTarget, linked] of [
      ["main", deleted, false],
      ["staging", stubs, false],
      ["main", deleted, true],
    ]) {
      const refusing = install(branch, first, retiredTarget);
      const output = start(linked ? linkTo(refusing) : refusing, launcher);
      assert.match(output, /Not updating: newer versions no\n\s+longer run from /u);
      assert.doesNotMatch(output, /older than your data format|could not verify/iu);
      noticeAt(output, true);
      assert.equal(git(refusing, "rev-parse", "HEAD"), first, `${launcher} must keep the version it has`);
    }
  };

  // ── The scripts a start script asks, through a folder link ──

  // Node names a script by its real path and hands it the path it was started with. A script that compares the two
  // without resolving the link does nothing and ends with 0, which a start script reads as "checked". The start scripts
  // pass a relative path: Windows keeps the link in the current folder. Other systems don't, so there only the absolute
  // path goes through the link.
  const realInstall = install("main", first, deleted);
  const linkedInstall = linkTo(realInstall);
  // Stands in for GitHub, whose newest release is always one ahead of the made-up install.
  const newerRelease = "https://github.com/Pasta-Devs/Marinara-Engine/releases/tag/v3.0.1";
  const standInForGitHub = join(temporary, "stand-in-for-github.mjs");
  writeFileSync(
    standInForGitHub,
    `globalThis.fetch = async (url) => ({ ok: url === ${JSON.stringify(LATEST_RELEASE_URL)}, url: ${JSON.stringify(newerRelease)} });\n`,
  );
  const updateAvailable = { NODE_OPTIONS: `--import=${pathToFileURL(standInForGitHub).href}` };
  // How to call each script a launcher runs so that it has something to say here. One that does nothing shows.
  const launcherScripts = {
    "check-client-build.mjs": {},
    "check-launcher-update.mjs": { env: updateAvailable },
    "check-port-available.mjs": { env: { PORT: "none" } },
    "check-workspace-install.mjs": {},
    "launcher-channel.mjs": { args: ["staging"] },
    "launcher-notice.mjs": { env: { MARINARA_LAUNCHER: "start.sh" } },
    "protect-launcher-data.mjs": { args: ["check-target", deleted], env: { MARINARA_LAUNCHER: "start.sh" } },
    "read-launcher-env.mjs": { args: [".env", "SSL_CERT"] },
    "run-server.mjs": { args: ["--open-browser"] },
  };
  for (const path of [
    ...Object.keys(launcherScripts).map((name) => `scripts/${name}`),
    "scripts/server-supervisor.mjs",
    "desktop/channel-names.mjs",
    "packages/server/scripts/write-build-meta.mjs",
  ])
    cpSync(join(repositoryRoot, path), join(realInstall, path));
  /** Runs one of an install's scripts the way a start script does, or by its whole path. */
  const runScript = (folder, way, script, args = [], env = {}) => {
    const path = join("scripts", script);
    const result = spawnSync(process.execPath, [way === "relative" ? path : join(folder, path), ...args], {
      cwd: folder,
      env: { ...environment, ...env },
      encoding: "utf8",
    });
    return { status: result.status, output: `${result.stdout}${result.stderr}` };
  };

  const checkEveryScript = () => {
    const launched = new Set();
    for (const launcher of [
      ...LAUNCHERS,
      "start-local.bat",
      "win/installer/installer.nsi",
      "android/app/src/main/java/com/marinara/engine/MainActivity.java",
    ])
      for (const [, name] of launcherBytes(launcher)
        .toString("utf8")
        .matchAll(/\bnode (?:\.\.\/){0,2}scripts[\\/]([\w-]+\.mjs)/gu))
        launched.add(name);
    assert.deepEqual(
      [...launched].sort(),
      Object.keys(launcherScripts),
      "launcherScripts must say how to call each script a launcher runs, and no other",
    );
    write(realInstall, ".env", "SSL_CERT=cert.pem\n");
    rmSync(join(realInstall, "packages/client/dist"), { recursive: true, force: true });
    const silent = [];
    for (const [script, { args, env }] of Object.entries(launcherScripts)) {
      const expected = runScript(realInstall, "relative", script, args, env);
      assert.notDeepEqual(expected, { status: 0, output: "" }, `${script} must have something to say here`);
      for (const way of ["relative", "absolute"]) {
        const linked = runScript(linkedInstall, way, script, args, env);
        if (!isDeepStrictEqual(linked, expected)) silent.push({ script, way, linked, expected });
      }
    }
    assert.deepEqual(silent, [], "a script must do the same through a folder link as without one");
  };

  // Node puts the first argument where a script's path would be when it is given code instead of a script.
  const checkImports = () => {
    const importable = Object.keys(launcherScripts).filter(
      (name) => !["check-port-available.mjs", "run-server.mjs"].includes(name),
    );
    const urls = importable.map((name) => pathToFileURL(join(realInstall, "scripts", name)).href);
    const code = `for (const url of ${JSON.stringify(urls)}) await import(url);`;
    const result = spawnSync(process.execPath, ["--input-type=module", "-e", code, "no-such-file"], {
      cwd: realInstall,
      env: { ...environment, ...updateAvailable, MARINARA_LAUNCHER: "start.sh" },
      encoding: "utf8",
    });
    assert.deepEqual({ status: result.status, output: `${result.stdout}${result.stderr}` }, { status: 0, output: "" });
  };

  const linkedCases = ["relative", "absolute"].flatMap((way) => {
    const run = (script, args, env) => runScript(linkedInstall, way, script, args, env);
    return [
      {
        name: "check-target refuses",
        run: () => {
          const refuses = (status, target, env) => {
            const result = run("protect-launcher-data.mjs", ["check-target", target], env);
            assert.equal(result.status, status, `expected exit code ${status}, got ${JSON.stringify(result)}`);
          };
          refuses(3, deleted, { MARINARA_LAUNCHER: "start.sh" });
          const storage = join(temporary, "format-1000");
          write(storage, "manifest.json", JSON.stringify({ version: 1000 }));
          refuses(2, ordinary, { FILE_STORAGE_DIR: storage });
        },
      },
      {
        name: "the data is copied before an update and put back",
        run: () => {
          const copies = join(temporary, ".marinara-engine-update-backups");
          const data = join(linkedInstall, "packages/server/data");
          rmSync(copies, { recursive: true, force: true });
          write(data, "characters.json", "kept");
          assert.equal(run("protect-launcher-data.mjs", ["snapshot"]).status, 0);
          assert.ok(existsSync(copies), "snapshot must leave a copy");
          rmSync(data, { recursive: true });
          assert.equal(run("protect-launcher-data.mjs", ["restore-if-missing"]).status, 0);
          assert.equal(readFileSync(join(data, "characters.json"), "utf8"), "kept");
        },
      },
      {
        name: "read-launcher-env.mjs prints the setting",
        run: () => {
          write(linkedInstall, ".env", "SSL_CERT=cert.pem\n");
          assert.deepEqual(run("read-launcher-env.mjs", [".env", "SSL_CERT"]), { status: 0, output: "cert.pem" });
        },
      },
      {
        name: "check-workspace-install.mjs reports what is missing",
        run: () => {
          const result = run("check-workspace-install.mjs");
          assert.equal(result.status, 1, `expected exit code 1, got ${JSON.stringify(result)}`);
          assert.match(result.output, /Incomplete Marinara dependency install/u);
        },
      },
      {
        name: "check-client-build.mjs fails a missing client build and passes a complete one",
        run: () => {
          const dist = join(linkedInstall, "packages/client/dist");
          rmSync(dist, { recursive: true, force: true });
          const missing = run("check-client-build.mjs");
          assert.equal(missing.status, 1, `expected exit code 1, got ${JSON.stringify(missing)}`);
          assert.match(missing.output, /Client build is incomplete/u);
          for (const [file, content] of [
            ["index.html", '<script type="module" src="/assets/index.js"></script>'],
            [".vite/manifest.json", JSON.stringify({ "index.html": { file: "assets/index.js", isEntry: true } })],
            ["assets/index.js", "built"],
            ["multiplayer/guest.js", "built"],
            ["multiplayer/guest.css", "built"],
          ])
            write(dist, file, content);
          assert.deepEqual(run("check-client-build.mjs"), { status: 0, output: "" });
        },
      },
      {
        name: "check-launcher-update.mjs says that a new version is out",
        run: () =>
          assert.deepEqual(run("check-launcher-update.mjs", [], updateAvailable), {
            status: 0,
            output: `${formatUpdateReminder("3.0.0", "3.0.1", newerRelease)}\n`,
          }),
      },
    ].map((regression) => ({ ...regression, name: `through a folder link, ${way} path: ${regression.name}` }));
  });

  await runNamedCases([
    { name: "the notice fits a phone's terminal and names the files a release has", run: checkNotices },
    { name: "the start scripts carry no marker, and start.bat keeps its place", run: checkStartScripts },
    { name: "the guard refuses a target without the start script", run: checkGuard },
    ...linkedCases,
    {
      name: "through a folder link, every script a launcher runs does what it does without one",
      run: checkEveryScript,
    },
    { name: "imported, those scripts do nothing, also when Node was started with no file", run: checkImports },
    ...(process.platform === "win32" ? ["start.bat"] : ["start.sh", "start-termux.sh"]).map((launcher) => ({
      name: `${launcher} prints the notice, updates, and stays when the target dropped it`,
      run: () => checkStart(launcher),
    })),
  ]);
} finally {
  rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

console.log("Launcher notice and retired-launcher regressions passed.");
