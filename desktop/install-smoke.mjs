// @ts-check
// Installs the installers that package.mjs --installers built for this system the way a person does, without prompts,
// and runs smoke.mjs --packaged and the first run's takeover-smoke.mjs on the installed program, so the installed app
// passes the same checks as the packaged folder. On Windows and Linux it installs and removes the app on this machine: run it on a test machine or in CI.
//
// Usage: node install-smoke.mjs <folder with the installers> [--appimage]
// - Windows: runs the NSIS installer silently and finds the program through its Start menu entry. After the smoke
//   test it runs the quiet uninstall command that Installed apps lists, and checks that the program, the Start menu
//   entry and the uninstall entry are gone while a file put in the data folder (%APPDATA%\Marinara Engine\data)
//   beforehand is still there.
// - macOS: mounts the dmg, copies the app out to a temporary folder, unmounts it and smoke-tests the copy. The zip
//   must unpack to the same app.
// - Linux: installs the deb with apt (through sudo), smoke-tests /opt/Marinara Engine/marinara-engine and removes the
//   package. Then it starts the AppImage as a person does and reports whether its window got Chromium's sandbox: the
//   AppImage's launcher adds --no-sandbox where unprivileged user namespaces are blocked, as on a stock Ubuntu 24.04.
//   With --appimage it smoke-tests the AppImage instead, which needs those namespaces (on Ubuntu 24.04:
//   sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0).
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import {
  appendFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const desktop = import.meta.dirname;
const folder = resolve(process.argv[2] ?? "");
const { version } = JSON.parse(readFileSync(join(desktop, "../package.json"), "utf8"));
const scratch = mkdtempSync(join(tmpdir(), "marinara-install-smoke-"));

/**
 * An installer, under the name package.mjs gives it.
 * @param {"windows" | "macos" | "linux"} system
 * @param {string} extension
 */
function installer(system, extension) {
  const file = join(folder, `Marinara-Engine-${version}-${system}-${process.arch}.${extension}`);
  assert.ok(existsSync(file), `${file} is missing: run node package.mjs --installers --out ${folder} first`);
  return file;
}

/**
 * Runs a program to its end, fails on a non-zero exit code and returns its output.
 * @param {string} command
 * @param {string[]} args
 * @param {import("node:child_process").SpawnSyncOptions} [options]
 */
function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: "utf8", ...options });
  assert.equal(
    result.status,
    0,
    `${command} ${args.join(" ")} exited with ${result.status}. ${result.error ?? ""}${result.stderr ?? ""}`,
  );
  return String(result.stdout ?? "").trim();
}

/**
 * Runs smoke.mjs --packaged on an installed program, then the first run's smoke test (takeover-smoke.mjs), which reads
 * the app's files beside it and so leaves out an AppImage.
 * @param {string} executable
 */
function smoke(executable) {
  console.log(`[install] Smoke test of ${executable}`);
  run(process.execPath, [join(desktop, "smoke.mjs"), "--packaged", executable], { stdio: "inherit" });
  if (executable.endsWith(".AppImage")) return;
  console.log(`[install] First-run smoke test of ${executable}`);
  run(process.execPath, [join(desktop, "takeover-smoke.mjs"), executable], { stdio: "inherit" });
}

/**
 * Checks every half second until the check passes or the time is up; returns whether it passed.
 * @param {() => boolean | Promise<boolean>} check
 * @param {number} milliseconds
 */
async function waitFor(check, milliseconds) {
  for (let waited = 0; waited < milliseconds; waited += 500) {
    if (await check()) return true;
    await sleep(500);
  }
  return check();
}

