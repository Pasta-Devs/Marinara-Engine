import { spawn, type ChildProcess } from "node:child_process";
import { copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { closeSync, existsSync, openSync, realpathSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { getBubblewrapRuntimeStatus } from "./bubblewrap-runtime.js";
import { ELECTRON_LOCKDOWN_SOURCE } from "./electron-node-lockdown.js";
import { MACOS_SANDBOX_MACH_SERVICES } from "./macos-sandbox-services.js";
import { nodeProgram, nodeProgramFiles, type NodeProgram } from "./process.js";
import { logger } from "../lib/logger.js";

export type PersonalExtensionSandboxBackend = "macos-seatbelt" | "linux-bubblewrap";

export type PersonalExtensionSandboxStatus =
  { available: true; backend: PersonalExtensionSandboxBackend } | { available: false; backend: null; reason: string };

export type SandboxedPersonalExtensionProcess = {
  backend: PersonalExtensionSandboxBackend;
  child: ChildProcess;
  protocol: {
    inputPath: string;
    outputPath: string;
    heartbeatPath: string;
    errorPath: string;
  };
  cleanup: () => Promise<void>;
};

const MACOS_SANDBOX_EXEC = "/usr/bin/sandbox-exec";
const RUNNER_SOURCE = fileURLToPath(new URL("../assets/personal-extension-runner.mjs", import.meta.url));

export function getPersonalExtensionSandboxStatus(): PersonalExtensionSandboxStatus {
  if (process.platform === "darwin" && existsSync(MACOS_SANDBOX_EXEC)) {
    return { available: true, backend: "macos-seatbelt" };
  }
  if (process.platform === "linux") {
    const status = getBubblewrapRuntimeStatus();
    if (status.available) return { available: true, backend: "linux-bubblewrap" };
    return { available: false, backend: null, reason: `Server extensions are disabled. ${status.reason}` };
  }
  return {
    available: false,
    backend: null,
    reason: `Server extensions are disabled because Marinara has no supported OS sandbox on ${process.platform}.`,
  };
}

function sandboxLiteral(path: string) {
  return JSON.stringify(realpathSync(path));
}

function macosProfile(
  sandboxDir: string,
  program: NodeProgram,
  writablePaths: { outputPath: string; heartbeatPath: string; errorPath: string },
) {
  const readableRoots = [
    ...nodeProgramFiles(program).files,
    sandboxDir,
    "/System",
    "/usr",
    "/bin",
    "/sbin",
    "/Library",
    "/dev",
  ]
    .filter((path) => existsSync(path))
    .map((path) => `    (subpath ${sandboxLiteral(path)})`)
    .join("\n");
  const writableFiles = Object.values(writablePaths)
    .map((path) => `    (literal ${sandboxLiteral(path)})`)
    .join("\n");
  return `(version 1)
(deny default)
(allow process-exec (literal ${sandboxLiteral(program.executable)}))
(allow process-info* (target self))
(allow signal (target self))
(allow sysctl-read)
${MACOS_SANDBOX_MACH_SERVICES}
(allow ipc-posix*)
(allow file-read-metadata)
(allow file-read*
    (literal "/")
${readableRoots})
(allow file-write*
${writableFiles}
    (literal "/dev/null"))
(deny network*)
`;
}

function linuxArgs(
  sandboxDir: string,
  program: NodeProgram,
  writablePaths: { outputPath: string; heartbeatPath: string },
) {
  const args = [
    "--die-with-parent",
    "--new-session",
    "--unshare-all",
    "--proc",
    "/proc",
    "--dev",
    "/dev",
    "--tmpfs",
    "/tmp",
  ];
  for (const path of ["/usr", "/bin", "/sbin", "/lib", "/lib64", "/etc", "/nix/store"]) {
    if (existsSync(path)) args.push("--ro-bind", path, path);
  }
  // The program's files keep their places below its root, so Node finds itself at /runtime-node/bin/node and
  // Electron finds its libraries and data files beside /runtime-node/<program>.
  const runtime = nodeProgramFiles(program);
  const inRuntime = (path: string) => join("/runtime-node", relative(runtime.root, path));
  for (const path of runtime.files) args.push("--ro-bind", path, inRuntime(path));
  args.push("--ro-bind", sandboxDir, "/sandbox");
  args.push("--bind", writablePaths.outputPath, "/sandbox/output.jsonl");
  args.push("--bind", writablePaths.heartbeatPath, "/sandbox/heartbeat");
  args.push("--chdir", "/sandbox");
  args.push(
    inRuntime(program.executable),
    "--permission",
    "--allow-fs-read=/sandbox/runner.mjs",
    "--allow-fs-read=/sandbox/input.jsonl",
    "--allow-fs-write=/sandbox/output.jsonl",
    "--allow-fs-write=/sandbox/heartbeat",
    "--max-old-space-size=64",
    "/sandbox/runner.mjs",
    "/sandbox/input.jsonl",
    "/sandbox/output.jsonl",
    "/sandbox/heartbeat",
  );
  return args;
}

/**
 * Ends the runner when this server is gone, as bubblewrap's --die-with-parent does on Linux (#11478).
 *
 * macOS has no such option, and the runner cannot be trusted with the check: extension code can clear its timers,
 * change its `process` object, or loop without ever giving a timer a turn. So a shell outside the sandbox waits on a
 * pipe that only this process holds. The system closes the pipe however the server ends. Until then the shell sleeps in
 * one read, and it goes when the runner does. It is detached so that Ctrl+C in a terminal does not end it first.
 */
function endWithServer(runner: ChildProcess) {
  if (runner.pid === undefined) return;
  const guard = spawn("/bin/sh", ["-c", 'read -r _; kill -KILL "$1"', "sh", String(runner.pid)], {
    detached: true,
    stdio: ["pipe", "ignore", "ignore"],
  });
  guard.once("error", (error) =>
    logger.warn(error, "[personal-extensions] This extension's runner would outlive a crash of the server"),
  );
  guard.unref();
  runner.once("exit", () => guard.kill("SIGKILL"));
}

export async function spawnSandboxedPersonalExtension(): Promise<SandboxedPersonalExtensionProcess> {
  const status = getPersonalExtensionSandboxStatus();
  if (!status.available) throw new Error(status.reason);

  const sandboxDir = realpathSync(await mkdtemp(join(tmpdir(), "marinara-extension-sandbox-")));
  const runnerPath = join(sandboxDir, "runner.mjs");
  const inputPath = join(sandboxDir, "input.jsonl");
  const outputPath = join(sandboxDir, "output.jsonl");
  const heartbeatPath = join(sandboxDir, "heartbeat");
  const errorPath = join(sandboxDir, "runner-error.log");
  let child: ChildProcess;
  let errorFd: number | undefined;
  // The caller gets the cleanup handle only with a started process, so whatever fails before that removes the folder.
  try {
    const program = nodeProgram();
    // On the desktop app's Node the runner first sheds the app's own bindings and archive support, which Node's
    // --permission flag does not cover, before any extension code loads - the same source the data-transform runner
    // uses. Plain Node has neither, so it gets the runner unchanged.
    if (program.electron) {
      await writeFile(runnerPath, ELECTRON_LOCKDOWN_SOURCE + (await readFile(RUNNER_SOURCE, "utf8")), { mode: 0o600 });
    } else {
      await copyFile(RUNNER_SOURCE, runnerPath);
    }
    // One after the other, so no write is still under way when a failed one removes the folder.
    for (const path of [inputPath, outputPath, heartbeatPath, errorPath]) await writeFile(path, "", { mode: 0o600 });
    const environment: NodeJS.ProcessEnv = {
      LANG: process.env.LANG ?? "C",
      LC_ALL: process.env.LC_ALL ?? "C",
      HOME: sandboxDir,
      TMPDIR: sandboxDir,
      TMP: sandboxDir,
      TEMP: sandboxDir,
      ...program.env,
    };
    errorFd = openSync(errorPath, "a");
    if (status.backend === "macos-seatbelt") {
      child = spawn(
        MACOS_SANDBOX_EXEC,
        [
          "-p",
          macosProfile(sandboxDir, program, { outputPath, heartbeatPath, errorPath }),
          program.executable,
          "--permission",
          `--allow-fs-read=${runnerPath}`,
          `--allow-fs-read=${inputPath}`,
          `--allow-fs-write=${outputPath}`,
          `--allow-fs-write=${heartbeatPath}`,
          "--max-old-space-size=64",
          runnerPath,
          inputPath,
          outputPath,
          heartbeatPath,
        ],
        {
          cwd: sandboxDir,
          env: environment,
          windowsHide: true,
          stdio: ["ignore", "ignore", errorFd],
        },
      );
    } else {
      child = spawn(
        getBubblewrapRuntimeStatus().executable!,
        linuxArgs(sandboxDir, program, { outputPath, heartbeatPath }),
        {
          cwd: resolve(sandboxDir),
          env: environment,
          windowsHide: true,
          stdio: ["ignore", "ignore", errorFd],
        },
      );
    }
  } catch (error) {
    await rm(sandboxDir, { recursive: true, force: true });
    throw error;
  } finally {
    if (errorFd !== undefined) closeSync(errorFd);
  }

  let cleaned = false;
  if (status.backend === "macos-seatbelt") endWithServer(child);
  return {
    backend: status.backend,
    child,
    protocol: { inputPath, outputPath, heartbeatPath, errorPath },
    cleanup: async () => {
      if (cleaned) return;
      cleaned = true;
      await rm(sandboxDir, { recursive: true, force: true });
    },
  };
}
