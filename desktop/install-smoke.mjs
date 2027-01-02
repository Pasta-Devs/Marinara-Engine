// @ts-check
// Installs the installers that package.mjs --installers built for this system the way a person does, without prompts,
// and runs smoke.mjs --packaged and the first run's takeover-smoke.mjs on the installed program, so the installed app
// passes the same checks as the packaged folder. On Windows and Linux it installs and removes the app on this machine:
// run it on a test machine or in CI. Then an older version updates itself to the one in the folder (roundTrip below), on
// Windows, with the AppImage, and on macOS when the app is signed.
//
// Usage: node install-smoke.mjs <folder with the installers> [--appimage]
// - Windows: runs the NSIS installer silently and finds the program through its Start menu entry, which must have the
//   app's own id and description. After the smoke tests and the round trip it puts files into the updater's folder as a
//   download would, runs the quiet uninstall command that Installed apps lists, and checks that the program, the Start
//   menu entry, the uninstall entry and the updater's folder are gone and the data folder (%APPDATA%\Marinara
//   Engine\data) and the app's settings are as they were. Then the uninstaller runs once more with a data folder inside
//   the updater's folder, which must stay.
// - macOS: mounts the dmg, copies the app out to a temporary folder, unmounts it and smoke-tests the copy. The zip
//   must unpack to the same app. The round trip needs a signed app, which uses this account's own data folder.
// - Linux: installs the deb with apt (through sudo), smoke-tests /opt/Marinara Engine/marinara-engine and removes the
//   package. Then it starts the AppImage as a person does and reports whether its window got Chromium's sandbox: the
//   AppImage's launcher adds --no-sandbox where unprivileged user namespaces are blocked, as on a stock Ubuntu 24.04.
//   Without the sandbox the app must show its notice about that and record it, and still answer and quit meanwhile.
//   With --appimage it smoke-tests the AppImage instead and runs its round trip, which needs those namespaces (on
//   Ubuntu 24.04: sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0).
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import {
  appendFileSync,
  chmodSync,
  closeSync,
  copyFileSync,
  createReadStream,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import { createServer as createHttpServer } from "node:http";
import { createRequire } from "node:module";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { freePort, launchApp, NO_UPDATES, ownFolders } from "./smoke-app.mjs";
import { downloadsFolder, installerName, publisherProblem } from "./updates.mjs";

const desktop = import.meta.dirname;
const folder = resolve(process.argv[2] ?? "");
const { version } = JSON.parse(readFileSync(join(desktop, "../package.json"), "utf8"));
const { name: packageName, description } = JSON.parse(readFileSync(join(desktop, "package.json"), "utf8"));
const scratch = mkdtempSync(join(tmpdir(), "marinara-install-smoke-"));

/** This system's installer, under the name package.mjs gives it. @param {string} extension */
function installer(extension) {
  const file = join(folder, installerName(version, extension));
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
  const result = spawnSync(command, args, { encoding: "utf8", timeout: 30 * 60_000, ...options });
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

// ── The round trip ──
/** Older than any release, and as long as the real number, so it takes that one's place in the packed app. */
const older = version.replace(/^\d/u, "0");

/** Gives a copy of the app the older version number. Nothing else in it differs. @param {string} resources */
function makeOlder(resources) {
  const file = join(resources, "app.asar");
  const packed = readFileSync(file);
  const line = `"version": "${version}"`;
  const at = packed.indexOf(line, packed.indexOf(`"name": "${packageName}"`));
  assert.ok(at > 0, `${file} names its version`);
  packed.write(line.replace(version, older), at);
  writeFileSync(file, packed);
}

/**
 * A stand-in for the Engine's releases on this computer, with the files in the folder as the newest release. It answers
 * a request for a part of a file, as GitHub does. The older version's block map is this version's, because its installer
 * was the same file.
 */
async function serveReleases() {
  const feed = { address: "", bytes: 0, hasOlder: false, close: () => {} };
  const server = createHttpServer((request, response) => {
    const { pathname } = new URL(String(request.url), "http://127.0.0.1");
    const [, tag, name = ""] = /^\/(?:latest\/download|download\/v([^/]+))\/([^/]+)$/u.exec(pathname) ?? [];
    const file = join(folder, tag === older ? name.replaceAll(older, version) : name);
    const there = name && [undefined, version, ...(feed.hasOlder ? [older] : [])].includes(tag) && existsSync(file);
    if (!there) return void response.writeHead(404).end();
    const { size } = lstatSync(file);
    const range = /^bytes=(\d+)-(\d*)$/u.exec(String(request.headers.range));
    const [start, end] = [Number(range?.[1] ?? 0), range?.[2] ? Number(range[2]) : size - 1];
    feed.bytes += end - start + 1;
    response.writeHead(range ? 206 : 200, {
      "content-length": end - start + 1,
      ...(range ? { "content-range": `bytes ${start}-${end}/${size}` } : {}),
    });
    createReadStream(file, { start, end }).pipe(response);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  feed.address = `http://127.0.0.1:${/** @type {import("node:net").AddressInfo} */ (server.address()).port}`;
  feed.close = () => {
    server.closeAllConnections();
    server.close();
  };
  return feed;
}

/**
 * An older version updates itself to this one: it asks the stand-in after "Check for updates now", downloads after the
 * one question, stops its server and installs, and the new version starts by itself with the chat the older one had. The
 * new version is not started from here, so the automatic check is off for it, and it asks nobody.
 * @param {object} what
 * @param {string} what.program What starts the older version.
 * @param {string[]} [what.args]
 * @param {string} what.profile Its user-data folder, which must not hold anyone's data.
 * @param {ReturnType<typeof ownFolders>} [what.own] Folders of the run's own. Not on Windows and macOS: their updaters
 *   install for this account and start the new version in its folders, which is why this runs on a test machine.
 * @param {(update: () => Promise<{ message: string, detail: string }>, appId: string) => Promise<void>} [what.refused]
 *   Runs updates that must fail first. It also gets the id the app gave itself (app.setAppUserModelId).
 * @param {() => void} what.quit Asks the new version to quit.
 */
async function roundTrip({ program, args = [], profile, own, refused, quit }) {
  const data = join(profile, "data");
  assert.ok(!existsSync(join(data, "storage")), `${data} holds data already: run this on a test machine`);
  mkdirSync(data, { recursive: true });
  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  writeFileSync(join(data, ".env"), `HOST=127.0.0.1\nPORT=${port}\nMARINARA_NOTICES_ENABLED=false\n`);
  const settings = { checkForUpdates: false, keepRunning: false };
  writeFileSync(join(profile, "desktop-settings.json"), JSON.stringify(settings));
  const stub = join(scratch, "round-trip-stub.cjs");
  writeFileSync(
    stub,
    `const { app, dialog } = require("electron");
const childProcess = require("node:child_process");
globalThis.shown = [];
const { setAppUserModelId } = app;
app.setAppUserModelId = (id) => setAppUserModelId.call(app, (globalThis.appId = id));
dialog.showMessageBox = async (...args) => {
  const { message, detail, buttons } = args.at(-1);
  const answer = ["Install and restart", "Start fresh"].find((button) => buttons.includes(button));
  if (!answer) shown.push({ message, detail });
  return { response: answer ? buttons.indexOf(answer) : 0, checkboxChecked: false };
};
// The new version must not wait for a debugger too. Only an AppImage starts it from here.
const { spawn } = childProcess;
childProcess.spawn = (file, args, options) =>
  spawn(file, args.filter((arg) => !arg.startsWith("--inspect")), options);
require("node:module").syncBuiltinESMExports();
`,
  );
  const feed = await serveReleases();
  console.log(`[install] Starting ${program}, made ${older}, for its update to ${version}`);
  const app = await launchApp(program, args, {
    ...{ stub, cwd: scratch },
    env: { ...process.env, ...own?.env, MARINARA_DESKTOP_UPDATE_FEED: feed.address },
  });
  const answers = () =>
    fetch(`${origin}/api/health`).then(
      ({ ok }) => ok,
      () => false,
    );
  /** @param {string} path @param {unknown} [body] @returns {Promise<any>} */
  const api = async (path, body) => {
    const response = await fetch(`${origin}/api${path}`, {
      ...(body === undefined ? {} : { method: "POST", body: JSON.stringify(body) }),
      headers: { "content-type": "application/json", "x-marinara-csrf": "1", connection: "close" },
    });
    assert.ok(response.ok, `${path} answered ${response.status}`);
    return response.json();
  };
  const checkNow = () =>
    app.evaluate(
      `void require(require("node:path").join(require("electron").app.getAppPath(), "main.mjs")).trayMenu.getMenuItemById("check-now").click()`,
    );
  const log = () => {
    const file = join(data, "logs", "server.log");
    return existsSync(file) ? readFileSync(file, "utf8") : "";
  };
  try {
    assert.ok(await waitFor(answers, 120_000), "the older version's server answered");
    assert.ok(log().includes(`--- Marinara Engine ${older} started at`), "the older version runs");
    console.log(`[install] ${older} runs. Its update:`);
    const chat = await api("/chats", { name: "Kept over the update", mode: "conversation", characterIds: [] });
    const content = "Written with the older version.";
    await api(`/chats/${chat.id}/messages`, { role: "user", content });
    await refused?.(
      async () => {
        await checkNow();
        assert.ok(await waitFor(() => app.evaluate("shown.length > 0"), 300_000), "the update that must fail ends");
        return JSON.parse(await app.evaluate("JSON.stringify(shown.shift())"));
      },
      await app.evaluate("String(globalThis.appId)"),
    );
    assert.ok(await answers(), "the older version still runs");
    feed.hasOlder = true;
    feed.bytes = 0;
    await checkNow();
    // An app with an inspector session waits for it to close before it exits.
    app.socket.close();
    const started = await waitFor(() => log().includes(`--- Marinara Engine ${version} started at`), 600_000);
    assert.ok(started, `the new version started by itself. The older one said:\n${app.output()}`);
    assert.ok(await waitFor(answers, 120_000), "the new version's server answered");
    const [message] = await api(`/chats/${chat.id}/messages`);
    assert.equal(message?.content, content, "the chat is there after the update");
    const pending = join(own?.downloads ?? downloadsFolder(), "pending");
    assert.ok(await waitFor(() => !existsSync(pending), 60_000), "the download was removed");
    const size = (/** @type {number} */ bytes) => `${(bytes / 2 ** 20).toFixed(1)} MiB`;
    const plan = /Full: .*/u.exec(app.output())?.[0] ?? "no block map was used";
    const finding =
      `The ${process.platform} app updated itself from ${older} to ${version} and kept its data. It downloaded ` +
      `${size(feed.bytes)} (${plan}); the two builds differ only in their version number.`;
    console.log(`[install] ${finding}`);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${finding}\n\n`);
    quit();
    assert.ok(await waitFor(async () => !(await answers()), 60_000), "the new version quit");
  } catch (error) {
    console.error(app.output(), log().slice(-5_000));
    throw error;
  } finally {
    app.child.kill("SIGKILL");
    feed.close();
  }
}

/** Asks the app's own process to quit, not its helpers or its server. @param {(command: string) => boolean} isApp */
function endApp(isApp) {
  for (const line of run("ps", ["-axww", "-o", "pid=,command="]).split("\n")) {
    const [, pid, command = ""] = /^\s*(\d+)\s+(.*)$/u.exec(line) ?? [];
    if (isApp(command) && !/--type=|index\.js/u.test(command)) process.kill(Number(pid), "SIGTERM");
  }
}

/** The AppImage of an older version, packed with electron-builder's own tool and options, updates itself. */
async function updateAppImage() {
  const builder = createRequire(createRequire(import.meta.url).resolve("electron-builder"));
  const { getAppImageTools } = builder("app-builder-lib/out/toolsets/linux");
  const { buildBlockMap } = builder("app-builder-lib/out/targets/blockmap/blockmap");
  const { Arch } = builder("builder-util");
  const current = installer("AppImage");
  const unpacked = join(scratch, "squashfs-root");
  run(current, ["--appimage-extract"], { cwd: scratch, stdio: "ignore" });
  makeOlder(join(unpacked, "resources"));
  const offset = Number(run(current, ["--appimage-offset"]));
  const program = join(scratch, "apps", "Marinara Engine.AppImage");
  mkdirSync(dirname(program));
  const { mksquashfs } = await getAppImageTools("1.0.3", Arch.x64);
  const options = ["-all-root", "-noappend", "-no-progress", "-quiet", "-no-xattrs", "-no-fragments", "-comp", "zstd"];
  run(mksquashfs, [unpacked, program, "-offset", String(offset), ...options]);
  const file = openSync(program, "r+");
  writeSync(file, readFileSync(current).subarray(0, offset), 0, offset, 0);
  closeSync(file);
  chmodSync(program, 0o755);
  await buildBlockMap(program, "deflate");
  rmSync(unpacked, { recursive: true });
  const profile = join(scratch, "round-trip");
  await roundTrip({
    ...{ program, profile, own: ownFolders(scratch), args: [`--user-data-dir=${profile}`] },
    quit: () => endApp((command) => command.includes("/marinara-engine ") && command.includes(profile)),
  });
  assert.deepEqual(readFileSync(program), readFileSync(current), "the AppImage is the new one, under its old name");
  assert.deepEqual(readdirSync(dirname(program)), ["Marinara Engine.AppImage"], "and nothing is left beside it");
}

/** @param {string} script */
const powershell = (script) => run("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script]);

/** Text inside single quotes in a PowerShell script: a quote is written twice there, for a user name such as O'Brien. */
const quoted = (/** @type {string} */ value) => `'${value.replaceAll("'", "''")}'`;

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
  const setup = installer("exe");
  // SignPath signs the installer only when its version resource names the product and the Engine's version
  // (signpath-artifact-configuration.xml).
  const details = JSON.parse(
    powershell(
      `(Get-Item -LiteralPath ${quoted(setup)}).VersionInfo | ` +
        "Select-Object ProductName, ProductVersion, FileVersion, CompanyName, FileDescription, LegalCopyright | ConvertTo-Json",
    ),
  );
  console.log(`[install] The installer's version resource: ${JSON.stringify(details)}`);
  assert.equal(details.ProductName, "Marinara Engine", "the installer's product name");
  assert.equal(details.ProductVersion, version, "the installer's product version is the Engine's");
  run(setup, ["/S"]);

  const startMenuEntry = join(appData, "Microsoft", "Windows", "Start Menu", "Programs", "Marinara Engine.lnk");
  assert.ok(existsSync(startMenuEntry), `the Start menu entry is at ${startMenuEntry}`);
  const {
    program,
    tooltip,
    appId: shortcutId,
  } = JSON.parse(
    powershell(
      `$link = (New-Object -ComObject WScript.Shell).CreateShortcut(${quoted(startMenuEntry)}); ` +
        `$folder = (New-Object -ComObject Shell.Application).NameSpace(${quoted(dirname(startMenuEntry))}); ` +
        `$appId = $folder.ParseName(${quoted(basename(startMenuEntry))}).ExtendedProperty('System.AppUserModel.ID'); ` +
        "@{ program = $link.TargetPath; tooltip = $link.Description; appId = $appId } | ConvertTo-Json",
    ),
  );
  assert.ok(existsSync(program), `the Start menu entry opens ${program}`);
  assert.equal(tooltip, description, "the Start menu entry's tooltip");
  const entry = uninstallEntry();
  assert.ok(entry?.QuietUninstallString, "Installed apps lists Marinara Engine with a quiet uninstall command");
  const desktopShortcut = join(powershell("[Environment]::GetFolderPath('Desktop')"), "Marinara Engine.lnk");
  console.log(
    `[install] Installed ${entry.DisplayName} in ${dirname(program)}; desktop shortcut: ${existsSync(desktopShortcut)}`,
  );
  smoke(program);

  // The installed app, made older. With another publisher named in its app-update.yml it refuses this installer, whether
  // that is signed or not; with the file it came with it installs it.
  const resources = join(dirname(program), "resources");
  const updateSettings = join(resources, "app-update.yml");
  const ours = readFileSync(updateSettings, "utf8");
  // What the app's check reads of this installer, and of a program with a valid signature: Node's own.
  const [ofSetup, ofNode] = [setup, process.execPath].map((file) => publisherProblem(file, ["Someone Else"], version));
  assert.ok((await ofSetup)?.endsWith(`|Marinara Engine|${version}`), `the installer's product: ${await ofSetup}`);
  assert.match(String(await ofNode), /found Valid\|OpenJS Foundation\|Node\.js\|/u);
  makeOlder(resources);
  await roundTrip({
    program,
    profile: join(appData, "Marinara Engine"),
    async refused(update, appId) {
      // Windows groups the window with its shortcuts, and names its notifications, by this id.
      assert.equal(appId, shortcutId, "the app and its Start menu entry have the same app id");
      console.log(`[install] The app and its Start menu entry have the app id ${appId}.`);
      const other = { provider: "generic", url: "http://127.0.0.1/", publisherName: ["Someone Else"] };
      const updaterCacheDirName = basename(downloadsFolder());
      writeFileSync(updateSettings, JSON.stringify({ ...other, updaterCacheDirName }));
      const { message, detail } = await update();
      assert.equal(message, "Marinara Engine was not updated");
      assert.match(detail, /was not signed by the publisher of Marinara Engine/u);
      writeFileSync(updateSettings, ours);
      console.log("[install] An installer that the expected publisher did not sign was refused.");
    },
    // The window closes, and with Keep running off the app quits with it.
    quit: () => spawnSync("taskkill", ["/IM", basename(program)]),
  });

  // The app writes to its log and its settings until it has ended.
  const appRuns = () =>
    run("tasklist", ["/NH", "/FI", `IMAGENAME eq ${basename(program)}`]).includes(basename(program));
  assert.ok(await waitFor(() => !appRuns(), 60_000), "the app ended");
  const downloads = downloadsFolder();
  const lastInstaller = join(downloads, "installer.exe");
  assert.equal(lstatSync(lastInstaller).size, lstatSync(setup).size, `${lastInstaller} is the last installer`);
  // As an update leaves them that was downloaded and never installed, and one that was cut off.
  const nextInstaller = installerName("99.0.0", "exe");
  /** @param {string[]} names */
  const download = (...names) => {
    mkdirSync(join(downloads, "pending"), { recursive: true });
    for (const name of names) writeFileSync(join(downloads, "pending", name), "A download.\n");
  };
  download(nextInstaller, `temp-${nextInstaller}`, `0-temp-${nextInstaller}`, "current.blockmap", "update-info.json");
  console.log(`[install] The updater's folder before the uninstall: ${readdirSync(downloads).join(", ")}`);
  const settingsFile = join(appData, "Marinara Engine", "desktop-settings.json");
  const settings = readFileSync(settingsFile, "utf8");
  const data = contents(dirname(kept));

  // For example: "C:\Users\me\AppData\Local\Programs\...\Uninstall Marinara Engine.exe" /currentuser /S
  const [, uninstaller = "", options = ""] = /^"([^"]+)"\s*(.*)$/u.exec(entry.QuietUninstallString) ?? [];
  const quiet = options.split(/\s+/u).filter(Boolean);
  const uninstallerCopy = join(scratch, "uninstall.exe");
  copyFileSync(uninstaller, uninstallerCopy);
  run(uninstaller, quiet);
  // An NSIS uninstaller goes on from a temporary copy of itself after this returns.
  const removed = await waitFor(() => !existsSync(dirname(program)) && uninstallEntry() === null, 120_000);
  assert.ok(removed, `the uninstaller removed ${dirname(program)} and its entry in Installed apps`);
  assert.ok(!existsSync(startMenuEntry), "the uninstaller removed the Start menu entry");
  assert.deepEqual(contents(dirname(kept)), data, `the uninstaller left the data folder alone (${dirname(kept)})`);
  assert.equal(readFileSync(settingsFile, "utf8"), settings, "the uninstaller left the app's settings alone");
  assert.ok(!existsSync(downloads), `the uninstaller removed the updater's folder (${downloads})`);

  // A data folder that a move put into the updater's folder. The copy runs as an installer runs the old version's
  // uninstaller: with the program's folder as the last argument, which is an empty one here, and it returns when it is done.
  download(nextInstaller);
  const movedData = join(downloads, "Marinara Engine Data");
  mkdirSync(join(movedData, "storage"), { recursive: true });
  for (const name of [".env", "storage/manifest.json"]) writeFileSync(join(movedData, name), "The person's data.\n");
  const moved = contents(movedData);
  const noProgram = join(scratch, "no-program");
  mkdirSync(noProgram);
  run(uninstallerCopy, [...quiet, `_?=${noProgram}`]);
  assert.deepEqual(contents(movedData), moved, "the uninstaller left a data folder in the updater's folder alone");
  assert.deepEqual(readdirSync(downloads), [basename(movedData)], "and removed the rest of that folder");
  rmSync(downloads, { recursive: true });
  rmSync(kept);
  console.log(
    `[install] The uninstaller removed the updater's folder, and not a data folder in it. The ${Object.keys(data).length} ` +
      "entries of the data folder and the app's settings are as they were.",
  );
  const localAppData = process.env.LOCALAPPDATA ?? "";
  const left = readdirSync(localAppData).filter((name) => /marinara/iu.test(name));
  console.log(
    `[install] Uninstalled. Left in ${localAppData}: ${left.join(", ") || "nothing"}; ` +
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

async function macos() {
  const volume = join(scratch, "volume");
  const app = join(scratch, "Applications", "Marinara Engine.app");
  mkdirSync(volume);
  run("hdiutil", ["attach", "-nobrowse", "-readonly", "-noautoopen", "-mountpoint", volume, installer("dmg")]);
  try {
    assert.ok(lstatSync(join(volume, "Applications")).isSymbolicLink(), "the dmg offers the Applications folder");
    // A person drags the app to Applications; ditto copies it the same way, with its links and signature.
    run("ditto", [join(volume, "Marinara Engine.app"), app]);
  } finally {
    run("hdiutil", ["detach", volume]);
  }
  const program = join(app, "Contents", "MacOS", "Marinara Engine");
  smoke(program);
  const whole = contents(app);
  const unzipped = join(scratch, "zip");
  run("ditto", ["-x", "-k", installer("zip"), unzipped]);
  assert.deepEqual(contents(join(unzipped, "Marinara Engine.app")), whole, "the zip holds the dmg's app");
  console.log("[install] The zip unpacks to the same app as the dmg.");
  if (!readFileSync(join(app, "Contents", "Resources", "app.asar")).includes('"marinaraSigned": true')) {
    return console.log("[install] No round trip: an unsigned macOS app cannot replace itself.");
  }
  rmSync(unzipped, { recursive: true });
  makeOlder(join(app, "Contents", "Resources"));
  await roundTrip({
    program,
    profile: join(homedir(), "Library", "Application Support", "Marinara Engine"),
    // macOS's updater starts it from the folder's real path (/private/var/...).
    quit: () => endApp((command) => command.includes(program)),
  });
  assert.deepEqual(contents(app), whole, "the app is the new one, with its signature whole");
}

/**
 * Starts the AppImage the way a person does and reports whether its window got Chromium's sandbox. The AppImage's
 * launcher (AppRun, from electron-builder) adds --no-sandbox when `unshare -Ur true` fails, that is, where unprivileged
 * user namespaces are blocked. The app then says so once, in a message box that nobody answers here. A stub lets the box
 * open and notes that it did. DATA_DIR keeps the first run's question away, which would hold the server back.
 * @param {string} appImage
 */
async function startAppImage(appImage) {
  const port = await freePort();
  const profile = join(scratch, "appimage-profile");
  const stub = join(scratch, "appimage-stub.cjs");
  writeFileSync(
    stub,
    `const { dialog } = require("electron");
globalThis.boxes = [];
const { showMessageBox } = dialog;
dialog.showMessageBox = (...args) => {
  const box = { message: args.at(-1).message, open: true };
  boxes.push(box);
  return showMessageBox.apply(dialog, args).finally(() => (box.open = false));
};
`,
  );
  const app = await launchApp(appImage, [`--user-data-dir=${profile}`], {
    ...{ stub, cwd: scratch },
    env: {
      ...process.env,
      ...ownFolders(scratch).env,
      ...{ HOST: "127.0.0.1", PORT: String(port), MARINARA_NOTICES_ENABLED: "false" },
      DATA_DIR: join(scratch, "appimage-data"),
      ...NO_UPDATES,
    },
  });
  const health = () =>
    fetch(`http://127.0.0.1:${port}/api/health`).then(
      (response) => response.ok,
      () => false,
    );
  let withoutSandbox = false;
  try {
    const started = await Promise.race([waitFor(health, 120_000), app.closed.then(() => false)]);
    assert.ok(started, "the AppImage started and its server answered");
    // The launcher hands its process over to the app (exec), so this is the app's own command line.
    const commandLine = readFileSync(`/proc/${app.child.pid}/cmdline`, "utf8").split("\0");
    assert.match(commandLine[0], /\/marinara-engine$/u, "the AppImage's launcher started the app");
    withoutSandbox = commandLine.includes("--no-sandbox");
    await waitFor(() => app.evaluate("boxes.length > 0"), withoutSandbox ? 60_000 : 5_000);
    // An open box still waits for its answer.
    await sleep(2_000);
    const boxes = JSON.parse(await app.evaluate("JSON.stringify(boxes)"));
    const notice = { message: "Marinara Engine runs without the sandbox on this system", open: true };
    assert.deepEqual(
      boxes,
      withoutSandbox ? [notice] : [],
      "the notice is open exactly when the window has no sandbox",
    );
    const settingsFile = join(profile, "desktop-settings.json");
    const settings = existsSync(settingsFile) ? JSON.parse(readFileSync(settingsFile, "utf8")) : {};
    assert.equal(settings.sandboxNoticeShown === true, withoutSandbox, "and it is recorded exactly then");
    assert.ok(await health(), "the server answers meanwhile");
    app.child.kill("SIGTERM");
    // An app with an inspector session waits for it to close before it exits.
    app.socket.close();
    const quit = await Promise.race([app.closed, sleep(20_000, "still running")]);
    assert.notEqual(quit, "still running", "the app quits meanwhile");
  } catch (error) {
    console.error(app.output());
    throw error;
  } finally {
    app.child.kill("SIGKILL");
  }
  let restricted = "not set";
  try {
    restricted = readFileSync("/proc/sys/kernel/apparmor_restrict_unprivileged_userns", "utf8").trim();
  } catch {
    // No AppArmor restriction on this system.
  }
  const namespaces = spawnSync("unshare", ["-Ur", "true"]).status === 0 ? "work" : "are blocked";
  const sandbox = withoutSandbox ? "off (its launcher added --no-sandbox)" : "on";
  const notice = withoutSandbox
    ? "opened and was recorded, and the app answered and quit while it was open"
    : "did not open";
  const finding =
    `The AppImage started with Chromium's sandbox ${sandbox}. Unprivileged user namespaces ${namespaces} here ` +
    `(kernel.apparmor_restrict_unprivileged_userns: ${restricted}). The notice about the sandbox ${notice}.`;
  console.log(`[install] ${finding}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${finding}\n\n`);
}

async function linux() {
  if (process.argv.includes("--appimage")) {
    smoke(installer("AppImage"));
    return updateAppImage();
  }
  const deb = installer("deb");
  const name = run("dpkg-deb", ["--field", deb, "Package"]);
  run("sudo", ["DEBIAN_FRONTEND=noninteractive", "apt-get", "install", "-y", deb], { stdio: "inherit" });
  const program = "/opt/Marinara Engine/marinara-engine";
  assert.ok(existsSync("/usr/share/applications/marinara-engine.desktop"), "the deb adds the menu entry");
  const summary = run("dpkg-query", ["--show", "--showformat=${binary:Synopsis}", name]);
  assert.equal(summary, description, "the package's summary");
  const sandboxHelper = (lstatSync(join(dirname(program), "chrome-sandbox")).mode & 0o7777).toString(8);
  const profile = existsSync("/etc/apparmor.d/marinara-engine") ? "installed" : "not installed";
  console.log(`[install] Installed ${name}: AppArmor profile ${profile}, chrome-sandbox mode ${sandboxHelper}`);
  smoke(program);
  run("sudo", ["DEBIAN_FRONTEND=noninteractive", "apt-get", "remove", "-y", name], { stdio: "inherit" });
  assert.ok(!existsSync(program), "apt removed the program");
  await startAppImage(installer("AppImage"));
}

try {
  // The update files beside the installers name them with their size and hash.
  run(process.execPath, [join(desktop, "update-file.mjs"), folder, "--check"], { stdio: "inherit" });
  if (process.platform === "win32") await windows();
  else if (process.platform === "darwin") await macos();
  else await linux();
  console.log("[install] Install smoke passed.");
} finally {
  rmSync(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
