// What Professor Mari's `mari db` and `mari code` commands need of this machine (#10605): run git and pnpm, and read the
// files a command names. services/mari-db/mari-db.service.ts plans and applies the changes; mari-journal-files.ts keeps
// their journal, history and pending reviews.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { getMonorepoRoot } from "../config/runtime-config.js";

export type ProcessRunResult = {
  command: string;
  cwd: string;
  ok: boolean;
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
  durationMs: number;
  timedOut: boolean;
  truncated: boolean;
};

const COMMAND_OUTPUT_LIMIT = 32_000;
const CODE_READ_TIMEOUT_MS = 30_000;

function truncateOutput(value: string, limit = COMMAND_OUTPUT_LIMIT): { text: string; truncated: boolean } {
  if (value.length <= limit) return { text: value, truncated: false };
  return { text: `${value.slice(0, limit)}\n… output truncated at ${limit} characters …`, truncated: true };
}

function appendLimited(
  current: string,
  chunk: string,
  limit = COMMAND_OUTPUT_LIMIT,
): { text: string; truncated: boolean } {
  if (current.length >= limit) return { text: current, truncated: true };
  const next = current + chunk;
  return truncateOutput(next, limit);
}

function displayCommand(bin: string, args: string[]) {
  return [bin, ...args].map((part) => (/[\s"']/.test(part) ? JSON.stringify(part) : part)).join(" ");
}

export function runProcess(
  bin: string,
  args: string[],
  options: { cwd: string; timeoutMs: number },
): Promise<ProcessRunResult> {
  const startedAt = Date.now();
  const command = displayCommand(bin, args);
  return new Promise((resolveRun) => {
    let stdout = "";
    let stderr = "";
    let truncated = false;
    let settled = false;
    let timedOut = false;

    const useWindowsCommand = process.platform === "win32" && bin === "pnpm";
    const windowsCommand = useWindowsCommand
      ? [bin, ...args]
          .map((part) => {
            if (!/^[A-Za-z0-9@._/:=+-]+$/u.test(part)) {
              throw new Error(`Unsupported character in command argument: ${part}`);
            }
            return part;
          })
          .join(" ")
      : "";
    const child = spawn(
      useWindowsCommand ? (process.env.ComSpec ?? "cmd.exe") : bin,
      useWindowsCommand ? ["/d", "/s", "/c", windowsCommand] : args,
      {
        cwd: options.cwd,
        env: process.env,
        windowsHide: true,
      },
    );

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
    }, options.timeoutMs);
    timer.unref?.();

    const finish = (exitCode: number | null, signal: NodeJS.Signals | null, spawnError?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (spawnError) {
        stderr = stderr ? `${stderr}\n${spawnError.message}` : spawnError.message;
      }
      resolveRun({
        command,
        cwd: options.cwd,
        ok: exitCode === 0 && !timedOut && !spawnError,
        exitCode,
        signal,
        stdout,
        stderr,
        durationMs: Date.now() - startedAt,
        timedOut,
        truncated,
      });
    };

    child.stdout?.on("data", (chunk: Buffer) => {
      const result = appendLimited(stdout, chunk.toString());
      stdout = result.text;
      truncated ||= result.truncated;
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      const result = appendLimited(stderr, chunk.toString());
      stderr = result.text;
      truncated ||= result.truncated;
    });
    child.on("error", (err) => finish(null, null, err));
    child.on("close", (code, signal) => finish(code, signal));
  });
}

/**
 * Git also takes a folder holding HEAD, objects and refs as a bare repository and runs commands its config names, such
 * as core.fsmonitor on status. Professor Mari can write those files in her workspace, but never a .git, so git runs
 * only from the folder holding the nearest .git at or above cwd, and not at all when there is none. There git finds
 * that .git before it would look at the folder itself, and still refuses one another account owns (safe.directory),
 * which it skips for a .git named through GIT_DIR.
 */
function noGitRepository(cwd: string): string {
  return `No Git repository (.git) at or above ${cwd}.`;
}

export function runGit(args: string[], cwd: string): Promise<ProcessRunResult> {
  for (let dir = resolve(cwd); ; dir = dirname(dir)) {
    if (existsSync(join(dir, ".git"))) {
      // A stray or broken .git (say one in /tmp) makes git itself say "not a git repository", worded differently by
      // git version and file system; say it the same way as when there is no .git at all.
      return runProcess("git", args, { cwd: dir, timeoutMs: CODE_READ_TIMEOUT_MS }).then((result) =>
        !result.ok && /not a git repository/iu.test(result.stderr)
          ? { ...result, stderr: noGitRepository(cwd) }
          : result,
      );
    }
    if (dir === dirname(dir)) break;
  }
  return Promise.resolve({
    command: displayCommand("git", args),
    cwd,
    ok: false,
    exitCode: null,
    signal: null,
    stdout: "",
    stderr: noGitRepository(cwd),
    durationMs: 0,
    timedOut: false,
    truncated: false,
  });
}

export async function readPackageVersion(cwd: string): Promise<string | null> {
  try {
    const pkg = JSON.parse(await readFile(resolve(cwd, "package.json"), "utf8")) as { version?: unknown };
    return typeof pkg.version === "string" ? pkg.version : null;
  } catch {
    return null;
  }
}

/** The folder `mari code` commands run in: the one named, or the Engine's checkout. */
export function mariCodeCwd(cwd?: string) {
  return resolve(cwd?.trim() ? cwd : getMonorepoRoot());
}

/** The folder a `mari db` command's relative paths start from: its cwd, or the server's. */
export function mariCommandCwd(cwd?: string) {
  return cwd ? resolve(cwd) : process.cwd();
}

/** A text file a `mari db` command names (--json-file, --css-file or --file), from the command's cwd. */
export function readMariCommandFile(cwd: string | undefined, file: string): Promise<string> {
  return readFile(resolve(mariCommandCwd(cwd), file), "utf8");
}

/** Where a `mari db transform` script is, from the command's cwd. */
export function resolveMariCommandPath(cwd: string, path: string) {
  return resolve(cwd, path);
}
