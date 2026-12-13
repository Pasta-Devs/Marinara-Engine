// LLM Provider — Grok CLI (Subscription via local Grok Build auth)
//
// Routes chat requests through the locally-installed `grok` CLI so users can
// use their SuperGrok / X Premium+ CLI subscription without an xAI API key.
// This provider deliberately runs Grok in one-shot, no-tool mode: Marinara owns
// the prompt pipeline, command parsing, and tool execution.
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  BaseLLMProvider,
  markLlmRequestActivity,
  type ChatMessage,
  type ChatOptions,
  type LLMUsage,
} from "../base-provider.js";
import { isDebugAgentsEnabled } from "../../../config/runtime-config.js";
import { logger, logDebugOverride } from "../../../lib/logger.js";
import { DATA_DIR } from "../../../utils/data-dir.js";
import { dataPath } from "../../../platform/data-layout.js";
import { estimateTextTokens } from "@marinara-engine/shared";
import {
  buildGrokPrompt,
  compactGrokError,
  grokCliChatArgs,
  grokInstallHint,
  GROK_CLI_MAX_TURNS,
  GROK_CLI_SAFE_HEADLESS_MODEL_ID,
  normalizeGrokCliContextWindow,
  normalizeGrokCliModelForFlag,
  parseGrokCliJsonResult,
  parseGrokCliModelsOutput,
  preferHeadlessGrokCliModels,
  stripAnsi,
  type GrokCliModel,
} from "./grok-cli-format.js";

export { parseGrokCliJsonResult, type GrokCliModel } from "./grok-cli-format.js";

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
const GROK_MODELS_TIMEOUT_MS = 30 * 1000;
const GROK_REQUEST_TIMEOUT_MS = 10 * 60 * 1000;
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

function getGrokScratchDir(): Promise<string> {
  grokScratchDirPromise ??= mkdtemp(GROK_SCRATCH_PREFIX);
  return grokScratchDirPromise;
}

