// @ts-check
// Whether the connect screen's own plugin call is the one way in which the Android app's release build starts the
// Engine's core and its loopback server (#11270). A debug build has one more, for the checks (android/app/src/debug/).
// The workflow runs it on both builds:
//   node mobile/scripts/check-android-release.mjs <debug.apk> <release.apk>
// It reads who calls whom out of each APK's bytecode with the Android SDK's dexdump (ANDROID_HOME, or Android Studio's
// default folder; the newest build-tools). The gates below are the steps from that call to the core, the server and the
// interface, each with the methods that may call it: exactly those, so a second caller fails the check, and so does a
// gate that was renamed. The first gate has no caller in the code: Capacitor calls a @PluginMethod by its name, for a
// message from the app's own origin's main frame. The check also looks for what belongs to the debug entry alone, and
// both builds must ask Android for exactly the permissions below, also those that a library's manifest adds (aapt2).
import { execFileSync, spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";

const APP = "net.marinaraengine.app.";
/** The connect screen's plugin call. */
const PLUGIN_CALL = "HostPlugin.startOnPhone";
/**
 * Each gate and the only methods that may call it, their lambdas included: in the release build, and those that a debug
 * build has besides.
 * @type {Record<string, { callers: string[], debug?: string[] }>}
 */
const GATES = {
  [PLUGIN_CALL]: { callers: [] },
  "MainActivity.startCore": { callers: [PLUGIN_CALL], debug: ["CoreEntry.start", "CoreEntry.onIntent"] },
  "HostPlugin.openOnPhone": { callers: [PLUGIN_CALL] },
  "MainActivity.openInterface": { callers: ["HostPlugin.openOnPhone"], debug: ["CoreEntry.open"] },
  "HostPlugin.openInterface": { callers: ["MainActivity.openInterface"] },
  "CoreView.<init>": { callers: ["MainActivity.startCore"] },
  // The debug build's driver reads the open server's address.
  "InterfaceServer.open": { callers: ["HostPlugin.openInterface"], debug: ["CoreDriver.state"] },
  "InterfaceServer.<init>": { callers: ["InterfaceServer.open"] },
  // The core's sockets: the server comes and goes with the core's web view, and the secret that lets a socket in goes
  // to the files' channel alone. The debug build's driver asks for a new secret to end the sockets there are, on its own
  // command and as it stops the core in the middle of a request.
  "CoreView.openSockets": { callers: ["CoreView.<init>"] },
  "CoreSockets.<init>": { callers: ["CoreView.openSockets"] },
  "CoreSockets.invite": { callers: ["CoreView.invite"] },
  "CoreView.invite": { callers: ["CoreView.lambda"], debug: ["CoreDriver.serve", "CoreDriver.request"] },
};
/** What aapt2 says of each permission, the AndroidX library's own for the app's broadcasts last. */
const PERMISSIONS = [
  "name='android.permission.INTERNET'",
  "name='android.permission.ACCESS_NETWORK_STATE'",
  "name='android.permission.ACCESS_LOCAL_NETWORK'",
  "name='android.permission.CAMERA'",
  "name='android.permission.RECORD_AUDIO'",
  "name='android.permission.MODIFY_AUDIO_SETTINGS'",
  "name='android.permission.WRITE_EXTERNAL_STORAGE' maxSdkVersion='28'",
  "name='android.permission.FOREGROUND_SERVICE'",
  "name='android.permission.FOREGROUND_SERVICE_DATA_SYNC'",
  "name='android.permission.WAKE_LOCK'",
  "name='android.permission.POST_NOTIFICATIONS'",
  "name='net.marinaraengine.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'",
];
/** Text of the debug entry and its driver. */
const DEBUG_TEXT = ["net.marinaraengine.app.core-driver", "coreFloor", "MarinaraCoreEntry", "debug.marinara.sockets"];
const DEBUG_FILE = "assets/core/check.html";

const [debugApk, releaseApk] = process.argv.slice(2);
if (!debugApk || !releaseApk) throw new Error("Usage: check-android-release.mjs <debug.apk> <release.apk>");

const sdk = [process.env.ANDROID_HOME, join(homedir(), "Library/Android/sdk"), join(homedir(), "Android/Sdk")].find(
  (folder) => folder && existsSync(join(folder, "build-tools")),
);
if (!sdk) throw new Error("The Android SDK was not found. Set ANDROID_HOME to its folder.");
const tools = readdirSync(join(sdk, "build-tools")).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
const tool = (/** @type {string} */ name) => join(sdk, "build-tools", String(tools.at(-1)), name);

/** The gates' callers, the methods the app's code defines, and which debug texts its code loads. @param {string} apk */
async function read(apk) {
  /** @type {Map<string, Set<string>>} */
  const callers = new Map(Object.keys(GATES).map((gate) => [gate, new Set()]));
  const defined = new Set();
  const texts = new Set();
  const dump = spawn(tool("dexdump"), ["-d", apk], { stdio: ["ignore", "pipe", "ignore"] });
  const left = new Promise((done) => dump.on("close", done));
  let method = "";
  for await (const line of createInterface({ input: dump.stdout })) {
    const starts = /\|\[[0-9a-f]+\] (\S+?):\(/u.exec(line);
    if (starts?.[1]) {
      method = starts[1].startsWith(APP) ? starts[1].slice(APP.length) : starts[1];
      defined.add(method);
      continue;
    }
    // A call, a method handle (invoke-custom, const-method-handle) or any other mention of the method.
    const names = /Lnet\/marinaraengine\/app\/(\w+);\.(<init>|\w+):\(/u.exec(line);
    if (names) callers.get(`${names[1]}.${names[2]}`)?.add(method);
    for (const text of DEBUG_TEXT) if (line.includes(`"${text}"`)) texts.add(text);
  }
  const code = await left;
  if (code !== 0) throw new Error(`dexdump failed on ${apk} (${code})`);
  const files = execFileSync("unzip", ["-Z1", apk], { maxBuffer: 1 << 26 })
    .toString()
    .split("\n");
  return { callers, defined, texts, files: new Set(files) };
}

/** The method whose code a caller is: javac names a lambda after it, and D8 a method reference after its class. @param {string} method */
const methodOf = (method) =>
  method.replace(/\.lambda\$(\w+)\$\d+$/u, ".$1").replace(/\$\$ExternalSyntheticLambda\d+\.\w+$/u, ".lambda");

const problems = [];
const debug = await read(debugApk);
const release = await read(releaseApk);
for (const [gate, allowed] of Object.entries(GATES)) {
  for (const [name, build, callers] of /** @type {const} */ ([
    ["debug", debug, [...allowed.callers, ...(allowed.debug ?? [])]],
    ["release", release, allowed.callers],
  ])) {
    const found = [...new Set([...(build.callers.get(gate) ?? [])].map(methodOf))];
    console.log(`[release-check] ${name}: ${gate} is called by ${found.join(", ") || "nothing"}`);
    if (!build.defined.has(gate)) problems.push(`the ${name} build has no ${gate}: this check would prove nothing`);
    const others = found.filter((caller) => !callers.includes(caller));
    if (others.length) problems.push(`the ${name} build calls ${gate} from ${others.join(", ")}`);
    const missing = callers.filter((caller) => !found.includes(caller));
    if (missing.length) problems.push(`the ${name} build does not call ${gate} from ${missing.join(", ")}`);
  }
}
for (const text of DEBUG_TEXT) {
  if (!debug.texts.has(text)) problems.push(`the debug build lacks "${text}": this check would prove nothing`);
  if (release.texts.has(text)) problems.push(`the release build holds "${text}"`);
}
if (!debug.files.has(DEBUG_FILE)) problems.push(`the debug build lacks ${DEBUG_FILE}`);
if (release.files.has(DEBUG_FILE)) problems.push(`the release build holds ${DEBUG_FILE}`);
for (const file of ["assets/core/web-core/core-entry.js", "assets/client/index.html", "assets/client-headers.json"]) {
  if (!release.files.has(file)) problems.push(`the release build lacks ${file}`);
}

for (const [name, apk] of /** @type {const} */ ([
  ["debug", debugApk],
  ["release", releaseApk],
])) {
  const dump = execFileSync(tool("aapt2"), ["dump", "permissions", apk]).toString();
  const held = [...dump.matchAll(/^uses-permission\S*: (.+)$/gmu)].map(([, permission]) => String(permission));
  console.log(`[release-check] ${name}: ${held.length} permissions`);
  const others = held.filter((permission) => !PERMISSIONS.includes(permission));
  if (others.length) problems.push(`the ${name} build asks for ${others.join(", ")}`);
  const missing = PERMISSIONS.filter((permission) => !held.includes(permission));
  if (missing.length) problems.push(`the ${name} build does not ask for ${missing.join(", ")}`);
}

// Last, both builds must carry their third-party notices (mobile/build-notices.mjs), with an entry for Capacitor, for the
// libraries the app links and for every package that the core, the interface or the connect screen in the APK holds.
const NOTICES = "assets/public/third-party-notices.txt";
/** What each bundle is made of: the files of a package by their path in node_modules, or the package's folder. */
const MODULES = [
  "assets/core/web-core/modules.json",
  "assets/client-modules.json",
  "assets/public/qr-decoder-modules.json",
];
for (const [name, apk, { files }] of /** @type {const} */ ([
  ["debug", debugApk, debug],
  ["release", releaseApk, release],
])) {
  const missing = [NOTICES, ...MODULES].filter((file) => !files.has(file));
  if (missing.length) {
    problems.push(`the ${name} build lacks ${missing.join(" and ")}`);
    continue;
  }
  const readFile = (/** @type {string} */ file) => execFileSync("unzip", ["-p", apk, file], { maxBuffer: 1 << 26 });
  // An entry's first line, under a line of 72 "=", is its name and version.
  const notices = readFile(NOTICES).toString();
  const entries = [...notices.matchAll(/^={72}\n(.+)$/gmu)].map(([, heading]) => String(heading));
  const wanted = new Set(["@capacitor/android", "Android libraries"]);
  for (const list of MODULES) {
    /** @type {string[]} */
    const held = JSON.parse(readFile(list).toString());
    const packages = held.flatMap((file) => /.*node_modules\/((?:@[^/]+\/)?[^/]+)/u.exec(file)?.[1] ?? []);
    if (!packages.length) problems.push(`the ${name} build's ${list} names no package: this check would prove nothing`);
    for (const one of packages) wanted.add(one);
  }
  const without = [...wanted].filter((one) => !entries.some((entry) => entry.startsWith(`${one} `)));
  if (without.length) problems.push(`the ${name} build's third-party notices have no entry for ${without.join(", ")}`);
  console.log(`[release-check] ${name}: ${entries.length} third-party notices`);
}

for (const problem of problems) console.error(`::error::${problem}`);
if (problems.length) process.exit(1);
console.log(`[release-check] in the release build ${PLUGIN_CALL}() alone starts the core and its server`);
