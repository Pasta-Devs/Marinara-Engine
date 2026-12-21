// @ts-check
// What a process that runs the server as its child does, shared by scripts/run-server.mjs (the launchers and
// `pnpm start`) and the desktop app (desktop/main.mjs): the heap size it gives the server, the environment that lets
// the server ask it for a restart, and what it does when the server runs out of memory.
import { readFileSync } from "node:fs";
import { constants, totalmem } from "node:os";
import { getHeapStatistics } from "node:v8";
import { readLauncherEnvValue } from "./read-launcher-env.mjs";

/** The server exits with this code to be started again (packages/server/src/platform/server-restart.ts). */
export const RESTART_EXIT_CODE = 75;
/** How long a stopping server gets before the supervisor kills it. */
export const STOP_TIMEOUT_MS = 10_000;

/**
 * The server's environment. The server compares MARINARA_RESTART_SUPERVISOR with its parent's PID, so start it as
 * a direct child of this process: an in-app restart then exits with RESTART_EXIT_CODE to it.
 * @param {NodeJS.ProcessEnv} [env]
 */
export function supervisedServerEnv(env = process.env) {
  return { ...env, MARINARA_RESTART_SUPERVISOR: String(process.pid) };
}

/**
 * The child's exit code, or 128 + the signal's number when a signal ended it.
 * @param {import("node:child_process").ChildProcess} proc
 * @returns {Promise<number>}
 */
export function exitCode(proc) {
  return new Promise((resolve) => {
    proc.once("error", (error) => {
      process.stderr.write(`Could not start Marinara Engine: ${error.message}\n`);
      resolve(1);
    });
    proc.once("close", (status, signal) => resolve(status ?? 128 + ((signal && constants.signals[signal]) ?? 0)));
  });
}

// Node sizes its heap from the machine's RAM, but not the same way everywhere: an 8 GB Windows laptop
// got about 2 GiB and crashed with "Reached heap limit ... JavaScript heap out of memory" (exit 134),
// while Node 24 on a 16 GiB Linux PC allows about 8 GiB. Where Node's own limit is below half of RAM,
// raise it to half, at most 4 GiB. MARINARA_NODE_HEAP_MB=<MiB>, in the environment or the .env file,
// sets it outright. An explicit --max-old-space-size anywhere (NODE_OPTIONS, these flags, the Termux
// launcher's own sizing) still wins, and Termux is left to its launcher.
const MIB = 1024 * 1024;
const HEAP_FLAG = /(?:^|\s)--max[-_]old[-_]space[-_]size(?:[=\s]|$)/u;
const AUTO_HEAP_CAP_MB = 4096;

/**
 * Whether NODE_OPTIONS or these flags already set the heap size.
 * @param {string[]} [flags]
 */
export function hasExplicitHeapFlag(flags = []) {
  // Node accepts quoted options in NODE_OPTIONS ('"--max-old-space-size=1024"'); quotes are dropped
  // before matching so a quoted limit still counts as explicit.
  return [(process.env.NODE_OPTIONS ?? "").replace(/["']/gu, ""), ...flags].some((value) => HEAP_FLAG.test(value));
}

/**
 * The heap size in MiB to give the server, or null to leave Node's own limit, which this process shares: the
 * server runs on the same binary. Says so when it sets one.
 * @param {string} envFile the .env file that may set MARINARA_NODE_HEAP_MB
 * @param {boolean} explicitHeapFlag
 * @returns {number | null}
 */
export function chooseServerHeapMb(envFile, explicitHeapFlag) {
  const heapMb = heapMbFor(envFile, explicitHeapFlag);
  if (heapMb) {
    process.stdout.write(
      `  [OK] Memory limit for the server: ${heapMb} MiB (this device has ${Math.round(totalmem() / 1024 / MIB)} GiB)\n`,
    );
  }
  return heapMb;
}

/**
 * @param {string} envFile
 * @param {boolean} explicitHeapFlag
 * @returns {number | null}
 */
function heapMbFor(envFile, explicitHeapFlag) {
  if (explicitHeapFlag) return null;
  let configured = process.env.MARINARA_NODE_HEAP_MB;
  try {
    configured ??= readLauncherEnvValue(readFileSync(envFile, "utf8"), "MARINARA_NODE_HEAP_MB") ?? undefined;
  } catch {
    // No .env yet.
  }
  const heapMb = Number(configured?.trim());
  if (Number.isSafeInteger(heapMb) && heapMb >= 256) return heapMb;
  if (process.platform === "android") return null;
  const constrained = typeof process.constrainedMemory === "function" ? process.constrainedMemory() : 0;
  const memory = constrained > 0 && constrained < totalmem() ? constrained : totalmem();
  const halfMb = Math.min(AUTO_HEAP_CAP_MB, Math.floor(memory / MIB / 2 / 256) * 256);
  return halfMb > Math.floor(getHeapStatistics().heap_size_limit / MIB) ? halfMb : null;
}

// V8 aborts with exit code 134 (SIGABRT) when the heap is full. Explain it in plain words and start the
// server again: everything saved before the crash is on disk. A server that keeps running out right
// after starting is not restarted again and again; it stops with the same advice.
const OUT_OF_MEMORY_EXIT = 134;
const OOM_RESTART_LIMIT = 3;
const OOM_RESTART_WINDOW_MS = 60 * 60 * 1000;
const OOM_MIN_UPTIME_MS = 60 * 1000;

/**
 * Decides whether an exit was an out-of-memory crash to restart from, and explains any out-of-memory exit.
 * @param {number | null} serverHeapMb what chooseServerHeapMb chose
 * @param {boolean} explicitHeapFlag
 * @returns {(code: number, startedAt: number) => boolean} true when the server should be started again
 */
export function outOfMemoryRestarts(serverHeapMb, explicitHeapFlag) {
  /** @type {number[]} */
  const restarts = [];
  return (code, startedAt) => {
    if (code !== OUT_OF_MEMORY_EXIT) return false;
    const now = Date.now();
    while (restarts.length > 0 && now - restarts[0] > OOM_RESTART_WINDOW_MS) restarts.shift();
    const soonAfterStart = now - startedAt < OOM_MIN_UPTIME_MS;
    const restart = !soonAfterStart && restarts.length < OOM_RESTART_LIMIT;
    const limit = serverHeapMb ?? Math.floor(getHeapStatistics().heap_size_limit / MIB);
    process.stderr.write(
      [
        "",
        `  [ERROR] Marinara Engine most likely ran out of memory (its limit is about ${limit} MiB) and stopped.`,
        "          Your chats are safe: everything saved before this is on disk.",
        restart
          ? "  [..] Starting the server again. Reload the page in your browser when it is back."
          : soonAfterStart
            ? "          It ran out right after starting, so it was not restarted automatically."
            : "          It ran out of memory several times this hour, so it was not restarted automatically.",
        "          To give it more room, close other heavy programs, or raise the limit:",
        explicitHeapFlag
          ? "          change --max-old-space-size=<MiB> in NODE_OPTIONS (or the Termux launcher's setting)."
          : process.env.MARINARA_NODE_HEAP_MB !== undefined
            ? "          change or remove MARINARA_NODE_HEAP_MB in your environment (it overrides .env)."
            : "          set MARINARA_NODE_HEAP_MB=<MiB> (for example 6144 on a PC with 16 GB of RAM) in .env.",
        "",
      ].join("\n"),
    );
    if (restart) restarts.push(now);
    return restart;
  };
}
