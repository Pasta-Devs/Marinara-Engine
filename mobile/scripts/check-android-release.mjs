// @ts-check
// Whether anything in the Android app's release build can start the Engine's core or its loopback server (#11270).
// Until the screen that offers the Engine on this phone exists, only a debug build may (android/app/src/debug/). The
// workflow runs it on both builds:
//   node mobile/scripts/check-android-release.mjs <debug.apk> <release.apk>
// It reads who calls whom out of each APK's bytecode with the Android SDK's dexdump (ANDROID_HOME, or Android Studio's
// default folder; the newest build-tools). The gates below are the only ways in, each with the callers it may have. The
// debug build must show the call that opens the first ones, so a gate that was renamed fails the check rather than
// passing it unseen. It also looks for what belongs to the debug entry alone.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";

const APP = "net.marinaraengine.app.";
/**
 * Each gate, and the only classes whose code may call it: in the debug build, and in the release build.
 * @type {Record<string, { debug: string[], release: string[] }>}
 */
const GATES = {
  "MainActivity.startCore": { debug: ["CoreEntry"], release: [] },
  "MainActivity.openInterface": { debug: ["CoreEntry"], release: [] },
  "HostPlugin.openInterface": { debug: ["MainActivity"], release: ["MainActivity"] },
  "CoreView.<init>": { debug: ["MainActivity"], release: ["MainActivity"] },
  // The debug build's driver reads the open server's address.
  "InterfaceServer.open": { debug: ["HostPlugin", "CoreDriver"], release: ["HostPlugin"] },
  "InterfaceServer.<init>": { debug: ["InterfaceServer"], release: ["InterfaceServer"] },
};
/** Text of the debug entry and its driver. */
const DEBUG_TEXT = ["net.marinaraengine.app.core-driver", "coreFloor", "MarinaraCoreEntry"];
const DEBUG_FILE = "assets/core/check.html";

const [debugApk, releaseApk] = process.argv.slice(2);
if (!debugApk || !releaseApk) throw new Error("Usage: check-android-release.mjs <debug.apk> <release.apk>");

const sdk = [process.env.ANDROID_HOME, join(homedir(), "Library/Android/sdk"), join(homedir(), "Android/Sdk")].find(
  (folder) => folder && existsSync(join(folder, "build-tools")),
);
if (!sdk) throw new Error("The Android SDK was not found. Set ANDROID_HOME to its folder.");
const tools = readdirSync(join(sdk, "build-tools")).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
const dexdump = join(sdk, "build-tools", String(tools.at(-1)), "dexdump");

/** The gates' callers, the methods the app's code defines, and which debug texts its code loads. @param {string} apk */
async function read(apk) {
  /** @type {Map<string, Set<string>>} */
  const callers = new Map(Object.keys(GATES).map((gate) => [gate, new Set()]));
  const defined = new Set();
  const texts = new Set();
  const dump = spawn(dexdump, ["-d", apk], { stdio: ["ignore", "pipe", "ignore"] });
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

/** The class of a caller, its lambdas and inner classes counted as its own. @param {string} method */
const classOf = (method) => (method.split(".")[0] ?? "").split("$")[0] ?? "";

const problems = [];
const debug = await read(debugApk);
const release = await read(releaseApk);
for (const [gate, allowed] of Object.entries(GATES)) {
  for (const [name, build, classes] of /** @type {const} */ ([
    ["debug", debug, allowed.debug],
    ["release", release, allowed.release],
  ])) {
    const found = [...(build.callers.get(gate) ?? [])];
    console.log(`[release-check] ${name}: ${gate} is called by ${found.join(", ") || "nothing"}`);
    if (!build.defined.has(gate)) problems.push(`the ${name} build has no ${gate}: this check would prove nothing`);
    const others = found.filter((caller) => !classes.includes(classOf(caller)));
    if (others.length) problems.push(`the ${name} build calls ${gate} from ${others.join(", ")}`);
    for (const wanted of classes) {
      if (!found.some((caller) => classOf(caller) === wanted)) {
        problems.push(`the ${name} build does not call ${gate} from ${wanted}, as this check expects`);
      }
    }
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

// Last, both builds must carry their third-party notices (mobile/build-notices.mjs), with an entry for Capacitor, for the
// libraries the app links and for every package that the core's bundle in the APK holds.
const NOTICES = "assets/public/third-party-notices.txt";
const CORE_MODULES = "assets/core/web-core/modules.json";
for (const [name, apk, { files }] of /** @type {const} */ ([
  ["debug", debugApk, debug],
  ["release", releaseApk, release],
])) {
  const missing = [NOTICES, CORE_MODULES].filter((file) => !files.has(file));
  if (missing.length) {
    problems.push(`the ${name} build lacks ${missing.join(" and ")}`);
    continue;
  }
  const readFile = (/** @type {string} */ file) => execFileSync("unzip", ["-p", apk, file], { maxBuffer: 1 << 26 });
  // An entry's first line, under a line of 72 "=", is its name and version.
  const notices = readFile(NOTICES).toString();
  const entries = [...notices.matchAll(/^={72}\n(.+)$/gmu)].map(([, heading]) => String(heading));
  /** @type {string[]} */
  const held = JSON.parse(readFile(CORE_MODULES).toString());
  const inCore = held.flatMap((file) => /.*node_modules\/((?:@[^/]+\/)?[^/]+)\//u.exec(file)?.[1] ?? []);
  if (!inCore.length)
    problems.push(`the ${name} build's ${CORE_MODULES} names no package: this check would prove nothing`);
  const wanted = new Set(["@capacitor/android", "Android libraries", ...inCore]);
  const without = [...wanted].filter((one) => !entries.some((entry) => entry.startsWith(`${one} `)));
  if (without.length) problems.push(`the ${name} build's third-party notices have no entry for ${without.join(", ")}`);
  console.log(`[release-check] ${name}: ${entries.length} third-party notices`);
}

for (const problem of problems) console.error(`::error::${problem}`);
if (problems.length) process.exit(1);
console.log("[release-check] nothing in the release build starts the core or its server");
