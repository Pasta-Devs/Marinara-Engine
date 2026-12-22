// @ts-check
// What Android copies off the phone, on an emulator (#11270). No npm dependencies. CI runs it
// (.github/workflows/mobile-app.yml) after scripts/perf/setup-android.sh boots the emulator.
//
//   node mobile/scripts/emulator-backup.mjs <debug apk>
//
// It installs the app anew and starts the core's check page, for which the app makes the Engine's data folder. Then it
// puts files in there and in every other place where the app could store something, and a real cookie in the web view's
// store. Then Android's own backup service makes copies through the local transport, the test transport of the emulator
// images, which keeps what it is given on the emulator and takes at most 25 MB of an app:
// 1. as a cloud backup (the transport's default): nothing of the app may be in it;
// 2. as a transfer to another phone (is_device_transfer in backup_local_transport_parameters): all of
//    files/engine/data, the key file included, and nothing else;
// 3. the app is removed and installed again, as on a new phone, and the transfer restored: the data folder's files are
//    back with the same bytes, and nothing else is.
// It needs Android 12 or later, since before that the transport cannot say that a copy is a transfer, and a web view new
// enough for the core, which the emulator image of Android 12 lacks. It uses `su`, which Google's emulator images without
// the Play Store have, to read the transport's folder.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

const PACKAGE = "net.marinaraengine.app";
const ACTIVITY = `${PACKAGE}/.MainActivity`;
const ADB = process.env.ADB ?? "adb";
const DEVTOOLS_PORT = 9351;
const DATA = "files/engine/data";
const COOKIE = "qc_backup_cookie";
/** The setting the local transport reads its parameters from. */
const PARAMETERS = "backup_local_transport_parameters";
/** Files the check adds to the data folder. */
const IN_DATA = [
  `${DATA}/.encryption-key`,
  `${DATA}/storage/manifest.json`,
  `${DATA}/storage/tables/characters/a name with spaces.json`,
];
/** Files the check adds beside it. The web view makes its own there too, its cookies among them. */
const BESIDE = [
  "files/engine/writing/part",
  "files/engine/beside-the-data",
  "files/other",
  "databases/http_auth.db",
  "shared_prefs/host.xml",
  "app_webview/Default/Local Storage/qc",
  "app_other/qc",
  "no_backup/qc",
  "cache/qc",
];

const [apk] = process.argv.slice(2);
if (!apk) throw new Error("Usage: emulator-backup.mjs <debug apk>");

/** @param {number} ms */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** @param {string[]} args @param {string} [input] */
const adb = (args, input) => execFileSync(ADB, args, { encoding: "utf8", timeout: 180_000, maxBuffer: 256e6, input });
/** @param {string[]} args */
const shell = (...args) => adb(["shell", ...args]).trim();
/** A script as the app, in its own folder (/data/data/<app>). @param {string} script */
const asApp = (script) => adb(["shell", "run-as", PACKAGE, "sh"], script);
const say = (/** @type {string} */ text) => console.log(`[backup] ${text}`);

/** @template T @param {string} what @param {() => T | Promise<T>} test @returns {Promise<NonNullable<T>>} */
async function waitFor(what, test, timeoutMs = 90_000) {
  const end = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < end) {
    try {
      const value = await test();
      if (value) return /** @type {NonNullable<T>} */ (value);
    } catch (error) {
      lastError = error;
    }
    await sleep(500);
  }
  throw new Error(`Timed out waiting for ${what}${lastError instanceof Error ? ` (${lastError.message})` : ""}`);
}

/** Every file in the app's folder with its SHA-256. @returns {Map<string, string>} */
function filesOfTheApp() {
  const lines = asApp("find . -type f -exec sha256sum {} +").split("\n").filter(Boolean);
  return new Map(lines.map((line) => [line.slice(66).replace(/^\.\//, ""), line.slice(0, 64)]));
}

/** Runs an expression in the connect screen, through Chrome DevTools. @param {string} expression */
async function inConnectScreen(expression) {
  const pid = await waitFor("the app's process", () => shell("pidof", PACKAGE));
  adb(["forward", `tcp:${DEVTOOLS_PORT}`, `localabstract:webview_devtools_remote_${pid}`]);
  const page = await waitFor("the connect screen", async () => {
    const pages = await (await fetch(`http://127.0.0.1:${DEVTOOLS_PORT}/json`)).json();
    return pages.find((/** @type {{ url: string }} */ { url }) => url.startsWith("https://localhost/"));
  });
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  const answer = await new Promise((resolve, reject) => {
    socket.onerror = reject;
    socket.onopen = () => socket.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression } }));
    socket.onmessage = (event) => resolve(JSON.parse(String(event.data)).result.result.value);
  });
  socket.close();
  adb(["forward", "--remove", `tcp:${DEVTOOLS_PORT}`]);
  return answer;
}

/** The archive the transport keeps of the app, or "" when it has none. */
const archive = () => shell(`su 0 find /data/data/com.android.localtransport -type f -path '*/_full/${PACKAGE}'`);