/** @param {string} script */
const powershell = (script) => run("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script]);

/** The app's entry in Installed apps for the current user, or null. */
function uninstallEntry() {
  const json = powershell(
    "Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' -ErrorAction Ignore | " +
      "Where-Object { $_.DisplayName -like 'Marinara Engine *' } | " +
      "Select-Object DisplayName, QuietUninstallString | ConvertTo-Json",
  );
  const entry = json ? JSON.parse(json) : null;
  assert.ok(!Array.isArray(entry), `Installed apps lists Marinara Engine more than once: ${json}`);
  return entry;
}

async function windows() {
  const appData = process.env.APPDATA ?? "";
  // Electron's user-data folder for "Marinara Engine", where the installed app keeps its data folder.
  const kept = join(appData, "Marinara Engine", "data", "install-smoke.txt");
  mkdirSync(dirname(kept), { recursive: true });
  writeFileSync(kept, "The uninstaller leaves the data folder alone.\n");
  const setup = installer("windows", "exe");
  // SignPath signs the installer only when its version resource names the product and the Engine's version
  // (signpath-artifact-configuration.xml).
  const details = JSON.parse(
    powershell(
      `(Get-Item -LiteralPath '${setup.replaceAll("'", "''")}').VersionInfo | ` +
        "Select-Object ProductName, ProductVersion, FileVersion, CompanyName, FileDescription, LegalCopyright | ConvertTo-Json",
    ),
  );
  console.log(`[install] The installer's version resource: ${JSON.stringify(details)}`);
  assert.equal(details.ProductName, "Marinara Engine", "the installer's product name");
  assert.equal(details.ProductVersion, version, "the installer's product version is the Engine's");
  run(setup, ["/S"]);

  const startMenuEntry = join(appData, "Microsoft", "Windows", "Start Menu", "Programs", "Marinara Engine.lnk");
  assert.ok(existsSync(startMenuEntry), `the Start menu entry is at ${startMenuEntry}`);
  // A quote in a PowerShell string is written twice, for a user name such as O'Brien.
  const quoted = startMenuEntry.replaceAll("'", "''");
  const program = powershell(`(New-Object -ComObject WScript.Shell).CreateShortcut('${quoted}').TargetPath`);
  assert.ok(existsSync(program), `the Start menu entry opens ${program}`);
  const entry = uninstallEntry();
  assert.ok(entry?.QuietUninstallString, "Installed apps lists Marinara Engine with a quiet uninstall command");
  const desktopShortcut = join(powershell("[Environment]::GetFolderPath('Desktop')"), "Marinara Engine.lnk");
  console.log(
    `[install] Installed ${entry.DisplayName} in ${dirname(program)}; desktop shortcut: ${existsSync(desktopShortcut)}`,
  );
  smoke(program);

  // For example: "C:\Users\me\AppData\Local\Programs\...\Uninstall Marinara Engine.exe" /currentuser /S
  const [, uninstaller = "", options = ""] = /^"([^"]+)"\s*(.*)$/u.exec(entry.QuietUninstallString) ?? [];
  run(uninstaller, options.split(/\s+/u).filter(Boolean));
  // An NSIS uninstaller goes on from a temporary copy of itself after this returns.
  const removed = await waitFor(() => !existsSync(dirname(program)) && uninstallEntry() === null, 120_000);
  assert.ok(removed, `the uninstaller removed ${dirname(program)} and its entry in Installed apps`);
  assert.ok(!existsSync(startMenuEntry), "the uninstaller removed the Start menu entry");
  assert.ok(existsSync(kept), `the uninstaller left the data folder alone (${kept} is still there)`);
  rmSync(kept);
  const localAppData = process.env.LOCALAPPDATA ?? "";
  const left = readdirSync(localAppData).filter((name) => /marinara/iu.test(name));
  console.log(
    `[install] Uninstalled; the data folder stayed. Left in ${localAppData}: ${left.join(", ") || "nothing"}; ` +
      `desktop shortcut: ${existsSync(desktopShortcut)}`,
  );
}

/**
 * Every file, link and folder below a folder: each file's permissions and a digest of its bytes, and each link's
 * target.
 * @param {string} top
 * @param {string} [at]
 * @param {Record<string, string>} [entries]
 */
function contents(top, at = top, entries = {}) {
  for (const entry of readdirSync(at, { withFileTypes: true })) {
    const path = join(at, entry.name);
    if (entry.isSymbolicLink()) entries[relative(top, path)] = `link to ${readlinkSync(path)}`;
    else if (entry.isDirectory()) contents(top, path, Object.assign(entries, { [relative(top, path)]: "folder" }));
    else {
      const mode = (lstatSync(path).mode & 0o7777).toString(8);
      const digest = createHash("sha256").update(readFileSync(path)).digest("hex");
      entries[relative(top, path)] = `mode ${mode}, sha256 ${digest}`;
    }
  }
  return entries;
}