interface GrokCliCommandResult {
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

async function runGrokCliCommand(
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

export async function fetchGrokCliModels(): Promise<GrokCliModel[]> {
  const result = await runGrokCliCommand(["models"], {
    timeoutMs: GROK_MODELS_TIMEOUT_MS,
    timeoutLabel: "models lookup",
  });
  if (result.code !== 0) {
    const detail = compactGrokError(
      result.stderr,
      result.stdout,
      `grok models exited with code ${result.code ?? "unknown"}`,
    );
    throw new Error(`Failed to fetch Grok CLI models: ${detail}. ${grokInstallHint()}`);
  }

  const models = parseGrokCliModelsOutput([result.stdout, result.stderr].filter((part) => part.trim()).join("\n"));
  if (!models.length) {
    throw new Error("Grok CLI did not return any model IDs. Run `grok models` in a terminal to inspect the output.");
  }
  return preferHeadlessGrokCliModels(models);
}

export class GrokSubscriptionProvider extends BaseLLMProvider {
  async *chat(messages: ChatMessage[], options: ChatOptions): AsyncGenerator<string, LLMUsage | void, unknown> {
    const configuredMaxTokens = this.applyMaxTokensCap(options.maxTokens ?? 4096);
    const maxContext = normalizeGrokCliContextWindow(options.maxContext ?? this.maxContextValue ?? undefined);
    const contextFit = this.fitMessagesToContext(messages, {
      ...options,
      maxContext,
      maxTokens: configuredMaxTokens,
      tools: undefined,
      suppressModelParameters: true,
    });
    this.logContextTrim(contextFit, options.model);

    const prompt = buildGrokPrompt(contextFit.messages);
    const cliModel = normalizeGrokCliModelForFlag(options.model);

    const debugOverrideEnabled = options.debugMode === true || isDebugAgentsEnabled();
    // The prompt goes via --prompt-file rather than an inline `-p` argv string:
    // OS argv limits (128 KiB per exec argument on Linux, ~32 KiB command lines
    // on Windows) kill the spawn once transcripts grow — reachable even under
    // the old 32k-token clamp, since it estimated chars while the OS counts
    // bytes (multibyte-heavy chats). Unique filename because parallel agent and
    // chat requests share the prompt dir; removed after the CLI exits. Keep
    // prompt files outside --cwd so the model's file tools cannot discover the
    // transcript by listing the CLI workspace.
    await mkdir(GROK_PROMPT_DIR, { recursive: true, mode: 0o700 });
    const grokScratchDir = await getGrokScratchDir();
    const promptFile = join(GROK_PROMPT_DIR, `prompt-${crypto.randomUUID()}.txt`);
    await writeFile(promptFile, prompt, { encoding: "utf8", mode: 0o600 });
    const args = grokCliChatArgs(promptFile, grokScratchDir, cliModel);

    logger.debug(
      "[grok-subscription] running grok CLI model=%s promptChars=%d maxContext=%d",
      cliModel || "(cli default)",
      prompt.length,
      maxContext,
    );
    logDebugOverride(debugOverrideEnabled, "[debug/grok-subscription] final prompt:\n%s", prompt);

    try {
      let result: GrokCliCommandResult;
      try {
        result = await runGrokCliCommand(args, {
          timeoutMs: GROK_REQUEST_TIMEOUT_MS,
          signal: options.signal,
          timeoutLabel: "request",
          inactivityTimeout: true,
        });
      } finally {
        await rm(promptFile, { force: true }).catch(() => {});
      }

      if (result.code !== 0) {
        const detail = compactGrokError(
          result.stderr,
          result.stdout,
          `grok exited with code ${result.code ?? "unknown"}`,
        );
        if (cliModel && /unknown model id|couldn'?t set model|run `?grok models`?/i.test(detail)) {
          throw new Error(
            `Selected Grok CLI model "${cliModel}" is not available to this local CLI login. Click "Fetch Models from Grok CLI" and pick ${GROK_CLI_SAFE_HEADLESS_MODEL_ID} when it appears, or clear the model field to use the CLI default. Details: ${detail}`,
          );
        }
        if (/max turns reached/i.test(detail)) {
          throw new Error(
            `Grok CLI hit its headless turn limit after ${GROK_CLI_MAX_TURNS} turns. This usually happens when the CLI receives more context than the local subscription model can complete cleanly. Lower this connection's Max Context Window, leave the model blank, or select ${GROK_CLI_SAFE_HEADLESS_MODEL_ID}. Details: ${detail}`,
          );
        }
        throw new Error(
          `Grok CLI request failed: ${detail}. ${grokInstallHint()} HOME=${process.env.HOME ?? "unset"}.`,
        );
      }

      // A CLI that printed plain text instead still answers; its usage stays an estimate.
      const json = parseGrokCliJsonResult(result.stdout);
      const text = (json ? json.text : stripAnsi(result.stdout)).trim();
      if (!text) {
        const detail = compactGrokError(result.stderr, result.stdout, "empty response");
        throw new Error(`Grok CLI returned no content (${detail}).`);
      }

      yield text;
      if (json?.usage) return json.usage;
      const completionTokens = estimateTextTokens(text);
      const promptTokens = estimateTextTokens(prompt);
      return {
        promptTokens,
        completionTokens,
        totalTokens: promptTokens + completionTokens,
        finishReason: "stop",
      };
    } catch (err) {
      // The caller logs the failure once; this names the model for debugging.
      logger.debug({ err }, "Grok CLI request failed for model %s", cliModel || "(cli default)");
      throw err;
    }
  }

  override async embed(_texts: string[], _model: string, _signal?: AbortSignal): Promise<number[][]> {
    throw new Error(
      "The Grok CLI (Subscription) provider does not support embeddings. Configure a separate embedding connection (OpenAI, Google, or local).",
    );
  }
}
