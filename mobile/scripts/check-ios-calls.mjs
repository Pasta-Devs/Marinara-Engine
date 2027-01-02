// @ts-check
// Whether the connect screen's own plugin call is the one way in which the iPhone app's release build starts the
// Engine's core (#11270), as check-android-release.mjs asks of the Android app. A debug build has more, for the checks
// (DebugDriver.swift, CoreDriver.swift). check-ios-release.sh runs it on two builds for the simulator:
//   node mobile/scripts/check-ios-calls.mjs <debug App.app> <release App.app>
// It reads who calls whom out of each build's machine code with Xcode's otool and swift-demangle. The gates below are
// the steps from that call to the core's page, each with the functions that may call it: exactly those, so a second
// caller fails the check, and so does a gate that was renamed. The first gate has no caller in the code: Capacitor calls
// a plugin's method by its name, for a message from the app's own origin's main frame. A call through a pointer, such as
// a stored closure, has no name in the code and is not seen here; a build for the App Store has no names at all, so the
// same sources are read as the release build for the simulator.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

const PLUGIN_CALL = "HostPlugin.startOnPhone(_:)";
const OPEN = "MainViewController.startOnPhone(_:)";
const START = "MainViewController.start(_:)";
const ENGINE = "LocalEngine.init(files:plugins:note:)";
/**
 * Each gate and the only functions that may call it, their closures included: in the release build, and those that a
 * debug build has besides. The compiler may put a function's code in its caller (START's), whose name then stands for it.
 * @type {Record<string, { callers: string[], debug?: string[], mayVanish?: boolean }>}
 */
const GATES = {
  [PLUGIN_CALL]: { callers: [] },
  [OPEN]: { callers: [PLUGIN_CALL] },
  [START]: { callers: [OPEN], debug: ["MainViewController.openThisPhone(_:)"], mayVanish: true },
  [ENGINE]: { callers: [OPEN], debug: ["DebugDriver.handle(_:_:_:main:_:)"] },
  "LocalEngine.start()": { callers: [OPEN, START, "LocalEngine.restart(_:)"] },
  "CorePage.init(folder:plugins:note:)": { callers: [ENGINE], debug: ["CoreDriver.answer(_:_:_:_:)"] },
  "CorePage.load()": {
    callers: ["LocalEngine.start()", "CorePage.webViewWebContentProcessDidTerminate(_:)"],
    debug: ["CoreDriver.answer(_:_:_:_:)"],
  },
};

const [debugApp, releaseApp] = process.argv.slice(2);
if (!debugApp || !releaseApp) throw new Error("Usage: check-ios-calls.mjs <debug App.app> <release App.app>");

/** A function by its type and name, without the compiler's words for a copy of it. @param {string} text */
const named = (text) => /([\w.]+\([^()]*\))$/u.exec(text.replace(".__allocating_init(", ".init("))?.[1] ?? text;

/** The gates' callers, and the functions the app's code defines. @param {string} app */
function read(app) {
  // Xcode puts a debug build's code in a library beside the executable.
  const library = join(app, "App.debug.dylib");
  const code = existsSync(library) ? library : join(app, "App");
  const options = { maxBuffer: 1 << 30 };
  const lines = execFileSync("xcrun", ["swift-demangle", "-simplified"], {
    ...options,
    input: execFileSync("xcrun", ["otool", "-arch", "arm64", "-tV", code], options),
  })
    .toString()
    .split("\n");
  /** @type {Map<string, Set<string>>} */
  const callers = new Map(Object.keys(GATES).map((gate) => [gate, new Set()]));
  const defined = new Set();
  let within = "";
  for (const line of lines) {
    const call = /^[0-9a-f]+\t(?:b|bl)\t(.+)$/u.exec(line);
    // "closure #1 in HostPlugin.startOnPhone(_:)": code of the function after the last "in".
    if (call?.[1] && !call[1].includes(" in ")) callers.get(named(call[1]))?.add(within);
    else if (/^\S.*:$/u.test(line) && !/^[0-9a-f]+\t/u.test(line)) {
      within = named(line.slice(0, -1));
      if (!line.includes(" in ")) defined.add(within);
    }
  }
  return { callers, defined };
}

const problems = [];
const [debug, release] = [read(debugApp), read(releaseApp)];
for (const [gate, { callers, debug: besides = [], mayVanish }] of Object.entries(GATES)) {
  for (const [name, build, allowed, needed] of /** @type {const} */ ([
    ["debug", debug, [...callers, ...besides], besides],
    ["release", release, callers, []],
  ])) {
    const found = [...(build.callers.get(gate) ?? [])].filter((caller) => caller !== gate);
    console.log(`[release-check] ${name}: ${gate} is called by ${found.join(", ") || "nothing"}`);
    if (!build.defined.has(gate) && !(mayVanish && name === "release")) {
      problems.push(`the ${name} build has no ${gate}: this check would prove nothing`);
    }
    const others = found.filter((caller) => !allowed.includes(caller));
    if (others.length) problems.push(`the ${name} build calls ${gate} from ${others.join(", ")}`);
    const missing = needed.filter((caller) => !found.includes(caller));
    if (missing.length) problems.push(`the ${name} build does not call ${gate} from ${missing.join(", ")}`);
    if (callers.length && build.defined.has(gate) && !callers.some((caller) => found.includes(caller))) {
      problems.push(`the ${name} build calls ${gate} from none of ${callers.join(", ")}`);
    }
  }
}

for (const problem of problems) console.error(`::error::${problem}`);
if (problems.length) process.exit(1);
console.log(`[release-check] in the release build ${PLUGIN_CALL} alone leads to the core's page`);
