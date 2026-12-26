// The Claude Agent SDK's package files, the Claude Code build it brings, the version a Claude Code program reports
// (#10605), and its sign-in commands run without a terminal (#11270).
// services/llm/providers/claude-subscription/installed-cli.ts decides which Claude Code build to use.
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { access } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { claudeCodeEnv } from "../services/llm/providers/claude-subscription/process-env.js";
import { getDataDir } from "../utils/data-dir.js";
import { dataPath } from "./data-layout.js";

const SDK = "@anthropic-ai/claude-agent-sdk";

/** Where downloaded Claude Code builds live, one folder per platform package and version, beside the other runtimes. */
export const CLAUDE_CODE_DOWNLOADS = dataPath(getDataDir(), "sidecarRuntime", "claude-code");

/** A JSON file at the root of the installed @anthropic-ai/claude-agent-sdk package, parsed. Throws when unreadable. */
export function readAgentSdkPackageFile(file: "manifest.json" | "package.json"): unknown {
  const req = createRequire(import.meta.url);
  return JSON.parse(readFileSync(join(dirname(req.resolve(SDK)), file), "utf8"));
}

/** What a Claude Code's `--version` prints. Throws when the program is missing, fails or takes over 5 seconds. */
export async function readCommandVersionOutput(path: string): Promise<string> {
  await access(path);
  const { stdout } = await promisify(execFile)(path, ["--version"], {
    timeout: 5_000,
    killSignal: "SIGKILL",
    maxBuffer: 64 * 1024,
    env: claudeCodeEnv("other"),
  });
  return stdout;
}

/** How a Claude Code command ended. */
export interface ClaudeCodeCommandEnd {
  /** Its exit code, or null when a signal ended it. */
  code: number | null;
  /** What it printed, when the caller asked for it (at most 64 KB). */
  stdout: string;
  /** The end of what it wrote to stderr (at most 4 KB). */
  stderr: string;
}

export interface ClaudeCodeCommand {
  /** Settles once the process has exited. Rejects when it could not start. */
  readonly ended: Promise<ClaudeCodeCommandEnd>;
  /** Asks the process to stop, and kills it if it is still running five seconds later. Safe to call again. */
  stop(): void;
}

const STDOUT_LIMIT = 64 * 1024;
const STDERR_TAIL = 4 * 1024;
const KILL_AFTER_MS = 5_000;
const running = new Set<ChildProcess>();
let stopOnExit = false;

/**
 * Runs Claude Code with these arguments and no terminal: stdin is empty, and stdout is read only when `readStdout` is
 * set, since a sign-in prints its one-time address there. A command still running when the server's process exits,
 * whatever ends it, is stopped then.
 */
export function runClaudeCodeCommand(
  program: string,
  args: readonly string[],
  { readStdout = false }: { readStdout?: boolean } = {},
): ClaudeCodeCommand {
  if (!stopOnExit) {
    stopOnExit = true;
    process.on("exit", () => {
      for (const child of running) child.kill();
    });
  }
  const child = spawn(program, args, {
    stdio: ["ignore", readStdout ? "pipe" : "ignore", "pipe"],
    windowsHide: true,
    env: claudeCodeEnv("other"),
  });
  running.add(child);
  let stdout = "";
  let stderr = "";
  child.stdout?.setEncoding("utf8").on("data", (chunk: string) => {
    if (stdout.length < STDOUT_LIMIT) stdout += chunk.slice(0, STDOUT_LIMIT - stdout.length);
  });
  child.stderr?.setEncoding("utf8").on("data", (chunk: string) => {
    const text = stderr + chunk;
    // A cut can start inside a word; drop that piece, so no part of a long code survives it.
    stderr = text.length > STDERR_TAIL ? text.slice(-STDERR_TAIL).replace(/^\S*/u, "") : text;
  });
  let exited = false;
  const ended = new Promise<ClaudeCodeCommandEnd>((resolve, reject) => {
    const finish = () => {
      running.delete(child);
      resolve({ code: child.exitCode, stdout, stderr });
    };
    child.once("error", (error) => {
      running.delete(child);
      reject(error);
    });
    // A program it started (the browser) may hold its output open; the exit decides, with a moment for the last output.
    child.once("exit", () => {
      exited = true;
      setTimeout(finish, 1_000).unref();
    });
    child.once("close", finish);
  });
  ended.catch(() => undefined);
  return {
    ended,
    stop() {
      if (exited || child.exitCode !== null || child.signalCode !== null) return;
      child.kill();
      setTimeout(() => {
        if (!exited) child.kill("SIGKILL");
      }, KILL_AFTER_MS).unref();
    },
  };
}

/** Claude Code's file name inside a platform package. */
export function claudeCodeProgramName(platform: string = process.platform): string {
  return platform === "win32" ? "claude.exe" : "claude";
}

let musl: boolean | undefined;

/** The SDK's platform packages for this system, in the order its sdk.mjs looks for them. */
export function claudeCodePlatformPackages(platform: string = process.platform, arch: string = process.arch): string[] {
  if (platform === "android") return [`${SDK}-linux-${arch}-android`];
  if (platform !== "linux") return [`${SDK}-${platform}-${arch}`];
  if (musl === undefined) {
    // Like the SDK: the musl build first when Node's report shows no glibc.
    const report = process.report?.getReport() as { header?: { glibcVersionRuntime?: string } } | undefined;
    musl = report != null && report.header?.glibcVersionRuntime === undefined;
  }
  const glibc = `${SDK}-linux-${arch}`;
  return musl ? [`${glibc}-musl`, glibc] : [glibc, `${glibc}-musl`];
}

/**
 * The Claude Code program in the SDK's own platform package, found the way the SDK finds it, or null when this install
 * does not carry one (the packaged desktop app, an install without optional dependencies, Android). Never throws.
 */
export function bundledClaudeCodeExecutable(sdkEntry?: string): string | null {
  try {
    const req = createRequire(sdkEntry ?? createRequire(import.meta.url).resolve(SDK));
    for (const name of claudeCodePlatformPackages()) {
      try {
        const program = req.resolve(`${name}/${claudeCodeProgramName()}`);
        if (existsSync(program)) return program;
      } catch {
        // Not installed; try the next one.
      }
    }
  } catch {
    // No SDK at all.
  }
  return null;
}

/** The folder of a downloaded platform package, or null when it is not here. A folder appears only once complete. */
export function downloadedClaudeCodeFolder(
  name: string,
  version: string,
  root: string = CLAUDE_CODE_DOWNLOADS,
): string | null {
  const folder = join(root, `${name.slice(name.indexOf("/") + 1)}-${version}`);
  return existsSync(join(folder, "package.json")) ? folder : null;
}
