// Running the local `grok` CLI (#10605): its scratch working folder, the prompt files it reads and the process
// itself. services/llm/providers/grok-subscription.provider.ts builds the prompt and reads the answer.
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { markLlmRequestActivity } from "../services/llm/base-provider.js";
import { DATA_DIR } from "../utils/data-dir.js";
import { dataPath } from "./data-layout.js";

// The scratch cwd must live OUTSIDE any git checkout: the grok CLI walks up
// from its working directory to the nearest repo root and indexes the whole
// working tree on every one-shot call (45k+ file opens and ~10s of startup
// CPU on a full Marinara checkout — paid by every chat AND agent request
// when this lived under DATA_DIR). The OS temp dir is never inside a repo;
// a unique process-local directory prevents another local user from pre-creating
// the cwd or replacing a predictable path with a symlink.
const GROK_SCRATCH_PREFIX = join(tmpdir(), "marinara-grok-cli-");
let grokScratchDirPromise: Promise<string> | null = null;
const GROK_PROMPT_DIR = dataPath(DATA_DIR, "grokCliPrompts");
/**
 * The CLI also loads a coding agent's setup from the home folder: Claude Code and Cursor rules, CLAUDE.md files,
 * skills, hooks and MCP servers. None of it belongs in a chat request, and the rules went to xAI with every prompt
 * (about 5k tokens on one machine). These switch each source off for Marinara's calls only.
 */
const GROK_CLI_ENV: Record<string, string> = Object.fromEntries(
  ["CLAUDE", "CURSOR"].flatMap((vendor) =>
    ["SKILLS", "RULES", "AGENTS", "MCPS", "HOOKS"].map((surface) => [`GROK_${vendor}_${surface}_ENABLED`, "false"]),
  ),
);

export function getGrokScratchDir(): Promise<string> {
  grokScratchDirPromise ??= mkdtemp(GROK_SCRATCH_PREFIX);
  return grokScratchDirPromise;
}

export interface GrokCliCommandResult {
  code: number | null;
  signal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
}

class GrokCliCommandError extends Error {
  constructor(
    message: string,
    readonly stdout: string,
    readonly stderr: string,
    readonly code: number | null,
  ) {
    super(message);
  }
}

export async function runGrokCliCommand(
  args: string[],
  options: { timeoutMs: number; signal?: AbortSignal; timeoutLabel: string; inactivityTimeout?: boolean },
): Promise<GrokCliCommandResult> {
  const grokScratchDir = await getGrokScratchDir();

  const child = spawn("grok", args, {
    cwd: grokScratchDir,
    env: { ...process.env, ...GROK_CLI_ENV },
    stdio: ["ignore", "pipe", "pipe"],
  });

  let stdout = "";
  let stderr = "";
  let aborted = false;
  let timedOut = false;
  let requestTimer: ReturnType<typeof setTimeout> | null = null;
  let killTimer: ReturnType<typeof setTimeout> | null = null;
  const receiveData = () => {
    markLlmRequestActivity();
    if (options.inactivityTimeout && !aborted && !timedOut) requestTimer?.refresh();
  };

  child.stdout?.on("data", (chunk: Buffer) => {
    if (chunk.length) receiveData();
    stdout += chunk.toString("utf8");
  });
  child.stderr?.on("data", (chunk: Buffer) => {
    if (chunk.length) receiveData();
    stderr += chunk.toString("utf8");
  });

  const terminateChild = () => {
    child.kill("SIGTERM");
    if (killTimer) return;
    killTimer = setTimeout(() => child.kill("SIGKILL"), 2_000);
    killTimer.unref?.();
  };
  const onAbort = () => {
    aborted = true;
    terminateChild();
  };

  requestTimer = setTimeout(() => {
    timedOut = true;
    terminateChild();
  }, options.timeoutMs);
  requestTimer.unref?.();

  if (options.signal) {
    if (options.signal.aborted) onAbort();
    else options.signal.addEventListener("abort", onAbort, { once: true });
  }

  try {
    const result = await new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve, reject) => {
      child.once("error", reject);
      child.once("close", (code, signal) => resolve({ code, signal }));
    });

    if (timedOut) {
      throw new GrokCliCommandError(
        `Grok CLI ${options.timeoutLabel} timed out after ${Math.round(options.timeoutMs / 1000)}s${options.inactivityTimeout ? " without output" : ""}.`,
        stdout,
        stderr,
        result.code,
      );
    }
    if (aborted || options.signal?.aborted) {
      throw new GrokCliCommandError(`Grok CLI ${options.timeoutLabel} was aborted.`, stdout, stderr, result.code);
    }
    return { ...result, stdout, stderr };
  } catch (err) {
    if (err instanceof Error && /ENOENT/.test(err.message)) {
      throw new Error(
        "Grok CLI is not installed or not on PATH. Install it with `curl -fsSL https://x.ai/cli/install.sh | bash`, then run `grok login` as the same OS user that starts Marinara.",
      );
    }
    throw err;
  } finally {
    if (requestTimer) clearTimeout(requestTimer);
    if (killTimer) clearTimeout(killTimer);
    if (options.signal) options.signal.removeEventListener("abort", onAbort);
  }
}

/** Writes the prompt to a new owner-only file in the data folder's prompt folder and returns its path. */
export async function writeGrokPromptFile(prompt: string): Promise<string> {
  await mkdir(GROK_PROMPT_DIR, { recursive: true, mode: 0o700 });
  const promptFile = join(GROK_PROMPT_DIR, `prompt-${crypto.randomUUID()}.txt`);
  await writeFile(promptFile, prompt, { encoding: "utf8", mode: 0o600 });
  return promptFile;
}

/** Best effort: a prompt file that cannot be removed is left behind. */
export async function removeGrokPromptFile(promptFile: string): Promise<void> {
  await rm(promptFile, { force: true }).catch(() => {});
}