function macos() {
  const volume = join(scratch, "volume");
  const app = join(scratch, "Applications", "Marinara Engine.app");
  mkdirSync(volume);
  run("hdiutil", ["attach", "-nobrowse", "-readonly", "-noautoopen", "-mountpoint", volume, installer("macos", "dmg")]);
  try {
    assert.ok(lstatSync(join(volume, "Applications")).isSymbolicLink(), "the dmg offers the Applications folder");
    // A person drags the app to Applications; ditto copies it the same way, with its links and signature.
    run("ditto", [join(volume, "Marinara Engine.app"), app]);
  } finally {
    run("hdiutil", ["detach", volume]);
  }
  smoke(join(app, "Contents", "MacOS", "Marinara Engine"));
  const unzipped = join(scratch, "zip");
  run("ditto", ["-x", "-k", installer("macos", "zip"), unzipped]);
  assert.deepEqual(contents(join(unzipped, "Marinara Engine.app")), contents(app), "the zip holds the dmg's app");
  console.log("[install] The zip unpacks to the same app as the dmg.");
}

/** @returns {Promise<number>} */
async function freePort() {
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const address = probe.address();
  probe.close();
  return typeof address === "object" && address ? address.port : 0;
}

/**
 * Starts the AppImage the way a person does and reports whether its window got Chromium's sandbox. The AppImage's
 * launcher (AppRun, from electron-builder) adds --no-sandbox when `unshare -Ur true` fails, that is, where unprivileged
 * user namespaces are blocked.
 * @param {string} appImage
 */
async function startAppImage(appImage) {
  const port = await freePort();
  const app = spawn(appImage, ["--hidden", `--user-data-dir=${join(scratch, "appimage-profile")}`], {
    env: { ...process.env, HOST: "127.0.0.1", PORT: String(port), MARINARA_NOTICES_ENABLED: "false" },
    stdio: "inherit",
  });
  const exited = once(app, "exit");
  const health = () =>
    fetch(`http://127.0.0.1:${port}/api/health`).then(
      (response) => response.ok,
      () => false,
    );
  const started = await Promise.race([waitFor(health, 120_000), exited.then(() => false)]);
  // The launcher hands its process over to the app (exec), so this is the app's own command line.
  const commandLine = started ? readFileSync(`/proc/${app.pid}/cmdline`, "utf8").split("\0") : [];
  app.kill("SIGTERM");
  if ((await Promise.race([exited, sleep(20_000, "still running")])) === "still running") app.kill("SIGKILL");
  assert.ok(started, "the AppImage started and its server answered");
  assert.match(commandLine[0] ?? "", /\/marinara-engine$/u, "the AppImage's launcher started the app");
  let restricted = "not set";
  try {
    restricted = readFileSync("/proc/sys/kernel/apparmor_restrict_unprivileged_userns", "utf8").trim();
  } catch {
    // No AppArmor restriction on this system.
  }
  const namespaces = spawnSync("unshare", ["-Ur", "true"]).status === 0 ? "work" : "are blocked";
  const sandbox = commandLine.includes("--no-sandbox") ? "off (its launcher added --no-sandbox)" : "on";
  const finding =
    `The AppImage started with Chromium's sandbox ${sandbox}. Unprivileged user namespaces ${namespaces} here ` +
    `(kernel.apparmor_restrict_unprivileged_userns: ${restricted}).`;
  console.log(`[install] ${finding}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${finding}\n\n`);
}

async function linux() {
  if (process.argv.includes("--appimage")) return smoke(installer("linux", "AppImage"));
  const deb = installer("linux", "deb");
  const name = run("dpkg-deb", ["--field", deb, "Package"]);
  run("sudo", ["DEBIAN_FRONTEND=noninteractive", "apt-get", "install", "-y", deb], { stdio: "inherit" });
  const program = "/opt/Marinara Engine/marinara-engine";
  assert.ok(existsSync("/usr/share/applications/marinara-engine.desktop"), "the deb adds the menu entry");
  const sandboxHelper = (lstatSync(join(dirname(program), "chrome-sandbox")).mode & 0o7777).toString(8);
  const profile = existsSync("/etc/apparmor.d/marinara-engine") ? "installed" : "not installed";
  console.log(`[install] Installed ${name}: AppArmor profile ${profile}, chrome-sandbox mode ${sandboxHelper}`);
  smoke(program);
  run("sudo", ["DEBIAN_FRONTEND=noninteractive", "apt-get", "remove", "-y", name], { stdio: "inherit" });
  assert.ok(!existsSync(program), "apt removed the program");
  await startAppImage(installer("linux", "AppImage"));
}

try {
  if (process.platform === "win32") await windows();
  else if (process.platform === "darwin") macos();
  else await linux();
  console.log("[install] Install smoke passed.");
} finally {
  rmSync(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
