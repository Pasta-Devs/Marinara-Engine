// What Professor Mari's `mari db` and `mari code` commands do on this machine (#10605): run git and pnpm, read the files
// a command names, and keep the change journal, its history and the pending review files under the storage folder.
// services/mari-db/mari-db.service.ts plans and applies the changes; this module runs the processes and touches the
// files for it.
import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve, sep } from "node:path";
import { getFileStorageDir, getMonorepoRoot } from "../config/runtime-config.js";
import { logger } from "../lib/logger.js";
import { writeFileAtomic } from "./atomic-write.js";
import { newId } from "../utils/id-generator.js";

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

export function mariDbJournalDir() {
  return join(getFileStorageDir(), "journal");
}

/** The storage folder's own name, which `mari db` help shows beside the journal folder. */
export function mariDbStorageFolderName() {
  return basename(getFileStorageDir());
}

function historyPath() {
  return join(mariDbJournalDir(), "mari-db-history.jsonl");
}

export function mariDbHistoryExists() {
  return existsSync(historyPath());
}

export function readMariDbHistory(): Promise<string> {
  return readFile(historyPath(), "utf8");
}

export async function clearMariDbHistory(): Promise<void> {
  await mkdir(mariDbJournalDir(), { recursive: true });
  await writeFile(historyPath(), "", "utf8");
}

export async function appendMariDbHistory(line: string): Promise<void> {
  await mkdir(mariDbJournalDir(), { recursive: true });
  await appendFile(historyPath(), line, "utf8");
}

/** Writes one operation's journal file under the journal folder and returns its path. */
export async function writeMariDbJournal(filename: string, text: string): Promise<string> {
  const dir = mariDbJournalDir();
  await mkdir(dir, { recursive: true });
  const path = join(dir, filename);
  await writeFile(path, text, "utf8");
  return path;
}

function pendingDir() {
  return join(mariDbJournalDir(), "pending");
}

export function pendingSidecarPath(id: string) {
  // Defense-in-depth against path traversal: every caller already passes a server-generated
  // newId() (a 21-char nanoid) or a route id that first matched a pending record, so a traversal
  // value can't reach here — but never build a filesystem path from an id that isn't a safe token.
  if (!/^[A-Za-z0-9_-]+$/.test(id)) {
    throw new Error(`Invalid pending review id: ${id}`);
  }
  // The id check already rules out a way out of the folder; this is the same rule in the shape scanners can follow.
  const folder = resolve(pendingDir());
  const path = resolve(folder, `${id}.json`);
  if (!path.startsWith(`${folder}${sep}`)) {
    throw new Error(`Invalid pending review id: ${id}`);
  }
  return path;
}

export async function writePendingSidecarFile(finalPath: string, text: string): Promise<void> {
  await mkdir(pendingDir(), { recursive: true });
  await writeFileAtomic(finalPath, text);
}

// rmSync({ force: true }) only swallows ENOENT; on Windows a locked or AV-held file still
// throws EPERM/EBUSY/EISDIR. Sidecar cleanup is always best-effort, so never let it propagate.
export function safeRm(path: string): void {
  try {
    rmSync(path, { force: true });
  } catch (err) {
    logger.warn(err, "[mari-db] failed to remove pending review file %s", path);
  }
}

export function retirePendingSidecar(id: string): string | null {
  const finalPath = pendingSidecarPath(id);
  if (!existsSync(finalPath)) return null;
  const retiredPath = `${finalPath}.${process.pid}.${newId()}.done`;
  try {
    renameSync(finalPath, retiredPath);
    return retiredPath;
  } catch (err) {
    logger.warn(err, "[mari-db] failed to retire pending review %s", id);
    throw err;
  }
}

/** Puts a retired review file back under its id. Throws when it cannot. */
export function reactivatePendingSidecarFile(retiredPath: string, id: string): void {
  renameSync(retiredPath, pendingSidecarPath(id));
}

/** The pending reviews folder's file names, or null when the folder does not exist. */
export function listPendingSidecarFiles(): string[] | null {
  const dir = pendingDir();
  if (!existsSync(dir)) return null;
  return readdirSync(dir);
}

export function pendingSidecarFilePath(file: string) {
  return join(pendingDir(), file);
}

/** The review id a pending review file's name holds. */
export function pendingSidecarFileId(file: string) {
  return basename(file, ".json");
}

export function readPendingSidecarFile(path: string): string {
  return readFileSync(path, "utf8");
}
