/* global console, process */
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  DESKTOP_CLIENT_BUILD_HEAP_TARGET_MB,
  resolveClientBuildHeapMb,
  resolveClientTypeCheck,
  resolveDesktopClientBuildHeapMb,
  typeCheckHeapHint,
} from "./build-heap.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PACKAGE_ROOT = resolve(__dirname, "..");
// On x86_64 Android (Chromebooks, BlueStacks), Vite's bundler and Tailwind run as WebAssembly, which reaches only files
// under the folder its process starts in (Android apps can't open "/"). The client's dependencies sit in the
// workspace's .pnpm folder, outside the package, so the build runs from the workspace root there.
const BUILD_CWD =
  process.platform === "android" && process.arch === "x64" ? resolve(PACKAGE_ROOT, "../..") : PACKAGE_ROOT;
const packageRequire = createRequire(resolve(PACKAGE_ROOT, "package.json"));
const TSC_CLI = packageRequire.resolve("typescript/bin/tsc");
const VITE_CLI = resolve(dirname(packageRequire.resolve("vite/package.json")), "bin/vite.js");
const LOW_MEMORY_BUILD = process.platform === "android" || process.env.MARINARA_LOW_MEMORY_BUILD === "1";
const BUILD_HEAP_MB = LOW_MEMORY_BUILD
  ? resolveClientBuildHeapMb({ lowMemory: true })
  : resolveDesktopClientBuildHeapMb({ targetMb: DESKTOP_CLIENT_BUILD_HEAP_TARGET_MB });
// Marks the children as started by this script, so vite.config.ts does not hand them back here.
const BUILD_ENV = { MARINARA_CLIENT_BUILD_SCRIPT: "1" };
if (BUILD_HEAP_MB) {
  // The last --max-old-space-size wins; only this build's children get it, not the running server.
  BUILD_ENV.NODE_OPTIONS = `${process.env.NODE_OPTIONS ?? ""} --max-old-space-size=${BUILD_HEAP_MB}`.trim();
  console.log(`[build] Client build heap limit: ${BUILD_HEAP_MB} MiB.`);
}

function run(script, args, options = {}) {
  const result = spawnSync(process.execPath, [script, ...args], {
    cwd: BUILD_CWD,
    env: { ...process.env, ...BUILD_ENV, ...options.env },
    stdio: "inherit",
  });
  if (result.status !== 0) {
    // The heap a user set in NODE_OPTIONS is kept, so say when it is too small for the type-check.
    const hint = script === TSC_CLI ? typeCheckHeapHint(result) : null;
    if (hint) console.error(hint);
    process.exit(result.status ?? 1);
  }
}

if (LOW_MEMORY_BUILD) {
  console.log("[build] Android/low-memory client build: skipping tsc and PWA generation.");
  run(VITE_CLI, ["build", PACKAGE_ROOT], { env: { SKIP_PWA: "1" } });
} else {
  const { typeCheck, memoryMb } = resolveClientTypeCheck();
  if (typeCheck) {
    run(TSC_CLI, ["-b"]);
  } else if (process.env.MARINARA_CLIENT_TYPECHECK === "0") {
    console.log("[build] Skipping the client type-check: MARINARA_CLIENT_TYPECHECK=0.");
  } else {
    console.log(
      `[build] Skipping the client type-check: it needs about 3.5 GiB of memory and this computer has ` +
        `${(memoryMb / 1024).toFixed(1)} GiB. The app is built the same way without it. ` +
        "Set MARINARA_CLIENT_TYPECHECK=1 to run it anyway.",
    );
  }
  run(VITE_CLI, ["build", PACKAGE_ROOT]);
}

run(resolve(__dirname, "build-multiplayer-guest.mjs"), []);