/**
 * A backup of the app through the emptied local transport. Answers Android's result, and the files and folders that
 * left, by their place in the app's folder; null when nothing left.
 * @param {string} transport @param {string} parameters
 */
async function backUp(transport, parameters) {
  shell("settings", "put", "secure", PARAMETERS, parameters);
  // The transport hears of the setting from an observer, a moment later.
  await sleep(2_000);
  shell("bmgr", "init", transport);
  assert.equal(archive(), "", "the transport starts empty");
  const answer = shell("bmgr", "backupnow", PACKAGE);
  const result = new RegExp(`Package ${PACKAGE} with result: (.*)`).exec(answer)?.[1]?.trim() ?? answer;
  const kept = archive();
  if (!kept) return { result, left: null };
  const tar = execFileSync(ADB, ["exec-out", "su", "0", "cat", kept], { maxBuffer: 256e6, timeout: 120_000 });
  const names = execFileSync("tar", ["-tf", "-"], { input: tar, encoding: "utf8" });
  // Android's archive: apps/<app>/<place>/<path>, "f" for files/ and "r", "db", "sp" and more for the other places,
  // which keep their letters here. _manifest holds the app's name, version and certificate, none of its data.
  const left = names
    .split("\n")
    .filter((name) => name && name !== `apps/${PACKAGE}/_manifest`)
    .map((name) => name.replace(`apps/${PACKAGE}/f/`, "files/"));
  return { result, left: left.sort() };
}

say(`Android ${shell("getprop", "ro.build.version.release")}; installing ${apk}`);
try {
  shell("pm", "uninstall", PACKAGE);
} catch {
  // It was not installed.
}
adb(["install", apk]);
shell("am", "start", "-W", "-n", ACTIVITY, "--es", "core", "check");
await waitFor("the app's data folder", () => asApp(`ls -d ${DATA}`));
await inConnectScreen(`document.cookie = "${COOKIE}=1; max-age=86400; path=/; secure"`);
// Home: the app writes the web view's cookies to disk when it is paused. Then its process ends, as in the background.
shell("input", "keyevent", "KEYCODE_HOME");
const cookies = await waitFor("the web view's cookie on disk", () =>
  asApp(`grep -rl ${COOKIE} app_webview || true`).trim(),
);
await waitFor("the app's process to end", () => {
  shell("am", "kill", PACKAGE);
  return shell(`pidof ${PACKAGE} || true`) === "";
});
const added = [...IN_DATA, ...BESIDE];
asApp(added.map((file) => `mkdir -p "$(dirname '${file}')" && echo '${file}' > '${file}'\n`).join(""));

const before = filesOfTheApp();
for (const file of [...added, ...cookies.split("\n")]) assert.ok(before.has(file), `the app has ${file}`);
const data = [...before.keys()].filter((file) => file.startsWith(`${DATA}/`));
const rest = [...before.keys()].filter((file) => !file.startsWith(`${DATA}/`));
/** The data folder and all in it, folders too, as the archive has them. */
const all = asApp(`find ${DATA}`).trim().split("\n").sort();
say(`the app has ${data.length} files in ${DATA} and ${rest.length} beside it; the cookie is in ${cookies}`);

const transports = shell("bmgr", "list", "transports");
const chosen = /\* (\S+)/.exec(transports)?.[1];
const local = /(\S+LocalTransport)\b/.exec(transports)?.[1] ?? "";
assert.ok(local, `the emulator has the local transport:\n${transports}`);
const enabled = shell("bmgr", "enabled").includes("currently enabled");
shell("bmgr", "enable", "true");
shell("bmgr", "transport", local);
try {
  const cloud = await backUp(local, "is_encrypted=true");
  say(`as a cloud backup: ${cloud.left ? cloud.left.join(", ") : "nothing"} (${cloud.result})`);
  assert.equal(cloud.left, null, "nothing of the app goes to a cloud backup");
  // The transport's word for an app that has nothing to give, not for a backup that could not run.
  assert.match(cloud.result, /rejected/);

  const transfer = await backUp(local, "is_device_transfer=true");
  say(`as a transfer to another phone: ${transfer.left?.length ?? 0} files and folders (${transfer.result})`);
  assert.deepEqual(transfer.left, all, "a transfer carries the data folder and nothing else");

  shell("pm", "uninstall", PACKAGE);
  adb(["install", apk]);
  // 1: the transport's own set, where the transfer is.
  shell("bmgr", "restore", "1", PACKAGE);
  const after = filesOfTheApp();
  for (const file of data) assert.equal(after.get(file), before.get(file), `${file} arrives with the same bytes`);
  assert.deepEqual(
    rest.filter((file) => after.has(file)),
    [],
    "nothing else arrives",
  );
  say(`on a new install all ${data.length} files of the data folder arrived with the same bytes, and nothing else`);
} finally {
  shell("settings", "delete", "secure", PARAMETERS);
  if (chosen) shell("bmgr", "transport", chosen);
  shell("bmgr", "enable", String(enabled));
}
say("passed");
