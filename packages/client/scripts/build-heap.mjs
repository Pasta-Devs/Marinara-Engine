/* global process, URL */
import { spawnSync } from "node:child_process";
import { totalmem } from "node:os";
import { fileURLToPath } from "node:url";
import { getHeapStatistics } from "node:v8";

// The client build needs about 1.2 GiB of Node.js heap: it runs out of memory at 1024 and
// 1152 MiB and passes at 1280 MiB. Give it 1536 MiB when half the device's memory allows,
// and never less than the 1280 MiB it needs.
const BUILD_HEAP_TARGET_MB = 1536;
const BUILD_HEAP_FLOOR_MB = 1280;

/**
 * The heap (MiB) a low-memory (Termux) client build runs with, or null to keep the inherited
 * limit. Termux starts the server with a smaller heap that every child inherits, including the
 * in-app updater's build, so the build sets its own. A heap the user set in NODE_OPTIONS wins:
 * start-termux.sh marks it with MARINARA_EXPLICIT_NODE_HEAP. Older launchers do not.
 */
export function resolveClientBuildHeapMb({ lowMemory, env = process.env, totalMemoryBytes = totalmem() }) {
  if (!lowMemory || env.MARINARA_EXPLICIT_NODE_HEAP === "1") return null;
  const deviceCapMb = Math.floor(totalMemoryBytes / 1024 / 1024 / 2 / 128) * 128;
  return Math.min(BUILD_HEAP_TARGET_MB, Math.max(BUILD_HEAP_FLOOR_MB, deviceCapMb));
}

// A desktop build also type-checks the client first, which needs about 3.5 GiB of heap: it runs out
// of memory at 3072 MiB and passes at 3584 MiB. Node's default heap scales with the machine's memory:
// about 4 GiB with 16 GiB or more, but only about 2 GiB on a 7 GiB machine (the macos-15 runners),
// where the type-check runs out of memory. Give it 4096 MiB when half the device's memory allows, and
// never less than Node would have given it. The server build, which runs beside it, keeps 3072 MiB.
const DESKTOP_BUILD_HEAP_TARGET_MB = 3072;
export const DESKTOP_CLIENT_BUILD_HEAP_TARGET_MB = 4096;
const DESKTOP_TYPECHECK_HEAP_MB = 3584;
// The type-check's 3.5 GiB, the server build's tsc (about 2.5 GiB) that the launchers run beside it, and the
// system together do not fit in 8 GiB: the machine swaps for many minutes and the type-check still runs
// out of heap. Below about 12 GiB (11 GiB is what a 12 GB machine with shared graphics memory reports) a
// launcher or in-app update skips it: Vite builds the same app without it, in about 1.7 GiB.
const DESKTOP_TYPECHECK_MIN_MEMORY_MB = 11 * 1024;

/**
 * NODE_OPTIONS split into options as Node reads it: whitespace separates them, double quotes group
 * one (spaces included), and a backslash inside quotes takes the next character as it is.
 */
export function splitNodeOptions(nodeOptions) {
  const options = [];
  let current = "";
  let quoted = false;
  let started = false;
  for (let index = 0; index < nodeOptions.length; index += 1) {
    const char = nodeOptions[index];
    if (quoted && char === "\\" && index + 1 < nodeOptions.length) {
      current += nodeOptions[(index += 1)];
    } else if (char === '"') {
      quoted = !quoted;
      started = true;
    } else if (!quoted && /\s/u.test(char)) {
      if (started) options.push(current);
      current = "";
      started = false;
    } else {
      current += char;
      started = true;
    }
  }
  if (started) options.push(current);
  return options;
}

/**
 * The heap (MiB) a desktop build runs with, or null to keep the inherited limit: when Node's own
 * default is already enough, or when NODE_OPTIONS already sets a heap (the user's, which wins). The
 * server build takes the default target; the client build passes DESKTOP_CLIENT_BUILD_HEAP_TARGET_MB.
 */
export function resolveDesktopClientBuildHeapMb({
  targetMb = DESKTOP_BUILD_HEAP_TARGET_MB,
  env = process.env,
  totalMemoryBytes = totalmem(),
  constrainedMemoryBytes = process.constrainedMemory?.() ?? 0,
  defaultHeapMb = Math.floor(getHeapStatistics().heap_size_limit / 1024 / 1024),
} = {}) {
  // The flag itself, as one of the options Node reads (quoted or not; not the same words inside a
  // --require path), however its name is spelled: Node reads - and _ in option names alike. Its
  // -percentage form (Node 24+) sets the heap too.
  const options = splitNodeOptions(env.NODE_OPTIONS ?? "");
  if (options.some((option) => /^--max[-_]old[-_]space[-_]size(?:[-_]percentage)?(?:=|$)/u.test(option))) {
    return null;
  }
  // A container's memory limit, when it has one (0 or more than the machine when it has none).
  const memoryBytes =
    constrainedMemoryBytes > 0 ? Math.min(totalMemoryBytes, constrainedMemoryBytes) : totalMemoryBytes;
  const deviceCapMb = Math.floor(memoryBytes / 1024 / 1024 / 2 / 128) * 128;
  const heapMb = Math.min(targetMb, deviceCapMb);
  return heapMb > defaultHeapMb ? heapMb : null;
}

/**
 * Whether a desktop client build type-checks first. MARINARA_CLIENT_TYPECHECK=1 or 0 decides; CI and
 * `pnpm check` always type-check. Otherwise only a machine with about 12 GiB or more of memory does (a
 * container's limit counts), because the type-check alone needs about 3.5 GiB. Returns
 * { typeCheck, memoryMb } so the build can say why it skipped.
 */
export function resolveClientTypeCheck({
  env = process.env,
  totalMemoryBytes = totalmem(),
  constrainedMemoryBytes = process.constrainedMemory?.() ?? 0,
} = {}) {
  const memoryBytes =
    constrainedMemoryBytes > 0 ? Math.min(totalMemoryBytes, constrainedMemoryBytes) : totalMemoryBytes;
  const memoryMb = Math.floor(memoryBytes / 1024 / 1024);
  if (env.MARINARA_CLIENT_TYPECHECK === "1") return { typeCheck: true, memoryMb };
  if (env.MARINARA_CLIENT_TYPECHECK === "0") return { typeCheck: false, memoryMb };
  if (env.CI) return { typeCheck: true, memoryMb };
  return { typeCheck: memoryMb >= DESKTOP_TYPECHECK_MIN_MEMORY_MB, memoryMb };
}

/**
 * The line to print when the desktop type-check stopped the way V8 stops when it runs out of heap
 * (SIGABRT, or exit code 134 on Windows) under a smaller heap the user set in NODE_OPTIONS, which the
 * build keeps; otherwise null. A percentage setting wins over absolute limits in either order;
 * use V8's resolved heap for it. Otherwise Node reads the last --max-old-space-size it is given.
 */
export function typeCheckHeapHint({
  status,
  signal,
  env = process.env,
  heapLimitMb = Math.floor(getHeapStatistics().heap_size_limit / 1024 / 1024),
}) {
  if (signal !== "SIGABRT" && status !== 134) return null;
  const options = splitNodeOptions(env.NODE_OPTIONS ?? "");
  if (options.some((option) => /^--max[-_]old[-_]space[-_]size[-_]percentage(?:=|$)/u.test(option))) {
    if (!(heapLimitMb < DESKTOP_TYPECHECK_HEAP_MB)) return null;
    return `[build] The client type-check needs about 3.5 GiB of Node.js heap, but NODE_OPTIONS limits it to ${heapLimitMb} MiB with --max-old-space-size-percentage. Raise that percentage in NODE_OPTIONS, or remove it.`;
  }
  const heapOptions = options.filter((option) => /^--max[-_]old[-_]space[-_]size=/u.test(option));
  const heapMb = Number(heapOptions.at(-1)?.split("=")[1]);
  if (!(heapMb < DESKTOP_TYPECHECK_HEAP_MB)) return null;
  return `[build] The client type-check needs about 3.5 GiB of Node.js heap, but NODE_OPTIONS limits it to ${heapMb} MiB. Raise --max-old-space-size in NODE_OPTIONS to 4096 or more, or remove it.`;
}

/**
 * The v2.4.6 Termux launcher runs `vite build` directly under the server's heap, which this
 * client no longer fits in, and it keeps running after updating itself. When vite.config.ts is
 * loaded by such a build on Android, hand it to scripts/build.mjs, which sets the heap and also
 * builds the multiplayer guest bundle, and exit with its status.
 */
export function delegateDirectAndroidBuild({ platform = process.platform, env = process.env } = {}) {
  if (env.MARINARA_CLIENT_BUILD_SCRIPT === "1") return;
  if (resolveClientBuildHeapMb({ lowMemory: platform === "android", env }) === null) return;
  const result = spawnSync(process.execPath, [fileURLToPath(new URL("./build.mjs", import.meta.url))], {
    env: { ...env, MARINARA_LOW_MEMORY_BUILD: "1" },
    stdio: "inherit",
  });
  process.exit(result.status ?? 1);
}
